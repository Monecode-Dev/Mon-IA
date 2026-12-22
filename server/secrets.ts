// Mon Secretos: caja de secretos con contraseña.
// El secreto se cifra EN EL NAVEGADOR (PBKDF2 + AES-GCM) con una clave sacada de la contraseña. Al servidor solo llegan:
//  - el secreto ya cifrado (ct + iv) y la sal,
//  - un «verificador» de 32 bytes que también sale de la contraseña (por otro camino que la clave de cifrado).
// El servidor guarda el SHA-256 del verificador y solo entrega el secreto cifrado si le mandan el verificador correcto,
// contando los intentos fallidos y bloqueando por tiempo. Ni la contraseña ni el secreto pasan nunca por el servidor ni por la IA.
// Vive en users/{uid}/vault/{id}: ninguna regla de Firestore lo abre al navegador; solo esta acción lo toca.
import { createHash, timingSafeEqual } from "node:crypto";

export const SECRET_MAX_ITEMS = 30;
export const SECRET_NAME_MAX = 60;
/** El secreto en texto puede tener hasta 2000 caracteres (≤ 8000 bytes UTF-8 + 16 de etiqueta → ~10.7 k en base64). */
export const SECRET_CT_MAX_B64 = 11_000;
export const SECRET_MAX_FAILS = 5;
/** Bloqueos que crecen: 15 min, 1 h, 4 h y después 24 h. */
export const SECRET_LOCKS_MS = [15 * 60_000, 60 * 60_000, 4 * 60 * 60_000, 24 * 60 * 60_000];
/** Mismas iteraciones que usa el navegador (OWASP 2023 para PBKDF2-SHA256). Se guarda por secreto para poder subirlas después. */
export const SECRET_ITER_MIN = 100_000;
export const SECRET_ITER_MAX = 2_000_000;

export interface SecretRecord {
  name: string; salt: string; iv: string; ct: string; iter: number; vhash: string;
  fails: number; lockouts: number; lockUntilMs: number; createdMs: number; lastOpenMs?: number;
}
export interface SecretSummary { id: string; name: string; salt: string; iter: number; createdMs: number; lastOpenMs: number | null; lockedForMs: number; triesLeft: number }

export class SecretError extends Error {
  constructor(public code: "invalid-argument" | "permission-denied" | "resource-exhausted" | "not-found", message: string, public details?: Record<string, unknown>) { super(message); }
}

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
function b64(v: unknown, bytes: number | [number, number], what: string): string {
  const s = typeof v === "string" ? v.trim() : "";
  const [min, max] = Array.isArray(bytes) ? bytes : [bytes, bytes];
  if (!s || s.length > Math.ceil(max / 3) * 4 + 4 || !B64.test(s)) throw new SecretError("invalid-argument", `Dato inválido (${what}).`);
  const n = Buffer.from(s, "base64").length;
  if (n < min || n > max) throw new SecretError("invalid-argument", `Dato inválido (${what}).`);
  return s;
}
export const cleanSecretName = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, SECRET_NAME_MAX);
export const verifierHash = (verifierB64: string) => createHash("sha256").update(Buffer.from(verifierB64, "base64")).digest("hex");

/** Revisa lo que manda el navegador al crear un secreto. Nunca recibe la contraseña ni el texto del secreto. */
export function parseNewSecret(d: Record<string, unknown> | undefined, nowMs: number): SecretRecord {
  const name = cleanSecretName(d?.name);
  if (!name) throw new SecretError("invalid-argument", "Ponle un nombre al secreto (por ejemplo «Caja fuerte»).");
  const iter = Number(d?.iter);
  if (!Number.isInteger(iter) || iter < SECRET_ITER_MIN || iter > SECRET_ITER_MAX) throw new SecretError("invalid-argument", "Dato inválido (iteraciones).");
  const ctLen = typeof d?.ct === "string" ? d.ct.length : 0;
  if (ctLen > SECRET_CT_MAX_B64) throw new SecretError("invalid-argument", "El secreto es demasiado largo (máximo 2000 caracteres).");
  return {
    name, iter,
    salt: b64(d?.salt, 16, "sal"),
    iv: b64(d?.iv, 12, "iv"),
    ct: b64(d?.ct, [17, 8016], "secreto cifrado"),
    vhash: verifierHash(b64(d?.verifier, 32, "verificador")),
    fails: 0, lockouts: 0, lockUntilMs: 0, createdMs: nowMs
  };
}

