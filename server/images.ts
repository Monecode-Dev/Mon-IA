// Generación de imágenes (Mon Pics) con Cloudflare Workers AI: plan gratuito de 10 000 «neuronas» al día, sin tarjeta.
// Cada tarea de Mon Pics tiene una cadena de modelos: el primero es el normal y los demás son respaldos que se prueban
// en orden si el anterior falla (ocupado, caído, respuesta vacía o imagen demasiado grande). El administrador la cambia en el panel.
import { ProviderError } from "./adapters.js";
import { classifyHttpError } from "./router.js";
import { runGeminiImage } from "./geminiImages.js";

export const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
/** Modelo para transformar una foto (imagen + texto) o cambiar la zona pintada. FLUX.2 [klein] 9B: edita a partir de la foto. */
export const EDIT_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
/** Respaldo de edición: FLUX.2 [klein] 4B, más rápido y barato. */
export const EDIT_BACKUP_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
/** Compatibilidad con código anterior: ahora la zona pintada también la cambia FLUX.2 (el navegador recorta el resultado con la máscara). */
export const INPAINT_MODEL = EDIT_MODEL;
/**
 * Modelos que Cloudflare retiró el 20 de noviembre de 2026 (responden HTTP 410 o código 5028/5018).
 * Si siguen guardados en el panel, se ignoran y se usa el predeterminado.
 */
export const RETIRED_IMAGE_MODELS = new Set([
  "@cf/runwayml/stable-diffusion-v1-5-img2img", "@cf/runwayml/stable-diffusion-v1-5-inpainting",
  "@cf/stabilityai/stable-diffusion-xl-base-1.0", "@cf/bytedance/stable-diffusion-xl-lightning", "@cf/lykon/dreamshaper-8-lcm"
]);

/** create = crear desde texto (Mon-2.4-Picture y Mon Stickys) · edit = transformar una foto · inpaint = cambiar solo la zona pintada. */
export type ImageTask = "create" | "edit" | "inpaint";
export const IMAGE_TASKS: ImageTask[] = ["create", "edit", "inpaint"];
/** flux: {prompt, steps} · flux2: formulario multipart (FLUX.2) · sd: esquema común de Stable Diffusion · generic: solo lo imprescindible (modelos escritos a mano). */
export type ImageFormat = "flux" | "flux2" | "sd" | "generic";
export interface CatalogModel { id: string; name: string; tasks: ImageTask[]; format: ImageFormat; note: string }

/** Modelos de imagen conocidos de Workers AI. Los que no son el normal hay que «Probar» en el panel antes de confiar en ellos. */
export const IMAGE_CATALOG: CatalogModel[] = [
  { id: IMAGE_MODEL, name: "FLUX.1 schnell", tasks: ["create"], format: "flux", note: "Modelo normal de Mon Pics. Rápido (4 pasos), devuelve JPEG." },
  { id: EDIT_MODEL, name: "FLUX.2 klein 9B", tasks: ["edit", "inpaint", "create"], format: "flux2", note: "Modelo normal de Mon-2.4-Picture-Edit y de la zona pintada. Edita a partir de la foto (máx. 512 px)." },
  { id: EDIT_BACKUP_MODEL, name: "FLUX.2 klein 4B", tasks: ["edit", "inpaint", "create"], format: "flux2", note: "Respaldo de edición: más rápido y barato que el 9B." }
];
export const DEFAULT_IMAGE_CHAINS: Record<ImageTask, string[]> = { create: [IMAGE_MODEL], edit: [EDIT_MODEL, EDIT_BACKUP_MODEL], inpaint: [EDIT_MODEL, EDIT_BACKUP_MODEL] };
export const MAX_CHAIN = 6;
export interface ImageModelSettings { chains: Record<ImageTask, string[]>; fluxSteps: number; editSteps: number }
export const DEFAULT_IMAGE_SETTINGS: ImageModelSettings = { chains: DEFAULT_IMAGE_CHAINS, fluxSteps: 4, editSteps: 20 };

const MODEL_ID = /^@cf\/[a-z0-9._-]{1,60}\/[a-z0-9._-]{1,80}$/i;
export const validModelId = (v: unknown): v is string => typeof v === "string" && MODEL_ID.test(v.trim());
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };

