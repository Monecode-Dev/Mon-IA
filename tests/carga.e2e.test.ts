// Prueba de carga: 30 personas escriben a Mon IA al mismo tiempo (y luego otra vez), con proveedores simulados
// que se portan como los gratis de verdad según los registros de producción del 20 dic 2026:
// el modelo principal de Mon-5.5 a veces no arranca (408 a los 20 s) y tiene pocos pedidos por minuto,
// varias rutas del panel fallan siempre (429 sin cupo gratis, 400 que no son de chat, 404 retirados)
// y los modelos buenos tienen límite por minuto. Corre con los tiempos reales (20 s de espera, etc.).
// Se reparten las personas entre DOS servidores (dos copias del código con su propia memoria), como en Vercel.
// Uso: npm run test:carga   (escribe el resumen en tests/.carga-resultado.json)
import { beforeAll, describe, expect, it, vi } from "vitest";
import { writeFileSync } from "node:fs";
import { getFirestore } from "firebase-admin/firestore";

process.env.GROQ_API_KEY = "gsk_test"; process.env.GEMINI_API_KEY = "gem_test"; process.env.OPENROUTER_API_KEY = "or_test"; process.env.ZAI_API_KEY = "zai_test"; process.env.MISTRAL_API_KEY = "mis_test";
const USERS = Number(process.env.CARGA_USUARIOS ?? 30);
const LABEL = process.env.CARGA_ETIQUETA ?? "prueba";
/** «gemini_agotado»: como el 20 dic por la tarde, todos los modelos de Gemini contestan 429 (cupo del día agotado). */
const ESCENARIO = process.env.CARGA_ESCENARIO ?? "normal";
/** Mensajes por persona (en la MISMA conversación desde el segundo) y la pausa para leer y escribir entre uno y otro. */
const MENSAJES = Math.max(2, Number(process.env.CARGA_MENSAJES ?? 2));
const PAUSA: [number, number] = [Number(process.env.CARGA_PAUSA_MIN ?? 3000), Number(process.env.CARGA_PAUSA_MAX ?? 25000)];

// ───────── Proveedores simulados ─────────
type Sim = { rpm?: number; tpm?: number; fail?: number; hangRate?: number; ttft: [number, number] };
const SIM: Record<string, Sim> = {
  "gemini-3.5-flash-lite": { rpm: 15, hangRate: 0.15, ttft: [600, 1500] },
  "gemini-3-pro-preview-customtools": { fail: 429, ttft: [200, 400] },
  "allam-2-7b": { fail: 400, ttft: [100, 200] },
  "antigravity-preview": { fail: 400, ttft: [100, 200] },
  "nvidia/nemotron-nano-9b-v2:free": { fail: 400, ttft: [200, 400] },
  "llama-3.1-8b-instant": { rpm: 30, tpm: 8000, ttft: [300, 600] },
  "gemini-helium": { rpm: 5, ttft: [900, 2000] },
  "openai/gpt-oss-120b": { rpm: 30, tpm: 8000, ttft: [500, 1200] },
  "glm-4.7-flash": { rpm: 20, hangRate: 0.1, ttft: [1000, 3000] },
  "gemini-4-carbon": { fail: 429, ttft: [200, 400] },
  "muse-ember:free": { fail: 404, ttft: [100, 300] },
  // Configurados en el panel pero sin estar en ninguna ruta de modelo Mon (los usa el «respaldo de todos»).
  "llama-3.3-70b-versatile": { rpm: 30, tpm: 8000, ttft: [400, 900] },
  "mistral-small-latest": { rpm: 60, ttft: [500, 1200] },
  "mistral-medium-latest": { rpm: 60, ttft: [700, 1500] }
};
if (ESCENARIO.includes("gemini_agotado")) for (const m of Object.keys(SIM)) if (/gemini/.test(m)) SIM[m] = { fail: 429, ttft: [200, 400] };
// «sin_mistral»: la clave de Mistral no sirve (cobro o clave mala); se puede juntar con gemini_agotado.
if (ESCENARIO.includes("sin_mistral")) for (const m of Object.keys(SIM)) if (/mistral/.test(m)) SIM[m] = { fail: 401, ttft: [100, 200] };
// «sin_zai»: como hoy en producción, sin clave de Z.ai.
if (ESCENARIO.includes("sin_zai")) for (const m of Object.keys(SIM)) if (/glm/.test(m)) SIM[m] = { fail: 401, ttft: [100, 200] };
const calls: Record<string, { ok: number; fail: number; hang: number }> = {};
const windowHits: Record<string, number[]> = {};
const tokenHits: Record<string, { t: number; n: number }[]> = {};
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("abort", "AbortError")); });
});
function stream(text: string, ttft: number, signal?: AbortSignal, promptTokens = 900): Response {
  const enc = new TextEncoder();
  const words = text.split(/(?<= )/);
  const body = new ReadableStream<Uint8Array>({
    async start(c) {
      try {
        await sleep(ttft, signal);
        for (const w of words) { c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`)); await sleep(120, signal); }
        c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: {} }], usage: { prompt_tokens: promptTokens, completion_tokens: 60 } })}\n\ndata: [DONE]\n\n`));
        c.close();
      } catch { try { c.error(new Error("cancelado")); } catch { /* ya cerrado */ } }
    }
  });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}
