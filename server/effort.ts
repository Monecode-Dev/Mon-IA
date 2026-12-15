// Niveles de esfuerzo (como en Claude): cambian cuánto piensa y escribe la IA.
import { PLAN_ORDER, type PlanId } from "./plans.js";

export type Effort = "bajo" | "medio" | "alto" | "maximo";
export const EFFORTS: Effort[] = ["bajo", "medio", "alto", "maximo"];
export const DEFAULT_EFFORT: Effort = "medio";

/** Plan mínimo de cada nivel: Bajo y Medio para todos, Alto desde Pro, Máximo solo en Max. */
const MIN_PLAN: Record<Effort, PlanId> = { bajo: "free", medio: "free", alto: "pro", maximo: "max" };

export function isEffort(v: unknown): v is Effort { return typeof v === "string" && (EFFORTS as string[]).includes(v); }
export function effortsForPlan(plan: PlanId): Effort[] {
  return EFFORTS.filter(e => PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(MIN_PLAN[e]));
}
export function minPlanForEffort(e: Effort): PlanId { return MIN_PLAN[e]; }

/** Tokens de respuesta según el esfuerzo (nunca más de lo que permite el plan). */
export function effortTokens(e: Effort, planMax: number): number {
  return e === "bajo" ? Math.max(256, Math.round(planMax / 2)) : planMax;
}

/** Instrucción que se añade al sistema según el esfuerzo. */
export function effortInstruction(e: Effort): string {
  switch (e) {
    case "bajo": return "## Esfuerzo: bajo\nResponde rápido, breve y directo. Sin rodeos ni secciones largas.";
    case "medio": return "";
    case "alto": return "## Esfuerzo: alto\nAntes de responder, razona con cuidado paso a paso (en silencio) y revisa tu respuesta. Entrega una respuesta precisa y bien organizada, tan corta como permita la pregunta (usa hojitas o diagramas si hay mucho contenido).";
    case "maximo": return "## Esfuerzo: máximo\nAnaliza a fondo: descompón el problema, considera alternativas y casos límite, verifica cada paso y corrige errores antes de responder. Entrega la respuesta más precisa posible y bien estructurada; el análisis es para ti, la respuesta sigue siendo concisa (usa hojitas o diagramas si hay mucho contenido).";
  }
}
