import { describe, expect, it } from "vitest";
import { evaluateRoute, limitsFor, safeCap, type ProviderConfig, type Usage } from "./router.js";
import { PROVIDER_PRESETS, pickRoutes, presetPatch, roleScore } from "./freeCatalog.js";
import { buildResult, searchBudgetLeft } from "./freeSearch.js";

const NOW = Date.UTC(2026, 11, 18, 2, 0, 0);
const zero: Usage = { requests: 0, tokens: 0, minuteRequests: 0 };
const base: ProviderConfig = { id: "zai", enabled: true, freeTierConfirmed: true, requiresBilling: false, limits: { rpm: 20, rpd: 1000 } };

describe("límites seguros: se para al 90 % antes del tope del proveedor", () => {
  it("safeCap deja un margen y nunca baja de 1", () => {
    expect(safeCap(100)).toBe(90); expect(safeCap(10)).toBe(9); expect(safeCap(1)).toBe(1); expect(safeCap(0)).toBe(null); expect(safeCap(undefined)).toBe(null);
  });
  it("con 1000 al día se detiene en 900", () => {
    expect(evaluateRoute(base, { providerId: "zai", modelId: "glm-4.7-flash", }, { ...zero, requests: 899 }, NOW).ok).toBe(true);
    expect(evaluateRoute(base, { providerId: "zai", modelId: "glm-4.7-flash" }, { ...zero, requests: 900 }, NOW).reason).toBe("limite_rpd");
  });
  it("respeta el límite mensual y vuelve el día 1", () => {
    const p = { ...base, limits: { rpmo: 1000 } };
    const d = evaluateRoute(p, { providerId: "zai", modelId: "glm-4.7-flash" }, { ...zero, monthRequests: 900 }, NOW);
    expect(d.reason).toBe("limite_rpmo"); expect(d.retryAtMs).toBe(Date.UTC(2027, 0, 1));
    expect(evaluateRoute(p, { providerId: "zai", modelId: "glm-4.7-flash" }, { ...zero, monthRequests: 10 }, NOW).ok).toBe(true);
  });
  it("un límite propio del modelo manda sobre el del proveedor", () => {
    const p: ProviderConfig = { ...base, id: "cerebras", limits: { rpm: 5 }, modelLimits: { "qwen-3_8-27b": { rpm: 300 } } };
    expect(limitsFor(p, "qwen-3.8-27b").rpm).toBe(300);
    expect(evaluateRoute(p, { providerId: "cerebras", modelId: "qwen-3.8-27b" }, { ...zero, minuteRequests: 100 }, NOW).ok).toBe(true);
    expect(evaluateRoute(p, { providerId: "cerebras", modelId: "gpt-oss-120b" }, { ...zero, minuteRequests: 5 }, NOW).reason).toBe("limite_rpm");
  });
  it("nunca usa un modelo de pago de un proveedor con lista de gratis", () => {
    const p = { ...base, freeModels: PROVIDER_PRESETS.zai.freeModels };
    expect(evaluateRoute(p, { providerId: "zai", modelId: "glm-4.7-flashx" }, zero, NOW).reason).toBe("modelo_no_gratuito");
    expect(evaluateRoute(p, { providerId: "zai", modelId: "glm-5.2" }, zero, NOW).reason).toBe("modelo_no_gratuito");
    expect(evaluateRoute(p, { providerId: "zai", modelId: "glm-4.6v-flash" }, zero, NOW).ok).toBe(true);
  });
});

