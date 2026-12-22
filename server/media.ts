// Mon Videos y Mon Música: proveedores externos (Google Veo, fal.ai, Runway). Lógica pura y comprobable.
// Las claves NUNCA salen del servidor: se leen de Vercel o del almacén privado del panel.

export type VideoProvider = "veo" | "fal" | "runway";
export type MediaKind = "video" | "music";

export interface MediaStep { provider: VideoProvider; model: string }
export interface MediaSettings {
  video: { enabled: boolean; provider: VideoProvider; veoModel: string; falModel: string; runwayModel: string; /** Videos con un modelo de video real (de pago, por ejemplo Veo con la clave de Gemini). Apagado: animación gratis. */ real: boolean };
  music: { enabled: boolean; falModel: string };
  perDay: { guest: number; free: number; paid: number };
  /** Modelo principal y respaldos, en orden: si uno falla o no tiene clave, se usa el siguiente. */
  videoChain: MediaStep[];
  /** Editar videos (fal.ai): principal y respaldos. */
  editChain: string[]; editEnabled: boolean;
  musicChain: string[];
  /** Video a partir de una foto de referencia, y música a partir de una canción (referencia o editar). */
  imageChain: string[]; remixChain: string[];
  /** Modelos Mon para Mon 3D y /judge, y modelos de Gemini para /investigar (el primero es el principal). */
  tools: { model3d: string[]; judge: string[]; research: string[] };
}

export const DEFAULT_MEDIA: MediaSettings = {
  video: { enabled: true, provider: "fal", veoModel: "veo-3.0-fast-generate-001", falModel: "fal-ai/veo3/fast", runwayModel: "gen4.5", real: false },
  music: { enabled: true, falModel: "fal-ai/lyria2" },
  perDay: { guest: 1, free: 2, paid: 10 },
  videoChain: [{ provider: "fal", model: "fal-ai/veo3/fast" }],
  editChain: ["google/gemini-omni-flash/edit"], editEnabled: true,
  musicChain: ["fal-ai/lyria2"],
  imageChain: ["fal-ai/veo3.1/fast/image-to-video"], remixChain: ["fal-ai/ace-step/audio-to-audio"],
  tools: { model3d: [], judge: [], research: [] }
};
export const MAX_CHAIN = 5;

/** Claves que piden estas secciones (se guardan en «Manual y instalación» del panel o en Vercel). */
export const MEDIA_KEYS: Record<VideoProvider, string> = { veo: "GEMINI_API_KEY", fal: "FAL_KEY", runway: "RUNWAY_API_KEY" };

const MODEL_RE = /^[a-z0-9][a-z0-9._/-]{1,119}$/i;
const model = (v: unknown, def: string) => (typeof v === "string" && MODEL_RE.test(v.trim()) && !v.includes("..") ? v.trim() : def);
const num = (v: unknown, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : def);

const isProvider = (v: unknown): v is VideoProvider => v === "veo" || v === "fal" || v === "runway";
/** Lista de modelos sin repetidos ni vacíos (máximo MAX_CHAIN). */
function modelList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map(x => model(x, "")).filter(Boolean))].slice(0, MAX_CHAIN);
}

export function normalizeMedia(raw: unknown): MediaSettings {
  const base = normalizeMediaBase(raw);
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const chain = (Array.isArray(r.videoChain) ? r.videoChain : []).map(x => x as Record<string, unknown>)
    .map(x => ({ provider: isProvider(x?.provider) ? x.provider : null, model: model(x?.model, "") }))
    .filter((x): x is MediaStep => !!x.provider && !!x.model && !seen.has(`${x.provider}|${x.model}`) && !!seen.add(`${x.provider}|${x.model}`)).slice(0, MAX_CHAIN);
  // Configuraciones guardadas antes de existir la cadena: el proveedor elegido pasa a ser el principal.
  const legacy: MediaStep = { provider: base.video.provider, model: base.video.provider === "fal" ? base.video.falModel : base.video.provider === "runway" ? base.video.runwayModel : base.video.veoModel };
  const t = (r.tools && typeof r.tools === "object" ? r.tools : {}) as Record<string, unknown>;
  const edit = modelList(r.editChain); const music = modelList(r.musicChain);
  return {
    ...base,
    videoChain: chain.length ? chain : [legacy],
    editChain: Array.isArray(r.editChain) ? edit : DEFAULT_MEDIA.editChain,
    editEnabled: r.editEnabled !== false,
    musicChain: music.length ? music : [base.music.falModel],
    imageChain: Array.isArray(r.imageChain) ? modelList(r.imageChain) : DEFAULT_MEDIA.imageChain,
    remixChain: Array.isArray(r.remixChain) ? modelList(r.remixChain) : DEFAULT_MEDIA.remixChain,
    tools: { model3d: modelList(t.model3d), judge: modelList(t.judge), research: modelList(t.research) }
  };
}

