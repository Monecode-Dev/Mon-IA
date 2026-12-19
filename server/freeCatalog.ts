// Catálogo de proveedores GRATIS revisado a mano (18 dic 2026) y la lógica pura de la «configuración automática» del panel.
// Regla: solo entra aquí lo que es gratis SIN tarjeta y cuyas condiciones permiten ofrecerlo dentro de Mon IA (que cobra planes).
// Los límites oficiales se copian de la documentación del proveedor; donde el proveedor no publica cifras se ponen
// números conservadores y se dice. Mon IA además se detiene al 90 % de cada límite (router.ts → SAFETY_RATIO).
import { NON_CHAT_MODEL, cooldownKey, hasAnyLimit, type QuotaLimits, type Route } from "./router.js";

export const CATALOG_CHECKED = "2026-12-19";

export interface ProviderPreset {
  /** Límites del proveedor (por modelo, salvo que pooled sea true). */
  limits: QuotaLimits;
  /** true = las cifras salen de la documentación oficial; false = conservadoras porque el proveedor no las publica. */
  official: boolean;
  /** Límites propios de algunos modelos (id exacto del modelo). */
  modelLimits?: Record<string, QuotaLimits>;
  /** Solo estos modelos son gratis (el resto del proveedor cobra). */
  freeModels?: string[];
  /** El límite es de toda la cuenta (todos los modelos juntos), no de cada modelo. */
  pooled?: boolean;
  /** La autoconfiguración puede marcarlo como gratis y activarlo si hay clave (términos revisados el CATALOG_CHECKED). */
  autoConfirm: boolean;
  /** Ya no tiene nada gratis: se marca «exige facturación» y nunca se usa. */
  requiresBilling?: boolean;
  note: string;
  restrictions: string;
}

export const PROVIDER_PRESETS: Record<string, ProviderPreset> = {
  gemini: {
    limits: { rpm: 10, rpd: 250 }, official: false, autoConfirm: true,
    // Gemini Helium (18 dic 2026): Google confirma que está en el nivel gratis, pero no publica su límite. Se arranca con poco.
    modelLimits: { "gemini-helium": { rpm: 5, rpd: 100 } },
    note: "Google ya no publica las cifras del nivel gratis en su documentación: las muestra en AI Studio → Rate limit. Estas son conservadoras; si tu consola dice más, puedes subirlas.",
    restrictions: "Nivel gratis de la API de Gemini: Google puede usar los datos para mejorar sus productos. Los modelos «pro» y de video no tienen cupo gratis: la autoconfiguración no los usa."
  },
  groq: {
    limits: { rpm: 10, rpd: 100, tpd: 200_000 }, official: true, autoConfirm: true,
    note: "Docs de Groq (Rate limits, plan gratis, dic 2026): 10 por minuto, 100 por día y 200 mil tokens al día por modelo.",
    restrictions: "Plan gratis sin tarjeta. Los modelos de voz (orpheus) y guardias no sirven para chat."
  },
  openrouter: {
    limits: { rpm: 20, rpd: 50 }, official: true, pooled: true, autoConfirm: true,
    note: "Docs de OpenRouter (Limits): modelos «:free» 20 por minuto y 50 al día entre todos (1000 al día solo si se compraron créditos, que Mon IA no hace).",
    restrictions: "Solo modelos con «:free». El límite diario es de toda la cuenta."
  },
  zai: {
    limits: { rpm: 20, rpd: 1000 }, official: false, pooled: true, autoConfirm: true,
    freeModels: ["glm-4.7-flash", "glm-4.5-flash", "glm-4.6v-flash"],
    note: "Precios oficiales de Z.ai: GLM-4.7-Flash, GLM-4.5-Flash y GLM-4.6V-Flash son «Free». Z.ai no publica el límite: se usan 20 por minuto y 1000 al día, y se pausa solo si responde 429.",
    restrictions: "Solo los tres modelos Flash gratis (GLM-4.7-FlashX y los demás cobran: Mon IA nunca los usa). Los datos se procesan fuera de Guatemala."
  },
  cerebras: {
    limits: { rpm: 5, tpd: 1_000_000 }, official: true, autoConfirm: false,
    modelLimits: { "qwen-3.8-27b": { rpm: 300 } },
    note: "Docs de Cerebras (dic 2026): ahora es una prueba con 5 USD de crédito. Cuando se acabe responderá «pago requerido» y Mon IA lo bloquea solo, sin cobrar.",
    restrictions: "No es gratis para siempre: solo mientras dure el crédito de prueba."
  },
  mistral: {
    limits: { rpm: 30, rpd: 2000 }, official: false, autoConfirm: false,
    note: "Plan Experiment de Mistral: gratis con teléfono verificado, sin tarjeta. Mistral no publica las cifras: revísalas en su consola (Limits). Estas son conservadoras.",
    restrictions: "Mistral puede usar los pedidos del plan Experiment para entrenar. Si responde «pago requerido», Mon IA lo vuelve a probar cada 30 minutos y al guardar una clave nueva."
  },
  sambanova: {
    limits: {}, official: true, autoConfirm: false, requiresBilling: true,
    note: "Desde el 14 de agosto de 2026 SambaNova quitó el crédito gratis: ahora pide tarjeta y comprar créditos antes del primer pedido.",
    restrictions: "Ya no tiene nada gratis. Queda apagado para que nunca cobre."
  }
};

