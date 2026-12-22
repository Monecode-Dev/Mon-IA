// Modos locales con respaldos: Mon IA busca el mejor motor que haya en ESTE equipo y, si uno falla, pasa al siguiente.
// Computadora: MonLocal (+Ollama) → Ollama directo → LM Studio → modelo dentro del navegador.
// Teléfono: modelo dentro del navegador con cargas cada vez más ligeras.
// La nube solo se usa si la persona activó «Respaldo en la nube» (viene apagado): nunca se cambia sola.
import { MON_LOCAL_URL, checkMonLocal, readLocalModel, readLocalModelConfig } from "./monLocal";
import { thinkFilter } from "./thinkFilter";

export type EngineId = "monlocal" | "ollama" | "lmstudio" | "browser";
export type EnginePref = "auto" | EngineId;
export const ENGINE_NAMES: Record<EngineId, string> = { monlocal: "MonLocal", ollama: "Ollama", lmstudio: "LM Studio", browser: "En el navegador" };
export const OLLAMA_URL = "http://127.0.0.1:11434";
export const LMSTUDIO_URL = "http://127.0.0.1:1234";
const PREF_KEY = "mon-ai-local-engine-v1";
const CLOUD_KEY = "mon-ai-local-cloud-backup-v1";
const LAST_KEY = "mon-ai-local-engine-last-v1";

export function readEnginePref(): EnginePref { try { const v = localStorage.getItem(PREF_KEY); return v === "monlocal" || v === "ollama" || v === "lmstudio" || v === "browser" ? v : "auto"; } catch { return "auto"; } }
export function saveEnginePref(v: EnginePref) { try { localStorage.setItem(PREF_KEY, v); } catch { /* sin almacenamiento */ } }
/** «Respaldo en la nube»: si nada local puede responder, contesta un modelo Mon en la nube. Apagado por defecto. */
export function readCloudBackup(): boolean { try { return localStorage.getItem(CLOUD_KEY) === "1"; } catch { return false; } }
export function saveCloudBackup(on: boolean) { try { localStorage.setItem(CLOUD_KEY, on ? "1" : "0"); } catch { /* sin almacenamiento */ } }
export function lastEngine(): EngineId | null { try { const v = localStorage.getItem(LAST_KEY); return v && v in ENGINE_NAMES ? v as EngineId : null; } catch { return null; } }
const rememberEngine = (e: EngineId) => { try { localStorage.setItem(LAST_KEY, e); } catch { /* sin almacenamiento */ } };

/** Orden en que se prueban los motores: el elegido primero y después los demás (sin repetir). */
export function engineOrder(pref: EnginePref, last: EngineId | null = null): EngineId[] {
  const base: EngineId[] = ["monlocal", "ollama", "lmstudio", "browser"];
  const first = pref === "auto" ? (last ? [last] : []) : [pref];
  return [...new Set([...first, ...base])];
}

async function timed(url: string, ms: number, init?: RequestInit): Promise<Response | null> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal, cache: "no-store" }); } catch { return null; } finally { clearTimeout(t); }
}
export interface EngineStatus { id: EngineId; ok: boolean; models: string[]; note: string }
/** Revisa (rápido y en paralelo) qué motores hay en este equipo. */
export async function detectEngines(): Promise<EngineStatus[]> {
  const [ml, ol, lm, br] = await Promise.all([
    checkMonLocal(1500).then(s => ({ id: "monlocal" as const, ok: s.ok && s.engine === "Ollama", models: [] as string[], note: s.ok ? (s.engine === "Ollama" ? "listo" : "abierto, pero Ollama no está iniciado") : "no está abierto" })),
    timed(`${OLLAMA_URL}/api/tags`, 1500).then(async r => { const d = r?.ok ? await r.json().catch(() => null) as { models?: { name: string }[] } | null : null; return { id: "ollama" as const, ok: !!d, models: d?.models?.map(m => m.name) ?? [], note: d ? (d.models?.length ? `${d.models.length} modelo(s)` : "sin modelos descargados") : r ? "responde, pero no permite esta página (falta OLLAMA_ORIGINS)" : "no detectado" }; }),
    timed(`${LMSTUDIO_URL}/v1/models`, 1500).then(async r => { const d = r?.ok ? await r.json().catch(() => null) as { data?: { id: string }[] } | null : null; return { id: "lmstudio" as const, ok: !!d?.data?.length, models: d?.data?.map(m => m.id) ?? [], note: d ? (d.data?.length ? `${d.data.length} modelo(s)` : "sin modelo cargado") : "no detectado (activa el servidor y CORS)" }; }),
    import("./phoneLocal").then(async m => { const s = await m.phoneSupport(); const have = await m.downloadedPhoneModels(); return { id: "browser" as const, ok: s.wasm && have.length > 0, models: have, note: !s.wasm ? "este navegador no puede ejecutar modelos" : have.length ? `${have.length} modelo(s) descargado(s)` : "sin modelo descargado" }; }).catch(() => ({ id: "browser" as const, ok: false, models: [], note: "no disponible" }))
  ]);
  return [ml, ol, lm, br];
}

