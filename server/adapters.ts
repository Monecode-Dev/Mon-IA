import { classifyHttpError, type ErrorClass } from "./router.js";

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface ChatMsg { role: "system" | "user" | "assistant"; content: string | ContentPart[] }

export class ProviderError extends Error {
  /** daily: se acabó el cupo DEL DÍA de ese modelo (no el del minuto): se pausa hasta que el proveedor lo renueve. */
  public daily?: boolean;
  constructor(public status: number, public cls: ErrorClass, message: string, public retryAfterSec?: number, public detail?: string) {
    super(message);
  }
}
/**
 * Mensajes como los espera cualquier proveedor: si un mensaje trae solo partes de texto (sin imagen), se manda como
 * texto simple. Groq (gpt-oss) rechazaba con 400 «messages[1].content must be a string» los pedidos de Mon Code.
 */
export function wireMessages(messages: ChatMsg[]): ChatMsg[] {
  return messages.map(m => Array.isArray(m.content) && m.content.every(p => p.type === "text")
    ? { ...m, content: m.content.map(p => (p.type === "text" ? p.text : "")).join("\n\n") }
    : m);
}
/** El pedido es demasiado grande para ESE modelo (contexto, max_tokens o tokens por minuto): no es mala configuración. */
const TOO_LARGE_TEXT = /context.?length|context.?window|too (large|long)|reduce the length|maximum context|max_?tokens|max_completion_tokens|tokens per minute|\bTPM\b|request too large|prompt is too long/i;
/** Resumen corto del error del proveedor para los registros del servidor (sin claves ni correos). */
export function errorDetail(body: string): string {
  let msg = body;
  try { const j = JSON.parse(body) as { error?: { message?: unknown; code?: unknown } | string; message?: unknown }; msg = String((typeof j.error === "object" ? j.error?.message ?? j.error?.code : j.error) ?? j.message ?? body); } catch { /* texto plano */ }
  return msg.replace(/(sk|gsk|csk|key|AIza)[-_A-Za-z0-9]{8,}/g, "[clave]").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[correo]").replace(/\s+/g, " ").trim().slice(0, 220);
}

/** Segundos hasta la próxima medianoche de California (cuando Google renueva el cupo diario gratis de Gemini). */
export function secondsToPacificMidnight(nowMs: number): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(nowMs)).map(p => [p.type, p.value]));
  const passed = (Number(parts.hour) % 24) * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  return Math.max(60, 86_400 - passed);
}
/** «7m12.5s», «41.355s», «1h2m»: lo que Groq y otros escriben en «Please try again in …». */
function parseWait(text: string): number | undefined {
  const m = /try again in\s+((?:\d+(?:\.\d+)?h)?(?:\d+(?:\.\d+)?m(?!s))?(?:\d+(?:\.\d+)?s)?)/i.exec(text);
  if (!m || !m[1]) return undefined;
  const v = (u: string) => Number(new RegExp(`(\\d+(?:\\.\\d+)?)${u}`).exec(m[1].replace(/m(?=\d|$)/, "M"))?.[1] ?? 0);
  const sec = v("h") * 3600 + v("M") * 60 + v("s");
  return sec > 0 ? Math.ceil(sec) : undefined;
}
/**
 * Lee del error 429 si se acabó el cupo del MINUTO o del DÍA y cuánto esperar.
 * Gemini manda QuotaFailure (quotaId «…PerDay…» y quotaValue) y RetryInfo; Groq escribe «(RPD)» o «(TPD)» y «try again in …».
 */
export function quotaInfo(body: string, nowMs: number): { retrySec?: number; daily: boolean; limit?: number } {
  const daily = /PerDay|per day|\(RPD\)|\(TPD\)|requests per day|tokens per day/i.test(body);
  const limit = Number(/"quotaValue"\s*:\s*"?(\d+)/.exec(body)?.[1] ?? /Limit\s+(\d+)/.exec(body)?.[1]) || undefined;
  const delay = Number(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1]) || undefined;
  const wait = parseWait(body);
  // Gemini no dice cuánto falta para el cupo del día: se renueva a medianoche de California.
  const retrySec = daily && /PerDay/.test(body) && !wait ? secondsToPacificMidnight(nowMs) : wait ?? (delay ? Math.ceil(delay) : undefined);
  return { retrySec, daily, limit };
}

