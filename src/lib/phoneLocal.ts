// Modo «Local Teléfono»: la IA corre DENTRO del navegador del teléfono (llama.cpp compilado a WebAssembly, con WebGPU si existe).
// No necesita instalar nada: el modelo se descarga una vez, se guarda en el almacenamiento del navegador y funciona sin Internet.
// Nunca envía la conversación a la nube.
import type { Wllama as WllamaType } from "@wllama/wllama";
import wasmUrl from "@wllama/wllama/esm/wasm/wllama.wasm?url";

export interface PhoneModel { id: string; name: string; url: string; sizeMB: number; minRamGB: number; note: string; license: string }
/** Modelos con licencia Apache 2.0 (se pueden ofrecer a terceros). Tamaños reales de Hugging Face (Q4_K_M). */
export const PHONE_MODELS: PhoneModel[] = [
  { id: "qwen2.5-0.5b", name: "Qwen2.5 0.5B (recomendado)", url: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf", sizeMB: 491, minRamGB: 3, note: "El más rápido y fiel en las pruebas. Para la mayoría de teléfonos (3 GB de RAM o más).", license: "Apache-2.0" },
  { id: "qwen2.5-1.5b", name: "Qwen2.5 1.5B (mejor calidad)", url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf", sizeMB: 1117, minRamGB: 6, note: "Escribe más fluido, pero es unas 2 veces más lento y también puede equivocarse. Teléfonos con 6 GB de RAM o más.", license: "Apache-2.0" }
];
const MODEL_KEY = "mon-ai-phone-model-v1";
const CONFIG_KEY = "mon-ai-phone-config-v1";
export interface PhoneConfig { context: number; maxOutputTokens: number; temperature: number }
export const DEFAULT_PHONE_CONFIG: PhoneConfig = { context: 4096, maxOutputTokens: 512, temperature: 0.3 };

export function readPhoneModel(): string { try { return localStorage.getItem(MODEL_KEY) || ""; } catch { return ""; } }
export function savePhoneModel(id: string) { try { localStorage.setItem(MODEL_KEY, id); } catch { /* almacenamiento deshabilitado */ } }
export function readPhoneConfig(): PhoneConfig {
  try {
    const d = JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}") as Partial<PhoneConfig>;
    return {
      context: Math.min(8192, Math.max(1024, Number(d.context) || DEFAULT_PHONE_CONFIG.context)),
      maxOutputTokens: Math.min(2048, Math.max(64, Number(d.maxOutputTokens) || DEFAULT_PHONE_CONFIG.maxOutputTokens)),
      temperature: Math.min(1.5, Math.max(0, Number(d.temperature ?? DEFAULT_PHONE_CONFIG.temperature)))
    };
  } catch { return DEFAULT_PHONE_CONFIG; }
}
export function savePhoneConfig(c: Partial<PhoneConfig>) { try { localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...readPhoneConfig(), ...c })); } catch { /* sin almacenamiento */ } }
export const phoneModelById = (id: string) => PHONE_MODELS.find(m => m.id === id);

