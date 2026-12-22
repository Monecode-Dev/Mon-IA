import { describe, expect, it } from "vitest";
import {
  nextUtcWeek, weekKey, weekStartUtc,
  busyWaitMs, queueWaitMs, demoteUnreliable, LIKELY_PAID_OR_UNSTABLE, classifyHttpError, escalatedCooldownMs, currentStreak, STREAK_WINDOW_MS, cooldownKey, shouldRecheckBilling, BILLING_RECHECK_MS, cooldownMsFor, NON_CHAT_MODEL, dayKey, evaluateRoute, evaluateUserLimit, isOpenRouterFreeModel, minuteKey, nextUtcMidnight, routeSupportsVision, refusesImages,
  type ProviderConfig, type Usage
} from "./router.js";
import { effectivePlan, hasMonCode, modelsForPlan } from "./plans.js";
import { parseSseLine } from "./adapters.js";

const NOW = Date.UTC(2026, 11, 5, 14, 30, 15);
const ok: ProviderConfig = { id: "groq", enabled: true, freeTierConfirmed: true, requiresBilling: false, limits: { rpm: 10, rpd: 100, tpd: 5000 } };
const zero: Usage = { requests: 0, tokens: 0, minuteRequests: 0 };
const route = { providerId: "groq", modelId: "m" };

describe("evaluateRoute: nunca usar algo de pago", () => {
  it("acepta un proveedor gratuito confirmado dentro de cuota", () => expect(evaluateRoute(ok, route, zero, NOW).ok).toBe(true));
  it("rechaza si no está activado", () => expect(evaluateRoute({ ...ok, enabled: false }, route, zero, NOW).reason).toBe("disabled"));
  it("rechaza si el creador no confirmó el nivel gratuito", () => expect(evaluateRoute({ ...ok, freeTierConfirmed: false }, route, zero, NOW).reason).toBe("no_confirmado"));
  it("rechaza si exige facturación", () => expect(evaluateRoute({ ...ok, requiresBilling: true }, route, zero, NOW).reason).toBe("requiere_facturacion"));
  it("rechaza un proveedor bloqueado por cobro (402)", () => expect(evaluateRoute({ ...ok, status: "disabled_billing" }, route, zero, NOW).reason).toBe("bloqueado_facturacion"));
  it("rechaza si no hay límites declarados", () => expect(evaluateRoute({ ...ok, limits: {} }, route, zero, NOW).reason).toBe("sin_limites"));
  it("rechaza límites en cero o vacíos", () => expect(evaluateRoute({ ...ok, limits: { rpd: 0 } }, route, zero, NOW).reason).toBe("sin_limites"));
  it("OpenRouter solo acepta modelos :free", () => {
    const or = { ...ok, id: "openrouter" };
    expect(evaluateRoute(or, { providerId: "openrouter", modelId: "vendor/model" }, zero, NOW).reason).toBe("modelo_no_gratuito");
    expect(evaluateRoute(or, { providerId: "openrouter", modelId: "vendor/model:free" }, zero, NOW).ok).toBe(true);
    expect(isOpenRouterFreeModel("a/b:free")).toBe(true);
    expect(isOpenRouterFreeModel("a/b")).toBe(false);
  });
  it("bloquea al llegar a cada límite y calcula cuándo vuelve", () => {
    const rpm = evaluateRoute(ok, route, { ...zero, minuteRequests: 10 }, NOW);
    expect(rpm.reason).toBe("limite_rpm"); expect(rpm.retryAtMs).toBe(Date.UTC(2026, 11, 5, 14, 31, 0));
    const rpd = evaluateRoute(ok, route, { ...zero, requests: 100 }, NOW);
    expect(rpd.reason).toBe("limite_rpd"); expect(rpd.retryAtMs).toBe(Date.UTC(2026, 11, 6));
    expect(evaluateRoute(ok, route, { ...zero, tokens: 5000 }, NOW).reason).toBe("limite_tpd");
  });
  it("respeta el enfriamiento tras un 429", () => {
    const d = evaluateRoute({ ...ok, cooldownUntilMs: NOW + 5000 }, route, zero, NOW);
    expect(d.reason).toBe("cooldown"); expect(d.retryAtMs).toBe(NOW + 5000);
    expect(evaluateRoute({ ...ok, cooldownUntilMs: NOW - 1 }, route, zero, NOW).ok).toBe(true);
  });
});

