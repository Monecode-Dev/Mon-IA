import { describe, expect, it } from "vitest";
import { errorDetail , quotaInfo, secondsToPacificMidnight } from "./adapters.js";

describe("detalle de errores del proveedor para los registros", () => {
  it("saca el mensaje del JSON y oculta claves y correos", () => {
    expect(errorDetail(JSON.stringify({ error: { message: "Invalid key gsk_abcdefghijklmnop for ana@correo.com" } }))).toBe("Invalid key [clave] for [correo]");
    expect(errorDetail("texto plano\n  con saltos")).toBe("texto plano con saltos");
    expect(errorDetail("x".repeat(500)).length).toBe(220);
  });
});

describe("mensajes para el proveedor", () => {
  it("un mensaje con solo partes de texto se manda como texto simple; con imagen se deja igual", async () => {
    const { wireMessages } = await import("./adapters.js");
    const out = wireMessages([
      { role: "system", content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] },
      { role: "user", content: [{ type: "text", text: "mira" }, { type: "image_url", image_url: { url: "data:image/png;base64,AA" } }] },
      { role: "user", content: "hola" }
    ]);
    expect(out[0].content).toBe("a\n\nb");
    expect(Array.isArray(out[1].content)).toBe(true);
    expect(out[2].content).toBe("hola");
  });
});

describe("quotaInfo (cupo del minuto o del día)", () => {
  const now = Date.UTC(2026, 11, 22, 20, 0, 0); // 12:00 en California
  it("Gemini sin cupo del día: espera hasta medianoche de California", () => {
    const body = JSON.stringify([{ error: { code: 429, message: "You exceeded your current quota", details: [
      { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "20" }] },
      { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "33s" }] } }]);
    const q = quotaInfo(body, now);
    expect(q.daily).toBe(true);
    expect(q.limit).toBe(20);
    expect(q.retrySec).toBe(12 * 3600);
  });
  it("Gemini sin cupo del minuto: usa retryDelay", () => {
    const body = JSON.stringify({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", quotaValue: "10" }] }, { retryDelay: "21.5s" }] } });
    expect(quotaInfo(body, now)).toEqual({ retrySec: 22, daily: false, limit: 10 });
  });
  it("Groq sin cupo del día: lee «try again in»", () => {
    const q = quotaInfo("Rate limit reached for model `x` on requests per day (RPD): Limit 1000, Used 1000, Requested 1. Please try again in 7m12.5s.", now);
    expect(q).toEqual({ retrySec: 433, daily: true, limit: 1000 });
  });
  it("Groq por minuto", () => {
    expect(quotaInfo("on tokens per minute (TPM): Limit 8000, Used 7429, Requested 6085. Please try again in 41.355s.", now)).toEqual({ retrySec: 42, daily: false, limit: 8000 });
  });
  it("medianoche de California nunca da menos de un minuto", () => {
    expect(secondsToPacificMidnight(Date.UTC(2026, 11, 23, 7, 59, 59))).toBe(60);
  });
});