export interface PhoneSupport { wasm: boolean; webgpu: boolean; ramGB: number | null; freeMB: number | null; persisted: boolean | null }
/** Qué puede hacer este navegador. deviceMemory lo dan Chrome/Edge (redondeado, máx. 8). */
export async function phoneSupport(): Promise<PhoneSupport> {
  const wasm = typeof WebAssembly === "object" && typeof WebAssembly.instantiate === "function";
  // Tener «navigator.gpu» no basta: sin tarjeta disponible, requestAdapter devuelve null y todo corre en el procesador.
  const gpu = typeof navigator !== "undefined" ? (navigator as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu : undefined;
  const webgpu = gpu ? !!(await gpu.requestAdapter().catch(() => null)) : false;
  const ramGB = typeof navigator !== "undefined" && typeof (navigator as { deviceMemory?: number }).deviceMemory === "number" ? (navigator as { deviceMemory?: number }).deviceMemory! : null;
  let freeMB: number | null = null; let persisted: boolean | null = null;
  try { const e = await navigator.storage?.estimate(); if (e?.quota !== undefined) freeMB = Math.round(((e.quota ?? 0) - (e.usage ?? 0)) / 1e6); } catch { /* no disponible */ }
  try { persisted = (await navigator.storage?.persisted?.()) ?? null; } catch { /* no disponible */ }
  return { wasm, webgpu, ramGB, freeMB, persisted };
}

let mod: typeof import("@wllama/wllama") | null = null;
let manager: WllamaType | null = null;   // solo para descargar/listar (no carga modelos)
let engine: WllamaType | null = null; let engineModel = ""; let engineCtx = 0; let loading: Promise<void> | null = null;
let engineReq = 0; // memoria pedida en Configuración (engineCtx es la que de verdad se pudo cargar)
async function lib() { return mod ??= await import("@wllama/wllama"); }
async function newWllama(): Promise<WllamaType> {
  const { Wllama, LoggerWithoutDebug } = await lib();
  return new Wllama({ default: wasmUrl }, { allowOffline: true, logger: LoggerWithoutDebug, suppressNativeLog: true, parallelDownloads: 2 });
}
async function getManager() { return manager ??= await newWllama(); }

/** Ids de los modelos ya descargados en este navegador. */
export async function downloadedPhoneModels(): Promise<string[]> {
  try {
    const m = await getManager();
    const list = await m.cacheManager.list();
    const out: string[] = [];
    for (const pm of PHONE_MODELS) {
      const name = await m.cacheManager.getNameFromURL(pm.url);
      const hit = list.find(e => e.name === name);
      if (hit && hit.size > 0 && (!hit.metadata.originalSize || hit.size >= hit.metadata.originalSize)) out.push(pm.id);
    }
    return out;
  } catch { return []; }
}

/** Descarga (o continúa) el modelo. onProgress recibe 0–1. */
export async function downloadPhoneModel(id: string, onProgress: (p: number, loadedMB: number, totalMB: number) => void, signal?: AbortSignal): Promise<void> {
  const pm = phoneModelById(id); if (!pm) throw new Error("Modelo desconocido.");
  try { await navigator.storage?.persist?.(); } catch { /* el navegador puede negarlo */ }
  const m = await getManager();
  try {
    await m.modelManager.downloadModel(pm.url, {
      signal, progressCallback: ({ loaded, total }) => onProgress(total ? loaded / total : 0, Math.round(loaded / 1e6), Math.round((total || pm.sizeMB * 1e6) / 1e6))
    });
  } catch (e) {
    if ((e as Error).name === "QuotaExceededError" || /quota|no space/i.test((e as Error).message ?? "")) throw Object.assign(new Error(`El navegador no tiene espacio para «${pm.name}» (${pm.sizeMB} MB). Libera espacio en el teléfono, no uses modo incógnito, o elige un modelo más pequeño.`), { name: "SpaceError" });
    throw e;
  }
}
export async function deletePhoneModel(id: string): Promise<void> {
  const pm = phoneModelById(id); if (!pm) return;
  if (engineModel === id) await unloadPhoneModel();
  await (await getManager()).cacheManager.delete(pm.url);
}
export async function unloadPhoneModel(): Promise<void> {
  const e = engine; engine = null; engineModel = ""; engineCtx = 0; engineReq = 0;
  if (e) await e.exit().catch(() => undefined);
}
export const loadedPhoneModel = () => engineModel;

/** Intentos de carga, del más completo al más ligero: así funciona hasta en teléfonos con poca memoria. */
export function loadLadder(ctx: number, ramGB: number | null): { n_ctx: number; cpu: boolean }[] {
  const first = ramGB !== null && ramGB <= 2 ? Math.min(ctx, 2048) : ctx;
  const out = [{ n_ctx: first, cpu: false }, { n_ctx: first, cpu: true }, { n_ctx: Math.min(first, 2048), cpu: true }, { n_ctx: 1024, cpu: true }];
  return out.filter((a, i) => out.findIndex(b => b.n_ctx === a.n_ctx && b.cpu === a.cpu) === i);
}
/**
 * Carga el modelo en memoria (una vez por visita). Si falla, reintenta sin aceleración gráfica, con menos memoria
 * de conversación y, como último respaldo, con el modelo más ligero que ya esté descargado.
 */
export async function ensurePhoneModel(id: string, onStatus?: (s: string) => void): Promise<void> {
  const pm = phoneModelById(id); if (!pm) throw new Error("Elige un modelo para el teléfono en Configuración → Local Teléfono.");
  const ctx = readPhoneConfig().context;
  if (engine && engineModel === id && engineReq === ctx) return;
  if (loading) { await loading; if (engine && engineModel === id && engineReq === ctx) return; }
  loading = (async () => {
    await unloadPhoneModel();
    const have = await downloadedPhoneModels();
    if (!have.includes(id)) throw new Error(`Primero descarga «${pm.name}» en Configuración → Local Teléfono.`);
    const ram = (await phoneSupport()).ramGB;
    const tries: { model: PhoneModel; n_ctx: number; cpu: boolean }[] = loadLadder(ctx, ram).map(t => ({ model: pm, ...t }));
    const lighter = PHONE_MODELS.filter(m => m.sizeMB < pm.sizeMB && have.includes(m.id)).sort((a, b) => a.sizeMB - b.sizeMB)[0];
    if (lighter) tries.push({ model: lighter, n_ctx: 2048, cpu: true }, { model: lighter, n_ctx: 1024, cpu: true });
    let lastErr: unknown = null;
    for (const [i, t] of tries.entries()) {
      onStatus?.(i === 0 ? "Cargando el modelo en este equipo" : t.model !== pm ? `Poca memoria: uso el modelo más ligero (${t.model.name})` : t.cpu && i === 1 ? "Cargando el modelo (solo procesador)" : "Cargando con menos memoria");
      const w = await newWllama();
      try {
        await w.loadModelFromUrl(t.model.url, { n_ctx: t.n_ctx, useCache: true, ...(t.cpu ? { n_gpu_layers: 0 } : {}) });
        engine = w; engineModel = t.model.id === id ? id : t.model.id; engineCtx = t.n_ctx; engineReq = ctx;
        if (t.model.id !== id) savePhoneModel(t.model.id);
        return;
      } catch (e) { lastErr = e; await w.exit().catch(() => undefined); }
    }
    throw new Error(`No hay memoria suficiente para cargar el modelo en este teléfono. Cierra otras apps y vuelve a intentar, elige un modelo más ligero o activa el respaldo en la nube. (${(lastErr as Error)?.message?.slice(0, 120) ?? "sin detalle"})`);
  })();
  try { await loading; } finally { loading = null; }
}

export interface PhoneMsg { role: "system" | "user" | "assistant"; content: string }
/** Recorta el historial para que quepa en el contexto (≈3,5 caracteres por token, dejando sitio a la respuesta). */
export function fitHistory(system: string, history: PhoneMsg[], context: number, maxOut: number): PhoneMsg[] {
  let budget = Math.max(600, (context - maxOut - 64) * 3.5) - system.length;
  const kept: PhoneMsg[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.content.length > budget) {
      if (!kept.length) kept.unshift({ ...m, content: m.content.slice(-Math.max(200, Math.floor(budget))) });
      break;
    }
    budget -= m.content.length; kept.unshift(m);
  }
  return [{ role: "system", content: system }, ...kept];
}