export function normalizeSecret(raw: unknown): SecretRecord | null {
  const r = (raw && typeof raw === "object" ? raw : null) as Record<string, unknown> | null;
  if (!r || typeof r.ct !== "string" || typeof r.vhash !== "string" || typeof r.salt !== "string" || typeof r.iv !== "string") return null;
  return {
    name: cleanSecretName(r.name) || "Secreto", salt: r.salt, iv: r.iv, ct: r.ct, vhash: r.vhash,
    iter: Number(r.iter) || 600_000, fails: Math.max(0, Number(r.fails) || 0), lockouts: Math.max(0, Number(r.lockouts) || 0),
    lockUntilMs: Number(r.lockUntilMs) || 0, createdMs: Number(r.createdMs) || 0, lastOpenMs: Number(r.lastOpenMs) || undefined
  };
}

export const lockedForMs = (r: SecretRecord, nowMs: number) => Math.max(0, r.lockUntilMs - nowMs);
export function summarize(id: string, r: SecretRecord, nowMs: number): SecretSummary {
  return { id, name: r.name, salt: r.salt, iter: r.iter, createdMs: r.createdMs, lastOpenMs: r.lastOpenMs ?? null, lockedForMs: lockedForMs(r, nowMs), triesLeft: Math.max(0, SECRET_MAX_FAILS - r.fails) };
}

export function waitText(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `${min} minuto${min === 1 ? "" : "s"}`;
  const h = Math.ceil(min / 60);
  return `${h} hora${h === 1 ? "" : "s"}`;
}

/**
 * Intento de abrir un secreto. Devuelve el registro actualizado (para guardarlo) y si fue correcto.
 * Si está bloqueado no compara nada (así no se puede seguir probando mientras dura el bloqueo).
 */
export function tryUnlock(r: SecretRecord, verifierB64: unknown, nowMs: number): { record: SecretRecord; ok: boolean; error?: SecretError } {
  const wait = lockedForMs(r, nowMs);
  if (wait > 0) return { record: r, ok: false, error: new SecretError("resource-exhausted", `Demasiados intentos. Espera ${waitText(wait)} para volver a probar.`, { lockedForMs: wait, triesLeft: 0 }) };
  let given: Buffer;
  try { given = Buffer.from(createHash("sha256").update(Buffer.from(b64(verifierB64, 32, "verificador"), "base64")).digest()); }
  catch { return { record: r, ok: false, error: new SecretError("invalid-argument", "Dato inválido (verificador).") }; }
  const stored = Buffer.from(/^[0-9a-f]{64}$/.test(r.vhash) ? r.vhash : "0".repeat(64), "hex");
  if (timingSafeEqual(given, stored)) return { record: { ...r, fails: 0, lockouts: 0, lockUntilMs: 0, lastOpenMs: nowMs }, ok: true };
  const fails = r.fails + 1;
  if (fails >= SECRET_MAX_FAILS) {
    const lockMs = SECRET_LOCKS_MS[Math.min(r.lockouts, SECRET_LOCKS_MS.length - 1)];
    return {
      record: { ...r, fails: 0, lockouts: r.lockouts + 1, lockUntilMs: nowMs + lockMs }, ok: false,
      error: new SecretError("resource-exhausted", `Contraseña incorrecta. Fallaste ${SECRET_MAX_FAILS} veces: el secreto queda bloqueado ${waitText(lockMs)}.`, { lockedForMs: lockMs, triesLeft: 0 })
    };
  }
  const left = SECRET_MAX_FAILS - fails;
  return { record: { ...r, fails }, ok: false, error: new SecretError("permission-denied", `Contraseña incorrecta. Te quedan ${left} intento${left === 1 ? "" : "s"}.`, { triesLeft: left }) };
}