/** Proveedores de búsqueda web gratis (Mon Sources y Mon Pulse). El cupo es mensual y Mon IA se para al 90 %. */
export const SEARCH_PRESETS = {
  tavily: { perMonth: 1000, note: "Docs de Tavily: 1000 créditos gratis cada mes, sin tarjeta; una búsqueda básica gasta 1. 100 por minuto." },
  exa: { perMonth: 1000, note: "Precios de Exa: 10 USD gratis cada mes (se renuevan el día 1), sin tarjeta. Mon IA cuenta cada búsqueda como 1 centavo para no pasarse." }
} as const;

export interface ProviderDocLike {
  enabled?: boolean; freeTierConfirmed?: boolean; requiresBilling?: boolean; status?: string;
  limits?: QuotaLimits; modelLimits?: Record<string, QuotaLimits> | null; freeModels?: string[] | null; pooledQuota?: boolean;
  freeLimitNote?: string; restrictions?: string; models?: string[];
}

const UNSET_NOTE = /^(|Sin verificar\..*)$/s;
/** Menor de dos límites (el más seguro); un límite que falta no gana. */
const minLimit = (a?: number | null, b?: number | null) => (a && b ? Math.min(a, b) : (a || b || undefined));

/**
 * Cambios que la autoconfiguración hace en un proveedor. No pisa lo que el administrador escribió:
 * con cifras oficiales deja el MENOR entre lo suyo y lo oficial; con cifras conservadoras solo rellena lo vacío.
 * Activa el proveedor únicamente si tiene clave, el catálogo lo permite y no está bloqueado por cobro.
 */
export function presetPatch(id: string, doc: ProviderDocLike, hasKey: boolean): { patch: Record<string, unknown>; summary: string } {
  const p = PROVIDER_PRESETS[id];
  if (!p) return { patch: {}, summary: "Sin datos en el catálogo: se deja como está." };
  if (p.requiresBilling) {
    return { patch: { requiresBilling: true, enabled: false, freeLimitNote: p.note, restrictions: p.restrictions }, summary: "Ya no es gratis: queda apagado para que nunca cobre." };
  }
  const cur = doc.limits ?? {};
  const limits: QuotaLimits = {};
  for (const k of ["rpm", "rpd", "tpd", "rpmo"] as const) {
    const v = p.official ? minLimit(cur[k], p.limits[k]) : (cur[k] || p.limits[k] || undefined);
    if (typeof v === "number" && v > 0) limits[k] = v;
  }
  const modelLimits: Record<string, QuotaLimits> = { ...(doc.modelLimits ?? {}) };
  for (const [m, l] of Object.entries(p.modelLimits ?? {})) if (!hasAnyLimit(modelLimits[cooldownKey(m)] ?? {})) modelLimits[cooldownKey(m)] = l;
  const patch: Record<string, unknown> = { limits, modelLimits, freeModels: p.freeModels ?? [], pooledQuota: p.pooled === true };
  if (UNSET_NOTE.test(doc.freeLimitNote ?? "")) patch.freeLimitNote = p.note;
  if (!(doc.restrictions ?? "").trim()) patch.restrictions = p.restrictions;
  const confirmed = doc.freeTierConfirmed === true || p.autoConfirm;
  if (p.autoConfirm && !doc.freeTierConfirmed) patch.freeTierConfirmed = true;
  const blocked = doc.status === "disabled_billing" || doc.requiresBilling === true;
  const canOn = hasKey && confirmed && !blocked && hasAnyLimit(limits);
  if (canOn && !doc.enabled) patch.enabled = true;
  const summary = !hasKey ? "Falta su clave: se dejaron los límites listos."
    : blocked ? (doc.requiresBilling ? "Marcado como «exige facturación»: no se usa." : "Bloqueado por cobro: Mon IA lo vuelve a probar solo cada 30 minutos.")
    : !confirmed ? "Tiene clave, pero sus condiciones no permiten activarlo solo: revísalo y confírmalo tú."
    : canOn ? (doc.enabled ? "Activo, con límites seguros." : "Activado con límites seguros.") : "Listo.";
  return { patch, summary };
}

