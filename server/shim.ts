// Adaptador mínimo para que la lógica del servidor (escrita como «funciones invocables») corra en Vercel.
// Reemplaza a firebase-functions: mismo HttpsError, onCall y defineSecret, pero sin Cloud Functions (sin plan Blaze).

export type ErrorCode =
  | "invalid-argument" | "failed-precondition" | "unauthenticated" | "permission-denied" | "not-found"
  | "already-exists" | "resource-exhausted" | "unavailable" | "internal";

const HTTP_STATUS: Record<ErrorCode, number> = {
  "invalid-argument": 400, "failed-precondition": 400, unauthenticated: 401, "permission-denied": 403, "not-found": 404,
  "already-exists": 409, "resource-exhausted": 429, unavailable: 503, internal: 500
};

export class HttpsError extends Error {
  constructor(public code: ErrorCode, message: string, public details?: unknown) { super(message); }
  get httpStatus() { return HTTP_STATUS[this.code] ?? 500; }
}

export interface CallableRequest {
  auth: { uid: string; token: Record<string, unknown> } | null;
  data: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** IP del cliente (solo para limitar a los invitados; se guarda como hash, nunca en claro). */
  ip?: string;
  /** Cabecera Origin del navegador (solo la usa «IA en tu página web» para comprobar el dominio aprobado). */
  origin?: string;
}
export interface CallableResponse { sendChunk: (chunk: unknown) => Promise<boolean> | boolean }
export type Handler = (request: CallableRequest, response?: CallableResponse) => Promise<unknown>;

/** Igual que onCall de firebase-functions: las opciones (memoria, secretos…) no aplican en Vercel y se ignoran. */
export function onCall(a: Handler | object, b?: Handler): Handler {
  return (typeof a === "function" ? a : b) as Handler;
}

/** Secretos: en Vercel son variables de entorno del proyecto (Settings → Environment Variables). */
export function defineSecret(name: string) {
  return { name, value: () => process.env[name] ?? "" };
}
