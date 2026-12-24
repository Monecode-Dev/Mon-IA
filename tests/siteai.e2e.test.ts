// «IA en tu página web» con cupo propio (Codyslearn): 150 por persona, aviso de cuántos quedan y encargos largos.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { dayKey } from "../server/router.js";

process.env.GROQ_API_KEY = "gsk_test";
const h = await import("../server/handlers.js");
const db = getFirestore(); const day = dayKey(Date.now());
type Usage = { left: number; limit: number; used: number; resetAtMs: number; scope: string }; type Out = { text: string; cut?: boolean; usage?: Usage };
const KEY = "mon_codyslearnPruebaPrueba01", OTHER = "mon_otraPaginaPruebaPrueba01", V = (n: number) => `visita${String(n).padStart(16, "0")}`;
const req = (data: object, ip: string, origin: string) => ({ auth: null, data, ip, origin } as never);
const ask = (data: object = {}, ip = "1.1.1.1") => h.siteAI(req({ key: KEY, tool: "code", visitor: V(1), messages: [{ role: "user", content: "hola" }], ...data }, ip, "https://codyslearn.vercel.app")) as Promise<Out>;
const info = (visitor: string, ip = "1.1.1.1") => h.siteAiInfo(req({ key: KEY, visitor }, ip, "https://codyslearn.vercel.app")) as Promise<{ usage: Usage }>;
const planUsed = async () => Number((await db.doc(`userUsage/duena_d${day}`).get()).data()?.messages ?? 0);
let bodies: { max_tokens: number; messages: { role: string; content: string }[] }[] = [];
function fake(...answers: (string | number | { text: string; cut: true })[]) {
  bodies = []; let i = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
    if (!url.includes(".test/")) return new Response("no", { status: 404 });
    bodies.push(JSON.parse(String(init?.body))); const a = answers[Math.min(i++, answers.length - 1)];
    if (typeof a === "number") return new Response("error", { status: a });
    const t = typeof a === "string" ? a : a.text;
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: typeof a === "string" ? "stop" : "length" }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
  }));
}
beforeAll(async () => {
  await db.doc("aiProviders/groq").set({ name: "groq", baseUrl: "https://groq.test/v1", capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpd: 100000 }, models: [] });
  await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "groq", modelId: "llama-a" }] } });
  await db.doc("users/duena").set({ plan: "free", displayName: "Capi" });
  await db.doc("aiSites/cody").set({ owner: "duena", domain: "codyslearn.vercel.app", name: "Codyslearn", tools: ["code", "chat"], dailyCap: 45, status: "approved", key: KEY });
  await db.doc("aiSites/otra").set({ owner: "duena", domain: "otra.com", name: "Otra", tools: ["code", "chat"], dailyCap: 45, status: "approved", key: OTHER });
});
beforeEach(async () => { h.resetRouteMemory(); const l = await db.collection("siteAiUsage").listDocuments(); await Promise.all(l.map(d => d.delete())); await db.doc("aiProviders/groq").set({ modelCooldowns: {}, modelFails: {}, status: "ok", enabled: true }, { merge: true }); });
afterEach(() => vi.unstubAllGlobals());

