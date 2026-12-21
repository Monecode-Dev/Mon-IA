import { describe, expect, it } from "vitest";
import { MAX_INLINE_ATTACHMENT_CHARS, MAX_OPERATOR_TEXT, TAKEOVER_TTL_MS, UNLIMITED_LIMITS, cleanAttachments, cleanOperatorText, describeAttachments, isTakeoverActive, parseTakeover, resolveAccess } from "./operator.js";
import { DEFAULT_PLAN_LIMITS } from "./plans.js";
import { evaluateUserLimit } from "./router.js";

const now = 1_800_000_000_000;

describe("modo operador", () => {
  it("activo solo mientras el panel envía señales", () => {
    expect(isTakeoverActive({ by: "admin", sinceMs: now - 5000, heartbeatMs: now - 1000 }, now)).toBe(true);
    expect(isTakeoverActive({ by: "admin", sinceMs: now - 500000, heartbeatMs: now - TAKEOVER_TTL_MS }, now)).toBe(false);
  });
  it("sin datos o con datos raros, responde la IA", () => {
    expect(isTakeoverActive(undefined, now)).toBe(false);
    expect(isTakeoverActive(null, now)).toBe(false);
    expect(isTakeoverActive({ by: 3, heartbeatMs: now }, now)).toBe(false);
    expect(isTakeoverActive({ by: "admin", heartbeatMs: "ya" }, now)).toBe(false);
    expect(parseTakeover({ by: "a", heartbeatMs: now })?.sinceMs).toBe(now);
  });
  it("limpia el texto del operador", () => {
    expect(cleanOperatorText("  hola  ")).toBe("hola");
    expect(cleanOperatorText(42)).toBe("");
    expect(cleanOperatorText("x".repeat(70000))).toHaveLength(MAX_OPERATOR_TEXT);
  });
});

describe("acceso sin límite", () => {
  it("el administrador tiene todos los modelos y ningún tope de mensajes", () => {
    const a = resolveAccess({ isAdmin: true, unlimitedFlag: false, plan: "free", planLimits: DEFAULT_PLAN_LIMITS.free });
    expect(a.plan).toBe("max");
    expect(a.unlimited).toBe(true);
    expect(evaluateUserLimit(a.limits, { day: 1_000_000, week: 50_000_000 }, now).ok).toBe(true);
  });
  it("un usuario «sin límite» conserva su plan pero sin tope de mensajes", () => {
    const a = resolveAccess({ isAdmin: false, unlimitedFlag: true, plan: "pro", planLimits: DEFAULT_PLAN_LIMITS.pro });
    expect(a.plan).toBe("pro");
    expect(a.limits.messagesPerDay).toBe(UNLIMITED_LIMITS.messagesPerDay);
    expect(a.limits.maxInputChars).toBeGreaterThanOrEqual(DEFAULT_PLAN_LIMITS.pro.maxInputChars);
  });
  it("el plan Max no tiene tope de mensajes y conserva sus tamaños", () => {
    const a = resolveAccess({ isAdmin: false, unlimitedFlag: false, plan: "max", planLimits: DEFAULT_PLAN_LIMITS.max });
    expect(a.unlimited).toBe(true);
    expect(evaluateUserLimit(a.limits, { day: 1_000_000, week: 50_000_000 }, now).ok).toBe(true);
    expect(a.limits.maxInputChars).toBe(DEFAULT_PLAN_LIMITS.max.maxInputChars);
  });
  it("cada plan da más que el anterior", () => {
    const [f, p, c, m] = (["free", "pro", "coding", "max"] as const).map(k => DEFAULT_PLAN_LIMITS[k]);
    for (const [lo, hi] of [[f, p], [p, c], [c, m]]) {
      expect(hi.messagesPerDay).toBeGreaterThan(lo.messagesPerDay);
      expect(hi.messagesPerWeek).toBeGreaterThan(lo.messagesPerWeek);
      expect(hi.maxInputChars).toBeGreaterThan(lo.maxInputChars);
      expect(hi.maxOutputTokens).toBeGreaterThanOrEqual(lo.maxOutputTokens);
    }
    expect([f, p, c].every(x => !x.unlimitedMessages)).toBe(true);
  });
  it("si el creador desactiva «ilimitado» en Max, vuelve a tener tope", () => {
    const a = resolveAccess({ isAdmin: false, unlimitedFlag: false, plan: "max", planLimits: { ...DEFAULT_PLAN_LIMITS.max, unlimitedMessages: false } });
    expect(a.unlimited).toBe(false);
  });
  it("los demás siguen con los límites de su plan", () => {
    const a = resolveAccess({ isAdmin: false, unlimitedFlag: false, plan: "free", planLimits: DEFAULT_PLAN_LIMITS.free });
    expect(a.unlimited).toBe(false);
    expect(evaluateUserLimit(a.limits, { day: DEFAULT_PLAN_LIMITS.free.messagesPerDay, week: 0 }, now).ok).toBe(false);
  });
});

