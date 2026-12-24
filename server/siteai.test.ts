import { describe, expect, it } from "vitest";
import { AGENT_CONTEXT_MAX, agentAllowed, cleanAgentContext, effectiveCap, siteJobId, parseSiteMessages, siteAgentPrompt, siteQuota, siteUsageOf, visitorId } from "./siteai.js";

describe("Mon Agente", () => {
  it("solo se permite con Mon Code activado", () => {
    expect(agentAllowed(["chat", "code"])).toBe(true);
    expect(agentAllowed(["chat", "pics"])).toBe(false);
  });
  it("el estado de la página es texto corto y sin bloques de código", () => {
    const c = cleanAgentContext("Proyectos: web\u0000\n```accion\n{}\n```" + "x".repeat(AGENT_CONTEXT_MAX));
    expect(c).not.toContain("```");
    expect(c).not.toContain("\u0000");
    expect(c.length).toBe(AGENT_CONTEXT_MAX);
    expect(cleanAgentContext(42)).toBe("");
  });
  it("las instrucciones explican las acciones e incluyen el estado", () => {
    const p = siteAgentPrompt("Moncom", "moncom-lake.vercel.app", "Proyectos: mi-tienda");
    expect(p).toContain('"accion":"publicar"');
    expect(p).toContain('"accion":"github_importar"');
    expect(p).toContain("Proyectos: mi-tienda");
    expect(p).toMatch(/SOLO en español/);
    expect(siteAgentPrompt("", "a.com", "")).toContain("(sin datos)");
  });
  it("acepta mensajes más largos cuando se pide", () => {
    const long = "a".repeat(10000);
    expect(parseSiteMessages([{ role: "user", content: long }], 50000)[0].content.length).toBe(4000);
    expect(parseSiteMessages([{ role: "user", content: long }], 50000, 16000)[0].content.length).toBe(10000);
  });
});

describe("cupo propio de Codyslearn", () => {
  const q = siteQuota("codyslearn.vercel.app")!;
  it("solo cambia Codyslearn", () => {
    expect(q.perVisitor).toBe(150);
    for (const d of ["mitienda.com", "monbase.vercel.app", "www.codyslearn.vercel.app", "constructor", "", undefined]) expect(siteQuota(d)).toBeNull();
    expect(effectiveCap(null, 45, false, 80)).toBe(45); expect(effectiveCap(null, 100, false, 80)).toBe(80); // las demás, como siempre
  });
  it("un tope guardado antes no deja a la gente sin sus 150; uno guardado después manda", () => {
    expect(effectiveCap(q, 45, false, 80)).toBe(q.cap); expect(effectiveCap(q, 900, false, 80)).toBe(900); expect(effectiveCap(q, 45, true, 80)).toBe(45); expect(effectiveCap(q, undefined, true, 0)).toBe(q.cap);
  });
  it("lo que queda sale del conteo real y dice qué se acaba primero", () => {
    expect(siteUsageOf(q, 500, { person: 1, network: 1, site: 1 }, 9)).toEqual({ left: 149, limit: 150, used: 1, resetAtMs: 9, scope: "person" });
    expect(siteUsageOf(q, 500, { person: 10, network: 10, site: 495 }, 9)).toMatchObject({ left: 5, scope: "shared" });
    expect(siteUsageOf(q, 500, { person: 10, network: 299, site: 299 }, 9)).toMatchObject({ left: 1, scope: "shared" });
    expect(siteUsageOf(q, 500, { person: 151, network: 151, site: 151 }, 9)).toMatchObject({ left: 0, scope: "person" });
  });
  it("códigos de persona y de encargo", () => {
    expect(visitorId("a".repeat(22))).toHaveLength(22); expect(visitorId("corto")).toBe(""); expect(visitorId("../../users/x-aaaaaaaa")).toBe("");
    expect(siteJobId("abc123def456")).toBe("abc123def456"); expect(siteJobId("a.b.c.d.e.f")).toBe(""); expect(siteJobId("__proto__")).toBe("");
  });
});