/** Responde en streaming con el modelo del teléfono. */
export async function phoneChat(system: string, history: PhoneMsg[], onDelta: (d: string) => void, signal?: AbortSignal, onStatus?: (s: string) => void): Promise<string> {
  await ensurePhoneModel(readPhoneModel(), onStatus);
  const cfg = { ...readPhoneConfig(), context: engineCtx || readPhoneConfig().context };
  onStatus?.("Pensando en este equipo");
  let answer = "";
  await engine!.createChatCompletion({
    messages: fitHistory(system, history, cfg.context, cfg.maxOutputTokens),
    max_tokens: cfg.maxOutputTokens, temperature: cfg.temperature, top_p: 0.9, abortSignal: signal,
    stream: true,
    onData: chunk => { const d = chunk.choices?.[0]?.delta?.content; if (typeof d === "string" && d) { answer += d; onDelta(d); } }
  });
  return answer;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/**
 * Un teléfono no puede leer todo el canon en cada pregunta (sería muy lento): se eligen los puntos del canon
 * que comparten palabras con la pregunta, más la regla de no inventar. Todo sale del extracto confirmado; no se añade nada.
 */
export function canonFor(canon: string, question: string, maxChars = 1800): string {
  const lines = canon.split("\n").filter(l => l.trim());
  const head = lines[0] ?? "";
  const bullets = lines.slice(1).filter(l => l.startsWith("- "));
  const words = new Set(norm(question).split(/[^a-z0-9ñ]+/).filter(w => w.length >= 4));
  const scored = bullets.map((b, i) => {
    const nb = norm(b); let score = 0;
    for (const w of words) if (nb.includes(w)) score += 1;
    return { b, i, score };
  });
  const picked = [bullets[0]].filter(Boolean) as string[];
  let size = head.length + (picked[0]?.length ?? 0);
  for (const s of scored.filter(s => s.i > 0 && s.score > 0).sort((a, b) => b.score - a.score || a.i - b.i)) {
    if (size + s.b.length > maxChars) continue;
    picked.push(s.b); size += s.b.length;
  }
  return [head, ...picked].join("\n");
}