/** Elige el modelo de Ollama: el que la persona eligió si está instalado; si no, el más capaz que conocemos; si no, el primero. */
export function pickOllamaModel(installed: string[], wanted: string): string | null {
  if (!installed.length) return null;
  if (wanted && installed.includes(wanted)) return wanted;
  const order = ["qwen2.5:7b", "qwen2.5:3b", "qwen2.5:1.5b", "qwen2.5:0.5b", "llama3.2:3b", "gemma3:4b", "phi4-mini", "llama3.2:1b"];
  return order.find(m => installed.includes(m)) ?? installed.find(m => !/embed/i.test(m)) ?? null;
}

type Msg = { role: "system" | "user" | "assistant"; content: string };
export class EngineDown extends Error { constructor(public engine: EngineId, message: string) { super(message); this.name = "EngineDown"; } }

async function readNdjson(res: Response, pick: (o: Record<string, unknown>) => string | undefined, onDelta: (d: string) => void): Promise<string> {
  const reader = res.body!.getReader(); const dec = new TextDecoder(); let buf = ""; let out = "";
  const handle = (line: string) => {
    const l = line.trim().replace(/^data:\s*/, ""); if (!l || l === "[DONE]") return;
    let o: Record<string, unknown>; try { o = JSON.parse(l); } catch { return; }
    if (typeof o.error === "string" || (o.error && typeof o.error === "object")) throw new Error(typeof o.error === "string" ? o.error : String((o.error as { message?: string }).message ?? "error"));
    const d = pick(o); if (d) { out += d; onDelta(d); }
  };
  for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i: number; while ((i = buf.indexOf("\n")) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); } }
  handle(buf); return out;
}
/** Igual que readNdjson, pero sin el borrador <think>…</think> de los modelos que piensan. */
async function readVisible(res: Response, pick: (o: Record<string, unknown>) => string | undefined, onDelta: (d: string) => void): Promise<string> {
  const f = thinkFilter(); let out = "";
  const emit = (v: string) => { if (v) { out += v; onDelta(v); } };
  await readNdjson(res, pick, d => emit(f.push(d)));
  emit(f.end()); return out;
}

