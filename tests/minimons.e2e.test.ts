// Mínimons con el emulador de Firestore: encargar, preguntar y responder, dividir entre varios, fallar sin cobrar,
// límites del plan, encargos desde el chat de Mon Duet y muchas personas a la vez.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Timestamp, getFirestore } from "firebase-admin/firestore";

process.env.GROQ_API_KEY = "gsk_test"; process.env.MON_FIRST_TOKEN_MS = "300";
const h = await import("../server/handlers.js");
const db = getFirestore();
const user = (uid: string, data: unknown) => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data } as never);
const sink = { sendChunk: () => true };
const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
type St = { team: { id: string; name: string; done: number }[]; jobs: { id: string; status: string; result?: string; summary?: string; question?: string; error?: string; group?: boolean; parentId?: string; minimonId: string; from: string }[] };

/** El modelo de prueba responde según lo que se le pida (cada llamada guarda el texto del sistema). */
function fake(answer: (system: string, userText: string) => string | number) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
    if (!url.includes("mm.test")) return new Response("no", { status: 404 });
    const body = JSON.parse(init?.body ?? "{}") as { messages?: { role: string; content: unknown }[] };
    const sys = String(body.messages?.find(m => m.role === "system")?.content ?? "");
    const usr = String([...(body.messages ?? [])].reverse().find(m => m.role === "user")?.content ?? "");
    calls.push(sys);
    const a = answer(sys, usr);
    return typeof a === "number" ? new Response("error", { status: a }) : sse(a);
  }));
  return calls;
}
const pro = (uid: string, extra: Record<string, unknown> = {}) => db.doc(`users/${uid}`).set({ plan: "pro", planExpiresAt: Timestamp.fromMillis(Date.now() + 30 * 86_400_000), displayName: "Prueba", ...extra });

beforeAll(async () => {
  await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "groq", modelId: "llama-test" }] } });
});
afterEach(() => vi.unstubAllGlobals());

// El proveedor «groq» de prueba apunta a mm.test: se cambia su dirección en Firestore. Se deja limpio antes de cada prueba
// (un fallo 500 pausa el modelo unos segundos y frenaría las pruebas siguientes).
const groq = { name: "Groq", baseUrl: "https://mm.test/v1", capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpd: 100000 }, models: [] };
beforeEach(async () => { await db.doc("aiProviders/groq").set(groq); });