describe("clasificación de errores y claves de tiempo", () => {
  it("402 = facturación, 429 = cuota, 5xx = reintentable, resto fatal", () => {
    expect(classifyHttpError(402)).toBe("billing"); expect(classifyHttpError(429)).toBe("quota");
    expect(classifyHttpError(503)).toBe("retryable"); expect(classifyHttpError(401)).toBe("fatal");
  });
  it("claves de día/minuto en UTC", () => {
    expect(dayKey(NOW)).toBe("20261205"); expect(minuteKey(NOW)).toBe("202612051430");
    expect(nextUtcMidnight(NOW)).toBe(Date.UTC(2026, 11, 6));
  });
});

describe("límites por usuario y planes", () => {
  const lim = { messagesPerDay: 3, messagesPerWeek: 10 };
  it("bloquea por día y por mes", () => {
    expect(evaluateUserLimit(lim, { day: 2, week: 2 }, NOW).ok).toBe(true);
    expect(evaluateUserLimit(lim, { day: 3, week: 3 }, NOW).reason).toBe("limite_dia_usuario");
    const m = evaluateUserLimit(lim, { day: 0, week: 10 }, NOW);
    expect(m.reason).toBe("limite_semana_usuario"); expect(m.retryAtMs).toBe(nextUtcWeek(NOW));
  });
  it("los planes superiores incluyen los modelos de los inferiores", () => {
    expect(modelsForPlan("free")).toEqual(["Mon-5.5", "Mon-5.3-flash", "Mon-6.3-smart"]);
    expect(modelsForPlan("pro")).toContain("Mon-5.5"); expect(modelsForPlan("pro")).toContain("Mon-7.5");
    expect(modelsForPlan("coding")).toEqual(expect.arrayContaining(["Mon-7.5", "Mon-7.7", "Mon-6.8-Code"]));
    expect(modelsForPlan("max")).toHaveLength(9);
    expect(modelsForPlan("pro")).not.toContain("Mon-7.7");
  });
  it("Mon Code desde Coding", () => {
    expect(hasMonCode("pro")).toBe(false); expect(hasMonCode("coding")).toBe(true); expect(hasMonCode("max")).toBe(true);
  });
  it("un plan vencido o sin fecha vuelve a gratis", () => {
    expect(effectivePlan("max", NOW + 1000, NOW)).toBe("max");
    expect(effectivePlan("max", NOW - 1, NOW)).toBe("free");
    expect(effectivePlan("max", null, NOW)).toBe("free");
    expect(effectivePlan("hacker", NOW + 1000, NOW)).toBe("free");
  });
});

describe("parseo de streaming SSE", () => {
  it("lee deltas, uso y fin", () => {
    expect(parseSseLine('data: {"choices":[{"delta":{"content":"Hola"}}]}')).toEqual({ delta: "Hola" });
    expect(parseSseLine('data: {"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":5}}')).toEqual({ usage: { input: 3, output: 5 } });
    expect(parseSseLine("data: [DONE]")).toBe("done");
    expect(parseSseLine(": keep-alive")).toBeNull();
    expect(parseSseLine("data: {roto")).toBeNull();
    // Modelos que razonan: el razonamiento no se muestra, pero cuenta como señal de vida.
    expect(parseSseLine('data: {"choices":[{"delta":{"reasoning_content":"Pienso..."}}]}')).toEqual({ alive: true });
    expect(parseSseLine('data: {"choices":[{"delta":{"reasoning":"Pienso..."}}]}')).toEqual({ alive: true });
    expect(parseSseLine('data: {"choices":[{"delta":{"content":"Hola","reasoning":"x"}}]}')).toEqual({ delta: "Hola" });
  });
});


describe("visión multimodal", () => {
  it("solo permite imágenes en rutas marcadas como probadas por administración", () => {
    expect(routeSupportsVision({ providerId: "p", modelId: "m" }, true)).toBe(false);
    expect(routeSupportsVision({ providerId: "p", modelId: "m", supportsVision: false }, true)).toBe(false);
    expect(routeSupportsVision({ providerId: "p", modelId: "m", supportsVision: true }, true)).toBe(true);
    expect(routeSupportsVision({ providerId: "p", modelId: "m" }, false)).toBe(true);
  });
  it("reconoce cuando un modelo rechaza la imagen (para reintentar sin ella)", () => {
    expect(refusesImages(400, "messages[1].content must be a string")).toBe(true);
    expect(refusesImages(400, "Image input modality is not enabled for models/x")).toBe(true);
    expect(refusesImages(404, "No endpoints found that support image input")).toBe(true);
    expect(refusesImages(429, "image quota")).toBe(false);
    expect(refusesImages(400, "context length exceeded")).toBe(false);
  });
});

