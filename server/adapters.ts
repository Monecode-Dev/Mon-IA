import { classifyHttpError, type ErrorClass } from "./router.js";

export type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface ChatMsg { role: "system" | "user" | "assistant"; content: string | ContentPart[] }

export class ProviderError extends Error {
  constructor(public status: number, public cls: ErrorClass, message: string, public retryAfterSec?: number) {
    super(message);
  }
}

export interface StreamEvent { delta?: string; usage?: { input: number; output: number } }

function assertHttps(url: string) {
  if (!/^https:\/\//i.test(url)) throw new ProviderError(0, "fatal", "La URL base del proveedor debe usar https.");
}

/** Adaptador para APIs compatibles con OpenAI (/chat/completions con streaming SSE). */
export async function* streamChat(opts: {
  baseUrl: string; apiKey: string; model: string; messages: ChatMsg[]; maxTokens: number; signal?: AbortSignal;
}): AsyncGenerator<StreamEvent> {
  assertHttps(opts.baseUrl);
  const res = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
    body: JSON.stringify({ model: opts.model, messages: opts.messages, max_tokens: opts.maxTokens, stream: true }),
    signal: opts.signal
  });
  if (!res.ok || !res.body) {
    const retryAfter = Number(res.headers.get("retry-after"));
    // No se reenvía el cuerpo completo del error al usuario: puede contener datos de la cuenta.
    throw new ProviderError(res.status, classifyHttpError(res.status), `El proveedor respondió con HTTP ${res.status}.`,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      const ev = parseSseLine(line);
      if (ev === "done") return;
      if (ev) yield ev;
    }
  }
  const tail = parseSseLine(buffer.trim());
  if (tail && tail !== "done") yield tail;
}

export function parseSseLine(line: string): StreamEvent | "done" | null {
  if (!line.startsWith("data:")) return null;
  const payload = line.slice(5).trim();
  if (!payload) return null;
  if (payload === "[DONE]") return "done";
  try {
    const json = JSON.parse(payload);
    const delta: unknown = json?.choices?.[0]?.delta?.content;
    const u = json?.usage;
    const ev: StreamEvent = {};
    if (typeof delta === "string" && delta.length) ev.delta = delta;
    if (u && typeof u.prompt_tokens === "number" && typeof u.completion_tokens === "number") {
      ev.usage = { input: u.prompt_tokens, output: u.completion_tokens };
    }
    return ev.delta || ev.usage ? ev : null;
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