async function viaMonLocal(messages: Msg[], onDelta: (d: string) => void, signal?: AbortSignal): Promise<{ answer: string; model: string }> {
  const model = readLocalModel(); if (!model) throw new EngineDown("monlocal", "No hay modelo elegido en MonLocal.");
  let res: Response;
  try { res = await fetch(`${MON_LOCAL_URL}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model, messages, ...readLocalModelConfig() }), signal, cache: "no-store" }); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; throw new EngineDown("monlocal", "MonLocal no está abierto."); }
  if (!res.ok || !res.body) { const d = await res.json().catch(() => null) as { error?: string } | null; throw new EngineDown("monlocal", d?.error || `MonLocal respondió ${res.status}.`); }
  return { answer: await readVisible(res, o => (o.message as { content?: string } | undefined)?.content, onDelta), model };
}
async function viaOllama(messages: Msg[], onDelta: (d: string) => void, signal?: AbortSignal): Promise<{ answer: string; model: string }> {
  const tags = await timed(`${OLLAMA_URL}/api/tags`, 2000);
  if (!tags?.ok) throw new EngineDown("ollama", tags ? "Ollama no permite esta página (configura OLLAMA_ORIGINS)." : "Ollama no está abierto.");
  const installed = ((await tags.json().catch(() => ({}))) as { models?: { name: string }[] }).models?.map(m => m.name) ?? [];
  const model = pickOllamaModel(installed, readLocalModel()); if (!model) throw new EngineDown("ollama", "Ollama no tiene modelos descargados.");
  const cfg = readLocalModelConfig();
  let res: Response;
  try { res = await fetch(`${OLLAMA_URL}/api/chat`, { method: "POST", body: JSON.stringify({ model, messages, stream: true, options: { num_ctx: cfg.context, temperature: cfg.temperature, top_p: cfg.topP, num_predict: cfg.maxOutputTokens } }), signal }); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; throw new EngineDown("ollama", "Ollama dejó de responder."); }
  if (!res.ok || !res.body) throw new EngineDown("ollama", `Ollama respondió ${res.status}.`);
  return { answer: await readVisible(res, o => (o.message as { content?: string } | undefined)?.content, onDelta), model };
}
async function viaLmStudio(messages: Msg[], onDelta: (d: string) => void, signal?: AbortSignal): Promise<{ answer: string; model: string }> {
  const list = await timed(`${LMSTUDIO_URL}/v1/models`, 2000);
  const ids = list?.ok ? ((await list.json().catch(() => ({}))) as { data?: { id: string }[] }).data?.map(m => m.id).filter(id => !/embed/i.test(id)) ?? [] : [];
  if (!ids.length) throw new EngineDown("lmstudio", list ? "LM Studio no tiene un modelo cargado." : "LM Studio no está abierto.");
  const cfg = readLocalModelConfig();
  let res: Response;
  try { res = await fetch(`${LMSTUDIO_URL}/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: ids[0], messages, stream: true, temperature: cfg.temperature, top_p: cfg.topP, max_tokens: cfg.maxOutputTokens }), signal }); }
  catch (e) { if ((e as Error).name === "AbortError") throw e; throw new EngineDown("lmstudio", "LM Studio dejó de responder."); }
  if (!res.ok || !res.body) throw new EngineDown("lmstudio", `LM Studio respondió ${res.status}.`);
  return { answer: await readVisible(res, o => ((o.choices as { delta?: { content?: string } }[] | undefined)?.[0]?.delta?.content), onDelta), model: ids[0] };
}
async function viaBrowser(messages: Msg[], light: string | undefined, onDelta: (d: string) => void, signal?: AbortSignal, onStatus?: (s: string) => void): Promise<{ answer: string; model: string }> {
  const m = await import("./phoneLocal");
  const have = await m.downloadedPhoneModels();
  if (!have.length) throw new EngineDown("browser", "No hay un modelo descargado en este navegador.");
  if (!have.includes(m.readPhoneModel())) m.savePhoneModel(have[0]);
  const [system, ...rest] = messages;
  try {
    const answer = await m.phoneChat(light ?? (system?.role === "system" ? system.content : ""), (system?.role === "system" ? rest : messages) as { role: "user" | "assistant"; content: string }[], onDelta, signal, onStatus);
    return { answer, model: m.phoneModelById(m.readPhoneModel())?.name ?? "Modelo del navegador" };
  } catch (e) { if ((e as Error).name === "AbortError" || signal?.aborted) throw e; throw new EngineDown("browser", (e as Error).message || "El modelo del navegador no pudo responder."); }
}

/**
 * Responde con el mejor motor local disponible. Si uno falla ANTES de escribir, prueba el siguiente y lo avisa.
 * Si falla a la mitad, no se cambia de motor (la respuesta quedaría mezclada): se avisa el error.
 */
export async function computerChat(messages: Msg[], onDelta: (d: string) => void, signal?: AbortSignal, onStatus?: (s: string) => void, /** Instrucciones cortas para el modelo del navegador: leer todo el contexto le tomaría minutos. */ light?: string): Promise<{ answer: string; model: string; engine: EngineId }> {
  const tried: string[] = [];
  for (const id of engineOrder(readEnginePref(), lastEngine())) {
    if (signal?.aborted) throw new DOMException("Detenido", "AbortError");
    let wrote = false; const d = (x: string) => { wrote = true; onDelta(x); };
    onStatus?.(tried.length ? `Probando ${ENGINE_NAMES[id]}` : `Consultando ${ENGINE_NAMES[id]}`);
    try {
      const r = id === "monlocal" ? await viaMonLocal(messages, d, signal) : id === "ollama" ? await viaOllama(messages, d, signal) : id === "lmstudio" ? await viaLmStudio(messages, d, signal) : await viaBrowser(messages, light, d, signal, onStatus);
      if (!r.answer.trim()) throw new EngineDown(id, "terminó sin texto");
      rememberEngine(id);
      return { ...r, engine: id };
    } catch (e) {
      if ((e as Error).name === "AbortError" || signal?.aborted) throw e;
      if (wrote) throw new Error(`${ENGINE_NAMES[id]} se detuvo a la mitad: ${(e as Error).message}`);
      tried.push(`${ENGINE_NAMES[id]}: ${(e as Error).message}`);
      if (readEnginePref() !== "auto" && id === readEnginePref()) onStatus?.(`${ENGINE_NAMES[id]} no respondió; probando otro motor local`);
    }
  }
  throw new Error(`Ningún motor local pudo responder.\n${tried.map(t => `• ${t}`).join("\n")}`);
}
