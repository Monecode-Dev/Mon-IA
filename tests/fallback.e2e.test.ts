// Chat: si el modelo elegido no puede responder, responde otro modelo Mon del plan; y los errores dicen la causa real.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";

process.env.GROQ_API_KEY = "gsk_test"; process.env.GEMINI_API_KEY = "gem_test"; process.env.MON_FIRST_TOKEN_MS = "300"; process.env.CEREBRAS_API_KEY = "csk_test";
const h = await import("../server/handlers.js");
const db = getFirestore();
const user = (data: unknown, uid = "resp1") => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" } } }, data } as never);
const sink = { sendChunk: () => true };
const sse = (text: string) => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } });
const provider = (baseUrl: string) => ({ name: baseUrl, baseUrl, capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits: { rpd: 1000 }, models: [] });
let n = 0; const newChatId = () => `chatResp${Date.now()}${n++}`.slice(0, 30);
afterEach(async () => {
  vi.unstubAllGlobals();
  // Cada prueba empieza sin pausas de modelos que dejó la anterior.
  await Promise.all(["groq", "cerebras", "gemini"].map(id => db.doc(`aiProviders/${id}`).update({ modelCooldowns: {}, modelFails: {} })));
  h.resetRouteMemory(); // y sin lo que este servidor recordaba en memoria
});

