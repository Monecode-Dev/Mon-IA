// Lógica pura del enrutador gratuito: sin red ni Firestore, para poder probarla.
// REGLA: nunca se elige un proveedor/modelo que no esté confirmado como gratuito.

export interface QuotaLimits {
  rpm?: number | null; // solicitudes por minuto
  rpd?: number | null; // solicitudes por día
  tpd?: number | null; // tokens por día
  rpmo?: number | null; // solicitudes por mes (planes gratis que se renuevan cada mes)
}

/**
 * Margen de seguridad: Mon IA se detiene al 90 % de cada límite declarado (por minuto, día y mes) y pasa al respaldo.
 * Así el proveedor nunca llega a su tope real y no bloquea la cuenta (lo que pasó con SambaNova y Mistral).
 */
export const SAFETY_RATIO = 0.9;
export function safeCap(limit: number | null | undefined): number | null {
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) return null;
  return Math.max(1, Math.floor(limit * SAFETY_RATIO));
}

export interface ProviderConfig {
  id: string;
  enabled: boolean;
  /** El creador confirmó en la consola del proveedor que este uso es gratuito, sin facturación. */
  freeTierConfirmed: boolean;
  /** Si el proveedor exige tarjeta/facturación, no se usa en modo gratuito. */
  requiresBilling: boolean;
  limits: QuotaLimits;
  status?: "ok" | "disabled_billing" | "error";
  cooldownUntilMs?: number | null;
  /** Pausa por MODELO (clave: cooldownKey(modelId)). Un modelo saturado no frena a los demás del mismo proveedor. */
  modelCooldowns?: Record<string, number> | null;
  baseUrl?: string;
  /** Huella (SHA-256 corto) de la clave que recibió el 402. Si la clave cambia, se vuelve a probar de inmediato. */
  billingKeyFp?: string | null;
  /** Última vez que se probó un proveedor bloqueado por cobro. */
  billingCheckAtMs?: number | null;
  /** Límites propios de un modelo (clave: cooldownKey(modelId)); si no hay, se usan los del proveedor. */
  modelLimits?: Record<string, QuotaLimits> | null;
  /** Solo estos modelos son gratis en este proveedor (p. ej. los «Flash» de Z.ai). Vacío = sin lista. */
  freeModels?: string[] | null;
  /** El cupo es de toda la cuenta (todos los modelos juntos), no de cada modelo. */
  pooledQuota?: boolean;
}

/** Límites que se aplican a un modelo: los suyos si el administrador (o la autoconfiguración) los puso; si no, los del proveedor. */
export function limitsFor(p: ProviderConfig, modelId: string): QuotaLimits {
  const own = p.modelLimits?.[cooldownKey(modelId)];
  return own && hasAnyLimit(own) ? own : p.limits;
}

/** Cada cuánto se vuelve a probar un proveedor bloqueado por cobro (402), por si ya se pagó o se cambió la clave. */
export const BILLING_RECHECK_MS = 30 * 60_000;

/**
 * ¿Toca volver a probar un proveedor bloqueado por cobro? Sí cuando la clave cambió (otra cuenta) o pasaron 30 minutos.
 * Nunca si el administrador marcó que exige facturación, no confirmó el nivel gratuito o no declaró límites.
 * Un 402 no cobra nada: probar de nuevo es gratis y, si responde, el proveedor vuelve solo.
 */
export function shouldRecheckBilling(p: ProviderConfig, keyFp: string, nowMs: number): boolean {
  if (p.status !== "disabled_billing") return false;
  if (p.requiresBilling || !p.freeTierConfirmed || !hasAnyLimit(p.limits)) return false;
  if (p.billingKeyFp && keyFp && p.billingKeyFp !== keyFp) return true;
  return (p.billingCheckAtMs ?? 0) + BILLING_RECHECK_MS <= nowMs;
}

/** Si TODOS los modelos están ocupados y uno se libera en ≤ 10 s, conviene esperar y reintentar en vez de dar error. */
export const BUSY_WAIT_MAX_MS = 10_000;
export function busyWaitMs(retryAtMs: number | null | undefined, nowMs: number): number | null {
  if (typeof retryAtMs !== "number" || !Number.isFinite(retryAtMs)) return null;
  const wait = retryAtMs - nowMs;
  if (wait > BUSY_WAIT_MAX_MS) return null;
  return Math.max(500, wait + 250);
}

