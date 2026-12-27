import type { Plan } from "./types";

// Nombres y precios acordados con el creador. El backend aplica las mismas reglas de acceso.
export const PLANS: Plan[] = [
  { id: "free", name: "Gratis", monthlyPriceQ: 0, models: ["Mon-5.5", "Mon-5.3-flash", "Mon-6.3-smart"],
    features: ["Chat con texto y archivos", "150 mensajes al día", "Esfuerzo bajo y medio", "5 imágenes al día en Mon Pics", "Historial sincronizado"] },
  { id: "pro", name: "Pro", monthlyPriceQ: 12, models: ["Mon-7.5", "Mon-2.4-Picture"],
    features: ["Incluye todo lo de Gratis", "900 mensajes al día", "Mon-2.4-Picture: mira tus fotos y te ayuda con imágenes", "40 imágenes al día en Mon Pics", "Esfuerzo alto", "Mensajes y respuestas más largos"] },
  { id: "coding", name: "Coding", monthlyPriceQ: 17, models: ["Mon-7.7", "Mon-6.8-Code"],
    features: ["Incluye todo lo de Pro", "Mon Code: crea páginas, apps y juegos", "Modelos especiales para programar", "1500 mensajes al día"] },
  { id: "max", name: "Max", monthlyPriceQ: 23, models: ["Mon-10.2-Thinking", "Mon-9.8-code"],
    features: ["Incluye todo lo anterior", "Mensajes ilimitados", "Esfuerzo máximo", "100 imágenes al día en Mon Pics", "Todos los modelos de Mon, incluido el que razona a fondo"] }
];
export const ORDER = ["free", "pro", "coding", "max"] as const;
export const ALL_MODELS = PLANS.flatMap(p => p.models);
const BASE_MODELS = PLANS.map(p => [...p.models]); const BASE_ALL = [...ALL_MODELS];
export const isBuiltInModel = (m: string) => BASE_ALL.includes(m);

/** Modelos Mon creados por el dueño en el panel (config/public.customModels). */
export interface CustomModel { id: string; info: string; plan: (typeof ORDER)[number]; enabled: boolean }
export const CUSTOM_ID_RE = /^Mon-[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;
export function cleanCustomModels(raw: unknown): CustomModel[] {
  const seen = new Set(BASE_ALL.map(m => m.toLowerCase()));
  return (Array.isArray(raw) ? raw : []).slice(0, 30).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { id: typeof o.id === "string" ? o.id.trim() : "", info: typeof o.info === "string" ? o.info.slice(0, 120) : "", plan: (ORDER as readonly string[]).includes(String(o.plan)) ? o.plan as CustomModel["plan"] : "free", enabled: o.enabled !== false };
  }).filter(m => CUSTOM_ID_RE.test(m.id) && !seen.has(m.id.toLowerCase()) && !!seen.add(m.id.toLowerCase()));
}
let customKey = "";
/** Suma los modelos del panel a las listas de cada plan (las listas se cambian en su lugar para que toda la app los vea). */
export function applyCustomModels(list: CustomModel[]): boolean {
  const on = list.filter(m => m.enabled); const key = JSON.stringify(on);
  if (key === customKey) return false; customKey = key;
  PLANS.forEach((p, i) => { p.models.splice(0, p.models.length, ...BASE_MODELS[i], ...on.filter(m => m.plan === p.id).map(m => m.id)); });
  ALL_MODELS.splice(0, ALL_MODELS.length, ...PLANS.flatMap(p => p.models));
  for (const k of Object.keys(MODEL_INFO)) if (!BASE_ALL.includes(k)) delete MODEL_INFO[k];
  for (const m of on) MODEL_INFO[m.id] = m.info || "Modelo Mon";
  return true;
}
export function modelsForPlan(plan: string): string[] {
  const i = Math.max(ORDER.indexOf(plan as (typeof ORDER)[number]), 0);
  return PLANS.slice(0, i + 1).flatMap(p => p.models);
}
export function planOfModel(model: string): Plan | undefined { return PLANS.find(p => p.models.includes(model)); }
export const DEFAULT_MODEL = "Mon-5.5";
/** Descripción corta de cada modelo (se muestra en el selector). */
export const MODEL_INFO: Record<string, string> = {
  "Mon-5.5": "Rápido y equilibrado para el día a día",
  "Mon-5.3-flash": "El más veloz, para respuestas cortas",
  "Mon-6.3-smart": "Piensa mejor las preguntas difíciles",
  "Mon-7.5": "Más capaz para tareas largas y detalladas",
  "Mon-2.4-Picture": "Mira tus fotos y te ayuda con imágenes",
  "Mon-7.7": "Fuerte para programar y explicar código",
  "Mon-6.8-Code": "Especialista en código para Mon Code",
  "Mon-10.2-Thinking": "Razona a fondo los problemas difíciles",
  "Mon-9.8-code": "El más fuerte de Mon para proyectos de código grandes"
};

export interface PlanLimits { messagesPerDay: number; messagesPerWeek: number; maxInputChars: number; maxOutputTokens: number; unlimitedMessages: boolean; imagesPerDay: number }
/** Copia de los valores iniciales del servidor (functions/src/plans.ts). Lo guardado en config/planLimits los reemplaza. */
export const DEFAULT_PLAN_LIMITS: Record<(typeof ORDER)[number], PlanLimits> = {
  free: { messagesPerDay: 150, messagesPerWeek: 1000, maxInputChars: 12000, maxOutputTokens: 2048, unlimitedMessages: false, imagesPerDay: 5 },
  pro: { messagesPerDay: 900, messagesPerWeek: 5500, maxInputChars: 32000, maxOutputTokens: 6144, unlimitedMessages: false, imagesPerDay: 40 },
  coding: { messagesPerDay: 1500, messagesPerWeek: 9000, maxInputChars: 40000, maxOutputTokens: 8192, unlimitedMessages: false, imagesPerDay: 40 },
  max: { messagesPerDay: 2500, messagesPerWeek: 15000, maxInputChars: 48000, maxOutputTokens: 8192, unlimitedMessages: true, imagesPerDay: 100 }
};

/** Niveles de esfuerzo (igual que el servidor: server/effort.ts). */
export const EFFORTS = [
  { id: "bajo", name: "Bajo", desc: "Respuestas rápidas y cortas", plan: "free" },
  { id: "medio", name: "Medio", desc: "Equilibrado para el día a día", plan: "free" },
  { id: "alto", name: "Alto", desc: "Piensa con más cuidado", plan: "pro" },
  { id: "maximo", name: "Máximo", desc: "Analiza a fondo, la mejor calidad", plan: "max" }
] as const;
export type EffortId = (typeof EFFORTS)[number]["id"];
export function effortsForPlan(plan: string): EffortId[] {
  const i = Math.max(ORDER.indexOf(plan as (typeof ORDER)[number]), 0);
  return EFFORTS.filter(e => ORDER.indexOf(e.plan) <= i).map(e => e.id);
}
export const hasMonCode = (plan: string) => ORDER.indexOf(plan as (typeof ORDER)[number]) >= ORDER.indexOf("coding");

/** Igual que en el servidor (server/plans.ts): un tope mensual viejo guardado en el panel pasa a semanal (un cuarto). */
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
