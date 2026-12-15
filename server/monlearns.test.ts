// Monlearns: @nombres, catálogo, plan y Smart Router.
import { describe, expect, it } from "vitest";
import { BUILTIN_LEARNS, classifyMessage, mentionedHandles, mergeLearns, parseCoopPlan, routeModel, usableLearns } from "./monlearns.js";

const PLAN = ["Mon-5.5", "Mon-5.3-flash", "Mon-6.3-smart", "Mon-7.5", "Mon-2.4-Picture", "Mon-7.7", "Mon-6.8-Code", "Mon-10.2-Thinking", "Mon-9.8-code"];
describe("Monlearns", () => {
  it("trae al menos 9 iniciales con Smart Router y Agentic Co-op", () => {
    expect(BUILTIN_LEARNS.length).toBeGreaterThanOrEqual(9);
    expect(BUILTIN_LEARNS.map(l => l.handle)).toContain("router"); expect(BUILTIN_LEARNS.map(l => l.handle)).toContain("coop");
  });
  it("encuentra @nombres y no confunde correos", () => {
    expect(mentionedHandles("@tutor explícame esto y @Router")).toEqual(["tutor", "router"]);
    expect(mentionedHandles("escribe a ana@correo.com")).toEqual([]);
  });
  it("el dueño apaga uno y crea otro", () => {
    const l = mergeLearns([{ id: "tutor", builtIn: true, enabled: false }, { handle: "@chef", name: "Chef", plan: "pro" }, { handle: "tutor" }], { chef: "Eres chef." });
    expect(l.find(x => x.id === "tutor")!.enabled).toBe(false);
    const chef = l.find(x => x.id === "chef")!; expect(chef.instructions).toBe("Eres chef."); expect(chef.builtIn).toBe(false);
    expect(usableLearns(l, "free", null).some(x => x.id === "chef")).toBe(false);
    expect(usableLearns(l, "pro", ["chef"]).map(x => x.id)).toEqual(["chef"]);
  });
  it("Smart Router elige por tipo de mensaje", () => {
    expect(classifyMessage("hola")).toBe("light");
    expect(routeModel("hola", PLAN, "Mon-5.5").model).toBe("Mon-5.3-flash");
    expect(routeModel("hazme una app en html con un juego", PLAN, "Mon-5.5").model).toBe("Mon-9.8-code");
    expect(routeModel("calcula la integral de x^2 paso a paso", PLAN, "Mon-5.5").model).toBe("Mon-10.2-Thinking");
    expect(routeModel("hazme una app", ["Mon-5.5", "Mon-5.3-flash", "Mon-6.3-smart"], "Mon-5.5").model).toBe("Mon-6.3-smart");
    expect(routeModel("cuéntame sobre los volcanes de Guatemala", PLAN, "Mon-7.5").model).toBe("Mon-7.5");
  });
  it("lee el plan del Co-op o usa uno por defecto", () => {
    expect(parseCoopPlan('Plan: [{"rol":"Matemático","tarea":"Resuelve"},{"rol":"Revisor","tarea":"Revisa"}]')).toHaveLength(2);
    expect(parseCoopPlan("nada")).toHaveLength(2);
  });
});