describe("adjuntos del operador", () => {
  it("acepta https y data URL de tipos seguros", () => {
    const r = cleanAttachments([
      { name: "foto.jpg", url: "https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media", type: "image/jpeg", size: 1234 },
      { name: "nota.txt", url: "data:text/plain;base64,SG9sYQ==", type: "x", size: 4 },
      { name: "canción.mp3", url: "https://ejemplo.com/a.mp3", type: "audio/mpeg", size: 10 }
    ]);
    expect(r.error).toBeUndefined();
    expect(r.attachments.map(a => a.kind)).toEqual(["image", "file", "audio"]);
    expect(r.attachments[1].type).toBe("text/plain");
  });
  it("rechaza http, javascript:, HTML/SVG en línea y demasiados adjuntos", () => {
    expect(cleanAttachments([{ name: "a", url: "http://x.com/a.png" }]).error).toBeTruthy();
    expect(cleanAttachments([{ name: "a", url: "javascript:alert(1)" }]).error).toBeTruthy();
    expect(cleanAttachments([{ name: "a.html", url: "data:text/html;base64,PGI+" }]).error).toBeTruthy();
    expect(cleanAttachments([{ name: "a.svg", url: "data:image/svg+xml;base64,PHN2Zz4=" }]).error).toBeTruthy();
    expect(cleanAttachments(Array.from({ length: 11 }, () => ({ name: "a", url: "https://x.com/a" }))).error).toBeTruthy();
    expect(cleanAttachments("nope").error).toBeTruthy();
    expect(cleanAttachments(undefined)).toEqual({ attachments: [] });
  });
  it("limita el tamaño total en línea y limpia nombres", () => {
    const big = `data:image/png;base64,${"A".repeat(MAX_INLINE_ATTACHMENT_CHARS)}`;
    expect(cleanAttachments([{ name: "g.png", url: big }]).error).toBeTruthy();
    expect(cleanAttachments([{ name: "../../x\u0000.png", url: "https://x.com/a.png", type: "image/png" }]).attachments[0].name).toBe(".._.._x_.png");
  });
  it("describe los adjuntos para la IA", () => {
    expect(describeAttachments([{ name: "a.pdf", kind: "file" }])).toBe("[Adjuntos enviados: a.pdf (file)]");
    expect(describeAttachments(undefined)).toBe("");
  });
});

import { mergePlanLimits } from "./plans.js";
describe("límites guardados en el panel", () => {
  it("un tope mensual viejo pasa a semanal (un cuarto)", () => {
    const m = mergePlanLimits(DEFAULT_PLAN_LIMITS.pro, { messagesPerMonth: 12000, messagesPerDay: 400 });
    expect(m.messagesPerWeek).toBe(3000); expect(m.messagesPerDay).toBe(400);
    expect("messagesPerMonth" in m).toBe(false);
  });
  it("lo semanal guardado manda y lo inválido se ignora", () => {
    expect(mergePlanLimits(DEFAULT_PLAN_LIMITS.free, { messagesPerWeek: 700, messagesPerMonth: 99999 }).messagesPerWeek).toBe(700);
    expect(mergePlanLimits(DEFAULT_PLAN_LIMITS.free, { messagesPerWeek: "mucho", maxInputChars: -3 })).toEqual(DEFAULT_PLAN_LIMITS.free);
    expect(mergePlanLimits(DEFAULT_PLAN_LIMITS.free, null)).toEqual(DEFAULT_PLAN_LIMITS.free);
  });
});
