// Fuente única de verdad de planes en el backend. Los precios y nombres vienen
// de la especificación del creador. Los LÍMITES son valores iniciales propuestos
// y se pueden sobrescribir desde Firestore (config/planLimits) en el panel admin.

export type PlanId = "free" | "pro" | "coding" | "max";
export const PLAN_ORDER: PlanId[] = ["free", "pro", "coding", "max"];

export const PLAN_PRICE_Q: Record<PlanId, number> = { free: 0, pro: 12, coding: 17, max: 23 };

// Modelos NUEVOS que aporta cada plan (los planes superiores incluyen los inferiores).
const PLAN_OWN_MODELS: Record<PlanId, string[]> = {
  free: ["Mon-5.5", "Mon-5.3-flash", "Mon-6.3-smart"],
  pro: ["Mon-7.5", "Mon-2.4-Picture"],
  coding: ["Mon-7.7", "Mon-6.8-Code"],
  max: ["Mon-10.2-Thinking", "Mon-9.8-code"]
};
export const DEFAULT_MODEL = "Mon-5.5";
export const ALL_MON_MODELS = PLAN_ORDER.flatMap(p => PLAN_OWN_MODELS[p]);

/** Modelos Mon que crea el dueño en el panel (config/public.customModels). Se cargan con la configuración. */
export interface CustomMonModel { id: string; info: string; plan: PlanId; enabled: boolean }
export const CUSTOM_ID_RE = /^Mon-[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;
let CUSTOM: CustomMonModel[] = [];
export function normalizeCustomModels(raw: unknown): CustomMonModel[] {
  const seen = new Set<string>(ALL_MON_MODELS.map(m => m.toLowerCase()));
  return (Array.isArray(raw) ? raw : []).slice(0, 30).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const id = typeof o.id === "string" ? o.id.trim() : "";
    return { id, info: typeof o.info === "string" ? o.info.replace(/\s+/g, " ").trim().slice(0, 120) : "", plan: isPlanId(o.plan) ? o.plan : "free" as PlanId, enabled: o.enabled !== false };
  }).filter(m => CUSTOM_ID_RE.test(m.id) && !seen.has(m.id.toLowerCase()) && !!seen.add(m.id.toLowerCase()));
}
export function setCustomModels(list: CustomMonModel[]) { CUSTOM = list.filter(m => m.enabled); }
/** Todos los modelos Mon que existen ahora (los fijos y los creados en el panel). */
export function allMonModels(): string[] { return [...ALL_MON_MODELS, ...CUSTOM.map(m => m.id)]; }
export const isMonModel = (m: string) => ALL_MON_MODELS.includes(m) || CUSTOM.some(c => c.id === m);

export function modelsForPlan(plan: PlanId): string[] {
  const idx = PLAN_ORDER.indexOf(plan);
  return [...PLAN_ORDER.slice(0, idx + 1).flatMap(p => PLAN_OWN_MODELS[p]), ...CUSTOM.filter(m => PLAN_ORDER.indexOf(m.plan) <= idx).map(m => m.id)];
}
export function hasMonCode(plan: PlanId): boolean {
  return PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf("coding");
}

export interface PlanLimits {
  messagesPerDay: number;
  messagesPerWeek: number;
  maxInputChars: number; // por mensaje
  maxOutputTokens: number; // por respuesta
  /** Sin tope de mensajes (día/semana se ignoran). Los límites gratuitos de los proveedores siguen aplicando. */
  unlimitedMessages: boolean;
  /** Imágenes de Mon Pics al día. */
  imagesPerDay: number;
}

// Valores iniciales PROPUESTOS (no verificados contra cuotas reales). Ajustables en el panel → Consumo.
// Cada plan da más que el anterior; Max no tiene tope de mensajes.
export const DEFAULT_PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: { messagesPerDay: 150, messagesPerWeek: 1000, maxInputChars: 12000, maxOutputTokens: 2048, unlimitedMessages: false, imagesPerDay: 5 },
  pro: { messagesPerDay: 900, messagesPerWeek: 5500, maxInputChars: 32000, maxOutputTokens: 6144, unlimitedMessages: false, imagesPerDay: 40 },
  coding: { messagesPerDay: 1500, messagesPerWeek: 9000, maxInputChars: 40000, maxOutputTokens: 8192, unlimitedMessages: false, imagesPerDay: 40 },
  max: { messagesPerDay: 2500, messagesPerWeek: 15000, maxInputChars: 48000, maxOutputTokens: 8192, unlimitedMessages: true, imagesPerDay: 100 }
};

/**
 * Límites guardados en el panel sobre los valores iniciales. Antes el tope era mensual: si lo guardado solo
 * trae «messagesPerMonth», se convierte a semanal (un cuarto) para no regalar ni quitar mensajes.
 */
export function mergePlanLimits(base: PlanLimits, saved: unknown): PlanLimits {
  const o = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 1 ? Math.round(v) : undefined);
  const week = num(o.messagesPerWeek) ?? (num(o.messagesPerMonth) !== undefined ? Math.max(1, Math.round(num(o.messagesPerMonth)! / 4)) : undefined);
  return {
    messagesPerDay: num(o.messagesPerDay) ?? base.messagesPerDay,
    messagesPerWeek: week ?? base.messagesPerWeek,
    maxInputChars: num(o.maxInputChars) ?? base.maxInputChars,
    maxOutputTokens: num(o.maxOutputTokens) ?? base.maxOutputTokens,
    unlimitedMessages: typeof o.unlimitedMessages === "boolean" ? o.unlimitedMessages : base.unlimitedMessages,
    imagesPerDay: typeof o.imagesPerDay === "number" && Number.isFinite(o.imagesPerDay) && o.imagesPerDay >= 0 ? Math.round(o.imagesPerDay) : base.imagesPerDay
  };
}

export function isPlanId(v: unknown): v is PlanId {
  return typeof v === "string" && (PLAN_ORDER as string[]).includes(v);
}

/** Plan efectivo: si venció, vuelve a gratis. */
/** El mejor de dos planes (por ejemplo, el plan pagado y una compensación del soporte). */
export function betterPlan(a: PlanId, b: PlanId): PlanId {
  return PLAN_ORDER.indexOf(a) >= PLAN_ORDER.indexOf(b) ? a : b;
}
export function effectivePlan(plan: unknown, expiresAtMs: number | null, nowMs: number): PlanId {
  if (!isPlanId(plan) || plan === "free") return "free";
  if (expiresAtMs === null || expiresAtMs <= nowMs) return "free";
  return plan;
}
