import type { PlanId } from "./plans.js";

/** Códigos de campaña que vienen con la app (los anuncian los videos promocionales).
 *  Se crean solos la primera vez que alguien los canjea; el administrador los ve en Admin → Códigos
 *  y puede desactivarlos como cualquier otro. */
export interface BuiltInPromo { plan: PlanId; days: number; maxUses: number; expiresAtMs: number; note: string }

/** Fin del 31 de marzo de 2027, hora de Guatemala (UTC-6). */
export const CAMPAIGN_END_MS = Date.UTC(2027, 3, 1, 5, 59, 59);

export const BUILT_IN_PROMOS: Record<string, BuiltInPromo> = {
  MONPRO7: { plan: "pro", days: 7, maxUses: 100000, expiresAtMs: CAMPAIGN_END_MS, note: "QR de los videos: 7 días del plan Pro" },
  CODING: { plan: "coding", days: 3, maxUses: 100000, expiresAtMs: CAMPAIGN_END_MS, note: "Código de los videos: 3 días del plan Coding" }
};

/** Normaliza lo que escribe la persona: mayúsculas, sin espacios, solo letras, números, - y _. */
export function cleanPromoCode(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40) : "";
}

export function builtInPromo(code: string): BuiltInPromo | null {
  return Object.prototype.hasOwnProperty.call(BUILT_IN_PROMOS, code) ? BUILT_IN_PROMOS[code] : null;
}
