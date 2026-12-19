// Avisos al teléfono (Web Push) sin librerías: se firma un VAPID (ES256) con node:crypto y se manda un aviso SIN
// contenido (así no hace falta cifrar nada). El service worker muestra un texto genérico y abre la pestaña indicada.
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";

export interface VapidKeys { publicKey: string; privateJwk: { kty: string; crv: string; x: string; y: string; d: string } }
const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

/** Par de claves P-256 nuevo. publicKey va en formato «sin comprimir» (65 bytes), como lo pide pushManager.subscribe. */
export function newVapidKeys(): VapidKeys {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" }) as VapidKeys["privateJwk"];
  return { publicKey: b64url(Buffer.concat([Buffer.from([4]), fromB64url(jwk.x), fromB64url(jwk.y)])), privateJwk: jwk };
}
export function validVapid(v: unknown): v is VapidKeys {
  const k = v as VapidKeys | null;
  return !!k && typeof k.publicKey === "string" && !!k.privateJwk && typeof k.privateJwk.d === "string" && typeof k.privateJwk.x === "string";
}

/** Encabezado Authorization de VAPID para el servidor de avisos de esa suscripción. */
export function vapidAuth(endpoint: string, keys: VapidKeys, nowMs: number, contact = "https://mon-ia-system.vercel.app"): string {
  const aud = new URL(endpoint).origin;
  const head = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64url(Buffer.from(JSON.stringify({ aud, exp: Math.floor(nowMs / 1000) + 12 * 3600, sub: contact })));
  const key: KeyObject = createPrivateKey({ key: keys.privateJwk, format: "jwk" });
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64url(sig)}, k=${keys.publicKey}`;
}
/** Comprueba una firma (para las pruebas). */
export function verifyVapid(header: string, keys: VapidKeys): boolean {
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header); if (!m) return false;
  const pub = createPublicKey({ key: { kty: "EC", crv: "P-256", x: keys.privateJwk.x, y: keys.privateJwk.y }, format: "jwk" });
  return verify("sha256", Buffer.from(`${m[1]}.${m[2]}`), { key: pub, dsaEncoding: "ieee-p1363" }, fromB64url(m[3])) && m[4] === keys.publicKey;
}

/** Solo direcciones de servidores de avisos conocidos (evita que alguien use Mon IA para llamar a otras direcciones). */
export function allowedEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 800) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com|web\.push\.apple\.com)$/i.test(u.hostname);
  } catch { return false; }
}

/** Manda un aviso vacío. Devuelve "gone" si la suscripción ya no existe (hay que borrarla). */
export async function sendEmptyPush(endpoint: string, keys: VapidKeys, nowMs: number, fetchFn: typeof fetch = fetch): Promise<"ok" | "gone" | "fail"> {
  try {
    const r = await fetchFn(endpoint, { method: "POST", headers: { Authorization: vapidAuth(endpoint, keys, nowMs), TTL: "3600", Urgency: "normal", "Content-Length": "0" }, signal: AbortSignal.timeout(8000) });
    if (r.status === 404 || r.status === 410) return "gone";
    return r.ok ? "ok" : "fail";
  } catch { return "fail"; }
}
