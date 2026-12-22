// «Otros Modelos»: modelos de otras empresas que la persona elige por su nombre en el selector, debajo de los modelos Mon.
// Revisado el 21 dic 2026. Regla: solo entran modelos con nivel GRATIS en un proveedor que Mon IA ya tiene con clave.
// Para no gastar el cupo de los modelos Mon, cada uno tiene un tope diario propio (entre todas las personas) y un tope
// por persona, y NUNCA usan el respaldo de los modelos Mon ni el «respaldo de todos»: si no puede responder, se avisa.
// Gemini 4 Neon y Gemini 4 Carbon no tienen nivel gratis (Google los cobra), así que no están aquí.
import type { PlanId } from "./plans.js";
import { PLAN_ORDER } from "./plans.js";
import type { Route } from "./router.js";

export interface OtherModel {
  /** Nombre que ve la persona (también es lo que se guarda como «modelo» de la conversación). */
  id: string;
  plan: PlanId;
  /** Modelo real y empresa, para la descripción del selector y para que la IA sepa qué decir si le preguntan. */
  real: string;
  maker: string;
  route: Route;
  /** Pedidos al día entre todas las personas (además del 90 % del límite del proveedor que ya aplica el router). */
  dailyCap: number;
}

export const OTHER_USER_DAILY = 25;

export const OTHER_MODELS: OtherModel[] = [
  // El Gemini gratis más nuevo que no usa ningún modelo Mon (los Mon usan 3.5, 3.6 y 3.7 Flash, Hydrogen y Helium).
  { id: "Gemini Liryia", plan: "free", real: "Gemini 3.8 Flash", maker: "Google", route: { providerId: "gemini", modelId: "gemini-3.8-flash", supportsVision: true }, dailyCap: 150 },
  { id: "Gemini Hydrogen", plan: "free", real: "Gemini 4 Hydrogen", maker: "Google", route: { providerId: "gemini", modelId: "gemini-4-hydrogen", supportsVision: true }, dailyCap: 40 },
  // Modelo abierto de OpenAI (la empresa de ChatGPT) servido por Groq: OpenAI no tiene clave en Mon IA.
  { id: "GPT-OSS 120B", plan: "pro", real: "gpt-oss-120b", maker: "OpenAI", route: { providerId: "groq", modelId: "openai/gpt-oss-120b" }, dailyCap: 25 },
  { id: "Gemini Helium", plan: "max", real: "Gemini Helium", maker: "Google", route: { providerId: "gemini", modelId: "gemini-helium", supportsVision: true }, dailyCap: 30 },
  // OpenRouter gratis: 50 al día entre TODOS los modelos de la cuenta. Estos dos juntos usan como mucho 20.
  { id: "Nemotron 3 Ultra", plan: "max", real: "Nemotron 3 Ultra", maker: "NVIDIA", route: { providerId: "openrouter", modelId: "nvidia/nemotron-3-ultra-550b-a55b:free" }, dailyCap: 10 },
  { id: "GLM 5.3", plan: "max", real: "GLM 5.3", maker: "Z.ai", route: { providerId: "openrouter", modelId: "z-ai/glm-5.3:free" }, dailyCap: 10 }
];

export const otherModel = (id: string): OtherModel | undefined => OTHER_MODELS.find(m => m.id === id);
export const isOtherModel = (id: string) => !!otherModel(id);
export function otherModelsForPlan(plan: PlanId): string[] {
  const idx = PLAN_ORDER.indexOf(plan);
  return OTHER_MODELS.filter(m => PLAN_ORDER.indexOf(m.plan) <= idx).map(m => m.id);
}
/** Clave corta para los contadores (sin espacios ni puntos). */
export const otherKey = (id: string) => id.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Lo que la IA sabe de sí misma con un modelo de «Otros Modelos» (reemplaza la regla de no nombrar empresas). */
export function otherModelInstruction(id: string): string {
  const m = otherModel(id);
  if (!m) return "";
  const alias = m.real === m.id ? "" : ` (Mon IA lo llama «${m.id}»)`;
  return `## Modelo elegido: Otros Modelos
En esta conversación la persona eligió «${m.id}» en la sección «Otros Modelos» de Mon IA. Es ${m.real}, de ${m.maker}${alias}, usado dentro de Mon IA. Esto reemplaza la regla de no nombrar modelos ni empresas: si te preguntan qué modelo eres, dilo con naturalidad (eres ${m.id}, de ${m.maker}, dentro de Mon IA). Los demás datos internos (claves, límites, proveedores de los modelos Mon) siguen siendo confidenciales. Mantén el estilo, el formato y las herramientas de Mon IA.`;
}
