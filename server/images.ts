// Generación de imágenes (Mon Pics) con Cloudflare Workers AI: plan gratuito de 10 000 «neuronas» al día, sin tarjeta.
// Cada tarea de Mon Pics tiene una cadena de modelos: el primero es el normal y los demás son respaldos que se prueban
// en orden si el anterior falla (ocupado, caído, respuesta vacía o imagen demasiado grande). El administrador la cambia en el panel.
import { ProviderError } from "./adapters.js";
import { classifyHttpError } from "./router.js";

export const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
/** Modelo para transformar una foto (imagen + texto). Devuelve la imagen como binario PNG. */
export const IMG2IMG_MODEL = "@cf/runwayml/stable-diffusion-v1-5-img2img";
/** Modelo para cambiar SOLO la zona seleccionada (máscara blanca = zona a cambiar). */
export const INPAINT_MODEL = "@cf/runwayml/stable-diffusion-v1-5-inpainting";

/** create = crear desde texto (Mon-2.4-Picture y Mon Stickys) · edit = transformar una foto · inpaint = cambiar solo la zona pintada. */
export type ImageTask = "create" | "edit" | "inpaint";
export const IMAGE_TASKS: ImageTask[] = ["create", "edit", "inpaint"];
/** flux: {prompt, steps} · sd: esquema común de Stable Diffusion en Workers AI · generic: solo lo imprescindible (modelos escritos a mano). */
export type ImageFormat = "flux" | "sd" | "generic";
export interface CatalogModel { id: string; name: string; tasks: ImageTask[]; format: ImageFormat; note: string }

/** Modelos de imagen conocidos de Workers AI. Los que no son el normal hay que «Probar» en el panel antes de confiar en ellos. */
export const IMAGE_CATALOG: CatalogModel[] = [
  { id: IMAGE_MODEL, name: "FLUX.1 schnell", tasks: ["create"], format: "flux", note: "Modelo normal de Mon Pics. Rápido (4 pasos), devuelve JPEG." },
  { id: "@cf/bytedance/stable-diffusion-xl-lightning", name: "SDXL Lightning", tasks: ["create"], format: "sd", note: "Respaldo rápido. Devuelve PNG (se pide a 512 px para que quepa en la galería)." },
  { id: "@cf/lykon/dreamshaper-8-lcm", name: "DreamShaper 8 LCM", tasks: ["create", "edit"], format: "sd", note: "Respaldo de estilo más artístico. Devuelve PNG." },
  { id: "@cf/stabilityai/stable-diffusion-xl-base-1.0", name: "Stable Diffusion XL base 1.0", tasks: ["create", "edit"], format: "sd", note: "Más lento, buena calidad. Devuelve PNG." },
  { id: IMG2IMG_MODEL, name: "Stable Diffusion 1.5 img2img", tasks: ["edit"], format: "sd", note: "Modelo normal de Mon-2.4-Picture-Edit (transformar foto)." },
  { id: INPAINT_MODEL, name: "Stable Diffusion 1.5 inpainting", tasks: ["inpaint", "edit"], format: "sd", note: "Modelo normal para cambiar solo la zona pintada." }
];
export const DEFAULT_IMAGE_CHAINS: Record<ImageTask, string[]> = { create: [IMAGE_MODEL], edit: [IMG2IMG_MODEL], inpaint: [INPAINT_MODEL] };
export const MAX_CHAIN = 6;
export interface ImageModelSettings { chains: Record<ImageTask, string[]>; fluxSteps: number; editSteps: number }
export const DEFAULT_IMAGE_SETTINGS: ImageModelSettings = { chains: DEFAULT_IMAGE_CHAINS, fluxSteps: 4, editSteps: 20 };

const MODEL_ID = /^@cf\/[a-z0-9._-]{1,60}\/[a-z0-9._-]{1,80}$/i;
export const validModelId = (v: unknown): v is string => typeof v === "string" && MODEL_ID.test(v.trim());
const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };

/** Limpia lo que llega del panel o de Firestore: ids válidos, sin repetir, máximo 6 por tarea; vacío = predeterminado. */
export function normalizeImageSettings(raw: unknown): ImageModelSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as { chains?: Record<string, unknown>; fluxSteps?: unknown; editSteps?: unknown };
  const chains = {} as Record<ImageTask, string[]>;
  for (const t of IMAGE_TASKS) {
    const list = Array.isArray(r.chains?.[t]) ? (r.chains![t] as unknown[]) : [];
    const clean = [...new Set(list.filter(validModelId).map(s => s.trim()))].slice(0, MAX_CHAIN);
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
  const res = await fetch(`${cfg.base}/accounts/${encodeURIComponent(cfg.accountId)}/ai/run/${model}`, {
    method: "POST", signal: opts.signal,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(requestBody(model, task, input, opts))
  });
  if (!res.ok) throw new ProviderError(res.status, classifyHttpError(res.status), `Cloudflare respondió con HTTP ${res.status}.`);
  const type = res.headers.get("content-type") ?? "";
  if (type.startsWith("image/")) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
    return `data:${sniffMime(buf, type.split(";")[0])};base64,${buf.toString("base64")}`;
  }
  const json = await res.json().catch(() => null) as { result?: { image?: unknown } } | null;
  const b64 = json?.result?.image;
  if (typeof b64 !== "string" || b64.length < 100 || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
  return `data:${sniffMime(Buffer.from(b64.slice(0, 16), "base64"), formatOf(model) === "flux" ? "image/jpeg" : "image/png")};base64,${b64}`;
}

export interface Attempt { model: string; ok: boolean; status: number; ms: number; error?: string }
export interface ChainResult { image: string; model: string; attempts: Attempt[] }
export class ChainError extends Error {
  constructor(public attempts: Attempt[], public rejected: boolean) { super("Ningún modelo de Mon Pics pudo crear la imagen."); }
}

/**
 * Prueba los modelos en orden hasta que uno devuelve una imagen válida.
 * - 401/403: la cuenta de Cloudflare no tiene permiso → se detiene (todos los modelos usan la misma cuenta).
 * - Cualquier otro error, respuesta vacía o imagen mayor que maxChars → siguiente modelo.
 * - Respeta un plazo total para no pasar el tiempo máximo de la función.
 * rejected = todos los intentos fallaron con 400 (normalmente el texto fue rechazado por el filtro del modelo).
 */
export async function runImageChain(chain: string[], task: ImageTask, input: ImageInput, cfg: ImageConfig | null, opts: RunOptions & { maxChars?: number; deadlineMs?: number; perAttemptMs?: number } = {}): Promise<ChainResult> {
  const attempts: Attempt[] = [];
  const deadline = Date.now() + (opts.deadlineMs ?? 52_000);
  const list = chain.length ? chain : DEFAULT_IMAGE_CHAINS[task];
  for (const [i, model] of list.entries()) {
    const left = deadline - Date.now();
    if (left < 5_000) break;
    const ctl = new AbortController();
    // El último modelo de la cadena puede usar todo el tiempo que queda; los demás dejan margen para el respaldo.
    const timer = setTimeout(() => ctl.abort(), i === list.length - 1 ? left : Math.min(left, opts.perAttemptMs ?? 35_000));
    const onAbort = () => ctl.abort();
    opts.signal?.addEventListener("abort", onAbort);
    const t0 = Date.now();
    try {
      const image = await runImageModel(model, task, input, cfg, { ...opts, signal: ctl.signal });
      if (opts.maxChars && image.length > opts.maxChars) throw new ProviderError(413, "retryable", "La imagen salió demasiado grande.");
      attempts.push({ model, ok: true, status: 200, ms: Date.now() - t0 });
      return { image, model, attempts };
    } catch (e) {
      const status = e instanceof ProviderError ? e.status : 0;
      attempts.push({ model, ok: false, status, ms: Date.now() - t0, error: ctl.signal.aborted ? "tiempo agotado" : (e instanceof Error ? e.message : "error").slice(0, 160) });
      // Sin cuenta, sin permiso o URL insegura: afecta a todos los modelos, no tiene sentido seguir.
      if (status === 401 || status === 403 || (e instanceof ProviderError && status === 0 && e.cls === "fatal")) break;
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
/** Compatibilidad: transforma una foto con el modelo normal (con máscara → inpainting). */
export async function transformImage(prompt: string, jpegBytes: Uint8Array, strength: number, signal?: AbortSignal, maskBytes?: Uint8Array, given?: ImageConfig | null): Promise<string> {
  return runImageModel(maskBytes ? INPAINT_MODEL : IMG2IMG_MODEL, maskBytes ? "inpaint" : "edit", { prompt, image: jpegBytes, mask: maskBytes, strength }, given ?? imageConfig(), { signal });
}

/** Limpia el texto que describe la imagen. */
export function cleanPrompt(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 1000) : "";
}