/**
 * Fila amable: si todos los modelos están llenos solo por este minuto (mucha gente a la vez), la persona espera
 * en la fila hasta ~45 s en vez de ver «están al límite». Se suma un poco de azar para que no vuelvan todos juntos.
 * waitedMs = lo que ya esperó este mensaje; en total nunca más de QUEUE_TOTAL_MS.
 */
export const QUEUE_MAX_MS = 45_000;
export const QUEUE_TOTAL_MS = 75_000;
export function queueWaitMs(retryAtMs: number | null | undefined, nowMs: number, waitedMs = 0, jitter = Math.random()): number | null {
  if (typeof retryAtMs !== "number" || !Number.isFinite(retryAtMs)) return null;
  const wait = Math.max(500, retryAtMs - nowMs + 250) + Math.round(Math.max(0, Math.min(1, jitter)) * 2000);
  if (retryAtMs - nowMs > QUEUE_MAX_MS || waitedMs + wait > QUEUE_TOTAL_MS) return null;
  return wait;
}

/**
 * Modelos que en una ruta de chat gratis casi siempre fallan: «pro», «preview», «exp», «ultra», «customtools»
 * (sin cupo gratis o inestables). No se quitan del panel: se dejan al FINAL, para que nadie espere por ellos primero.
 */
export const LIKELY_PAID_OR_UNSTABLE = /(^|[\/-])(pro|preview|exp|experimental|ultra)([\/.-]|$)|-customtools/i;
/** Ordena el plan: primero las rutas normales en el orden del panel; las que casi siempre fallan, al final. */
export function demoteUnreliable<T extends { route: Route }>(plan: T[]): T[] {
  const good = plan.filter(p => !LIKELY_PAID_OR_UNSTABLE.test(p.route.modelId));
  return good.length ? [...good, ...plan.filter(p => LIKELY_PAID_OR_UNSTABLE.test(p.route.modelId))] : plan;
}

/**
 * Carrera de respaldo: si el modelo elegido no escribió nada en estos segundos, se le pregunta en paralelo al
 * siguiente y se queda la respuesta que empiece primero (el otro se cancela). Antes se esperaban hasta 20 s
 * antes de probar el siguiente. Solo para preguntas normales (los saludos ya cambian rápido).
 */
export const HEDGE_MS = Number(process.env.MON_HEDGE_MS) > 0 ? Number(process.env.MON_HEDGE_MS) : 6_000;

/** Clave segura para guardar la pausa de un modelo dentro del documento del proveedor. */
export function cooldownKey(modelId: string): string {
  return modelId.replace(/[^a-zA-Z0-9-]/g, "_").slice(0, 120);
}

/**
 * Cuánto se pausa un modelo después de un fallo por saturación (0 = no se pausa).
 * 429 respeta el Retry-After del proveedor (1 min si no lo da); 503/500 o «tardó demasiado» pausan 30 s,
 * así las siguientes personas van directo al respaldo en vez de esperar al modelo saturado.
 */
export function cooldownMsFor(cls: ErrorClass, status: number, retryAfterSec?: number, daily = false): number {
  // Cupo del DÍA agotado: se espera hasta que el proveedor lo renueve (hasta 24 h) en vez de reintentar cada pocos minutos.
  if (cls === "quota") return Math.min(Math.max(retryAfterSec ?? (daily ? 3600 : 60), 5), daily ? 86_400 : 3600) * 1000;
  // 408 = no empezó a responder a tiempo: se salta 2 minutos (antes 30 s hacían esperar 20 s en casi cada mensaje).
  if (cls === "retryable") return status === 408 ? 120_000 : 30_000;
  // 404 = el proveedor retiró o renombró el modelo: se pausa 6 h para no gastar tiempo en cada mensaje (el panel muestra el error).
  if (status === 404) return 6 * 3600_000;
  // 400 = ese modelo no acepta pedidos de chat (de voz, de imagen, un clasificador…): se salta 10 minutos.
  if (status === 400) return 10 * 60_000;
  return status === 0 ? 15_000 : 0;
}

/**
 * Pausa que crece si el MISMO modelo sigue fallando sin ninguna respuesta buena entre medio:
 * 1.º fallo = pausa normal, luego ×2, ×4… (tope 6 h para cuota o pedidos rechazados, 30 min para saturación).
 * Así un modelo sin cupo gratis o que no sirve para chat deja de hacer esperar a la gente en cada mensaje.
 * streak = fallos seguidos ANTES de este (0 = primero). Una respuesta buena borra la racha.
 */