/** Limpia lo que llega del panel o de Firestore: ids válidos, sin repetir, sin modelos retirados, máximo 6 por tarea; vacío = predeterminado. */
export function normalizeImageSettings(raw: unknown): ImageModelSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as { chains?: Record<string, unknown>; fluxSteps?: unknown; editSteps?: unknown };
  const chains = {} as Record<ImageTask, string[]>;
  for (const t of IMAGE_TASKS) {
    const list = Array.isArray(r.chains?.[t]) ? (r.chains![t] as unknown[]) : [];
    const clean = [...new Set(list.filter(validModelId).map(s => s.trim()))].filter(id => !RETIRED_IMAGE_MODELS.has(id)).slice(0, MAX_CHAIN);
    chains[t] = clean.length ? clean : [...DEFAULT_IMAGE_CHAINS[t]];
  }
  return { chains, fluxSteps: clampInt(r.fluxSteps, 1, 8, 4), editSteps: clampInt(r.editSteps, 5, 20, 20) };
}

export const formatOf = (model: string): ImageFormat => IMAGE_CATALOG.find(m => m.id === model)?.format ?? "generic";

export interface ImageConfig { accountId: string; token: string; base: string }
/** Configuración de Cloudflare: los valores llegan del servidor (Vercel o claves guardadas en el panel). */
export function imageConfig(v: { accountId?: string; token?: string } = { accountId: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_AI_TOKEN }): ImageConfig | null {
  const accountId = (v.accountId ?? "").trim();
  const token = (v.token ?? "").trim();
  const base = (process.env.CLOUDFLARE_AI_BASE ?? "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
  return accountId && token && token !== "DISABLED" ? { accountId, token, base } : null;
}

export interface ImageInput { prompt: string; image?: Uint8Array; mask?: Uint8Array; strength?: number }
export interface RunOptions { signal?: AbortSignal; fluxSteps?: number; editSteps?: number }

/** Cuerpo de la petición según el modelo. Los respaldos SD piden 512 px para que la imagen PNG quepa en la galería. */
export function requestBody(model: string, task: ImageTask, input: ImageInput, opts: RunOptions = {}): Record<string, unknown> {
  const format = formatOf(model);
  if (task === "create") {
    if (format === "flux") return { prompt: input.prompt, steps: clampInt(opts.fluxSteps, 1, 8, 4) };
    if (format === "sd") return { prompt: input.prompt, width: 512, height: 512 };
    return { prompt: input.prompt };
  }
  if (!input.image) throw new ProviderError(0, "fatal", "Falta la foto para transformarla.");
  const strength = Math.min(0.9, Math.max(0.2, input.strength ?? 0.6));
  return {
    prompt: input.prompt, image: Array.from(input.image),
    ...(task === "inpaint" && input.mask ? { mask: Array.from(input.mask) } : {}),
    strength, ...(format === "sd" ? { num_steps: clampInt(opts.editSteps, 5, 20, 20) } : {})
  };
}

/** Ancho y alto de un JPEG o PNG leyendo su cabecera (sin librerías). null si no se reconoce. */
export function imageSize(buf: Uint8Array): { width: number; height: number } | null {
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return { width: v.getUint32(16), height: v.getUint32(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = (buf[i + 2] << 8) | buf[i + 3];
      // SOF0..SOF15 (menos DHT 0xC4, JPG 0xC8 y DAC 0xCC) llevan alto y ancho.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: (buf[i + 5] << 8) | buf[i + 6], width: (buf[i + 7] << 8) | buf[i + 8] };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** FLUX.2 pide medidas múltiplo de 16; Workers AI acepta fotos de entrada de hasta 512 px. */
const fit16 = (n: number) => Math.max(256, Math.min(512, Math.floor(n / 16) * 16));

/**
 * Formulario multipart para FLUX.2 [klein]. La foto va como input_image_0; el resultado sale con las mismas proporciones.
 * La máscara no se envía (FLUX.2 no la usa): el navegador recorta el resultado con ella para cambiar solo la zona pintada.
 */
export function flux2Form(task: ImageTask, input: ImageInput): FormData {
  const form = new FormData();
  if (task === "create") {
    form.append("prompt", input.prompt); form.append("width", "512"); form.append("height", "512");
    return form;
  }
  if (!input.image) throw new ProviderError(0, "fatal", "Falta la foto para transformarla.");
  const size = imageSize(input.image) ?? { width: 512, height: 512 };
  const keep = /Keep the same/i.test(input.prompt) ? "" : " Keep the same subject, identity, pose, composition, colors, lighting and background; change only what is asked.";
  const prompt = task === "inpaint"
    ? `Edit this photo: ${input.prompt}. Keep everything else in the photo exactly the same.`
    : `Edit this photo: ${input.prompt}${keep}`;
  form.append("prompt", prompt);
  form.append("input_image_0", new Blob([new Uint8Array(input.image)], { type: sniffMime(input.image, "image/jpeg") }), "foto");
  form.append("width", String(fit16(size.width))); form.append("height", String(fit16(size.height)));
  return form;
}

/** Tipo real de la imagen por sus primeros bytes (Cloudflare a veces no lo indica). */
export function sniffMime(buf: Uint8Array, fallback = "image/png"): string {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46) return "image/webp";
  return fallback;
}

/** Ejecuta UN modelo y devuelve la imagen como data URL. Acepta respuesta binaria (image/*) o JSON {result:{image}}. */
export async function runImageModel(model: string, task: ImageTask, input: ImageInput, cfg: ImageConfig | null, opts: RunOptions = {}): Promise<string> {
  if (!cfg) throw new ProviderError(0, "fatal", "Mon Pics no está configurado.");
  if (!/^https:\/\//.test(cfg.base)) throw new ProviderError(0, "fatal", "La URL de Cloudflare debe usar https.");
  if (!validModelId(model)) throw new ProviderError(422, "fatal", "Identificador de modelo inválido.");
  const multipart = formatOf(model) === "flux2";
  const res = await fetch(`${cfg.base}/accounts/${encodeURIComponent(cfg.accountId)}/ai/run/${model}`, {
    method: "POST", signal: opts.signal,
    // Con FormData, fetch pone él mismo el Content-Type con el «boundary» del formulario.
    headers: multipart ? { Authorization: `Bearer ${cfg.token}` } : { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: multipart ? flux2Form(task, input) : JSON.stringify(requestBody(model, task, input, opts))
  });
  if (!res.ok) throw await cloudflareError(res);
  const type = res.headers.get("content-type") ?? "";
  if (type.startsWith("image/")) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
    return `data:${sniffMime(buf, type.split(";")[0])};base64,${buf.toString("base64")}`;
  }
  const json = await res.json().catch(() => null) as { result?: { image?: unknown } } | null;
  const b64 = json?.result?.image;
  if (typeof b64 !== "string" || b64.length < 100 || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
  return `data:${sniffMime(Buffer.from(b64.slice(0, 16), "base64"), formatOf(model).startsWith("flux") ? "image/jpeg" : "image/png")};base64,${b64}`;
}

/** Error de Cloudflare con su código propio (p. ej. 5028 = modelo retirado), además del estado HTTP. */
export class CloudflareError extends ProviderError {
  constructor(status: number, message: string, public code?: number) { super(status, classifyHttpError(status), message); }
}
/** Códigos de Cloudflare que solo afectan a ESE modelo (retirado, sin acuerdo, de pago, privado o inexistente): se prueba el siguiente. */
export const MODEL_ERROR_CODES = new Set([5016, 5018, 5028, 5035, 3041, 3042]);
/** Códigos que significan «este modelo ya no existe en Cloudflare». */
export const RETIRED_ERROR_CODES = new Set([5018, 5028]);

/** Lee el cuerpo de error de Cloudflare ({errors:[{code,message}]}) para no perder el motivo real. */
export async function cloudflareError(res: Response): Promise<CloudflareError> {
  const text = await res.text().catch(() => "");
  let code: number | undefined; let detail = "";
  try {
    const first = (JSON.parse(text) as { errors?: { code?: unknown; message?: unknown }[] }).errors?.[0];
    if (typeof first?.code === "number") code = first.code;
    if (typeof first?.message === "string") detail = first.message.replace(/\s+/g, " ").trim().slice(0, 120);
  } catch { /* cuerpo que no es JSON */ }
  return new CloudflareError(res.status, `Cloudflare respondió con HTTP ${res.status}${code ? ` (código ${code})` : ""}${detail ? `: ${detail}` : "."}`, code);
}
/** ¿El error afecta a todos los modelos (clave o cuenta) y no tiene sentido probar los respaldos? */
export function stopsChain(e: unknown): boolean {
  if (!(e instanceof ProviderError)) return false;
  if (e.status === 0 && e.cls === "fatal") return true;
  if (e.status === 401) return true;
  if (e.status === 403) return !(e instanceof CloudflareError && e.code !== undefined && MODEL_ERROR_CODES.has(e.code));
  return false;
}

export interface Attempt { model: string; ok: boolean; status: number; ms: number; error?: string; code?: number }
export interface ChainResult { image: string; model: string; attempts: Attempt[] }
export class ChainError extends Error {
  constructor(public attempts: Attempt[], public rejected: boolean) { super("Ningún modelo de Mon Pics pudo crear la imagen."); }
}

/**
 * Prueba los modelos en orden hasta que uno devuelve una imagen válida.
 * - 401, o 403 sin código de modelo: la cuenta de Cloudflare no tiene permiso → se detiene (todos los modelos usan la misma cuenta).
 * - 403/404/410 con código de modelo (retirado, de pago, sin acuerdo…) → siguiente modelo.
 * - Cualquier otro error, respuesta vacía o imagen mayor que maxChars → siguiente modelo.
 * - Respeta un plazo total para no pasar el tiempo máximo de la función.
 * rejected = todos los intentos fallaron con 400 (normalmente el texto fue rechazado por el filtro del modelo).
 */
/** Respaldo con Gemini: su clave y los modelos de imagen a probar (del mejor al más ligero). */
export interface GeminiBackup { key: string; models: string[] }
/** Tiempo que se guarda para Gemini cuando Cloudflare está lento. */
export const GEMINI_RESERVE_MS = 45_000;

export async function runImageChain(chain: string[], task: ImageTask, input: ImageInput, cfg: ImageConfig | null, opts: RunOptions & { maxChars?: number; deadlineMs?: number; perAttemptMs?: number; gemini?: GeminiBackup | null } = {}): Promise<ChainResult> {
  const attempts: Attempt[] = [];
  const deadline = Date.now() + (opts.deadlineMs ?? 52_000);
  const gem = opts.gemini?.key && opts.gemini.models.length ? opts.gemini : null;
  // Sin Cloudflare configurado se va directo a Gemini.
  const cfList = cfg ? (chain.length ? chain : DEFAULT_IMAGE_CHAINS[task]) : [];
  // Primero Cloudflare (gratis); si está saturado o sin cupo, los modelos de imagen de Gemini.
  const list = [...cfList.map(m => ({ model: m, gemini: false })), ...(gem?.models ?? []).map(m => ({ model: m, gemini: true }))];
  for (const [i, { model, gemini }] of list.entries()) {
    // Mientras se prueba Cloudflare se deja tiempo para el respaldo de Gemini.
    const left = deadline - Date.now() - (!gemini && gem ? GEMINI_RESERVE_MS : 0);
    if (left < 5_000) break;
    const ctl = new AbortController();
    // El último modelo de la cadena puede usar todo el tiempo que queda; los demás dejan margen para el respaldo.
    const timer = setTimeout(() => ctl.abort(), i === list.length - 1 ? left : Math.min(left, opts.perAttemptMs ?? 35_000));
    const onAbort = () => ctl.abort();
    opts.signal?.addEventListener("abort", onAbort);
    const t0 = Date.now();
    try {
      const image = gemini
        ? await runGeminiImage(model, { prompt: input.prompt, image: input.image, mask: input.mask }, gem!.key, { signal: ctl.signal, maxChars: opts.maxChars })
        : await runImageModel(model, task, input, cfg, { ...opts, signal: ctl.signal });
      if (opts.maxChars && image.length > opts.maxChars) throw new ProviderError(413, "retryable", "La imagen salió demasiado grande.");
      const label = gemini ? `gemini/${model}` : model;
      attempts.push({ model: label, ok: true, status: 200, ms: Date.now() - t0 });
      return { image, model: label, attempts };
    } catch (e) {
      const status = e instanceof ProviderError ? e.status : 0;
      const code = e instanceof CloudflareError ? e.code : undefined;
      attempts.push({ model: gemini ? `gemini/${model}` : model, ok: false, status, ms: Date.now() - t0, ...(code ? { code } : {}), error: ctl.signal.aborted ? "tiempo agotado" : (e instanceof Error ? e.message : "error").slice(0, 160) });
      // Sin cuenta, sin permiso o URL insegura: afecta a todos los modelos de ese proveedor → se salta al respaldo de Gemini (si hay).
      if (stopsChain(e)) {
        const firstGemini = list.findIndex(x => x.gemini);
        if (gemini || firstGemini < 0) break;
        list.splice(i + 1, firstGemini - i - 1);
      }
      if (opts.signal?.aborted) break;
    } finally {
      clearTimeout(timer); opts.signal?.removeEventListener("abort", onAbort);
    }
  }
  throw new ChainError(attempts, attempts.length > 0 && attempts.every(a => a.status === 400));
}

/** Compatibilidad: crea una imagen con el modelo normal. */
export async function generateImage(prompt: string, signal?: AbortSignal, given?: ImageConfig | null): Promise<string> {
  return runImageModel(IMAGE_MODEL, "create", { prompt }, given ?? imageConfig(), { signal });
}
/** Compatibilidad: transforma una foto con el modelo normal (con máscara → zona pintada). */
export async function transformImage(prompt: string, jpegBytes: Uint8Array, strength: number, signal?: AbortSignal, maskBytes?: Uint8Array, given?: ImageConfig | null): Promise<string> {
  return runImageModel(maskBytes ? INPAINT_MODEL : EDIT_MODEL, maskBytes ? "inpaint" : "edit", { prompt, image: jpegBytes, mask: maskBytes, strength }, given ?? imageConfig(), { signal });
}

/** Limpia el texto que describe la imagen. */
export function cleanPrompt(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 1000) : "";
}