export interface StreamEvent {
  delta?: string; usage?: { input: number; output: number }; error?: { status: number; message: string };
  /** El modelo está pensando (manda razonamiento que no se muestra): sigue vivo aunque aún no escriba. */
  alive?: boolean;
  /** La respuesta llegó al máximo de tokens: quedó sin terminar. */
  cut?: boolean;
}

/** Si un modelo que razona ya empezó a pensar, se le da este tiempo extra para escribir la primera palabra. */
export const THINKING_GRACE_MS = 45_000;

/** Palabras con las que los proveedores avisan que el modelo está saturado o limitado (aunque usen otro código HTTP). */
const BUSY_TEXT = /overload|unavailable|resource[_ ]exhausted|rate.?limit|too many requests|capacity|try again later|quota/i;

/** Tiempo máximo de espera hasta la PRIMERA palabra. Si no llega, el modelo se considera saturado y se pasa al respaldo. */
export const FIRST_TOKEN_TIMEOUT_MS = Number(process.env.MON_FIRST_TOKEN_MS) > 0 ? Number(process.env.MON_FIRST_TOKEN_MS) : 20_000;

function assertHttps(url: string) {
  if (!/^https:\/\//i.test(url)) throw new ProviderError(0, "fatal", "La URL base del proveedor debe usar https.");
}

/** Adaptador para APIs compatibles con OpenAI (/chat/completions con streaming SSE). */
export async function* streamChat(opts: {
  baseUrl: string; apiKey: string; model: string; messages: ChatMsg[]; maxTokens: number; signal?: AbortSignal;
  /** 0 a 1: más baja = respuestas más estables (Mon IA usa 0.3–0.4). Si falta, decide el proveedor. */
  temperature?: number;
  /** Milisegundos de espera hasta la primera palabra (por defecto FIRST_TOKEN_TIMEOUT_MS). */
  firstTokenMs?: number;
  /** Margen extra si el modelo ya empezó a pensar (por defecto THINKING_GRACE_MS). */
  thinkingGraceMs?: number;
}): AsyncGenerator<StreamEvent> {
  assertHttps(opts.baseUrl);
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  opts.signal?.addEventListener("abort", onAbort);
  let timedOut = false;
  let thinking = false;
  let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => { timedOut = true; ctrl.abort(); }, opts.firstTokenMs ?? FIRST_TOKEN_TIMEOUT_MS);
  const stopTimer = () => { if (timer) { clearTimeout(timer); timer = undefined; } };
  const tooSlow = () => new ProviderError(408, "retryable", "El modelo tardó demasiado en empezar a responder.");
  // Carrera contra el límite de espera: no depende de que fetch respete la señal de cancelación.
  const expired = new Promise<never>((_, reject) => ctrl.signal.addEventListener("abort", () => reject(timedOut ? tooSlow() : new ProviderError(0, "retryable", "Solicitud cancelada."))));
  expired.catch(() => undefined);
  const race = <T,>(p: Promise<T>) => Promise.race([p, expired]);
  try {
    let res: Response;
    try {
      res = await race(fetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
        body: JSON.stringify({ model: opts.model, messages: wireMessages(opts.messages), max_tokens: opts.maxTokens, stream: true, ...(typeof opts.temperature === "number" ? { temperature: opts.temperature } : {}) }),
        signal: ctrl.signal
      }));
    } catch (e) { if (timedOut) throw tooSlow(); throw e; }
    if (!res.ok || !res.body) {
      stopTimer();
      const retryAfter = Number(res.headers.get("retry-after"));
      // El cuerpo solo se lee para saber si es saturación; no se reenvía al usuario (puede contener datos de la cuenta).
      const body = await res.text().catch(() => "");
      const head = body.slice(0, 2000);
      // Pedido demasiado grande para este modelo (p. ej. Groq gratis con 8 000 tokens por minuto y una tarea larga de Mon Code):
      // se trata como 413 para saltarlo sin pausarlo y que responda otro modelo con más espacio.
      const status = (res.status === 400 || res.status === 413 || res.status === 422) && TOO_LARGE_TEXT.test(head) ? 413 : res.status;
      let cls = classifyHttpError(status);
      if (cls === "fatal" && status !== 413 && status !== 401 && status !== 403 && status !== 404 && BUSY_TEXT.test(head)) cls = "retryable";
      const q = status === 429 ? quotaInfo(head, Date.now()) : null;
      const wait = q?.daily ? q.retrySec ?? retryAfter : Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : q?.retrySec;
      const err = new ProviderError(status, cls, `El proveedor respondió con HTTP ${res.status}.`,
        Number.isFinite(wait) && (wait ?? 0) > 0 ? wait : undefined, `${errorDetail(head)}${q?.daily ? ` [cupo del día${q.limit ? `: ${q.limit}` : ""}]` : ""}`);
      err.daily = q?.daily === true;
      throw err;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const handle = (ev: StreamEvent | "done" | null): StreamEvent | "done" | null => {
      if (!ev || ev === "done") return ev;
      if (ev.error) {
        // Algunos proveedores (p. ej. Gemini) avisan la saturación DENTRO del stream con estado 200.
        const st = ev.error.status;
        const cls = st ? classifyHttpError(st) : "retryable";
        throw new ProviderError(st || 503, cls === "fatal" && BUSY_TEXT.test(ev.error.message) ? "retryable" : cls, `El proveedor avisó un error${st ? ` ${st}` : ""}.`);
      }
      if (ev.delta) stopTimer();
      else if (ev.alive && timer && !thinking) {
        // Está pensando: no es saturación. Se le da un margen fijo (una sola vez) para empezar a escribir.
        thinking = true; clearTimeout(timer);
        timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, opts.thinkingGraceMs ?? THINKING_GRACE_MS);
      }
      return ev;
    };
    for (;;) {
      let chunk: Awaited<ReturnType<typeof reader.read>>;
      try { chunk = await race(reader.read()); } catch (e) { if (timedOut) { reader.cancel().catch(() => undefined); throw tooSlow(); } throw e; }
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      let idx: number;
      while ((idx = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        const ev = handle(parseSseLine(line));
        if (ev === "done") return;
        if (ev) yield ev;
      }
    }
    const tail = handle(parseSseLine(buffer.trim()));
    if (tail && tail !== "done") yield tail;
  } finally {
    stopTimer();
    opts.signal?.removeEventListener("abort", onAbort);
  }
}

