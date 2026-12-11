// IA dentro de las apps de Mon Code (window.MonIA): usa solo modelos del plan y gasta los mensajes del plan de quien paga.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { dayKey } from "../server/router.js";

process.env.GROQ_API_KEY = "gsk_test"; process.env.CEREBRAS_API_KEY = "csk_test";
const h = await import("../server/handlers.js");
const db = getFirestore();
const as = (uid: string | null, data: unknown, ip = "1.2.3.4") => ({ auth: uid ? { uid, token: { firebase: { sign_in_provider: "google.com" } } } : null, data, ip } as never);
const sink = { sendChunk: () => true };
const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
const provider = (baseUrl: string) => ({ name: baseUrl, baseUrl, capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpd: 100000 }, models: [] });
const used = async (uid: string) => Number((await db.doc(`userUsage/${uid}_d${dayKey(Date.now())}`).get()).data()?.messages ?? 0);
const later = Timestamp.fromMillis(Date.now() + 30 * 86400_000);
let bodies: string[] = [];
afterEach(() => vi.unstubAllGlobals());
function fake(answer: string | number = "¡Hola, viajero!") {
  bodies = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: { body?: string }) => {
    if (!url.includes(".test/")) return new Response("no", { status: 404 });
    bodies.push(String(init?.body ?? ""));
    return typeof answer === "number" ? new Response("error", { status: answer }) : sse(answer);
  }));
}

beforeAll(async () => {
  await db.doc("aiProviders/groq").set(provider("https://groq.test/v1"));
  await db.doc("aiProviders/cerebras").set(provider("https://cerebras.test/v1"));
  await db.doc("config/modelMap").set({ routes: {
    "Mon-5.5": [{ providerId: "groq", modelId: "llama-a" }], "Mon-5.3-flash": [{ providerId: "cerebras", modelId: "llama-b" }],
    "Mon-6.8-Code": [{ providerId: "groq", modelId: "llama-code" }], "Mon-7.7": [{ providerId: "groq", modelId: "llama-77" }] } });
  await db.doc("users/creadorFree").set({ plan: "free", displayName: "Capi" });
  await db.doc("users/creadorCoding").set({ plan: "coding", planExpiresAt: later, displayName: "Capi" });
});

describe("vista previa de Mon Code: paga quien la usa", () => {
  it("responde con un modelo del plan y gasta 1 mensaje", async () => {
    fake(); const before = await used("creadorCoding");
    const r = await h.appAI(as("creadorCoding", { model: "Mon-6.8-Code", appName: "Dragones", system: "Eres un dragón", messages: [{ role: "user", content: "hola" }] }), sink) as { text: string; model: string; usage: unknown };
    expect(r.text).toBe("¡Hola, viajero!"); expect(r.model).toBe("Mon-6.8-Code"); expect(r.usage).toBeTruthy();
    expect(await used("creadorCoding")).toBe(before + 1);
    const sent = JSON.parse(bodies[0]);
    expect(sent.model).toBe("llama-code"); expect(sent.messages[0].content).toMatch(/Dragones[\s\S]*Instrucciones del creador[\s\S]*Eres un dragón/);
  });
  it("no deja usar modelos fuera del plan", async () => {
    fake();
    await expect(h.appAI(as("creadorFree", { model: "Mon-6.8-Code", messages: [{ role: "user", content: "hola" }] }), sink)).rejects.toMatchObject({ code: "permission-denied" });
    await expect(h.appAI(as("creadorCoding", { model: "Mon-2.4-Picture", messages: [{ role: "user", content: "hola" }] }), sink)).rejects.toMatchObject({ code: "permission-denied" });
    expect(bodies).toHaveLength(0);
  });
  it("sin sesión no funciona", async () => {
    await expect(h.appAI(as(null, { model: "Mon-5.5", messages: [{ role: "user", content: "hola" }] }), sink)).rejects.toMatchObject({ code: "unauthenticated" });
  });
  it("si la IA falla, devuelve el mensaje gastado", async () => {
    fake(401); const before = await used("creadorFree");
    await expect(h.appAI(as("creadorFree", { model: "Mon-5.5", messages: [{ role: "user", content: "hola" }] }), sink)).rejects.toBeTruthy();
    expect(await used("creadorFree")).toBe(before);
  });
});

