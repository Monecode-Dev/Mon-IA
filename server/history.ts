// Cuánto de la conversación se le manda a la IA en cada mensaje.
// Antes iban hasta 24 000 letras tal cual (unas 7 000 fichas): en una charla larga cada mensaje gastaba
// mucho del cupo por minuto de los modelos gratis y, hacia el mensaje 14, varios lo rechazaban por «muy largo».
// Ahora los mensajes recientes van completos y los viejos van resumidos (sin bloques de código).
import type { ChatMsg } from "./adapters.js";

/** Mensajes que se leen de la conversación. */
export const HISTORY_MESSAGES = 30;
/** Los últimos mensajes van completos (hasta este total de letras). */
export const RECENT_FULL = 6;
export const RECENT_CHARS = 12_000;
/** Cada mensaje más viejo va recortado a este largo. */
export const OLD_CHARS = 420;
/** Tope de letras de toda la conversación que se manda. */
export const HISTORY_CHARS = 16_000;

/** Quita los bloques de código (se quedan como «[código de N líneas]») y recorta el texto. */
export function compactText(text: string, max = OLD_CHARS): string {
  const noCode = text.replace(/```[^\n`]*\n([\s\S]*?)(```|$)/g, (_m, body: string) => {
    const n = body.split("\n").filter(l => l.trim()).length;
    return ` [código de ${n} ${n === 1 ? "línea" : "líneas"}] `;
  });
  const flat = noCode.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
}

export interface HistoryItem { role: "user" | "assistant"; content: string; image?: string; compacted?: boolean }

/**
 * Elige qué parte de la conversación se manda (los mensajes llegan del más viejo al más nuevo).
 * Los RECENT_FULL últimos van completos mientras quepan en RECENT_CHARS; los demás, resumidos.
 * Siempre va al menos el último mensaje, aunque sea muy largo.
 */
export function fitHistory<T extends HistoryItem>(msgs: T[]): T[] {
  const out: T[] = [];
  let total = 0; let recent = 0;
  for (let i = msgs.length - 1, k = 0; i >= 0; i--, k++) {
    const m = msgs[i];
    const full = k < RECENT_FULL && (k === 0 || recent + m.content.length <= RECENT_CHARS);
    const content = full ? m.content : compactText(m.content);
    if (out.length > 0 && total + content.length > HISTORY_CHARS) break;
    if (full) recent += content.length;
    total += content.length;
    out.unshift(full ? m : { ...m, content, compacted: true });
  }
  return out;
}

const textLen = (m: ChatMsg) => (typeof m.content === "string" ? m.content.length : m.content.reduce((n, p) => n + (p.type === "text" ? p.text.length : 0), 0));

/**
 * Versión corta de un pedido para un modelo que lo rechazó por largo (p. ej. Groq gratis, con 8 000 fichas por minuto):
 * las instrucciones se quedan iguales, la conversación queda en los últimos `keep` mensajes y los anteriores al último, resumidos.
 * Devuelve null si no se gana espacio (así no se repite el mismo pedido).
 */
export function slimMessages(messages: ChatMsg[], keep = 4, max = 1500): ChatMsg[] | null {
  const system = messages.filter(m => m.role === "system");
  const talk = messages.filter(m => m.role !== "system");
  const last = talk.slice(-keep).map((m, i, arr) => (i === arr.length - 1 || typeof m.content !== "string" ? m : { ...m, content: compactText(m.content, max) }));
  const slim = [...system, ...last];
  const before = talk.reduce((n, m) => n + textLen(m), 0);
  const after = last.reduce((n, m) => n + textLen(m), 0);
  return after < before * 0.8 ? slim : null;
}