// ───────── Modelos Mon: qué modelo real conviene a cada uno ─────────
export type MonRole = "fast" | "general" | "smart" | "vision" | "code" | "thinking";
export const MON_ROLES: Record<string, MonRole> = {
  "Mon-5.5": "general", "Mon-5.3-flash": "fast", "Mon-6.3-smart": "smart", "Mon-7.5": "general", "Mon-2.4-Picture": "vision",
  "Mon-7.7": "code", "Mon-6.8-Code": "code", "Mon-10.2-Thinking": "thinking", "Mon-9.8-code": "code"
};
/** Preferencias por papel: el primer patrón que coincide da más puntos. */
const PREFS: Record<MonRole, RegExp[]> = {
  fast: [/gemini-helium/, /gemini-[\d.]+-flash-lite/, /glm-4\.5-flash$/, /gpt-oss-20b/, /llama-3\.1-8b/, /gemma-3n|gemma-3-(4|12)b/, /ministral|mistral-small/, /gemini-[\d.]+-flash(?!-lite)/, /glm-4\.7-flash$/],
  general: [/gemini-helium/, /gemini-[\d.]+-flash(?!-lite)/, /glm-4\.7-flash$/, /gpt-oss-120b/, /llama-3\.3-70b|llama-4/, /qwen-?3/, /mistral-(medium|small)/, /deepseek/, /gemma-3-27b/, /gemini-[\d.]+-flash-lite/, /glm-4\.5-flash$/],
  smart: [/gpt-oss-120b/, /glm-4\.7-flash$/, /gemini-[\d.]+-flash(?!-lite)/, /qwen-?3/, /deepseek/, /llama-3\.3-70b|llama-4/, /mistral-medium/],
  vision: [/gemini-helium/, /gemini-[\d.]+-flash(?!-lite)/, /glm-4\.6v-flash$/, /gemini-[\d.]+-flash-lite/, /pixtral|mistral-(small|medium)/, /llama-4/, /-vl\b|vision/],
  code: [/qwen.*coder|devstral|codestral/, /gemini-helium/, /gpt-oss-120b/, /glm-4\.7-flash$/, /gemini-[\d.]+-flash(?!-lite)/, /deepseek/, /qwen-?3/, /llama-3\.3-70b/],
  thinking: [/deepseek-r1|qwq|thinking/, /gpt-oss-120b/, /glm-4\.7-flash$/, /qwen-?3/, /gemini-[\d.]+-flash(?!-lite)/]
};
/** Modelos que nunca se ponen solos: de pago sin cupo gratis, vista previa inestable o que no son de chat. */
const NEVER = /(^|[\/-])(pro|preview|exp|experimental|ultra)([\/.-]|$)|flashx|-customtools|safeguard|guard/i;
const VISION_HINT = /gemini-helium|gemini-[\d.]+-flash|glm-4\.6v|pixtral|llama-4|-vl\b|vision/i;

export interface Candidate { providerId: string; modelId: string }
export function roleScore(role: MonRole, modelId: string): number {
  const id = modelId.toLowerCase();
  if (NON_CHAT_MODEL.test(id) || NEVER.test(id)) return 0;
  const prefs = PREFS[role];
  const i = prefs.findIndex(r => r.test(id));
  return i < 0 ? 0 : prefs.length - i;
}
export const looksVision = (modelId: string) => VISION_HINT.test(modelId);

/**
 * Elige hasta `max` rutas para un papel: la mejor como principal y las siguientes como respaldos,
 * alternando proveedores para repartir la carga (si uno llega a su límite, el respaldo es de otro).
 * Para «vision» solo entran modelos cuya visión se probó (visionOk).
 */
export function pickRoutes(role: MonRole, cands: Candidate[], visionOk: Set<string> = new Set(), max = 4): Route[] {
  const key = (c: Candidate) => `${c.providerId}/${c.modelId}`;
  const scored = cands
    .filter(c => role !== "vision" || visionOk.has(key(c)))
    .map(c => ({ c, s: roleScore(role, c.modelId) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || a.c.modelId.localeCompare(b.c.modelId));
  const out: Candidate[] = []; const used = new Set<string>();
  // 1.ª vuelta: un modelo por proveedor (reparto). 2.ª vuelta: rellena con los que queden.
  for (const x of scored) if (out.length < max && !used.has(x.c.providerId)) { out.push(x.c); used.add(x.c.providerId); }
  for (const x of scored) if (out.length < max && !out.includes(x.c)) out.push(x.c);
  return out.map(c => ({ providerId: c.providerId, modelId: c.modelId, ...(visionOk.has(key(c)) ? { supportsVision: true } : {}) }));
}
