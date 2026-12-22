import { describe, expect, it } from "vitest";
import { MEMORY_MAX_CHARS, MEMORY_MAX_ITEMS, applyMemoryTags, memoryAllowed, memoryContext, normalizeMemory, type MemoryState } from "./memory.js";

const makeState = (count: number, by: "mon" | "persona" = "mon"): MemoryState => ({
  enabled: true,
  items: Array.from({ length: count }, (_, i) => ({ id: `item${i.toString().padStart(4, "0")}`, text: `recuerdo ${i}`, createdMs: i + 1, by }))
});

describe("Mon Memoria: límites y conservación", () => {
  it("normaliza el máximo de recuerdos y de caracteres", () => {
    const raw = { enabled: true, items: Array.from({ length: MEMORY_MAX_ITEMS + 5 }, (_, i) => ({ id: `item${i.toString().padStart(4, "0")}`, text: "x".repeat(MEMORY_MAX_CHARS + 20), createdMs: i, by: "persona" })) };
    const state = normalizeMemory(raw);
    expect(state.items).toHaveLength(MEMORY_MAX_ITEMS);
    expect(state.items.every(item => item.text.length <= MEMORY_MAX_CHARS)).toBe(true);
  });

  it("no permite recuerdos con datos privados bloqueados", () => {
    expect(memoryAllowed("Mi contraseña es secreta")).toBe(false);
    expect(memoryAllowed("Mi diagnóstico es importante")).toBe(false);
    expect(memoryAllowed("El proyecto se llama Mon IA")).toBe(true);
  });

  it("evita duplicados y respeta el máximo", () => {
    const start = makeState(MEMORY_MAX_ITEMS - 1);
    const result = applyMemoryTags(start, "[[memoria: Recuerdo nuevo]] [[memoria: Recuerdo nuevo]]", 999);
    expect(result.state.items).toHaveLength(MEMORY_MAX_ITEMS);
    expect(result.changes.added).toHaveLength(1);
  });

  it("nunca elimina recuerdos manuales cuando los 60 espacios son de la persona", () => {
    const start = makeState(MEMORY_MAX_ITEMS, "persona");
    const result = applyMemoryTags(start, "[[memoria: Otro recuerdo de Mon]]", 999);
    expect(result.state.items).toEqual(start.items);
    expect(result.changes.added).toHaveLength(0);
    expect(result.changes.removed).toHaveLength(0);
  });

  it("reemplaza el recuerdo más antiguo de Mon antes que uno manual", () => {
    const start: MemoryState = {
      enabled: true,
      items: [
        { id: "mon00001", text: "antiguo de Mon", createdMs: 1, by: "mon" },
        ...makeState(MEMORY_MAX_ITEMS - 1, "persona").items
      ]
    };
    const result = applyMemoryTags(start, "[[memoria: Nuevo de Mon]]", 1000);
    expect(result.state.items).toHaveLength(MEMORY_MAX_ITEMS);
    expect(result.state.items.some(item => item.text === "antiguo de Mon")).toBe(false);
    expect(result.state.items.filter(item => item.by === "persona")).toHaveLength(MEMORY_MAX_ITEMS - 1);
  });

  it("no añade recuerdos al contexto cuando la memoria está desactivada", () => {
    const state = makeState(2);
    expect(memoryContext({ ...state, enabled: false })).toBe("");
  });
});
