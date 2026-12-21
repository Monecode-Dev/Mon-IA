import { describe, expect, it } from "vitest";
import { OTHER_MODELS, isOtherModel, otherKey, otherModelInstruction, otherModelsForPlan } from "./otherModels.js";
import { ALL_MON_MODELS } from "./plans.js";
import { NON_CHAT_MODEL, isOpenRouterFreeModel } from "./router.js";

describe("Otros Modelos", () => {
  it("cada plan suma los de los planes de abajo", () => {
    expect(otherModelsForPlan("free")).toEqual(["Gemini Liryia", "Gemini Hydrogen"]);
    expect(otherModelsForPlan("pro")).toContain("GPT-OSS 120B");
    expect(otherModelsForPlan("pro")).not.toContain("Gemini Helium");
    expect(otherModelsForPlan("max")).toHaveLength(OTHER_MODELS.length);
  });
  it("no chocan con los modelos Mon y solo usan modelos gratis de chat", () => {
    for (const m of OTHER_MODELS) {
      expect(ALL_MON_MODELS).not.toContain(m.id);
      expect(NON_CHAT_MODEL.test(m.route.modelId)).toBe(false);
      if (m.route.providerId === "openrouter") expect(isOpenRouterFreeModel(m.route.modelId)).toBe(true);
      expect(m.route.modelId).not.toMatch(/neon|carbon/); // Google los cobra: no tienen nivel gratis
      expect(m.dailyCap).toBeGreaterThan(0);
    }
    // OpenRouter gratis: 50 al día para toda la cuenta; Otros Modelos deja más de la mitad a los modelos Mon.
    expect(OTHER_MODELS.filter(m => m.route.providerId === "openrouter").reduce((a, m) => a + m.dailyCap, 0)).toBeLessThanOrEqual(20);
  });
  it("la IA puede decir qué modelo es solo con Otros Modelos", () => {
    expect(otherModelInstruction("Gemini Liryia")).toContain("Gemini 3.8 Flash");
    expect(otherModelInstruction("Mon-5.5")).toBe("");
    expect(isOtherModel("Mon-5.5")).toBe(false);
    expect(otherKey("GPT-OSS 120B")).toBe("gpt-oss-120b");
  });
});
