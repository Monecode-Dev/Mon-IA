// Modelos Mon creados en el panel: nombres válidos, sin pisar los de siempre, y disponibles según el plan.
import { afterEach, describe, expect, it } from "vitest";
import { allMonModels, isMonModel, modelsForPlan, normalizeCustomModels, setCustomModels } from "./plans.js";
import { normalizeConfig } from "./settings.js";

afterEach(() => setCustomModels([]));
describe("modelos Mon propios", () => {
  it("valida nombres y no deja repetir los de siempre", () => {
    const l = normalizeCustomModels([{ id: "Mon-8.0-Tutor", info: "Tutor", plan: "pro" }, { id: "Mon-5.5" }, { id: "mi modelo" }, { id: "Mon-8.0-tutor" }, { id: "Mon-X", plan: "nada" }]);
    expect(l.map(m => m.id)).toEqual(["Mon-8.0-Tutor", "Mon-X"]);
    expect(l[1].plan).toBe("free");
  });
  it("aparecen en el plan que corresponde y en los superiores", () => {
    setCustomModels(normalizeCustomModels([{ id: "Mon-8.0-Tutor", plan: "pro" }, { id: "Mon-Off", plan: "free", enabled: false }]));
    expect(modelsForPlan("free")).not.toContain("Mon-8.0-Tutor");
    expect(modelsForPlan("pro")).toContain("Mon-8.0-Tutor");
    expect(modelsForPlan("max")).toContain("Mon-8.0-Tutor");
    expect(isMonModel("Mon-8.0-Tutor")).toBe(true); expect(isMonModel("Mon-Off")).toBe(false);
    expect(allMonModels()).toContain("Mon-5.5");
  });
  it("la configuración pública los trae", () => {
    expect(normalizeConfig({ customModels: [{ id: "Mon-Chef", plan: "coding", info: "Cocina" }] }).customModels).toEqual([{ id: "Mon-Chef", info: "Cocina", plan: "coding", enabled: true }]);
    expect(normalizeConfig({}).customModels).toEqual([]);
  });
});