describe("respaldo: pausa por modelo", () => {
  it("un modelo en pausa no frena a otro del mismo proveedor", () => {
    const p = { ...ok, id: "gemini", modelCooldowns: { [cooldownKey("gemini-3.5-flash-lite")]: NOW + 60_000 } };
    expect(evaluateRoute(p, { providerId: "gemini", modelId: "gemini-3.5-flash-lite" }, zero, NOW)).toMatchObject({ ok: false, reason: "cooldown", retryAtMs: NOW + 60_000 });
    expect(evaluateRoute(p, { providerId: "gemini", modelId: "gemini-2.5-flash" }, zero, NOW).ok).toBe(true);
  });
  it("la pausa vencida ya no bloquea", () => {
    const p = { ...ok, modelCooldowns: { [cooldownKey("m")]: NOW - 1 } };
    expect(evaluateRoute(p, route, zero, NOW).ok).toBe(true);
  });
  it("cuánto se pausa según el fallo", () => {
    expect(cooldownMsFor("quota", 429)).toBe(60_000);
    expect(cooldownMsFor("quota", 429, 7)).toBe(7_000);
    expect(cooldownMsFor("retryable", 503)).toBe(30_000);
    expect(cooldownMsFor("fatal", 400)).toBe(10 * 60_000);
    expect(cooldownMsFor("retryable", 408)).toBe(120_000);
    expect(NON_CHAT_MODEL.test("gemini-3.8-flash-tts")).toBe(true);
    expect(NON_CHAT_MODEL.test("llama-3.3-70b-versatile")).toBe(false);
    expect(NON_CHAT_MODEL.test("gemini-robotics-er-2-streaming-preview")).toBe(true);
    expect(NON_CHAT_MODEL.test("aqa")).toBe(true);
    expect(NON_CHAT_MODEL.test("allam-2-7b")).toBe(true);
    expect(NON_CHAT_MODEL.test("gemini-4-carbon")).toBe(false);
    expect(cooldownMsFor("fatal", 401)).toBe(0);
    expect(cooldownMsFor("fatal", 404)).toBe(6 * 3600_000);
  });
  it("la clave no rompe con puntos ni barras", () => {
    expect(cooldownKey("gemini-3.5-flash-lite")).toBe("gemini-3_5-flash-lite");
    expect(cooldownKey("meta/llama:free")).toBe("meta_llama_free");
  });
  it("detecta errores dentro del stream (Gemini con estado 200)", () => {
    expect(parseSseLine('data: {"error":{"code":503,"message":"The model is overloaded. Please try again later.","status":"UNAVAILABLE"}}'))
      .toEqual({ error: { status: 503, message: "The model is overloaded. Please try again later." } });
    expect(parseSseLine('data: [{"error":{"code":429,"message":"Resource exhausted"}}]')).toEqual({ error: { status: 429, message: "Resource exhausted" } });
  });
});

describe("proveedor bloqueado por cobro (402): vuelve solo", () => {
  const blocked: ProviderConfig = { ...ok, enabled: false, status: "disabled_billing" };
  it("sin datos del bloqueo (bloqueos viejos) se prueba de inmediato", () => expect(shouldRecheckBilling(blocked, "fp1", NOW)).toBe(true));
  it("con la misma clave espera 30 minutos", () => {
    const b = { ...blocked, billingKeyFp: "fp1", billingCheckAtMs: NOW - 60_000 };
    expect(shouldRecheckBilling(b, "fp1", NOW)).toBe(false);
    expect(shouldRecheckBilling(b, "fp1", NOW - 60_000 + BILLING_RECHECK_MS)).toBe(true);
  });
  it("si la clave cambió (otra cuenta) se prueba de inmediato", () => expect(shouldRecheckBilling({ ...blocked, billingKeyFp: "fp1", billingCheckAtMs: NOW }, "fp2", NOW)).toBe(true));
  it("nunca si el administrador marcó que exige facturación o no confirmó el nivel gratuito", () => {
    expect(shouldRecheckBilling({ ...blocked, requiresBilling: true }, "fp2", NOW)).toBe(false);
    expect(shouldRecheckBilling({ ...blocked, freeTierConfirmed: false }, "fp2", NOW)).toBe(false);
    expect(shouldRecheckBilling({ ...blocked, limits: {} }, "fp2", NOW)).toBe(false);
  });
  it("un proveedor normal no se toca", () => expect(shouldRecheckBilling(ok, "fp2", NOW)).toBe(false));
});

