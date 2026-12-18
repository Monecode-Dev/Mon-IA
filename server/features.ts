// Mon Platform Intelligence: qué funciones nuevas están encendidas y desde qué plan se usan.
// Vive en config/public.features (lo edita el administrador en el panel → Plataforma).
// Las que cuestan dinero al dueño (búsqueda web de Pulse y Sources, comparaciones de Open Lab) vienen APAGADAS.
import { PLAN_ORDER, type PlanId } from "./plans.js";

export const FEATURE_IDS = ["artifacts", "background", "memory", "steps", "spaces", "flow", "graph", "extensions", "codeEvolution", "multiverse", "routines", "sources", "pulse", "openLab", "voice", "voiceCloud", "games", "minimons"] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];
export interface FeatureRule { on: boolean; plan: PlanId; adminOnly: boolean }
export interface FeaturesConfig {
  rules: Record<FeatureId, FeatureRule>;
  /** Modelo de Gemini que hace la búsqueda con fuentes (Pulse y Sources). Cada búsqueda puede cobrar en Google. */
  searchModel: string;
  /** Máximo de búsquedas web al día entre todos (protege la cuenta del dueño). */
  searchPerDay: number;
  /** Comandos globales que el administrador agrega a la paleta (Ctrl+K): abren un chat con ese texto. */
  commands: { name: string; prompt: string }[];
}
export const FEATURE_LABEL: Record<FeatureId, string> = {
  artifacts: "Artefactos en el chat", background: "Trabajo en segundo plano", memory: "Mon Memoria", steps: "Historial de pasos",
  spaces: "Espacios compartidos", flow: "Mon Flow", graph: "Mon Knowledge Graph", extensions: "Extensiones y tienda",
  codeEvolution: "Mon Code Evolution", multiverse: "Herramientas unificadas", routines: "Rutinas de Mon Duet",
  sources: "Mon Sources (búsqueda con fuentes)", pulse: "Mon Pulse (actualidad)", openLab: "Mon Open Lab (comparar modelos)",
  voice: "Modo voz", voiceCloud: "Voz natural de la nube en el modo voz", games: "Mon Games (Mon juega juegos publicados)", minimons: "Mínimons de Mon Duet"
};
/** Las tres que gastan llamadas o búsquedas pagadas quedan apagadas hasta que el dueño las encienda. */
export const COSTLY: FeatureId[] = ["sources", "pulse", "openLab", "voiceCloud"];
const DEFAULT_PLAN: Partial<Record<FeatureId, PlanId>> = { routines: "pro", minimons: "pro", sources: "pro", pulse: "pro", openLab: "max" };
export const DEFAULT_FEATURES: FeaturesConfig = {
  rules: Object.fromEntries(FEATURE_IDS.map(id => [id, { on: !COSTLY.includes(id), plan: DEFAULT_PLAN[id] ?? "free", adminOnly: false }])) as Record<FeatureId, FeatureRule>,
  searchModel: "gemini-3.8-flash", searchPerDay: 100, commands: []
};
const isPlan = (v: unknown): v is PlanId => typeof v === "string" && (PLAN_ORDER as string[]).includes(v);

export function normalizeFeatures(raw: unknown): FeaturesConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rules = (r.rules && typeof r.rules === "object" ? r.rules : {}) as Record<string, unknown>;
  const out = {} as Record<FeatureId, FeatureRule>;
  for (const id of FEATURE_IDS) {
    const x = (rules[id] && typeof rules[id] === "object" ? rules[id] : {}) as Record<string, unknown>;
    const d = DEFAULT_FEATURES.rules[id];
    out[id] = { on: typeof x.on === "boolean" ? x.on : d.on, plan: isPlan(x.plan) ? x.plan : d.plan, adminOnly: x.adminOnly === true };
  }
  const requestedModel = typeof r.searchModel === "string" && /^[a-z0-9][a-z0-9.-]{2,60}$/i.test(r.searchModel.trim()) ? r.searchModel.trim() : DEFAULT_FEATURES.searchModel;
  const model = /^gemini-2\.(?:0|5)-(?:flash|pro)(?:$|-)/i.test(requestedModel) ? DEFAULT_FEATURES.searchModel : requestedModel;
  const n = Number(r.searchPerDay);
  const commands = (Array.isArray(r.commands) ? r.commands : []).slice(0, 20).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { name: String(o.name ?? "").replace(/[\r\n]/g, " ").trim().slice(0, 40), prompt: String(o.prompt ?? "").trim().slice(0, 600) };
  }).filter(c => c.name && c.prompt);
  return { rules: out, searchModel: model, searchPerDay: Number.isFinite(n) ? Math.max(0, Math.min(5000, Math.round(n))) : DEFAULT_FEATURES.searchPerDay, commands };
}

export type FeatureCheck = { ok: true } | { ok: false; reason: "off" | "admin" | "plan"; plan?: PlanId };
/** ¿Puede esta persona usar la función? El administrador siempre puede (aunque esté apagada, para probarla). */
export function canUse(f: FeaturesConfig, id: FeatureId, plan: PlanId, isAdmin: boolean): FeatureCheck {
  if (isAdmin) return { ok: true };
  const r = f.rules[id];
  if (!r.on) return { ok: false, reason: "off" };
  if (r.adminOnly) return { ok: false, reason: "admin" };
  if (PLAN_ORDER.indexOf(plan) < PLAN_ORDER.indexOf(r.plan)) return { ok: false, reason: "plan", plan: r.plan };
  return { ok: true };
}
export function featureMessage(id: FeatureId, c: Exclude<FeatureCheck, { ok: true }>): string {
  const name = FEATURE_LABEL[id];
  if (c.reason === "off") return `${name} está apagado por el administrador en este momento.`;
  if (c.reason === "admin") return `${name} todavía está en prueba y solo lo usa el equipo de Mon IA.`;
  const label = { free: "Gratis", pro: "Pro", coding: "Coding", max: "Max" }[c.plan ?? "pro"];
  return `${name} está en el plan ${label} o superior.`;
}