beforeAll(async () => {
  await db.doc("aiProviders/groq").set(provider("https://groq.test/v1"));
  await db.doc("aiProviders/cerebras").set(provider("https://cerebras.test/v1"));
  await db.doc("aiProviders/gemini").set(provider("https://gemini.test/v1beta/openai"));
  // Mon-6.3-smart: principal y respaldo del MISMO proveedor (como Gemini-3.5-flash-lite con su respaldo en el panel).
  await db.doc("config/modelMap").set({ routes: {
    "Mon-5.5": [{ providerId: "groq", modelId: "llama-a" }], "Mon-5.3-flash": [{ providerId: "cerebras", modelId: "llama-b" }],
    "Mon-6.3-smart": [{ providerId: "gemini", modelId: "gemini-3.5-flash-lite" }, { providerId: "gemini", modelId: "gemini-2.5-flash" }]
  } });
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

// Respaldo dentro del mismo modelo Mon (filas «Principal» y «Respaldo 1» del panel), aunque ambos sean de Gemini.
describe("respaldo configurado del modelo (mismo proveedor)", () => {
  const MAIN = "gemini-3.5-flash-lite"; const BACKUP = "gemini-2.5-flash";
  function gem(main: () => Response | Promise<Response>) {
    const hits: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (!url.includes("gemini.test")) { hits.push("otro"); return sse("otro modelo"); }
      const model = JSON.parse(String(init.body)).model as string; hits.push(model);
      if (model === MAIN) {
        const r = main();
        return r instanceof Promise ? r : r;
      }
      return sse("Hola desde el respaldo de Gemini");
    }));
    return hits;
  }
  const send = (uid: string) => h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "hola", model: "Mon-6.3-smart" }, uid), sink) as Promise<{ provider: string; model: string }>;

  it("429 en el principal: responde el respaldo de Gemini y el principal queda en pausa solo él", async () => {
    const hits = gem(() => new Response('{"error":{"code":429}}', { status: 429, headers: { "retry-after": "40" } }));
    const r = await send("gem1");
    expect(hits).toEqual([MAIN, BACKUP]);
    expect(r.model).toBe(BACKUP);
    const g = (await db.doc("aiProviders/gemini").get()).data()!;
    expect(g.cooldownUntilMs ?? 0).toBeLessThan(Date.now()); // el proveedor entero NO se pausa
    expect(g.modelCooldowns["gemini-3_5-flash-lite"]).toBeGreaterThan(Date.now() + 30_000);
    // La siguiente persona va directo al respaldo, sin esperar al saturado.
    const hits2 = gem(() => sse("no debería"));
    const r2 = await send("gem2");
    expect(hits2).toEqual([BACKUP]); expect(r2.model).toBe(BACKUP);
  });
  it("si el mismo modelo vuelve a fallar sin responder bien, su pausa crece; al responder bien se borra la racha", async () => {
    const r429 = () => new Response('{"error":{"code":429}}', { status: 429, headers: { "retry-after": "40" } });
    gem(r429); await send("gemx1");
    const first = (await db.doc("aiProviders/gemini").get()).data()!.modelCooldowns["gemini-3_5-flash-lite"] - Date.now();
    // Otra persona en otro servidor (sin la memoria local) después de que venció la pausa: vuelve a fallar.
    await db.doc("aiProviders/gemini").update({ modelCooldowns: {} }); h.resetRouteMemory();
    gem(r429); await send("gemx2");
    const g = (await db.doc("aiProviders/gemini").get()).data()!;
    expect(g.modelFails["gemini-3_5-flash-lite"].n).toBe(2);
    expect(g.modelCooldowns["gemini-3_5-flash-lite"] - Date.now()).toBeGreaterThan(first + 20_000);
    // Responde bien: la racha se borra.
    await db.doc("aiProviders/gemini").update({ modelCooldowns: {} }); h.resetRouteMemory();
    const hits = gem(() => sse("Hola del principal"));
    expect((await send("gemx3")).model).toBe(MAIN); expect(hits).toEqual([MAIN]);
    expect((await db.doc("aiProviders/gemini").get()).data()!.modelFails?.["gemini-3_5-flash-lite"]).toBeUndefined();
  });
  it("mucha gente a la vez con el principal saturado: todos reciben respuesta y la segunda ola ya no lo toca", async () => {
    const hits = gem(() => new Response('{"error":{"code":429}}', { status: 429, headers: { "retry-after": "60" } }));
    const wave = (tag: string) => Promise.allSettled(Array.from({ length: 30 }, (_, i) => send(`${tag}${i}`)));
    const first = await wave("ola1_");
    expect(first.filter(r => r.status === "fulfilled").length).toBe(30);
    const mainFirst = hits.filter(x => x === MAIN).length;
    const second = await wave("ola2_");
    expect(second.filter(r => r.status === "fulfilled").length).toBe(30);
    // En la segunda ola nadie espera al modelo saturado: todos van directo al respaldo.
    expect(hits.filter(x => x === MAIN).length).toBe(mainFirst);
  });
  it("si todo está en pausa, igual pregunta a los primeros modelos antes de decir que están al límite", async () => {
    const until = Date.now() + 10 * 60_000;
    await db.doc("aiProviders/gemini").update({ modelCooldowns: { "gemini-3_5-flash-lite": until, "gemini-2_5-flash": until } });
    await db.doc("aiProviders/groq").update({ modelCooldowns: { "llama-a": until } });
    await db.doc("aiProviders/cerebras").update({ modelCooldowns: { "llama-b": until } });
    h.resetRouteMemory();
    const hits = gem(() => sse("Hola aunque estaba en pausa"));
    expect((await send("gemlast")).model).toBe(MAIN);
    expect(hits).toEqual([MAIN]);
  });
  it("si las que se prueban fallan y las demás están en pausa, igual prueba las pausadas antes de decir que están al límite", async () => {
    // El respaldo quedó en pausa por un fallo de hace un rato; ahora el principal falla con 503.
    const until = Date.now() + 10 * 60_000;
    await db.doc("aiProviders/gemini").update({ modelCooldowns: { "gemini-2_5-flash": until } });
    await db.doc("aiProviders/groq").update({ modelCooldowns: { "llama-a": until } });
    await db.doc("aiProviders/cerebras").update({ modelCooldowns: { "llama-b": until } });
    h.resetRouteMemory();
    const hits = gem(() => new Response("overloaded", { status: 503 }));
    expect((await send("gem10")).model).toBe(BACKUP);
    expect(hits).toEqual([MAIN, BACKUP]);
  });
  it("503 «overloaded» pasa al respaldo", async () => {
    const hits = gem(() => new Response('{"error":{"code":503,"message":"The model is overloaded."}}', { status: 503 }));
    expect((await send("gem3")).model).toBe(BACKUP);
    expect(hits).toEqual([MAIN, BACKUP]);
  });
  it("saturación avisada dentro del stream (HTTP 200) pasa al respaldo", async () => {
    const hits = gem(() => new Response('data: {"error":{"code":503,"message":"The model is overloaded. Please try again later."}}\n\n', { status: 200, headers: { "content-type": "text/event-stream" } }));
    expect((await send("gem4")).model).toBe(BACKUP);
    expect(hits).toEqual([MAIN, BACKUP]);
  });
  it("400 con texto de saturación pasa al respaldo; 400 normal no pausa", async () => {
    const hits = gem(() => new Response('{"error":{"code":400,"message":"Resource exhausted, try again later"}}', { status: 400 }));
    expect((await send("gem5")).model).toBe(BACKUP);
    expect(hits).toEqual([MAIN, BACKUP]);
  });
  it("si el principal no empieza a responder a tiempo, responde el respaldo", async () => {
    const hits = gem(() => new Promise<Response>(() => undefined)); // nunca contesta
    const t = Date.now();
    expect((await send("gem6")).model).toBe(BACKUP);
    expect(hits).toEqual([MAIN, BACKUP]);
    expect(Date.now() - t).toBeLessThan(5000);
  });
  it("un saludo con el principal lento: responde el respaldo y el principal NO queda en pausa (solo era lento para un saludo)", async () => {
    const hits = gem(() => new Promise<Response>(() => undefined)); // nunca contesta
    expect((await send("gem6q")).model).toBe(BACKUP);
    expect(hits).toEqual([MAIN, BACKUP]);
    const g = (await db.doc("aiProviders/gemini").get()).data()!;
    expect(g.modelCooldowns?.["gemini-3_5-flash-lite"] ?? 0).toBeLessThan(Date.now());
    // El siguiente saludo ya no espera al lento: va directo al respaldo.
    const hitsQ = gem(() => new Promise<Response>(() => undefined));
    expect((await send("gem6t")).model).toBe(BACKUP);
    expect(hitsQ).toEqual([BACKUP]);
    // Una pregunta normal vuelve a probar primero al principal.
    const hits2 = gem(() => sse("Respuesta del principal"));
    const r2 = await h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "explícame la fotosíntesis", model: "Mon-6.3-smart" }, "gem6r"), sink) as { model: string };
    expect(hits2).toEqual([MAIN]); expect(r2.model).toBe(MAIN);
  });
  it("un saludo va primero al último modelo que respondió bien; una pregunta normal sigue el orden del panel", async () => {
    gem(() => new Response("bad key", { status: 401 })); // el principal falla sin quedar en pausa
    await h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "explícame la lluvia", model: "Mon-6.3-smart" }, "gem8a"), sink);
    const greet = gem(() => sse("principal"));
    expect((await send("gem8b")).model).toBe(BACKUP);
    expect(greet).toEqual([BACKUP]);
    const normal = gem(() => sse("principal"));
    await h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "explícame la nieve", model: "Mon-6.3-smart" }, "gem8c"), sink);
    expect(normal).toEqual([MAIN]);
  });
  it("una pregunta normal con el principal lento sí lo pausa", async () => {
    const hits = gem(() => new Promise<Response>(() => undefined));
    const r = await h.chat(user({ action: "send", chatId: newChatId(), newChat: true, text: "explícame los volcanes", model: "Mon-6.3-smart" }, "gem6s"), sink) as { model: string };
    expect(r.model).toBe(BACKUP); expect(hits).toEqual([MAIN, BACKUP]);
    expect((await db.doc("aiProviders/gemini").get()).data()!.modelCooldowns["gemini-3_5-flash-lite"]).toBeGreaterThan(Date.now());
  });
  it("una clave mala (401) no se toma como saturación ni pausa el modelo", async () => {
    gem(() => new Response("bad key", { status: 401 }));
    expect((await send("gem7")).model).toBe(BACKUP);
    const g = (await db.doc("aiProviders/gemini").get()).data()!;
    expect(g.modelCooldowns?.["gemini-3_5-flash-lite"] ?? 0).toBeLessThan(Date.now());
  });
  it("si el principal y su respaldo fallan, sigue con otro modelo del plan y nunca da vueltas", async () => {
    const hits: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      hits.push(JSON.parse(String(init.body)).model); return new Response("x", { status: 503 });
    }));
    await expect(send("gem8")).rejects.toMatchObject({ code: "resource-exhausted" });
    expect(hits).toEqual([MAIN, BACKUP, "llama-a", "llama-b"]); // primero su respaldo, luego los otros modelos del plan; cada uno una sola vez
  });
});