function normalizeMediaBase(raw: unknown): Pick<MediaSettings, "video" | "music" | "perDay"> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const v = r.video ?? {}; const m = r.music ?? {}; const p = r.perDay ?? {};
  const provider = v.provider === "veo" || v.provider === "runway" || v.provider === "fal" ? v.provider : DEFAULT_MEDIA.video.provider;
  return {
    video: {
      enabled: v.enabled !== false, provider, real: v.real === true,
      veoModel: model(v.veoModel, DEFAULT_MEDIA.video.veoModel),
      falModel: model(v.falModel, DEFAULT_MEDIA.video.falModel),
      runwayModel: model(v.runwayModel, DEFAULT_MEDIA.video.runwayModel)
    },
    music: { enabled: m.enabled !== false, falModel: model(m.falModel, DEFAULT_MEDIA.music.falModel) },
    perDay: { guest: num(p.guest, DEFAULT_MEDIA.perDay.guest), free: num(p.free, DEFAULT_MEDIA.perDay.free), paid: num(p.paid, DEFAULT_MEDIA.perDay.paid) }
  };
}

/** Busca la URL del resultado en la respuesta de cualquier modelo (cada uno la pone en un sitio distinto). */
export function findMediaUrl(out: unknown, kind: MediaKind): string | null {
  const ext = kind === "video" ? /\.(mp4|webm|mov)(\?|$)/i : /\.(mp3|wav|ogg|m4a|flac)(\?|$)/i;
  const keys = kind === "video" ? ["video", "videos", "output"] : ["audio", "audio_file", "audio_url", "output"];
  const seen = new Set<unknown>();
  const httpsUrl = (s: unknown) => typeof s === "string" && /^https:\/\/[^\s"'<>]+$/.test(s) ? s : null;
  let fallback: string | null = null;
  const walk = (o: unknown, depth: number, hinted: boolean): string | null => {
    if (depth > 6 || o === null || o === undefined || seen.has(o)) return null;
    const u = httpsUrl(o);
    if (u) { if (ext.test(u) || hinted) return u; fallback ??= u; return null; }
    if (typeof o !== "object") return null;
    seen.add(o);
    if (Array.isArray(o)) { for (const x of o) { const f = walk(x, depth + 1, hinted); if (f) return f; } return null; }
    const rec = o as Record<string, unknown>;
    for (const k of keys) if (k in rec) { const f = walk(rec[k], depth + 1, true); if (f) return f; }
    if (hinted && typeof rec.url === "string") { const f = httpsUrl(rec.url); if (f) return f; }
    for (const [k, x] of Object.entries(rec)) if (!keys.includes(k)) { const f = walk(x, depth + 1, false); if (f) return f; }
    return null;
  };
  return walk(out, 0, false) ?? fallback;
}

export function cleanPrompt(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim().slice(0, 900);
  return s.length >= 4 ? s : null;
}

/** Cuerpo para enviar a cada proveedor. */
export function videoRequest(provider: VideoProvider, modelId: string, prompt: string, vertical: boolean) {
  if (provider === "fal") return { url: `https://queue.fal.run/${modelId}`, body: { prompt, aspect_ratio: vertical ? "9:16" : "16:9" } };
  if (provider === "runway") return { url: "https://api.dev.runwayml.com/v1/text_to_video", body: { model: modelId, promptText: prompt.slice(0, 1000), ratio: vertical ? "720:1280" : "1280:720", duration: 5 } };
  return { url: `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:predictLongRunning`, body: { instances: [{ prompt }], parameters: { aspectRatio: vertical ? "9:16" : "16:9" } } };
}
/** Editar un video (Gemini Omni Flash en fal.ai y modelos parecidos): instrucción + URL o data URI del video. */
export function editRequest(modelId: string, prompt: string, videoUrl: string) {
  const keep = /igual|same/i.test(prompt) ? "" : " Mantén todo lo demás igual.";
  return { url: `https://queue.fal.run/${modelId}`, body: { prompt: `${prompt}${keep}`.slice(0, 1000), video_url: videoUrl } };
}
/** Video que se puede mandar a editar: https público o un archivo subido como data URI (máx. ~3 MB). */
export function cleanVideoSource(v: unknown): string | null {
  if (typeof v !== "string") return null;
  if (/^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 4_300_000) return v;
  try { const u = new URL(v); return u.protocol === "https:" && v.length <= 2000 && !/^(localhost|127\.|10\.|192\.168\.)/.test(u.hostname) ? u.toString() : null; } catch { return null; }
}
/** Foto o canción de referencia: https público o archivo subido como data URI (máx. ~3 MB). */
export function cleanUpload(v: unknown, type: "image" | "audio"): string | null {
  if (typeof v !== "string") return null;
  const re = type === "image" ? /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/ : /^data:audio\/(mpeg|mp3|wav|x-wav|wave|ogg|mp4|x-m4a|aac|webm|flac);base64,[A-Za-z0-9+/=]+$/;
  if (re.test(v) && v.length <= 4_300_000) return v;
  try { const u = new URL(v); return u.protocol === "https:" && v.length <= 2000 && !/^(localhost|127\.|10\.|192\.168\.)/.test(u.hostname) ? u.toString() : null; } catch { return null; }
}
/** Video que parte de una foto (Veo 3.1 image-to-video en fal.ai y parecidos). */
export function imageRequest(modelId: string, prompt: string, imageUrl: string, vertical: boolean) {
  return { url: `https://queue.fal.run/${modelId}`, body: { prompt, image_url: imageUrl, aspect_ratio: vertical ? "9:16" : "auto" } };
}
/** Canción nueva a partir de otra (ACE-Step audio-to-audio en fal.ai): la descripción pasa como estilo. */
export function remixRequest(modelId: string, prompt: string, audioUrl: string) {
  return { url: `https://queue.fal.run/${modelId}`, body: { audio_url: audioUrl, tags: prompt.slice(0, 300), prompt: prompt.slice(0, 300), original_tags: "song, music", edit_mode: "remix" } };
}
export function musicRequest(modelId: string, prompt: string) {
  return { url: `https://queue.fal.run/${modelId}`, body: { prompt } };
}

/** Solo seguimos URLs de estado de los mismos proveedores (nunca una URL cualquiera guardada). */
export function safeProviderUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  try {
    const p = new URL(u);
    return p.protocol === "https:" && ["queue.fal.run", "api.dev.runwayml.com", "generativelanguage.googleapis.com"].includes(p.hostname) ? p.toString() : null;
  } catch { return null; }
}

