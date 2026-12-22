import { describe, expect, it } from "vitest";
import { CODE_PLAN_PHASE, CODE_REVIEW_PHASE, CODE_WORKFLOW, codeAuditPhase, codeMaxTokens, codeTaskText, readCodeTask } from "./codeAgent.js";

describe("Mon Code por fases", () => {
  it("lee y limita la fase", () => {
    expect(readCodeTask(undefined)).toEqual({ phase: "single", plan: "", step: 1, total: 1, report: "" });
    expect(readCodeTask({ phase: "step", step: 9, total: 20, plan: "x".repeat(5000), report: 3 })).toMatchObject({ phase: "step", step: 6, total: 6, report: "" });
    expect(readCodeTask({ phase: "borrar" }).phase).toBe("single");
    expect(readCodeTask({ phase: "review" }).phase).toBe("review");
    expect(readCodeTask({ phase: "step", plan: "x".repeat(5000) }).plan).toHaveLength(3000);
  });
  it("el paso dice cuál toca y lleva el informe", () => {
    const t = codeTaskText({ phase: "step", plan: "1. a\n2. b", step: 2, total: 2, report: "Informe: 1 error" }, "Un juego");
    expect(t).toContain("SOLO el paso 2 de 2"); expect(t).toContain("el último"); expect(t).toContain("Informe: 1 error"); expect(t).toContain("Petición original: Un juego");
  });
  it("el plan es corto y no pide código", () => {
    expect(codeMaxTokens({ phase: "plan", plan: "", step: 1, total: 1, report: "" }, 8192)).toBe(1600);
    expect(codeMaxTokens({ phase: "single", plan: "", step: 1, total: 1, report: "" }, 1024)).toBe(4096);
    expect(CODE_PLAN_PHASE).toContain("No escribas código");
    expect(CODE_WORKFLOW).toContain("<<<<<<< BUSCAR");
    expect(CODE_PLAN_PHASE).toContain("## Requisitos");
    expect(CODE_WORKFLOW).toContain("revisor exigente"); expect(CODE_WORKFLOW).toContain("revisa en silencio");
  });
  it("la revisión lleva plan, requisitos e informe y permite «SIN CAMBIOS»", () => {
    const t = codeTaskText({ phase: "review", plan: "1. a\nRequisitos:\n- vidas", step: 1, total: 1, report: "Informe: ok" }, "Un juego");
    expect(t).toContain("Petición original: Un juego"); expect(t).toContain("- vidas"); expect(t).toContain("Informe: ok");
    expect(CODE_REVIEW_PHASE).toContain("SIN CAMBIOS");
    expect(codeMaxTokens({ phase: "review", plan: "", step: 1, total: 1, report: "" }, 8192)).toBe(8192);
  });
});

describe("Mon Code: auditores en paralelo", () => {
  it("lee la fase audit y su enfoque (por defecto «bugs»)", () => {
    expect(readCodeTask({ phase: "audit", focus: "movil" })).toMatchObject({ phase: "audit", focus: "movil" });
    expect(readCodeTask({ phase: "audit", focus: "otro" }).focus).toBe("bugs");
    expect(readCodeTask({ phase: "review", focus: "movil" }).focus).toBeUndefined();
  });
  it("el auditor solo informa, es corto y lleva el plan", () => {
    const t = { phase: "audit" as const, plan: "1. a\nRequisitos:\n- vidas", step: 1, total: 1, report: "Informe", focus: "requisitos" as const };
    expect(codeTaskText(t, "Un juego")).toContain("- vidas");
    expect(codeTaskText(t, "Un juego")).toContain("solo informa");
    expect(codeAuditPhase("requisitos")).toContain("NO escribas código");
    expect(codeAuditPhase("movil")).toContain("390 px");
    expect(codeAuditPhase("bugs")).toContain("SIN CAMBIOS");
    expect(codeMaxTokens(t, 8192)).toBe(1200);
  });
});