describe("Codyslearn", () => {
  it("cuenta por persona, avisa cuántos quedan y no gasta el plan de quien creó la clave", async () => {
    fake("¡Hola!"); const before = await planUsed();
    expect((await info(V(1))).usage).toMatchObject({ left: 150, limit: 150, used: 0 });
    const r = await ask(); expect(r).toMatchObject({ text: "¡Hola!", usage: { left: 149, limit: 150, used: 1, scope: "person" } }); expect(r.usage!.resetAtMs).toBeGreaterThan(Date.now());
    await ask(); expect((await info(V(1))).usage.left).toBe(148);
    expect((await info(V(2))).usage.left).toBe(150); // otra persona en la misma casa
    expect(await planUsed()).toBe(before);
  });
  it("llega a 150 aunque el tope guardado antes fuera 45, y ahí lo explica", async () => {
    fake("ok"); await db.doc(`siteAiUsage/cody_d${day}`).set({ calls: 149 });
    for (let i = 0; i < 3; i++) await ask({ visitor: V(3) });
    const id = (await db.collection("siteAiUsage").where("siteId", "==", "cody").get()).docs.map(d => d.id).find(x => x.includes("_v"))!;
    await db.doc(`siteAiUsage/${id}`).set({ calls: 150 }, { merge: true });
    await expect(ask({ visitor: V(3) })).rejects.toMatchObject({ code: "resource-exhausted", details: { kind: "site_limit", scope: "person", usage: { left: 0, used: 150 } } });
    await expect(ask({ visitor: V(4) })).resolves.toMatchObject({ text: "ok" });
  });
  it("el tope de todos y el de la red también cortan, y dice que es compartido", async () => {
    fake("ok"); await db.doc(`siteAiUsage/cody_d${day}`).set({ calls: 500 });
    await expect(ask({ visitor: V(5) })).rejects.toMatchObject({ details: { scope: "shared", usage: { left: 0 } } });
  });
  it("si la IA falla, devuelve el mensaje", async () => {
    fake(401); await expect(ask()).rejects.toMatchObject({ code: "unavailable", details: { kind: "site_busy", usage: { left: 150 } } }); expect((await info(V(1))).usage.left).toBe(150);
  });
  it("un encargo largo cuenta como un mensaje aunque lleve varias respuestas, hasta 6", async () => {
    fake({ text: "parte", cut: true }, "fin"); const job = "encargo12345";
    expect(await ask({ job })).toMatchObject({ text: "parte", cut: true, usage: { left: 149 } }); expect(bodies[0].max_tokens).toBe(6000);
    expect(await ask({ job })).toMatchObject({ text: "fin", usage: { left: 149 } });
    for (let i = 0; i < 4; i++) await ask({ job });
    await expect(ask({ job })).rejects.toMatchObject({ details: { kind: "job_limit" } }); expect((await info(V(1))).usage.left).toBe(149);
  });
  it("si la respuesta larga no cabe en ningún modelo, pide una más corta y no recorta el proyecto", async () => {
    fake(413, "listo"); const messages = Array.from({ length: 9 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `${i}:` + "x".repeat(3000) }));
    expect(await ask({ job: "encargo99999", messages })).toMatchObject({ text: "listo", usage: { left: 149 } });
    expect(bodies.map(b => b.max_tokens)).toEqual([6000, 2600]); expect(bodies[1].messages).toHaveLength(10); expect(bodies[1].messages[1].content).toHaveLength(3002);
  });
  it("cuando el dueño guarda su tope, manda el suyo", async () => {
    const auth = { uid: "duena", token: { firebase: { sign_in_provider: "google.com" } } };
    await h.siteAiUpdate({ auth, data: { id: "cody", action: "settings", tools: ["code", "chat"], dailyCap: 200 }, ip: "1.1.1.1" } as never);
    const r = await h.mySiteAi({ auth, data: {}, ip: "1.1.1.1" } as never) as { sites: { domain: string; dailyCap: number; perVisitor: number }[] };
    expect(r.sites.find(s => s.domain === "codyslearn.vercel.app")).toMatchObject({ dailyCap: 200, perVisitor: 150 }); expect(r.sites.find(s => s.domain === "otra.com")).toMatchObject({ dailyCap: 45, perVisitor: 20 });
  });
});
describe("las demás páginas siguen igual", () => {
  it("20 por conexión, el plan del dueño y sin contador", async () => {
    fake("ok"); const before = await planUsed(); const other = () => h.siteAI(req({ key: OTHER, tool: "code", visitor: V(9), job: "encargo12345", messages: [{ role: "user", content: "hola" }] }, "2.2.2.2", "https://otra.com")) as Promise<Out>;
    for (let i = 0; i < 20; i++) expect((await other()).usage).toBeUndefined();
    await expect(other()).rejects.toMatchObject({ details: { kind: "site_limit" } }); expect(await planUsed()).toBe(before + 20);
  });
});
