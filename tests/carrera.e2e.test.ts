// Velocidad y fiabilidad con mucha gente: carrera de respaldo, fila amable y rutas que casi siempre fallan al final.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.GROQ_API_KEY = "gsk_test"; process.env.GEMINI_API_KEY = "gem_test"; process.env.MISTRAL_API_KEY = "mis_test";
process.env.MON_FIRST_TOKEN_MS = "3000"; process.env.MON_HEDGE_MS = "400";
const h = await import("../server/handlers.js");
const db = getFirestore();
const user = (data: unknown, uid: string) => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data } as never);
const provider = (baseUrl: string) => ({ name: baseUrl, baseUrl, capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpm: 1000, rpd: 10000 }, models: [] });
let n = 0; const newChatId = () => `chatCarrera${Date.now()}${n++}`.slice(0, 30);
const wait = (ms: number, signal?: AbortSignal | null) => new Promise<void>((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("abort", "AbortError")); }); });
/** Respuesta en streaming que empieza después de `delay` ms (respeta la cancelación). */
function slowSse(text: string, delay: number, signal?: AbortSignal | null): Response {
  const enc = new TextEncoder();
  return new Response(new ReadableStream<Uint8Array>({ async start(c) {
    try {
      await wait(delay, signal);
      for (const w of text.split(" ")) { c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: `${w} ` } }] })}\n\n`)); await wait(30, signal); }
      c.enqueue(enc.encode("data: [DONE]\n\n")); c.close();
    } catch { try { c.error(new Error("cancelado")); } catch { /* cerrado */ } }
  } }), { status: 200, headers: { "content-type": "text/event-stream" } });
}
type Behaviour = (signal?: AbortSignal | null) => Response | Promise<Response>;
function fake(models: Record<string, Behaviour>) {
  const hits: string[] = []; const aborted: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const model = JSON.parse(String(init.body)).model as string; hits.push(model);
    init.signal?.addEventListener("abort", () => aborted.push(model));
    const b = models[model];
    return b ? b(init.signal) : new Response("no", { status: 404 });
  }));
  return { hits, aborted };
}
const never: Behaviour = signal => new Promise<Response>((_, rej) => signal?.addEventListener("abort", () => rej(new DOMException("abort", "AbortError"))));
async function send(uid: string, text = "Dame tres nombres para un gato", model = "Mon-6.3-smart") {
  const deltas: string[] = []; const statuses: string[] = [];
  const sink = { sendChunk: (c: { delta?: string; status?: string }) => { if (c.delta) deltas.push(c.delta); if (c.status) statuses.push(c.status); return true; } };
  const t = Date.now();
  const r = await h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text, model }, uid), sink) as { provider: string; model: string };
  return { r, deltas, statuses, ms: Date.now() - t };
}

beforeAll(async () => {
  await db.doc("aiProviders/groq").set(provider("https://groq.test/v1"));
  await db.doc("aiProviders/gemini").set(provider("https://gemini.test/v1beta/openai"));
  await db.doc("config/modelMap").set({ routes: {
    "Mon-6.3-smart": [{ providerId: "gemini", modelId: "principal" }, { providerId: "groq", modelId: "respaldo" }],
    "Mon-5.5": [{ providerId: "gemini", modelId: "gemini-3-pro-preview-customtools" }, { providerId: "groq", modelId: "normal" }],
    "Mon-5.3-flash": []
  } });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(["groq", "gemini"].map(id => db.doc(`aiProviders/${id}`).update({ modelCooldowns: {}, modelFails: {} })));
  h.resetRouteMemory();
});

describe("carrera de respaldo", () => {
  it("si el principal no escribe nada a tiempo, el respaldo responde en paralelo sin esperar los 3 s del principal", async () => {
    const f = fake({ principal: never, respaldo: s => slowSse("Hola desde el respaldo", 100, s) });
    const { r, deltas, ms } = await send("car1");
    expect(r.model).toBe("respaldo");
    expect(deltas.join("")).toBe("Hola desde el respaldo ");
    expect(ms).toBeLessThan(2500);
    expect(f.aborted).toContain("principal"); // al principal se le cancela el pedido
    // No se anota como fallo en el panel (solo era lento): sin pausa ni racha en Firestore…
    const g = (await db.doc("aiProviders/gemini").get()).data()!;
    expect(g.modelCooldowns?.principal ?? 0).toBeLessThan(Date.now());
    // …pero este servidor lo salta un rato: el siguiente mensaje va directo al respaldo.
    const f2 = fake({ principal: never, respaldo: s => slowSse("otra vez", 50, s) });
    expect((await send("car1b")).r.model).toBe("respaldo");
    expect(f2.hits).toEqual(["respaldo"]);
  });
  it("si el principal empieza antes que el respaldo, gana el principal y no se mezclan las respuestas", async () => {
    const f = fake({ principal: s => slowSse("Respuesta del principal", 700, s), respaldo: s => slowSse("Respuesta del respaldo", 1500, s) });
    const { r, deltas } = await send("car2");
    expect(r.model).toBe("principal");
    expect(deltas.join("")).toBe("Respuesta del principal ");
    expect(f.hits).toEqual(["principal", "respaldo"]);
    expect(f.aborted).toContain("respaldo");
  });
  it("si el respaldo empieza primero, se queda solo con el respaldo", async () => {
    fake({ principal: s => slowSse("Respuesta del principal", 2000, s), respaldo: s => slowSse("Respuesta del respaldo", 200, s) });
    const { r, deltas } = await send("car3");
    expect(r.model).toBe("respaldo");
    expect(deltas.join("")).toBe("Respuesta del respaldo ");
  });
  it("si el principal falla mientras corre la carrera, la respuesta es la del respaldo", async () => {
    fake({ principal: async s => { await wait(600, s); return new Response("error", { status: 503 }); }, respaldo: s => slowSse("Llegó el respaldo", 900, s) });
    const { r, deltas } = await send("car4");
    expect(r.model).toBe("respaldo");
    expect(deltas.join("")).toBe("Llegó el respaldo ");
  });
  it("un saludo no lanza carrera (ya cambia rápido por su cuenta)", async () => {
    const f = fake({ principal: s => slowSse("Hola", 700, s), respaldo: s => slowSse("Hola del respaldo", 50, s) });
    expect((await send("car5", "hola")).r.model).toBe("principal");
    expect(f.hits).toEqual(["principal"]);
  });
});

describe("respaldo de todos los proveedores", () => {
  it("si todas las rutas del plan fallan, responde otro proveedor gratis activo aunque no esté en ninguna ruta", async () => {
    await db.doc("aiProviders/mistral").set({ ...provider("https://mistral.test/v1"), models: ["mistral-small-latest", "mistral-embed"] });
    h.resetRouteMemory();
    const f = fake({ principal: () => new Response("{}", { status: 429 }), respaldo: () => new Response("{}", { status: 429 }), normal: () => new Response("{}", { status: 429 }), "mistral-small-latest": s => slowSse("Hola desde Mistral", 50, s) });
    const { r } = await send("todos1");
    expect(r.model).toBe("mistral-small-latest");
    expect(f.hits).not.toContain("mistral-embed"); // los que no son de chat nunca entran
    await db.doc("aiProviders/mistral").delete();
  });
  it("un pedido demasiado grande para un modelo (400 por contexto) no lo pausa: responde el siguiente", async () => {
    fake({ principal: () => new Response(JSON.stringify({ error: { message: "Please reduce the length of the messages or completion. max_tokens is too large" } }), { status: 400 }), respaldo: s => slowSse("Respuesta corta", 50, s) });
    expect((await send("grande1")).r.model).toBe("respaldo");
    const g = (await db.doc("aiProviders/gemini").get()).data()!;
    expect(g.modelCooldowns?.principal ?? 0).toBeLessThan(Date.now());
    expect(String(g.lastError?.message)).toContain("reduce the length");
  });
});

describe("rutas y fila", () => {
  it("los modelos «pro», «preview» o «customtools» se prueban al final, no primero", async () => {
    const f = fake({ normal: s => slowSse("Hola normal", 50, s), "gemini-3-pro-preview-customtools": () => new Response("{}", { status: 429 }) });
    expect((await send("ruta1", "¿Qué es HTML?", "Mon-5.5")).r.model).toBe("normal");
    expect(f.hits).toEqual(["normal"]);
  });
  it("si todos están llenos por unos segundos, la persona espera en la fila con aviso y luego sí recibe respuesta", async () => {
    let tries = 0;
    fake({
      principal: s => (++tries <= 1 ? new Response('{"error":{"code":429}}', { status: 429, headers: { "retry-after": "5" } }) : slowSse("Ya te toca", 50, s)),
      respaldo: () => new Response('{"error":{"code":429}}', { status: 429, headers: { "retry-after": "5" } })
    });
    const { r, statuses, ms } = await send("fila1");
    expect(r.model).toBe("principal");
    expect(statuses.some(s => s.includes("en la fila"))).toBe(true);
    expect(ms).toBeGreaterThan(4000);
  }, 30_000);
});