async function fakeFetch(url: string, init?: RequestInit): Promise<Response> {
  if (!/\.test\//.test(url)) return new Response("no", { status: 404 });
  const model = JSON.parse(String(init?.body ?? "{}")).model as string;
  const s = SIM[model];
  const c = (calls[model] ??= { ok: 0, fail: 0, hang: 0 });
  if (!s) { c.fail++; return new Response("modelo desconocido", { status: 404 }); }
  await sleep(rand(50, 150), init?.signal ?? undefined); // red
  // «cupo_dia»: el 429 de Gemini dice, como el real, que se acabó el cupo DEL DÍA (sin cabecera retry-after).
  if (s.fail === 429 && ESCENARIO.includes("cupo_dia")) { c.fail++; return new Response(JSON.stringify([{ error: { code: 429, message: "You exceeded your current quota", details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "20" }] }, { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "30s" }] } }]), { status: 429 }); }
  if (s.fail) { c.fail++; return new Response(JSON.stringify({ error: { code: s.fail, message: s.fail === 429 ? "Quota exceeded (limit: 0)" : "bad request" } }), { status: s.fail, headers: s.fail === 429 ? { "retry-after": "30" } : {} }); }
  const now = Date.now();
  const w = (windowHits[model] = (windowHits[model] ?? []).filter(t => now - t < 60_000));
  if (s.rpm && w.length >= s.rpm) { c.fail++; return new Response(JSON.stringify({ error: { code: 429, message: "Rate limit reached" } }), { status: 429, headers: { "retry-after": String(Math.ceil((60_000 - (now - w[0])) / 1000)) } }); }
  // Tokens reales del pedido (≈ 4 caracteres por token): el aviso de sistema de Mon IA y la conversación pesan.
  const tokens = Math.ceil(JSON.stringify(JSON.parse(String(init?.body ?? "{}")).messages ?? []).length / 4);
  if (s.tpm) {
    if (tokens > s.tpm) { c.fail++; return new Response(JSON.stringify({ error: { message: `Request too large for model on tokens per minute (TPM): Limit ${s.tpm}, Requested ${tokens}` } }), { status: 413 }); }
    const tw = (tokenHits[model] = (tokenHits[model] ?? []).filter(x => now - x.t < 60_000));
    if (tw.reduce((a, x) => a + x.n, 0) + tokens > s.tpm) { c.fail++; return new Response(JSON.stringify({ error: { code: 429, message: "Rate limit reached on tokens per minute (TPM)" } }), { status: 429, headers: { "retry-after": "20" } }); }
    tw.push({ t: now, n: tokens });
  }
  w.push(now);
  if (s.hangRate && Math.random() < s.hangRate) { c.hang++; return new Promise<Response>((_, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("abort", "AbortError")))); }
  c.ok++;
  return stream(`Respuesta de ${model}: aquí va una explicación corta y clara para la persona.`, rand(...s.ttft), init?.signal ?? undefined, tokens);
}

const provider = (baseUrl: string, limits: Record<string, number>, extra: Record<string, unknown> = {}) => ({ name: baseUrl, baseUrl, capability: "texto", enabled: true, freeTierConfirmed: true, requiresBilling: false, status: "ok", limits, models: [], ...extra });
const QUESTIONS = ["¿Cuánto es 7 por 8?", "Explícame qué es la fotosíntesis", "Dame 3 ideas para un juego de plataformas", "¿Qué es una variable en programación?", "Resume la historia de Guatemala en 3 líneas", "¿Cómo hago una lista en Python?", "hola", "Tengo Q500 y gasto Q35 al día, ¿me alcanza el mes?", "gracias", "¿Qué significa HTML?"];

const RUN = Date.now() % 100000;
type Result = { user: number; wave: number; ok: boolean; kind?: string; firstMs: number | null; totalMs: number; provider?: string; model?: string; skipped?: string[] };

