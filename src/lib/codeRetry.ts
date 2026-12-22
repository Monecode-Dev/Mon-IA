// Mon Code: cuándo vale la pena reintentar solo una llamada al agente (pieza pura).
// Cortes a la mitad, modelos gratis ocupados o el servidor que tardó: sí (el mensaje se devuelve al fallar).
// Límite de tu plan, plan sin Mon Code, mantenimiento, sin internet o algo inválido: no, eso hay que decírtelo.

export interface RetryInfo { code?: string; details?: unknown; name?: string }
/** Modelos ocupados: hasta 5 reintentos (unos 2 minutos de paciencia) antes de pararse; antes eran 2 y el trabajo se detenía a medias. */
export const MAX_AGENT_RETRIES = 5;
const MAX_SERVER_RETRIES = 3;
const BUSY_WAITS = [6_000, 12_000, 20_000, 30_000, 30_000];

/** Milisegundos a esperar antes del reintento número `attempt` (0, 1…), o null si no se debe reintentar. */
export function retryDelay(e: RetryInfo, attempt: number, now = Date.now()): number | null {
  if (attempt >= MAX_AGENT_RETRIES || e.name === "AbortError") return null;
  const kind = (e.details as { kind?: string; retryAtMs?: number } | undefined)?.kind;
  const retryAt = (e.details as { retryAtMs?: number } | undefined)?.retryAtMs;
  if (kind === "offline" || kind === "maintenance") return null;
  if (e.code === "functions/resource-exhausted") {
    if (kind !== "providers") return null; // límite de tu plan o de la demo
    const wait = typeof retryAt === "number" ? retryAt - now : 0;
    return Math.min(30_000, Math.max(6_000, wait, BUSY_WAITS[attempt] ?? 30_000));
  }
  if (e.code === "functions/unavailable" || e.code === "functions/deadline-exceeded") return attempt >= MAX_SERVER_RETRIES ? null : [3_000, 9_000, 15_000][attempt];
  if (e.code === "functions/internal" && !kind) return attempt ? null : 4_000;
  return null;
}
/** Frase para el estado mientras espera. */
export const retryNote = (e: RetryInfo, attempt: number) =>
  `${(e.details as { kind?: string } | undefined)?.kind === "partial" ? "La respuesta se cortó" : e.code === "functions/resource-exhausted" ? "Los modelos están ocupados" : "El servidor no respondió bien"}: lo intento otra vez (${attempt + 1} de ${MAX_AGENT_RETRIES})`;