export const STREAK_WINDOW_MS = 2 * 3600_000;
export function escalatedCooldownMs(baseMs: number, cls: ErrorClass, status: number, streak: number): number {
  if (baseMs <= 0) return 0;
  const n = Math.max(0, Math.min(8, Math.floor(streak)));
  const cap = cls === "retryable" ? 30 * 60_000 : 6 * 3600_000;
  return Math.max(baseMs, Math.min(cap, baseMs * 2 ** n));
}
/** Racha vigente de un modelo (se olvida si el último fallo fue hace más de 2 h). */
export function currentStreak(entry: unknown, nowMs: number): number {
  if (!entry || typeof entry !== "object") return 0;
  const e = entry as { n?: unknown; atMs?: unknown };
  const n = Number(e.n), at = Number(e.atMs);
  if (!Number.isFinite(n) || !Number.isFinite(at) || nowMs - at > STREAK_WINDOW_MS) return 0;
  return Math.max(0, Math.floor(n));
}

export interface Route {
  providerId: string;
  modelId: string;
  /** El administrador probó que este identificador acepta imágenes en la API del proveedor. */
  supportsVision?: boolean;
}

/** Solo se permite enviar imágenes a rutas cuya capacidad multimodal fue verificada por el administrador. */
export function routeSupportsVision(route: Route, requiresVision: boolean): boolean {
  return !requiresVision || route.supportsVision === true;
}
/** El proveedor rechazó el pedido porque ese modelo no acepta imágenes (aunque estuviera marcado con visión). */
const IMAGE_REFUSED = /image|modalit|vision|multimodal|content must be a string/i;
export function refusesImages(status: number, text: string): boolean {
  return (status === 400 || status === 404 || status === 415 || status === 422) && IMAGE_REFUSED.test(text);
}

export interface Usage {
  requests: number;
  tokens: number;
  minuteRequests: number;
  /** Solicitudes de este mes (solo se cuentan si hay límite mensual). */
  monthRequests?: number;
}

export type Rejection =
  | "disabled" | "no_confirmado" | "requiere_facturacion" | "bloqueado_facturacion"
  | "sin_limites" | "cooldown" | "limite_dia_usuario" | "limite_semana_usuario" | "limite_rpm" | "limite_rpd" | "limite_tpd" | "limite_rpmo" | "modelo_no_gratuito";

export interface Decision {
  ok: boolean;
  reason?: Rejection;
  retryAtMs?: number;
}

export function hasAnyLimit(l: QuotaLimits): boolean {
  return [l.rpm, l.rpd, l.tpd, l.rpmo].some(v => typeof v === "number" && v > 0);
}

/** OpenRouter: solo modelos con sufijo ":free". */
export function isOpenRouterFreeModel(modelId: string): boolean {
  return modelId.endsWith(":free");
}