describe("carga: muchas personas a la vez", () => {
  const servers: { chat: (req: unknown, res: unknown) => Promise<unknown>; resetRouteMemory: () => void }[] = [];
  beforeAll(async () => {
    vi.stubGlobal("fetch", vi.fn(fakeFetch));
    for (let i = 0; i < 2; i++) { vi.resetModules(); servers.push(await import("../server/handlers.js") as never); }
    const db = getFirestore();
    await db.doc("aiProviders/gemini").set(provider("https://gemini.test/v1beta/openai", { rpm: 10, rpd: 250 }, { modelLimits: { "gemini-helium": { rpm: 5, rpd: 100 } }, models: ["gemini-3.5-flash-lite", "gemini-helium", "gemini-4-carbon"] }));
    await db.doc("aiProviders/groq").set(provider("https://groq.test/openai/v1", { rpm: 10, rpd: 100, tpd: 200_000 }, { models: ["llama-3.1-8b-instant", "openai/gpt-oss-120b", "llama-3.3-70b-versatile", "allam-2-7b"] }));
    await db.doc("aiProviders/openrouter").set(provider("https://openrouter.test/api/v1", { rpm: 20, rpd: 50 }, { pooledQuota: true, models: ["nvidia/nemotron-nano-9b-v2:free", "muse-ember:free"] }));
    await db.doc("aiProviders/zai").set(provider("https://zai.test/api/paas/v4", { rpm: 20, rpd: 1000 }, { pooledQuota: true, freeModels: ["glm-4.7-flash"], models: ["glm-4.7-flash"] }));
    await db.doc("aiProviders/mistral").set(provider("https://mistral.test/v1", { rpm: 30, rpd: 2000 }, { models: ["mistral-small-latest", "mistral-medium-latest"] }));
    await db.doc("config/modelMap").set({ routes: {
      "Mon-5.5": [{ providerId: "gemini", modelId: "gemini-3.5-flash-lite" }, { providerId: "gemini", modelId: "gemini-3-pro-preview-customtools" }, { providerId: "groq", modelId: "allam-2-7b" }, { providerId: "gemini", modelId: "antigravity-preview" }, { providerId: "openrouter", modelId: "nvidia/nemotron-nano-9b-v2:free" }],
      "Mon-5.3-flash": [{ providerId: "groq", modelId: "llama-3.1-8b-instant" }, { providerId: "gemini", modelId: "gemini-helium" }],
      "Mon-6.3-smart": [{ providerId: "groq", modelId: "openai/gpt-oss-120b" }, { providerId: "zai", modelId: "glm-4.7-flash" }, { providerId: "gemini", modelId: "gemini-4-carbon" }, { providerId: "openrouter", modelId: "muse-ember:free" }]
    } });
  });

  it(`${USERS} personas a la vez, dos mensajes cada una`, async () => {
    const results: Result[] = [];
    const t0 = Date.now();
    const one = async (user: number, wave: number, text: string): Promise<void> => {
      const srv = servers[user % servers.length];
      const start = Date.now(); let first: number | null = null;
      const sink = { sendChunk: (c: { delta?: string }) => { if (c?.delta && first === null) first = Date.now() - start; return true; } };
      const chatId = MENSAJES > 2 ? `cargaChat${user}x${RUN}` : `cargaChat${user}w${wave}x${Date.now() % 100000}`;
      const req = { auth: { uid: `carga${user}`, token: { firebase: { sign_in_provider: "google.com" } } }, data: { action: "send", chatId, newChat: MENSAJES > 2 ? wave === 1 : true, text, model: "Mon-5.5" } };
      try {
        const r = await srv.chat(req, sink) as { provider?: string; model?: string };
        results.push({ user, wave, ok: true, firstMs: first, totalMs: Date.now() - start, provider: r.provider, model: r.model });
      } catch (e) {
        const d = (e as { details?: { kind?: string; skipped?: string[] } }).details;
        results.push({ user, wave, ok: false, kind: d?.kind ?? (e as Error).message.slice(0, 80), firstMs: first, totalMs: Date.now() - start, skipped: d?.skipped });
      }
    };
    await Promise.all(Array.from({ length: USERS }, async (_, u) => {
      for (let w = 1; w <= MENSAJES; w++) {
        if (w > 1) await sleep(rand(...PAUSA));
        await one(u, w, QUESTIONS[(u + 3 * (w - 1)) % QUESTIONS.length]);
      }
    }));
    const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : null; };
    const firsts = results.filter(r => r.ok && r.firstMs !== null).map(r => r.firstMs!);
    const byKind: Record<string, number> = {}; for (const r of results.filter(r => !r.ok)) byKind[r.kind!] = (byKind[r.kind!] ?? 0) + 1;
    const byModel: Record<string, number> = {}; for (const r of results.filter(r => r.ok)) byModel[`${r.provider}/${r.model}`] = (byModel[`${r.provider}/${r.model}`] ?? 0) + 1;
    const summary = {
      etiqueta: LABEL, escenario: ESCENARIO, mensajesPorPersona: MENSAJES, personas: USERS, mensajes: results.length, respondidos: results.filter(r => r.ok).length, errores: byKind,
      primeraPalabraMs: { mediana: pct(firsts, 0.5), p90: pct(firsts, 0.9), max: pct(firsts, 1) },
      mas10s: firsts.filter(x => x > 10_000).length, mas20s: firsts.filter(x => x > 20_000).length,
      porModelo: byModel, llamadasProveedor: calls, duracionS: Math.round((Date.now() - t0) / 1000)
    };
    console.log("RESUMEN CARGA", JSON.stringify(summary, null, 1));
    writeFileSync(`tests/.carga-${LABEL}.json`, JSON.stringify({ summary, results }, null, 1));
    expect(results.length).toBe(USERS * MENSAJES);
    if (process.env.CARGA_ESTRICTA === "1") {
      expect(summary.respondidos).toBe(results.length); // nadie se queda sin respuesta
      expect(summary.primeraPalabraMs.p90!).toBeLessThan(10_000);
    }
  }, 1_400_000);
});