describe("Mínimons", () => {
  it("el plan gratis no los tiene; Pro trae el equipo de siempre", async () => {
    await db.doc("users/mmFree").set({ plan: "free" });
    await expect(h.minimons(user("mmFree", { op: "list" }))).rejects.toMatchObject({ code: "permission-denied" });
    await pro("mmList");
    const r = await h.minimons(user("mmList", { op: "list" })) as St;
    expect(r.team.map(m => m.name)).toEqual(["Copito", "Canela", "Trébol", "Chispa"]);
  });
  it("un encargo trabaja, queda listo con su resumen y sube el contador del conejito", async () => {
    await pro("mmOne");
    const calls = fake(() => "Hola profe, le escribo para pedir permiso el viernes.\n[[resumen: Correo para pedir permiso]]");
    const r = await h.minimons(user("mmOne", { op: "assign", text: "Escribe un correo para pedir permiso el viernes", minimonId: "auto" })) as St;
    const j = r.jobs[0];
    expect(j.status).toBe("ready"); expect(j.minimonId).toBe("canela"); expect(j.summary).toBe("Correo para pedir permiso");
    expect(j.result).not.toContain("[[");
    expect(r.team.find(m => m.id === "canela")!.done).toBe(1);
    expect(calls[0]).toContain("Canela"); expect(calls[0]).not.toMatch(/groq|llama/i);
  });
  it("si le falta un dato pregunta, y con la respuesta termina", async () => {
    await pro("mmAsk");
    fake((_s, u) => u.includes("respondió") ? "Plan listo para el sábado.\n[[resumen: Plan del sábado]]" : "[[pregunta: ¿Qué día es la fiesta?]]");
    let r = await h.minimons(user("mmAsk", { op: "assign", text: "Organiza mi fiesta", minimonId: "copito" })) as St;
    expect(r.jobs[0]).toMatchObject({ status: "needs", question: "¿Qué día es la fiesta?" });
    r = await h.minimons(user("mmAsk", { op: "answer", id: r.jobs[0].id, text: "El sábado" })) as St;
    expect(r.jobs[0]).toMatchObject({ status: "ready", summary: "Plan del sábado" });
  });
  it("si el modelo falla, el encargo queda «No salió» y no se gasta el mensaje; reintentar funciona", async () => {
    await pro("mmFail");
    fake(() => 500);
    let r = await h.minimons(user("mmFail", { op: "assign", text: "Dame ideas para un juego", minimonId: "auto" })) as St;
    expect(r.jobs[0].status).toBe("failed"); expect(r.jobs[0].error).toContain("No se gastó");
    await db.doc("aiProviders/groq").set(groq);
    fake(() => "1. Idea\n[[resumen: Ideas de juego]]");
    r = await h.minimons(user("mmFail", { op: "retry", id: r.jobs[0].id })) as St;
    expect(r.jobs[0].status).toBe("ready");
  });
  it("dividir: reparte en partes que trabajan al mismo tiempo y Duet junta todo", async () => {
    await pro("mmSplit");
    const calls = fake(s => s.includes("repartir un encargo")
      ? '[{"minimon":"Canela","encargo":"Escribe la invitación a la fiesta"},{"minimon":"Chispa","encargo":"Ideas de juegos para la fiesta"}]'
      : s.includes("Junta sus partes") ? "Fiesta lista: invitación y juegos.\n[[resumen: Fiesta completa]]" : "Parte hecha.\n[[resumen: Parte]]");
    const r = await h.minimons(user("mmSplit", { op: "split", text: "Prepara una fiesta de cumpleaños sencilla para el sábado" })) as St;
    const g = r.jobs.find(j => j.group)!;
    const kids = r.jobs.filter(j => j.parentId === g.id);
    expect(kids.map(k => k.minimonId).sort()).toEqual(["canela", "chispa"]);
    expect(kids.every(k => k.status === "ready")).toBe(true);
    expect(g).toMatchObject({ status: "ready", summary: "Fiesta completa" });
    expect(calls.length).toBe(4); // repartir + 2 partes + juntar
  });
  it("editar el equipo: nombre, especialidad, color y accesorio; agregar y quitar", async () => {
    await pro("mmTeam");
    let r = await h.minimons(user("mmTeam", { op: "member", id: "copito", member: { name: "Algodón", skill: "revisar", fur: "#cfe3f7", accessory: "gorro", note: "Corto y claro" } })) as St & { team: { skill: string; fur: string; accessory: string; note: string }[] };
    expect(r.team[0]).toMatchObject({ id: "copito", name: "Algodón", skill: "revisar", fur: "#cfe3f7", accessory: "gorro", note: "Corto y claro" });
    r = await h.minimons(user("mmTeam", { op: "addMember", member: { name: "Bit" } })) as typeof r;
    expect(r.team).toHaveLength(5);
    r = await h.minimons(user("mmTeam", { op: "removeMember", id: r.team[4].id })) as typeof r;
    expect(r.team).toHaveLength(4);
  });
  it("Mon Duet le pasa un encargo desde el chat y queda en la cola de los Mínimons", async () => {
    await pro("mmChat");
    fake(s => s.includes("Mon Duet") && s.includes("[[minimon:") ? "Se lo paso a Canela; en un rato te queda el correo.\n[[minimon: Canela | Escribe un correo para pedir permiso el viernes]]" : "Correo listo.\n[[resumen: Correo]]");
    await h.chat(user("mmChat", { action: "send", chatId: `mmChat${Date.now()}`, newChat: true, text: "Pásale a Canela: correo para pedir permiso el viernes", model: "Mon-5.5", agentId: "monDuet" }), sink);
    const st = (await db.doc("users/mmChat/duet/minimons").get()).data() as St;
    expect(st.jobs[0]).toMatchObject({ status: "queued", minimonId: "canela", from: "chat" });
    const msgs = await db.collectionGroup("messages").where("role", "==", "assistant").get();
    const m = msgs.docs.map(d => d.data()).find(d => Array.isArray(d.minimonJobs));
    expect(m?.content).not.toContain("[[minimon"); expect(m?.minimonJobs[0].name).toBe("Canela");
    const r = await h.minimons(user("mmChat", { op: "run", id: st.jobs[0].id })) as St;
    expect(r.jobs[0].status).toBe("ready");
  });
  it("20 personas encargan a la vez y todas reciben su resultado", async () => {
    fake(() => "Listo.\n[[resumen: Hecho]]");
    await Promise.all(Array.from({ length: 20 }, (_, i) => pro(`mmMany${i}`)));
    const res = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => h.minimons(user(`mmMany${i}`, { op: "assign", text: `Organiza mi tarde número ${i}` }))));
    expect(res.filter(x => x.status === "rejected").map(x => String((x as PromiseRejectedResult).reason?.message))).toEqual([]);
    expect(res.every(x => x.status === "fulfilled" && (x.value as St).jobs[0].status === "ready")).toBe(true);
  });
});