describe("espera corta cuando todos están ocupados", () => {
  it("espera si se libera pronto", () => expect(busyWaitMs(NOW + 3000, NOW)).toBe(3250));
  it("espera al menos medio segundo", () => expect(busyWaitMs(NOW - 100, NOW)).toBe(500));
  it("no espera si falta mucho o no se sabe", () => { expect(busyWaitMs(NOW + 60_000, NOW)).toBeNull(); expect(busyWaitMs(null, NOW)).toBeNull(); });
});

describe("pausa que crece con los fallos seguidos", () => {
  it("el primer fallo usa la pausa normal", () => expect(escalatedCooldownMs(60_000, "quota", 429, 0)).toBe(60_000));
  it("dobla en cada fallo seguido", () => { expect(escalatedCooldownMs(60_000, "quota", 429, 1)).toBe(120_000); expect(escalatedCooldownMs(60_000, "quota", 429, 3)).toBe(480_000); });
  it("tiene tope", () => { expect(escalatedCooldownMs(600_000, "fatal", 400, 8)).toBe(6 * 3600_000); expect(escalatedCooldownMs(120_000, "retryable", 408, 8)).toBe(30 * 60_000); });
  it("sin pausa base no pausa", () => expect(escalatedCooldownMs(0, "fatal", 401, 5)).toBe(0));
  it("la racha se olvida a las 2 h", () => {
    expect(currentStreak({ n: 3, atMs: 1000 }, 1000 + STREAK_WINDOW_MS - 1)).toBe(3);
    expect(currentStreak({ n: 3, atMs: 1000 }, 1000 + STREAK_WINDOW_MS + 1)).toBe(0);
    expect(currentStreak(undefined, 0)).toBe(0); expect(currentStreak({ n: "x" }, 0)).toBe(0);
  });
});

describe("fila amable y orden de rutas", () => {
  const NOW = 1_800_000_000_000;
  it("espera en la fila si el cupo vuelve pronto (con un poco de azar)", () => {
    expect(queueWaitMs(NOW + 20_000, NOW, 0, 0)).toBe(20_250);
    expect(queueWaitMs(NOW + 20_000, NOW, 0, 1)).toBe(22_250);
  });
  it("no espera si falta más de 45 s, si ya esperó mucho o si no se sabe cuándo", () => {
    expect(queueWaitMs(NOW + 50_000, NOW)).toBeNull();
    expect(queueWaitMs(NOW + 30_000, NOW, 60_000, 0)).toBeNull();
    expect(queueWaitMs(null, NOW)).toBeNull();
  });
  it("las rutas «pro», «preview» o «customtools» quedan al final sin cambiar el orden de las demás", () => {
    const r = (modelId: string) => ({ route: { providerId: "x", modelId } });
    const out = demoteUnreliable([r("gemini-3-pro-preview-customtools"), r("gemini-3.5-flash-lite"), r("antigravity-preview"), r("gpt-oss-120b")]).map(p => p.route.modelId);
    expect(out).toEqual(["gemini-3.5-flash-lite", "gpt-oss-120b", "gemini-3-pro-preview-customtools", "antigravity-preview"]);
    expect(demoteUnreliable([r("solo-preview")]).length).toBe(1);
    expect(LIKELY_PAID_OR_UNSTABLE.test("gemini-3.8-flash")).toBe(false);
  });
});

describe("semana de cupo", () => {
  it("empieza el lunes a las 00:00 UTC", () => {
    expect(weekStartUtc(Date.UTC(2026, 11, 21, 20))).toBe(Date.UTC(2026, 11, 21)); // lunes
    expect(weekStartUtc(Date.UTC(2026, 11, 27, 23, 59))).toBe(Date.UTC(2026, 11, 21)); // domingo
    expect(weekStartUtc(Date.UTC(2026, 11, 28, 0, 0))).toBe(Date.UTC(2026, 11, 28));
    expect(weekKey(Date.UTC(2027, 0, 2))).toBe("20261228"); // la semana cruza el año
    expect(nextUtcWeek(Date.UTC(2026, 11, 23))).toBe(Date.UTC(2026, 11, 28));
  });
});

describe("cooldownMsFor con cupo del día", () => {
  it("pausa hasta 24 h si se acabó el cupo del día y 1 h como mucho si es del minuto", () => {
    expect(cooldownMsFor("quota", 429, 43_200, true)).toBe(43_200_000);
    expect(cooldownMsFor("quota", 429, 43_200)).toBe(3_600_000);
    expect(cooldownMsFor("quota", 429, undefined, true)).toBe(3_600_000);
    expect(cooldownMsFor("quota", 429, 200_000, true)).toBe(86_400_000);
  });
});
