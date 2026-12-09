// Chat: si el modelo elegido no puede responder, responde otro modelo Mon del plan; y los errores dicen la causa real.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.GROQ_API_KEY = "gsk_test"; process.env.CEREBRAS_API_KEY = "csk_test";
const h = await import("../server/handlers.js");
const db = getFirestore();
const user = (data: unknown, uid = "resp1") => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data } as never);
const sink = { sendChunk: () => true };
const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
const provider = (baseUrl: string) => ({ name: baseUrl, baseUrl, capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpd: 1000 }, models: [] });
let n = 0; const newChatId = () => `chatResp${Date.now()}${n++}`.slice(0, 30);
afterEach(() => vi.unstubAllGlobals());

beforeAll(async () => {
  await db.doc("aiProviders/groq").set(provider("https://groq.test/v1"));
  await db.doc("aiProviders/cerebras").set(provider("https://cerebras.test/v1"));
  await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "groq", modelId: "llama-a" }], "Mon-5.3-flash": [{ providerId: "cerebras", modelId: "llama-b" }] } });
});
function fake(groq: number | string, cerebras: number | string) {
  const hits: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const who = url.includes("groq.test") ? "groq" : url.includes("cerebras.test") ? "cerebras" : "";
    if (!who) return new Response("no", { status: 404 });
    hits.push(who);
    const v = who === "groq" ? groq : cerebras;
    return typeof v === "number" ? new Response("error", { status: v }) : sse(v);
  }));
  return hits;
}

describe("respaldo automático del chat", () => {
  it("si el modelo elegido está caído responde otro modelo del plan y lo marca", async () => {
    const hits = fake(503, "Hola desde el respaldo");
    const chatId = newChatId();
    const r = await h.chat(user({ action: "send", chatId, newChat: true, text: "hola", model: "Mon-5.5" }), sink) as { provider: string };
    expect(hits).toEqual(["groq", "cerebras"]);
    expect(r.provider).toBe("cerebras");
    const msgs = (await db.collection(`users/resp1/chats/${chatId}/messages`).orderBy("createdAt").get()).docs.map(d => d.data());
    expect(msgs.at(-1)).toMatchObject({ role: "assistant", content: "Hola desde el respaldo", monModel: "Mon-5.3-flash", fallbackFrom: "Mon-5.5" });
    const g = (await db.doc("aiProviders/groq").get()).data()!;
    expect(g.lastError).toMatchObject({ status: 503, modelId: "llama-a" });
  });
  it("si el elegido responde, no se usa el respaldo", async () => {
    const hits = fake("Hola normal", "no debería");
    const chatId = newChatId();
    await h.chat(user({ action: "send", chatId, newChat: true, text: "hola", model: "Mon-5.5" }), sink);
    expect(hits).toEqual(["groq"]);
    const last = (await db.collection(`users/resp1/chats/${chatId}/messages`).orderBy("createdAt").get()).docs.at(-1)!.data();
    expect(last.monModel).toBe("Mon-5.5"); expect(last.fallbackFrom).toBeUndefined();
  });
  it("claves malas o modelos inexistentes NO se informan como «ocupado»", async () => {
    fake(401, 404);
    await expect(h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "hola", model: "Mon-5.5" }), sink))
      .rejects.toMatchObject({ code: "failed-precondition", details: { kind: "providers_unconfigured" } });
  });
  it("si todos están saturados sí dice que es temporal", async () => {
    fake(429, 503);
    await expect(h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "hola", model: "Mon-5.5" }, "resp2"), sink))
      .rejects.toMatchObject({ code: "resource-exhausted", details: { kind: "providers" } });
    await db.doc("aiProviders/groq").update({ cooldownUntilMs: 0 });
  });
});