export function nextUtcMidnight(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

export function evaluateRoute(p: ProviderConfig, route: Route, usage: Usage, nowMs: number): Decision {
  if (!p.enabled) return { ok: false, reason: "disabled" };
  if (p.status === "disabled_billing") return { ok: false, reason: "bloqueado_facturacion" };
  if (p.requiresBilling) return { ok: false, reason: "requiere_facturacion" };
  if (!p.freeTierConfirmed) return { ok: false, reason: "no_confirmado" };
  if (p.id === "openrouter" && !isOpenRouterFreeModel(route.modelId)) return { ok: false, reason: "modelo_no_gratuito" };
  if (p.freeModels?.length && !p.freeModels.includes(route.modelId)) return { ok: false, reason: "modelo_no_gratuito" };
  const limits = limitsFor(p, route.modelId);
  // Sin límites declarados no podemos garantizar que respetamos la cuota: no se usa.
  if (!hasAnyLimit(limits)) return { ok: false, reason: "sin_limites" };
  if (p.cooldownUntilMs && p.cooldownUntilMs > nowMs) return { ok: false, reason: "cooldown", retryAtMs: p.cooldownUntilMs };
  const modelPause = p.modelCooldowns?.[cooldownKey(route.modelId)];
  if (typeof modelPause === "number" && modelPause > nowMs) return { ok: false, reason: "cooldown", retryAtMs: modelPause };
  // Se para al 90 % de cada límite (safeCap): el respaldo responde antes de que el proveedor diga «se acabó».
  const rpm = safeCap(limits.rpm), rpd = safeCap(limits.rpd), tpd = safeCap(limits.tpd), rpmo = safeCap(limits.rpmo);
  if (rpm && usage.minuteRequests >= rpm) return { ok: false, reason: "limite_rpm", retryAtMs: (Math.floor(nowMs / 60000) + 1) * 60000 };
  if (rpd && usage.requests >= rpd) return { ok: false, reason: "limite_rpd", retryAtMs: nextUtcMidnight(nowMs) };
  if (tpd && usage.tokens >= tpd) return { ok: false, reason: "limite_tpd", retryAtMs: nextUtcMidnight(nowMs) };
  if (rpmo && (usage.monthRequests ?? 0) >= rpmo) return { ok: false, reason: "limite_rpmo", retryAtMs: nextUtcMonth(nowMs) };
  return { ok: true };
}

export type ErrorClass = "quota" | "billing" | "retryable" | "fatal";

/** Clasifica un fallo HTTP de un proveedor. 402 = pago requerido: se bloquea el proveedor. */
export function classifyHttpError(status: number): ErrorClass {
  if (status === 402) return "billing";
  if (status === 429) return "quota";
  if (status === 408 || status >= 500) return "retryable";
  return "fatal";
}

export function nextUtcMonth(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

export function dayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, "");
}
/** Semana de cupo: empieza el lunes a las 00:00 UTC (domingo 6 p. m. en Guatemala). La clave es la fecha de ese lunes. */
export function weekStartUtc(nowMs: number): number {
  const d = new Date(nowMs);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return midnight - ((d.getUTCDay() + 6) % 7) * 86_400_000;
}
export function weekKey(nowMs: number): string {
  return dayKey(weekStartUtc(nowMs));
}
export function nextUtcWeek(nowMs: number): number {
  return weekStartUtc(nowMs) + 7 * 86_400_000;
}
export function monthKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 7).replace("-", "");
}
export function minuteKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 16).replace(/[-:T]/g, "");
}

/** Estimación gruesa cuando el proveedor no devuelve uso de tokens (~4 caracteres por token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface UserUsage { day: number; week: number }
export function evaluateUserLimit(
  limits: { messagesPerDay: number; messagesPerWeek: number },
  usage: UserUsage,
  nowMs: number
): Decision {
  if (usage.day >= limits.messagesPerDay) return { ok: false, reason: "limite_dia_usuario", retryAtMs: nextUtcMidnight(nowMs) };
  if (usage.week >= limits.messagesPerWeek) return { ok: false, reason: "limite_semana_usuario", retryAtMs: nextUtcWeek(nowMs) };
  return { ok: true };
}

export interface UsageSummary {
  day: number; perDay: number; week: number; perWeek: number; unlimited: boolean;
  /** Mensajes que quedan (el menor entre el día y la semana). */
  left: number; resetAtMs: number; level: "ok" | "near" | "last" | "out";
}
/** Resumen para avisar ANTES de llegar al límite: «near» desde el 75 % (o 5 restantes), «last» con 2 o menos. */
export function usageSummary(limits: { messagesPerDay: number; messagesPerWeek: number }, day: number, week: number, unlimited: boolean, nowMs: number): UsageSummary {
  const base = { day, perDay: limits.messagesPerDay, week, perWeek: limits.messagesPerWeek, unlimited };
  if (unlimited) return { ...base, left: Number.MAX_SAFE_INTEGER, resetAtMs: nextUtcMidnight(nowMs), level: "ok" };
  const leftDay = Math.max(0, limits.messagesPerDay - day), leftWeek = Math.max(0, limits.messagesPerWeek - week);
  const left = Math.min(leftDay, leftWeek);
  const resetAtMs = leftWeek < leftDay ? nextUtcWeek(nowMs) : nextUtcMidnight(nowMs);
  const used = Math.max(day / Math.max(1, limits.messagesPerDay), week / Math.max(1, limits.messagesPerWeek));
  const level = left === 0 ? "out" : left <= 2 ? "last" : used >= 0.75 || left <= 5 ? "near" : "ok";
  return { ...base, left, resetAtMs, level };
}

/** Modelos que no son de chat (voz, imagen, transcripción, clasificadores): si alguien los puso en una ruta de chat, se saltan sin esperar. */
export const NON_CHAT_MODEL = /(^|[\/-])(tts|whisper|orpheus|prompt-guard|guard-|embed|embedding|native-audio|live|image|imagen|nano-banana|veo|lyria|transcribe|translate|rerank|moderation|robotics|aqa|allam)([\/.-]|$)/i;