/** Veo: nombre de la operación → URL de estado. */
export function veoOperationUrl(name: unknown): string | null {
  return typeof name === "string" && /^models\/[a-z0-9.-]+\/operations\/[a-z0-9_-]+$/i.test(name) ? `https://generativelanguage.googleapis.com/v1beta/${name}` : null;
}

export interface GeminiModel { id: string; name: string; methods: string[]; video: boolean; image: boolean; audio: boolean }
/** Lista de modelos de la clave de Gemini (respuesta de /v1beta/models), con lo que sabe hacer cada uno. */
export function parseGeminiModels(pages: unknown[]): GeminiModel[] {
  const out = new Map<string, GeminiModel>();
  for (const pg of pages) {
    const list = (pg && typeof pg === "object" ? (pg as { models?: unknown }).models : null);
    for (const m of Array.isArray(list) ? list : []) {
      const o = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
      const id = String(o.name ?? "").replace(/^models\//, "");
      if (!MODEL_RE.test(id) || id.includes("..") || out.has(id)) continue;
      const methods = (Array.isArray(o.supportedGenerationMethods) ? o.supportedGenerationMethods : []).map(String).slice(0, 12);
      const video = methods.includes("predictLongRunning") && /veo|video/i.test(id);
      out.set(id, { id, name: String(o.displayName ?? id).slice(0, 80), methods, video, image: /image|imagen|nano-banana/i.test(id), audio: /tts|audio|lyria|live/i.test(id) });
    }
  }
  return [...out.values()].sort((a, b) => Number(b.video) - Number(a.video) || a.id.localeCompare(b.id));
}
