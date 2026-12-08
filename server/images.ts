// Generación de imágenes (Mon Pics) con Cloudflare Workers AI: plan gratuito de 10 000 «neuronas» al día, sin tarjeta.
import { ProviderError } from "./adapters.js";
import { classifyHttpError } from "./router.js";

export const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
/** Modelo para transformar una foto (imagen + texto). Devuelve la imagen como binario PNG. */
export const IMG2IMG_MODEL = "@cf/runwayml/stable-diffusion-v1-5-img2img";
/** Modelo para cambiar SOLO la zona seleccionada (máscara blanca = zona a cambiar). */
export const INPAINT_MODEL = "@cf/runwayml/stable-diffusion-v1-5-inpainting";

export interface ImageConfig { accountId: string; token: string; base: string }
/** Configuración de Cloudflare: los valores llegan del servidor (Vercel o claves guardadas en el panel). */
export function imageConfig(v: { accountId?: string; token?: string } = { accountId: process.env.CLOUDFLARE_ACCOUNT_ID, token: process.env.CLOUDFLARE_AI_TOKEN }): ImageConfig | null {
  const accountId = (v.accountId ?? "").trim();
  const token = (v.token ?? "").trim();
  const base = (process.env.CLOUDFLARE_AI_BASE ?? "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
  return accountId && token && token !== "DISABLED" ? { accountId, token, base } : null;
}

/** Devuelve la imagen como data URL JPEG. Lanza ProviderError con la clase del error HTTP. */
export async function generateImage(prompt: string, signal?: AbortSignal, given?: ImageConfig | null): Promise<string> {
  const cfg = given ?? imageConfig();
  if (!cfg) throw new ProviderError(0, "fatal", "Mon Pics no está configurado.");
  if (!/^https:\/\//.test(cfg.base)) throw new ProviderError(0, "fatal", "La URL de Cloudflare debe usar https.");
  const res = await fetch(`${cfg.base}/accounts/${encodeURIComponent(cfg.accountId)}/ai/run/${IMAGE_MODEL}`, {
    method: "POST", signal,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, steps: 4 })
  });
  if (!res.ok) throw new ProviderError(res.status, classifyHttpError(res.status), `Cloudflare respondió con HTTP ${res.status}.`);
  const json = await res.json().catch(() => null) as { result?: { image?: unknown }; success?: boolean } | null;
  const b64 = json?.result?.image;
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
  return `data:image/jpeg;base64,${b64}`;
}

/** Transforma una foto según el texto. strength: 0.2 (poco) a 0.9 (mucho). Acepta respuesta binaria o JSON. */
export async function transformImage(prompt: string, jpegBytes: Uint8Array, strength: number, signal?: AbortSignal, maskBytes?: Uint8Array, given?: ImageConfig | null): Promise<string> {
  const cfg = given ?? imageConfig();
  if (!cfg) throw new ProviderError(0, "fatal", "Mon Pics no está configurado.");
  if (!/^https:\/\//.test(cfg.base)) throw new ProviderError(0, "fatal", "La URL de Cloudflare debe usar https.");
  const res = await fetch(`${cfg.base}/accounts/${encodeURIComponent(cfg.accountId)}/ai/run/${maskBytes ? INPAINT_MODEL : IMG2IMG_MODEL}`, {
    method: "POST", signal,
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, image: Array.from(jpegBytes), ...(maskBytes ? { mask: Array.from(maskBytes) } : {}), strength: Math.min(0.9, Math.max(0.2, strength)), num_steps: 20 })
  });
  if (!res.ok) throw new ProviderError(res.status, classifyHttpError(res.status), `Cloudflare respondió con HTTP ${res.status}.`);
  const type = res.headers.get("content-type") ?? "";
  if (type.startsWith("image/")) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
    return `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
  }
  const json = await res.json().catch(() => null) as { result?: { image?: unknown } } | null;
  const b64 = json?.result?.image;
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new ProviderError(502, "retryable", "Cloudflare no devolvió una imagen.");
  return `data:image/png;base64,${b64}`;
}

/** Limpia el texto que describe la imagen. */
export function cleanPrompt(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 1000) : "";
}
