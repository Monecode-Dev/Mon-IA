import { describe, expect, it } from "vitest";
import { AGENT_CONTEXT_MAX, agentAllowed, cleanAgentContext, effectiveCap, siteJobId, parseSiteMessages, siteAgentPrompt, siteArea, siteQuota, siteUsageOf, visitorId } from "./siteai.js";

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
  it("solo cambia Codyslearn y Ya Quedó", () => {
    expect(q).toEqual({ perVisitor: 35, perNetwork: 300, cap: 500 });
    expect(siteQuota("yaquedo-app.vercel.app")).toEqual({ perVisitor: 400, perNetwork: 2000, cap: 2000 });
    for (const d of ["mitienda.com", "monbase.vercel.app", "www.codyslearn.vercel.app", "constructor", "", undefined]) expect(siteQuota(d)).toBeNull();
    expect(effectiveCap(null, 45, false, 80)).toBe(45); expect(effectiveCap(null, 100, false, 80)).toBe(80); // las demás, como siempre
  });
  it("un tope guardado antes no deja a la gente sin su cupo; uno guardado después manda", () => {
    expect(effectiveCap(q, 45, false, 80)).toBe(q.cap); expect(effectiveCap(q, 900, false, 80)).toBe(900); expect(effectiveCap(q, 45, true, 80)).toBe(45); expect(effectiveCap(q, undefined, true, 0)).toBe(q.cap);
  });
  it("lo que queda sale del conteo real y dice qué se acaba primero", () => {
    expect(siteUsageOf(q, 500, { lab: 1, learn: 0, network: 1, site: 1 }, 9)).toEqual({ lab: { left: 34, limit: 35, used: 1, resetAtMs: 9, scope: "person" }, learn: { left: 35, limit: 35, used: 0, resetAtMs: 9, scope: "person" } });
    expect(siteUsageOf(q, 500, { lab: 33, learn: 10, network: 43, site: 495 }, 9)).toMatchObject({ lab: { left: 2, scope: "person" }, learn: { left: 5, scope: "shared" } });
    expect(siteUsageOf(q, 500, { lab: 0, learn: 10, network: 299, site: 299 }, 9)).toMatchObject({ lab: { left: 1, scope: "shared" }, learn: { left: 1, scope: "shared" } });
    expect(siteUsageOf(q, 500, { lab: 36, learn: 0, network: 36, site: 36 }, 9)).toMatchObject({ lab: { left: 0, scope: "person" }, learn: { left: 35 } });
  });
  it("sabe en qué parte está, también con la versión anterior de la página", () => {
    expect(siteArea("lab")).toBe("lab"); expect(siteArea("learn", "encargo12345")).toBe("learn"); expect(siteArea(undefined, "encargo12345")).toBe("lab"); expect(siteArea(undefined)).toBe("learn"); expect(siteArea("calls")).toBe("learn");
  });
  it("códigos de persona y de encargo", () => {
    expect(visitorId("a".repeat(22))).toHaveLength(22); expect(visitorId("corto")).toBe(""); expect(visitorId("../../users/x-aaaaaaaa")).toBe("");
    expect(siteJobId("abc123def456")).toBe("abc123def456"); expect(siteJobId("a.b.c.d.e.f")).toBe(""); expect(siteJobId("__proto__")).toBe("");
  });
});