describe("modelo de la IA de cada proyecto", () => {
  it("se guarda solo si está en el plan", async () => {
    const pid = "proyectoAbc123";
    await expect(h.codeAiModel(as("creadorFree", { projectId: pid, action: "set", model: "Mon-7.7" }))).rejects.toMatchObject({ code: "permission-denied" });
    await h.codeAiModel(as("creadorFree", { projectId: pid, action: "set", model: "Mon-5.5" }));
    expect(await h.codeAiModel(as("creadorFree", { projectId: pid }))).toEqual({ model: "Mon-5.5" });
    await h.codeAiModel(as("creadorFree", { projectId: pid, action: "set", model: "" }));
    expect(await h.codeAiModel(as("creadorFree", { projectId: pid }))).toEqual({ model: "" });
  });
});

describe("app publicada: paga su creador, con topes", () => {
  const html = "<!doctype html><html><head><title>Dragones</title></head><body><script>MonIA.ask('hola')</script></body></html>";
  it("publicar con IA guarda el modelo y el tope; sin IA lo quita", async () => {
    await expect(h.publishApp(as("creadorFree", { html, name: "Dragones", source: "srcFree1", aiModel: "Mon-7.7" }))).rejects.toMatchObject({ code: "permission-denied" });
    const { id } = await h.publishApp(as("creadorFree", { html, name: "Dragones", source: "srcFree1", aiModel: "Mon-5.5", aiDailyCap: 2 })) as { id: string };
    expect((await db.doc(`publishedApps/${id}`).get()).data()).toMatchObject({ aiModel: "Mon-5.5", aiDailyCap: 2 });
    await h.publishApp(as("creadorFree", { html, name: "Dragones", source: "srcFree1" }));
    const d = (await db.doc(`publishedApps/${id}`).get()).data()!;
    expect(d.aiModel).toBeUndefined(); expect(d.aiDailyCap).toBeUndefined();
    await expect(h.appAI(as(null, { appId: id, messages: [{ role: "user", content: "hola" }] }), sink)).rejects.toMatchObject({ code: "failed-precondition" });
  });
  it("cualquiera puede jugar sin cuenta; se cobra al creador y para en su tope diario", async () => {
    fake("Grrr");
    const { id } = await h.publishApp(as("creadorCoding", { html, name: "Dragones", source: "srcCoding1", aiModel: "Mon-6.8-Code", aiDailyCap: 2 })) as { id: string };
    const before = await used("creadorCoding");
    const ask = (ip: string) => h.appAI(as(null, { appId: id, messages: [{ role: "user", content: "hola" }], maxTokens: 999999 }, ip), sink) as Promise<{ text: string; usage?: unknown }>;
    const r = await ask("9.9.9.1");
    expect(r.text).toBe("Grrr"); expect(r.usage).toBeUndefined();
    expect(JSON.parse(bodies[0]).max_tokens ?? JSON.parse(bodies[0]).max_completion_tokens).toBeLessThan(999999);
    await ask("9.9.9.2");
    await expect(ask("9.9.9.3")).rejects.toMatchObject({ code: "resource-exhausted", details: { kind: "app_ai_limit" } });
    expect(await used("creadorCoding")).toBe(before + 2);
  });
  it("cada visitante tiene su propio límite por día", async () => {
    fake("ok");
    const { id } = await h.publishApp(as("creadorCoding", { html, name: "Charla", source: "srcCoding2", aiModel: "Mon-5.5", aiDailyCap: 500 })) as { id: string };
    for (let i = 0; i < 30; i++) await h.appAI(as(null, { appId: id, messages: [{ role: "user", content: "hola" }] }, "7.7.7.7"), sink);
    await expect(h.appAI(as(null, { appId: id, messages: [{ role: "user", content: "hola" }] }, "7.7.7.7"), sink)).rejects.toMatchObject({ details: { kind: "app_ai_limit" } });
    await expect(h.appAI(as(null, { appId: id, messages: [{ role: "user", content: "hola" }] }, "7.7.7.8"), sink)).resolves.toMatchObject({ text: "ok" });
  });
  it("si el creador baja de plan, la app deja de usar el modelo que ya no tiene", async () => {
    fake();
    const { id } = await h.publishApp(as("creadorCoding", { html, name: "Bajada", source: "srcCoding3", aiModel: "Mon-6.8-Code" })) as { id: string };
    await db.doc("users/creadorCoding").update({ planExpiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    try {
      await expect(h.appAI(as(null, { appId: id, messages: [{ role: "user", content: "hola" }] }, "5.5.5.5"), sink)).rejects.toMatchObject({ code: "permission-denied", details: { kind: "app_ai_model" } });
    } finally { await db.doc("users/creadorCoding").update({ planExpiresAt: later }); }
  });
});
