// Un proveedor bloqueado por cobro (402) vuelve solo cuando se cambia la clave o pasa el tiempo; y muchas personas a la vez no chocan.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.MISTRAL_API_KEY = "mistral_vieja"; process.env.GROQ_API_KEY = "gsk_test"; process.env.MON_FIRST_TOKEN_MS = "300";
const h = await import("../server/handlers.js");
const db = getFirestore();
const user = (uid: string, data: unknown) => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data } as never);
const sink = { sendChunk: () => true };
const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
let n = 0; const newChatId = () => `chatBill${Date.now()}${n++}`.slice(0, 30);
const blocked = { name: "Mistral", baseUrl: "https://mistral.test/v1", capability: "texto", enabled: false, freeTierConfirmed: true, requiresBilling: false, status: "disabled_billing", limits: { rpd: 100000 }, models: [] };

function fake(reply: number | string) {
  const hits: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (!url.includes("mistral.test")) return new Response("no", { status: 404 });
    hits.push("mistral");
    return typeof reply === "number" ? new Response("payment required", { status: reply }) : sse(reply);
  }));
  return hits;
}
beforeAll(async () => {
  await db.doc("config/modelMap").set({ routes: { "Mon-5.5": [{ providerId: "mistral", modelId: "mistral-small-latest" }] } });
});
afterEach(() => vi.unstubAllGlobals());

describe("proveedor bloqueado por cobro (402)", () => {
  it("un bloqueo viejo se vuelve a probar y, si responde, el proveedor se activa solo", async () => {
    await db.doc("aiProviders/mistral").set(blocked);
    const hits = fake("Hola otra vez");
    const r = await h.chat(user("bill1", { action: "send", chatId: newChatId(), newChat: true, text: "hola", model: "Mon-5.5" }), sink) as { provider: string };
    expect(hits).toEqual(["mistral"]); expect(r.provider).toBe("mistral");
    const p = (await db.doc("aiProviders/mistral").get()).data()!;
    expect(p).toMatchObject({ status: "ok", enabled: true }); expect(p.billingKeyFp).toBeUndefined();
  });
  it("si vuelve a pedir pago, se bloquea y NO se reintenta en cada mensaje", async () => {
    await db.doc("aiProviders/mistral").set(blocked);
    const hits = fake(402);
    await expect(h.chat(user("bill2", { action: "send", chatId: newChatId(), newChat: true, text: "hola", model: "Mon-5.5" }), sink)).rejects.toMatchObject({ code: "failed-precondition" });
    const p = (await db.doc("aiProviders/mistral").get()).data()!;
    expect(p.status).toBe("disabled_billing"); expect(typeof p.billingKeyFp).toBe("string"); expect(p.billingKeyFp).not.toContain("mistral");
    await expect(h.chat(user("bill2", { action: "send", chatId: newChatId(), newChat: true, text: "otra", model: "Mon-5.5" }), sink)).rejects.toBeTruthy();
    expect(hits).toEqual(["mistral"]); // el segundo mensaje no volvió a llamar
  });
  it("con una clave nueva (otra cuenta) se prueba de inmediato y vuelve", async () => {
    process.env.MISTRAL_API_KEY = "mistral_nueva_otra_cuenta";
    const hits = fake("Funciona con la clave nueva");
    const r = await h.chat(user("bill3", { action: "send", chatId: newChatId(), newChat: true, text: "hola", model: "Mon-5.5" }), sink) as { provider: string };
    expect(hits).toEqual(["mistral"]); expect(r.provider).toBe("mistral");
    expect((await db.doc("aiProviders/mistral").get()).data()).toMatchObject({ status: "ok", enabled: true });
  });
});

describe("muchas personas a la vez", () => {
  it("20 mensajes simultáneos al mismo modelo responden todos (sin choques de contadores)", async () => {
    await db.doc("aiProviders/mistral").set({ ...blocked, status: "ok", enabled: true });
    fake("Hola a todos");
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) =>
      h.chat(user(`many${i}`, { action: "send", chatId: newChatId(), newChat: true, text: `hola ${i}`, model: "Mon-5.5" }), sink)));
    expect(results.filter(x => x.status === "rejected").map(x => String((x as PromiseRejectedResult).reason?.message))).toEqual([]);
  });
});
