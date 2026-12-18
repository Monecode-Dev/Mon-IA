/**
 * Respaldo de Mon Pics con los modelos de imagen de Gemini, para cuando Cloudflare está saturado o sin cupo.
 * Los modelos se descubren con la lista de la API (así no se usan nombres retirados) y se ordenan del mejor al más ligero.
 */
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { ProviderError } from "./adapters.js";
import { classifyHttpError } from "./router.js";

const BASE = "https://generativelanguage.googleapis.com/v1beta";
/** Si la lista de modelos no responde, se prueba este (el modelo de imagen estable de Gemini). */
export const GEMINI_IMAGE_FALLBACK = ["gemini-2.5-flash-image"];

/** Puntúa un modelo de imagen de Gemini: versión más nueva primero, «pro» antes que «flash», estable antes que «preview». */
export function geminiImageScore(id: string): number {
  const ver = Number(/gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0);
  return ver * 100 + (/-pro\b|-pro-/.test(id) ? 20 : /flash/.test(id) ? 10 : 0) - (/preview|exp/.test(id) ? 5 : 0);
}
/** De la lista de la API, se quedan los modelos de Gemini que crean imágenes con generateContent (no TTS, no Imagen). */
export function pickGeminiImageModels(list: { name?: unknown; supportedGenerationMethods?: unknown }[], max = 3): string[] {
  const ids = list
    .filter(m => typeof m.name === "string" && Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
    .map(m => String(m.name).replace(/^models\//, ""))
    .filter(id => /^gemini-[\w.-]*image[\w.-]*$/.test(id) && !/tts|embed|audio|live/.test(id));
  return [...new Set(ids)].sort((a, b) => geminiImageScore(b) - geminiImageScore(a)).slice(0, max);
}

let cache: { at: number; models: string[] } | null = null;
const CACHE_MS = 6 * 3600_000;
export function resetGeminiImageCache() { cache = null; }
export async function geminiImageModels(key: string): Promise<string[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.models;
  try {
    const r = await fetch(`${BASE}/models?pageSize=1000`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(8_000) });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json() as { models?: { name?: unknown; supportedGenerationMethods?: unknown }[] };
    const models = pickGeminiImageModels(j.models ?? []);
    cache = { at: Date.now(), models: models.length ? models : GEMINI_IMAGE_FALLBACK };
  } catch { cache = { at: Date.now() - CACHE_MS + 10 * 60_000, models: GEMINI_IMAGE_FALLBACK }; } // reintenta la lista en 10 min
  return cache.models;
}

/** Pasa la imagen a JPEG (y la reduce si es muy grande) para que quepa al guardarla. */
export function toJpegDataUrl(buf: Buffer, mime: string, maxChars?: number): string {
  if (mime === "image/jpeg" && (!maxChars || buf.length * 1.37 < maxChars)) return `data:image/jpeg;base64,${buf.toString("base64")}`;
  let width: number; let height: number; let data: Buffer | Uint8Array;
  if (mime === "image/png") { const p = PNG.sync.read(buf); width = p.width; height = p.height; data = p.data; }
  else if (mime === "image/jpeg") { const d = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 256 }); width = d.width; height = d.height; data = d.data; }
  else return `data:${mime};base64,${buf.toString("base64")}`;
  // Más de 1600 px de lado: se reduce a la mitad promediando cada bloque de 2×2.
  while (width > 1600 || height > 1600) {
    const w = width >> 1; const h = height >> 1; const out = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
      const i = (a: number, b: number) => ((y * 2 + b) * width + (x * 2 + a)) * 4 + c;
      out[(y * w + x) * 4 + c] = (data[i(0, 0)] + data[i(1, 0)] + data[i(0, 1)] + data[i(1, 1)]) >> 2;
    }
    width = w; height = h; data = out;
  }
  for (const quality of [88, 78, 65]) {
    const b64 = Buffer.from(jpeg.encode({ data, width, height }, quality).data).toString("base64");
    if (!maxChars || b64.length + 23 <= maxChars) return `data:image/jpeg;base64,${b64}`;
  }
  throw new ProviderError(413, "retryable", "La imagen salió demasiado grande.");
}

export interface GeminiImageInput { prompt: string; image?: Uint8Array; mask?: Uint8Array; refs?: Uint8Array[]; aspect?: "square" | "vertical" | "horizontal" }
/** Crea o cambia una imagen con un modelo de Gemini y la devuelve como data URL (JPEG). */
export async function runGeminiImage(model: string, input: GeminiImageInput, key: string, opts: { signal?: AbortSignal; maxChars?: number } = {}): Promise<string> {
  if (!/^gemini-[\w.-]+$/.test(model)) throw new ProviderError(422, "fatal", "Modelo de Gemini inválido.");
  const parts: Record<string, unknown>[] = [];
  if (input.image) parts.push({ inline_data: { mime_type: "image/jpeg", data: Buffer.from(input.image).toString("base64") } });
  if (input.mask) parts.push({ inline_data: { mime_type: "image/png", data: Buffer.from(input.mask).toString("base64") } });
  const refs = input.image ? [] : (input.refs ?? []).slice(0, 3);
  for (const r of refs) parts.push({ inline_data: { mime_type: r[0] === 0x89 ? "image/png" : "image/jpeg", data: Buffer.from(r).toString("base64") } });
  const shape = input.aspect === "vertical" ? " Formato vertical 9:16." : input.aspect === "horizontal" ? " Formato horizontal 16:9." : "";
  const text = input.image
    ? `${input.mask ? "La segunda imagen es una máscara: cambia SOLO la zona blanca de la primera foto y deja el resto igual. " : "Edita esta foto manteniendo lo que no se pide cambiar. "}${input.prompt}`
    : `${refs.length ? `Crea una imagen nueva con exactamente el mismo personaje u objeto de ${refs.length > 1 ? "las imágenes de referencia" : "la imagen de referencia"} (misma cara, forma, colores y estilo): ` : "Crea una imagen: "}${input.prompt}${shape}`;
  parts.push({ text });
  const res = await fetch(`${BASE}/models/${model}:generateContent`, {
    method: "POST", signal: opts.signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } })
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120);
    throw new ProviderError(res.status, classifyHttpError(res.status), `Gemini respondió con HTTP ${res.status}${detail ? `: ${detail}` : "."}`);
  }
  const j = await res.json().catch(() => null) as { candidates?: { finishReason?: string; content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[]; promptFeedback?: { blockReason?: string } } | null;
  const part = j?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data)?.inlineData;
  if (!part?.data) {
    // Bloqueada por el filtro (o el modelo solo contestó con texto): cuenta como rechazo, igual que un 400 de Cloudflare.
    const blocked = j?.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCK|RECITATION/.test(j?.candidates?.[0]?.finishReason ?? "");
    throw new ProviderError(blocked ? 400 : 502, blocked ? "fatal" : "retryable", blocked ? "Gemini no quiso crear esa imagen." : "Gemini no devolvió una imagen.");
  }
  const buf = Buffer.from(part.data, "base64");
  if (buf.length < 100) throw new ProviderError(502, "retryable", "Gemini no devolvió una imagen.");
  const mime = buf[0] === 0x89 && buf[1] === 0x50 ? "image/png" : buf[0] === 0xff && buf[1] === 0xd8 ? "image/jpeg" : (part.mimeType ?? "image/png");
  return toJpegDataUrl(buf, mime, opts.maxChars);
}
