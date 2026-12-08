import { useEffect, useState } from "react";

/** Igual que en el servidor (functions/src/operator.ts): sin señales del panel durante este tiempo, la IA retoma sola. */
export const TAKEOVER_TTL_MS = 90_000;
export const HEARTBEAT_MS = 25_000;

export function isTakeoverActive(t: { heartbeatMs?: number } | null | undefined, nowMs: number): boolean {
  return typeof t?.heartbeatMs === "number" && nowMs - t.heartbeatMs < TAKEOVER_TTL_MS;
}

/** Hora actual que se refresca cada `everyMs` (para que los estados con caducidad se actualicen solos). */
export function useNow(everyMs = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(t); }, [everyMs]);
  return now;
}