export function parseSseLine(line: string): StreamEvent | "done" | null {
  if (!line.startsWith("data:")) return null;
  const payload = line.slice(5).trim();
  if (!payload) return null;
  if (payload === "[DONE]") return "done";
  try {
    const json = JSON.parse(payload);
    const err = json?.error ?? (Array.isArray(json) ? json[0]?.error : undefined);
    if (err && typeof err === "object") {
      const code = Number(err.code ?? err.status);
      return { error: { status: Number.isFinite(code) && code >= 100 && code < 600 ? code : 0, message: String(err.message ?? err.status ?? "").slice(0, 300) } };
    }
    const d = json?.choices?.[0]?.delta;
    const delta: unknown = d?.content;
    const reasoning: unknown = d?.reasoning_content ?? d?.reasoning;
    const u = json?.usage;
    const ev: StreamEvent = {};
    if (typeof delta === "string" && delta.length) ev.delta = delta;
    else if (typeof reasoning === "string" && reasoning.length) ev.alive = true;
    if (u && typeof u.prompt_tokens === "number" && typeof u.completion_tokens === "number") {
      ev.usage = { input: u.prompt_tokens, output: u.completion_tokens };
    }
    if (json?.choices?.[0]?.finish_reason === "length") ev.cut = true;
    return ev.delta || ev.usage || ev.alive || ev.cut ? ev : null;
  } catch {
    return null;
  }
}

/** Lista los modelos que el proveedor realmente expone para esta clave. */
export async function listModels(baseUrl: string, apiKey: string): Promise<string[]> {
  assertHttps(baseUrl);
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!res.ok) throw new ProviderError(res.status, classifyHttpError(res.status), `No se pudo listar modelos (HTTP ${res.status}).`);
  const json = await res.json() as { data?: { id?: unknown }[] };
  return (json.data ?? []).map(m => String(m.id ?? "")).filter(Boolean).map(id => id.replace(/^models\//, "")).sort();
}
