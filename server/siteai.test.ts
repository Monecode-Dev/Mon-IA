import { describe, expect, it } from "vitest";
import { AGENT_CONTEXT_MAX, agentAllowed, cleanAgentContext, parseSiteMessages, siteAgentPrompt } from "./siteai.js";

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
