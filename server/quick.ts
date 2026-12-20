/**
 * Mensajes rápidos: saludos, gracias, «ok»… No necesitan la enciclopedia, el catálogo de juegos ni esperar
 * 20 segundos a un modelo lento: se responden con los mismos modelos, pero cambiando antes al siguiente si uno no arranca.
 */

import { FIRST_TOKEN_TIMEOUT_MS } from "./adapters.js";

/** Espera hasta la primera palabra en un mensaje rápido (el primer modelo y los siguientes). Nunca más que la espera normal. */
export const QUICK_FIRST_MS = Math.min(8_000, FIRST_TOKEN_TIMEOUT_MS);
export const QUICK_NEXT_MS = Math.min(6_000, FIRST_TOKEN_TIMEOUT_MS);
/** Si el modelo está «pensando» ante un saludo, no se le dan 45 s: como mucho esto. */
export const QUICK_THINKING_MS = Math.min(12_000, FIRST_TOKEN_TIMEOUT_MS * 2);
/** Marca en la lista de saltados: el modelo no arrancó a tiempo para un saludo (no está saturado). */
export const QUICK_SLOW = "lento para un mensaje rápido";
/** Durante este tiempo, los siguientes saludos en el mismo servidor saltan ese modelo lento. */
export const QUICK_SLOW_MS = 10 * 60_000;

const PART = new RegExp("^(?:" + [
  "hola+", "holi+s?", "ola+", "holaa+", "buen[oa]s+", "buen[oa]s (?:d[ií]as|tardes|noches)", "buen d[ií]a", "hey+", "hi", "hello", "saludos",
  "qu[eé] (?:tal|onda|hubo|pasa|m[aá]s)", "c[oó]mo (?:est[aá]s|vas|te va|and[aá]s)", "c[oó]mo est[aá]s mon", "todo bien", "bien", "muy bien",
  "gracias", "muchas gracias", "mil gracias", "ok(?:ay|ey|is)?", "oki", "vale", "listo", "perfecto", "genial", "excelente", "de nada",
  "adi[oó]s", "chao", "chau", "bye", "hasta (?:luego|pronto|ma[nñ]ana)", "nos vemos", "s[ií]", "no", "ja(?:ja)+", "je(?:je)+", "jsjs+"
].join("|") + ")(?: mon(?: ia)?)?$", "u");

/** true si el mensaje es solo charla corta (saludo, gracias, despedida…), sin una pregunta real. */
export function isSmallTalk(text: string): boolean {
  const t = text.normalize("NFC").toLowerCase().trim();
  if (!t || t.length > 60) return false;
  const parts = t
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, " ")
    .split(/[,.!¡?¿;:\n]+/)
    .map(p => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!parts.length) return /\p{Extended_Pictographic}/u.test(t); // solo un emoji (👋, 😊)
  return parts.length <= 3 && parts.every(p => PART.test(p));
}
