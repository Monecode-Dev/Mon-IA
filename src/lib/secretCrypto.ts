// Mon Secretos (navegador, sin dependencias para poder probarlo con node): cifra y descifra los secretos con la contraseña de la persona.
// La contraseña y el texto del secreto NUNCA salen del dispositivo ni pasan por la IA:
//  contraseña + sal --PBKDF2-SHA256 (600 000 vueltas)--> llave maestra --HKDF--> llave AES-GCM (cifra el secreto)
//                                                                         └-HKDF--> verificador (el servidor guarda su SHA-256)
// Sin la contraseña no se puede descifrar ni conseguir el verificador; el servidor limita los intentos.

export const SECRET_ITER = 600_000;
export const SECRET_TEXT_MAX = 2000;
export const SECRET_PASS_MIN = 6;
const AAD = new TextEncoder().encode("mon-ia-secreto-v1");

export interface SecretSummary { id: string; name: string; salt: string; iter: number; createdMs: number; lastOpenMs: number | null; lockedForMs: number; triesLeft: number }

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("Este navegador no permite cifrar (abre Mon IA con https en un navegador actualizado).");
  return s;
};
export function toB64(bytes: Uint8Array): string { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
export function fromB64(s: string): Uint8Array<ArrayBuffer> { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
const rand = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/** De la contraseña salen dos cosas independientes: la llave para cifrar y el verificador que se manda al servidor. */
export async function deriveKeys(password: string, saltB64: string, iter: number): Promise<{ key: CryptoKey; verifier: string }> {
  const s = subtle();
  const pass = await s.importKey("raw", new TextEncoder().encode(password.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const master = await s.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromB64(saltB64), iterations: iter }, pass, 256);
  const hk = await s.importKey("raw", master, "HKDF", false, ["deriveBits", "deriveKey"]);
  const key = await s.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new TextEncoder().encode("mon-secreto:cifrar") }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const ver = await s.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new TextEncoder().encode("mon-secreto:verificar") }, hk, 256);
  return { key, verifier: toB64(new Uint8Array(ver)) };
}

/** Cifra el secreto. Devuelve solo lo que el servidor puede guardar (nada de esto revela el secreto ni la contraseña). */
export async function sealSecret(text: string, password: string, iter = SECRET_ITER): Promise<{ salt: string; iv: string; ct: string; verifier: string; iter: number }> {
  const salt = toB64(rand(16)); const iv = rand(12);
  const { key, verifier } = await deriveKeys(password, salt, iter);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: AAD }, key, new TextEncoder().encode(text)));
  return { salt, iv: toB64(iv), ct: toB64(ct), verifier, iter };
}

export async function openSecret(key: CryptoKey, ivB64: string, ctB64: string): Promise<string> {
  const pt = await subtle().decrypt({ name: "AES-GCM", iv: fromB64(ivB64), additionalData: AAD }, key, fromB64(ctB64));
  return new TextDecoder().decode(pt);
}

/** Qué tan fuerte es la contraseña (solo orientativo). */
export function passwordStrength(p: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (p.length < SECRET_PASS_MIN) return { score: 0, label: `Muy corta (mínimo ${SECRET_PASS_MIN})` };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length;
  if (/^(.)\1+$/.test(p) || /^(123456|1234567|12345678|123456789|password|contraseña|qwerty|111111|000000|abc123)$/i.test(p)) return { score: 0, label: "Muy fácil de adivinar" };
  if (p.length >= 12 && kinds >= 3 || p.length >= 16) return { score: 3, label: "Fuerte" };
  if (p.length >= 8 && kinds >= 2) return { score: 2, label: "Buena" };
  return { score: 1, label: "Débil" };
}

// ── Detectar en el chat que la persona quiere guardar o ver un secreto (antes de enviar nada a la IA) ──
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export type SecretIntent = { kind: "save"; text: string; name: string } | { kind: "open"; hint: string; onlyIfSaved: boolean };

const SAVE = /(?:^|[\s,¡!¿.])(?:guardame|guarda|guardes|guardar|guardarme|guardarias|guardarlo|anota(?:me|r)?|esconde(?:me|r)?|protege(?:me|r)?|resguarda(?:me|r)?|save|keep)\b[^.?!\n]{0,40}?\b(?:un|este|esto|mi|el|a|my|this)?\s*(?:secreto|secret)\b/;
const TELL = /\b(?:te (?:voy a )?(?:cuento|contar|digo|decir)|tengo|quiero contarte|quiero decirte)\s+(?:un|mi)\s+secreto\b/;
const OPEN_VERB = String.raw`\b(?:dime|decime|di|muestrame|mostrar|ensename|recuerdame|dame|abre|abrir|ver|veo|revela(?:me)?|lee(?:me)?|cual(?:es)? (?:es|son|era|eran)|que (?:es|era|dice)|show(?: me)?|tell me|open)\b[^.?!\n]{0,25}?`;
/** «dime MI secreto»: seguro que habla de un secreto guardado. */
const OPEN_MINE = new RegExp(`${OPEN_VERB}\\b(?:mis?|my)\\s+(?:secretos?|secrets?)\\b|\\b(?:mis|my) (?:secretos|secrets)\\b`);
/** «dime EL secreto de …»: solo cuenta si coincide con el nombre de un secreto guardado («el secreto del éxito» no). */
const OPEN_THE = new RegExp(`${OPEN_VERB}\\b(?:el|los|the)\\s+(?:secretos?|secrets?)\\b`);
const HOWTO = /^(?:como|por que|porque|que es|que significa|es bueno|es malo|deberia|how|why|what is)\b/;

/** Devuelve qué quiere hacer la persona con un secreto, o null si el mensaje no trata de eso. */
export function detectSecretIntent(message: string): SecretIntent | null {
  const raw = message.trim();
  if (!raw || raw.length > 2500 || raw.startsWith("/")) return null;
  const f = fold(raw).replace(/^[¡!¿\s]+/, "");
  if (HOWTO.test(f)) return null;
  if (SAVE.test(` ${f}`) || TELL.test(f)) {
    // «guárdame un secreto: la caja es 1234» → el texto después de «:» ya va al cuadro (sigue sin salir del dispositivo).
    const colon = raw.search(/[:：]/);
    const text = colon >= 0 ? raw.slice(colon + 1).trim().slice(0, SECRET_TEXT_MAX) : "";
    const named = /\b(?:llamado|que se llame|con el nombre|nombre)\s+[«"“']?([^:«»"“”'\n]{2,40})/i.exec(colon >= 0 ? raw.slice(0, colon) : raw);
    return { kind: "save", text, name: named ? named[1].trim() : "" };
  }
  const mine = OPEN_MINE.test(f);
  if (mine || OPEN_THE.test(f)) {
    const after = /secre(?:tos?|ts?)\s+(?:de(?:l| la| los| las)?|sobre|llamado|que se llama|of|about|for)?\s*([^?.!\n]{2,40})/i.exec(f);
    const hint = after ? after[1].trim() : "";
    if (!mine && !hint) return null;
    return { kind: "open", hint, onlyIfSaved: !mine };
  }
  return null;
}

/** El secreto cuyo nombre mejor coincide con lo que pidió la persona («dime mi secreto del cumpleaños»). */
export function matchSecret<T extends { name: string }>(items: T[], hint: string): T | null {
  const h = fold(hint).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length > 2);
  if (!h.length) return items.length === 1 ? items[0] : null;
  let best: T | null = null; let bestScore = 0;
  for (const it of items) { const n = fold(it.name); const score = h.filter(w => n.includes(w)).length; if (score > bestScore) { best = it; bestScore = score; } }
  return best;
}
