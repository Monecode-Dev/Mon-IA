// Vincular la app Mon IA de Android con la cuenta de la persona. Lógica pura (sin Firebase) para poder probarla.
// La app guarda un secreto y manda solo su huella (el reto). La web, ya con sesión, pide un código de un solo uso para ese
// reto y se lo pasa a la app. El código solo sirve junto con el secreto: si otra app lo intercepta, no le sirve de nada.
import { createHash, timingSafeEqual } from "node:crypto";

export const LINK_MS = 5 * 60_000;
export const LINKS_PER_DAY = 20;
const B64 = /^[A-Za-z0-9_-]{43}$/;
/** Reto, secreto y código: 32 bytes en base64url. */
export const isLinkValue = (v: unknown): v is string => typeof v === "string" && B64.test(v);
export const challengeOf = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
/** Se guarda la huella del código, nunca el código. */
export const linkId = (code: string) => createHash("sha256").update(`mon-link:${code}`).digest("hex");
/** ¿Este vínculo guardado se puede usar ahora con ese secreto? */
export function linkUsable(doc: { uid?: unknown; challenge?: unknown; expiresAtMs?: unknown } | undefined, verifier: string, nowMs: number): boolean {
  if (!doc || typeof doc.uid !== "string" || !doc.uid || !isLinkValue(doc.challenge) || !isLinkValue(verifier)) return false;
  if (!(Number(doc.expiresAtMs) > nowMs)) return false;
  return timingSafeEqual(Buffer.from(challengeOf(verifier)), Buffer.from(doc.challenge));
}