describe("configurar todo por mí: proveedores", () => {
  it("SambaNova queda como «exige facturación» y apagado", () => {
    const { patch } = presetPatch("sambanova", { enabled: true, freeTierConfirmed: true, limits: { rpd: 100 } }, true);
    expect(patch.requiresBilling).toBe(true); expect(patch.enabled).toBe(false);
  });
  it("con cifras oficiales deja el menor (no sube lo que puso el administrador)", () => {
    const { patch } = presetPatch("groq", { limits: { rpm: 30, rpd: 50 } }, true);
    expect(patch.limits).toEqual({ rpm: 10, rpd: 50, tpd: 200000 });
  });
  it("con cifras conservadoras no pisa lo que escribió el administrador", () => {
    const { patch } = presetPatch("zai", { limits: { rpd: 500 } }, true);
    expect(patch.limits).toEqual({ rpm: 20, rpd: 500 });
  });
  it("activa solo si hay clave y no está bloqueado por cobro", () => {
    expect(presetPatch("zai", {}, true).patch.enabled).toBe(true);
    expect(presetPatch("zai", {}, false).patch.enabled).toBe(undefined);
    expect(presetPatch("zai", { status: "disabled_billing" }, true).patch.enabled).toBe(undefined);
  });
  it("no confirma solo a Mistral ni a Cerebras (términos o crédito de prueba)", () => {
    expect(presetPatch("mistral", {}, true).patch.freeTierConfirmed).toBe(undefined);
    expect(presetPatch("mistral", {}, true).patch.enabled).toBe(false); // dic 2026: Mistral gratis ya no trae API
    expect(presetPatch("cerebras", {}, true).patch.enabled).toBe(undefined);
  });
  it("no reemplaza una nota escrita a mano", () => {
    expect(presetPatch("groq", { freeLimitNote: "Mi nota" }, true).patch.freeLimitNote).toBe(undefined);
    expect(typeof presetPatch("groq", { freeLimitNote: "Sin verificar. Copia aquí…" }, true).patch.freeLimitNote).toBe("string");
  });
});

describe("configurar todo por mí: modelos Mon", () => {
  const cands = [
    { providerId: "gemini", modelId: "gemini-3.8-flash" }, { providerId: "gemini", modelId: "gemini-3.5-flash-lite" },
    { providerId: "gemini", modelId: "gemini-3.5-pro" }, { providerId: "gemini", modelId: "gemini-3.5-flash-preview-tts" },
    { providerId: "groq", modelId: "openai/gpt-oss-120b" }, { providerId: "groq", modelId: "canopylabs/orpheus-v1-english" },
    { providerId: "zai", modelId: "glm-4.7-flash" }, { providerId: "zai", modelId: "glm-4.6v-flash" }
  ];
  it("nunca elige modelos de pago, vista previa o que no son de chat", () => {
    expect(roleScore("general", "gemini-3.5-pro")).toBe(0);
    expect(roleScore("general", "gemini-3.5-flash-preview-tts")).toBe(0);
    expect(roleScore("general", "canopylabs/orpheus-v1-english")).toBe(0);
    expect(roleScore("general", "glm-4.7-flashx")).toBe(0);
  });
  it("reparte entre proveedores: el respaldo es de otro proveedor", () => {
    const r = pickRoutes("general", cands);
    expect(r[0].modelId).toBe("gemini-3.8-flash");
    expect(new Set(r.slice(0, 3).map(x => x.providerId)).size).toBe(3);
  });
  it("visión solo con modelos que vieron la imagen de prueba", () => {
    const r = pickRoutes("vision", cands, new Set(["zai/glm-4.6v-flash"]));
    expect(r).toEqual([{ providerId: "zai", modelId: "glm-4.6v-flash", supportsVision: true }]);
  });
  it("Gemini Helium (gratis desde el 18 dic) va primero y con límite propio prudente", () => {
    expect(pickRoutes("general", [...cands, { providerId: "gemini", modelId: "gemini-helium" }])[0].modelId).toBe("gemini-helium");
    expect(PROVIDER_PRESETS.gemini.modelLimits?.["gemini-helium"]).toEqual({ rpm: 5, rpd: 100 });
  });
  it("Mon rápido prefiere los modelos ligeros", () => expect(pickRoutes("fast", cands)[0].modelId).toBe("gemini-3.5-flash-lite"));
});

describe("búsqueda web gratis", () => {
  it("para al 90 % del cupo mensual", () => {
    expect(searchBudgetLeft(1000, 899)).toBe(true); expect(searchBudgetLeft(1000, 900)).toBe(false); expect(searchBudgetLeft(0, 0)).toBe(false);
  });
  it("numera fuentes https únicas y cita cada extracto", () => {
    const r = buildResult("Respuesta corta", [
      { title: "A", url: "https://a.com/x", snippet: "uno" }, { title: "A", url: "https://a.com/x", snippet: "repetido" },
      { title: "B", url: "http://b.com", snippet: "inseguro" }, { title: "C", url: "https://www.c.org/y", snippet: "tres", date: "2026-12-17T10:00:00Z" }
    ], "q");
    expect(r.sources.map(s => s.n)).toEqual([1, 2]);
    expect(r.sources[1].domain).toBe("c.org");
    expect(r.text).toContain("Respuesta corta"); expect(r.text).toContain("(2026-12-17): tres [2]");
  });
});
