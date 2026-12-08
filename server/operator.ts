// Lógica pura del «modo operador» (un administrador atiende una conversación en lugar de la IA)
// y del acceso sin límite. Sin Firebase, para poder probarla.

import type { PlanId, PlanLimits } from "./plans.js";

/** Si el panel del administrador deja de enviar señales durante este tiempo, la IA retoma sola. */
export const TAKEOVER_TTL_MS = 90_000;

export interface Takeover { by: string; sinceMs: number; heartbeatMs: number }

export function parseTakeover(v: unknown): Takeover | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  if (typeof t.by !== "string" || typeof t.heartbeatMs !== "number") return null;
  return { by: t.by, sinceMs: typeof t.sinceMs === "number" ? t.sinceMs : t.heartbeatMs, heartbeatMs: t.heartbeatMs };
}

/** Hay una persona atendiendo la conversación y su panel sigue abierto. */
export function isTakeoverActive(v: unknown, nowMs: number): boolean {
  const t = parseTakeover(v);
  return t !== null && nowMs - t.heartbeatMs < TAKEOVER_TTL_MS;
}

/** Límites del administrador y de los usuarios marcados «sin límite»: sin tope de mensajes propios. */
export const UNLIMITED_LIMITS: PlanLimits = {
  messagesPerDay: Number.MAX_SAFE_INTEGER,
  messagesPerMonth: Number.MAX_SAFE_INTEGER,
  maxInputChars: 40000,
  maxOutputTokens: 8192,
  unlimitedMessages: true,
  imagesPerDay: 200 // aun así manda el tope diario global de Mon Pics (MON_IMAGES_PER_DAY)
};

export interface Access { plan: PlanId; limits: PlanLimits; unlimited: boolean }

/**
 * El administrador (y quien él marque «sin límite») usa todos los modelos y no tiene tope de mensajes.
 * OJO: los límites GRATUITOS de cada proveedor se siguen respetando: quitarlos significaría pagar.
 */
export function resolveAccess(opts: { isAdmin: boolean; unlimitedFlag: boolean; plan: PlanId; planLimits: PlanLimits }): Access {
  if (opts.isAdmin) return { plan: "max", limits: UNLIMITED_LIMITS, unlimited: true };
  if (opts.planLimits.unlimitedMessages) {
    // Plan sin tope de mensajes (Max por defecto): conserva sus tamaños de mensaje/respuesta.
    return { plan: opts.plan, unlimited: true, limits: { ...opts.planLimits, messagesPerDay: UNLIMITED_LIMITS.messagesPerDay, messagesPerMonth: UNLIMITED_LIMITS.messagesPerMonth } };
  }
  if (opts.unlimitedFlag) {
    const l = opts.planLimits;
    return {
      plan: opts.plan, unlimited: true,
      limits: { ...UNLIMITED_LIMITS, maxInputChars: Math.max(l.maxInputChars, 16000), maxOutputTokens: Math.max(l.maxOutputTokens, 2048), imagesPerDay: Math.max(l.imagesPerDay, 30) }
    };
  }
  return { plan: opts.plan, limits: opts.planLimits, unlimited: false };
}

/** Texto que escribe el operador (puede llevar encuestas, tarjetas y archivos de código): se recorta. */
export const MAX_OPERATOR_TEXT = 60_000;
export function cleanOperatorText(v: unknown): string {
  return typeof v === "string" ? v.trim().slice(0, MAX_OPERATOR_TEXT) : "";
}

// ── Adjuntos del operador (fotos, audio, video y archivos que manda una persona del equipo) ──
export type AttachmentKind = "image" | "audio" | "video" | "file";
export interface Attachment { name: string; url: string; type: string; size: number; kind: AttachmentKind }

export const MAX_ATTACHMENTS = 10;
/** Los adjuntos en línea (data URL) se guardan dentro del mensaje: Firestore admite ~1 MB por documento. */
export const MAX_INLINE_ATTACHMENT_CHARS = 800_000;
const BLOCKED_INLINE = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|application\/javascript|text\/javascript)$/i;

export function attachmentKind(type: string): AttachmentKind {
  return /^image\//i.test(type) ? "image" : /^audio\//i.test(type) ? "audio" : /^video\//i.test(type) ? "video" : "file";
}

/**
 * Valida los adjuntos que llegan del panel. Solo se aceptan URL https (p. ej. Firebase Storage) o data URL en base64
 * de tipos que no se ejecutan en la página (nunca HTML, SVG ni JavaScript en línea). Devuelve un error legible si algo falla.
 */
export function cleanAttachments(v: unknown): { attachments: Attachment[]; error?: string } {
  if (v === undefined || v === null) return { attachments: [] };
  if (!Array.isArray(v)) return { attachments: [], error: "Los adjuntos no son válidos." };
  if (v.length > MAX_ATTACHMENTS) return { attachments: [], error: `Máximo ${MAX_ATTACHMENTS} adjuntos por mensaje.` };
  const out: Attachment[] = [];
  let inline = 0;
  for (const raw of v) {
    if (!raw || typeof raw !== "object") return { attachments: [], error: "Hay un adjunto no válido." };
    const a = raw as Record<string, unknown>;
    const name = (typeof a.name === "string" ? a.name : "").replace(/[\u0000-\u001f\\/]/g, "_").trim().slice(0, 120) || "archivo";
    const url = typeof a.url === "string" ? a.url.trim() : "";
    let type = (typeof a.type === "string" ? a.type : "").trim().toLowerCase().slice(0, 100);
    if (type && !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(type)) type = "";
    const size = Math.max(0, Math.min(Number.isFinite(Number(a.size)) ? Math.round(Number(a.size)) : 0, 2_000_000_000));
    if (url.startsWith("data:")) {
      const m = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,[A-Za-z0-9+/=]+$/i.exec(url);
      if (!m) return { attachments: [], error: `«${name}» no es un archivo válido.` };
      if (BLOCKED_INLINE.test(m[1])) return { attachments: [], error: `«${name}»: ese tipo de archivo debe subirse a Storage, no en línea.` };
      type = m[1].toLowerCase();
      inline += url.length;
      if (inline > MAX_INLINE_ATTACHMENT_CHARS) return { attachments: [], error: "Los adjuntos sin Storage son demasiado grandes (máx. ~600 KB en total). Configura Firebase Storage para archivos grandes." };
    } else {
      let ok = false;
      try { ok = new URL(url).protocol === "https:"; } catch { ok = false; }
      if (!ok || url.length > 2000) return { attachments: [], error: `«${name}» necesita una dirección https válida.` };
    }
    type = type || "application/octet-stream";
    out.push({ name, url, type, size, kind: attachmentKind(type) });
  }
  return { attachments: out };
}

/** Línea de texto que la IA lee en el historial para saber qué adjuntos envió el equipo (no recibe los archivos). */
export function describeAttachments(list: unknown): string {
  if (!Array.isArray(list) || !list.length) return "";
  const names = list.slice(0, MAX_ATTACHMENTS).map(a => {
    const x = (a ?? {}) as { name?: unknown; kind?: unknown };
    return `${typeof x.name === "string" ? x.name : "archivo"} (${typeof x.kind === "string" ? x.kind : "file"})`;
  });
  return `[Adjuntos enviados: ${names.join(", ")}]`;
}
