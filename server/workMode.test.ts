import { describe, expect, it } from "vitest";
import { cleanProjectMemoryText, normalizeProjectMemory, normalizeWorkMode, projectMemoryTextAllowed, workModeInstruction } from "./workMode.js";

describe("Mon Agent work modes", () => {
  it("normalizes untrusted mode values to app-only", () => {
    expect(normalizeWorkMode("auto")).toBe("auto");
    expect(normalizeWorkMode("tools")).toBe("tools");
    expect(normalizeWorkMode("execute-everything")).toBe("app");
  });
  it("instructs the agent not to claim unverified tool execution", () => {
    for (const mode of ["app", "tools", "auto"] as const) expect(workModeInstruction(mode)).toMatch(/no.*herramienta|no inventes|no afirmes|no sugieras|no supongas/i);
  });
  it("cleans and limits project memory text", () => {
    expect(cleanProjectMemoryText("  Proyecto\n estable  ")).toBe("Proyecto estable");
    expect(cleanProjectMemoryText("x".repeat(400))).toHaveLength(280);
  });
  it("rejects secrets from project memory", () => {
    expect(projectMemoryTextAllowed("Usa React para la interfaz")).toBe(true);
    expect(projectMemoryTextAllowed("api_key: supersecreto12345")).toBe(false);
    expect(projectMemoryTextAllowed("sk-abcdefghijklmnopqrstuvwxyz123456")).toBe(false);
    expect(projectMemoryTextAllowed("GOCSPX-abcdefghijklmnopqrstuvwxyz123456")).toBe(false);
    expect(projectMemoryTextAllowed("glpat-abcdefghijklmnopqrstuvwxyz123456")).toBe(false);
  });
  it("normalizes memory to a maximum of 40 entries", () => {
    const items = Array.from({ length: 45 }, (_, i) => ({ id: `id-${i}`, text: `Dato de proyecto número ${i}`, createdMs: i, updatedMs: i }));
    expect(normalizeProjectMemory({ items })).toHaveLength(40);
  });
});
