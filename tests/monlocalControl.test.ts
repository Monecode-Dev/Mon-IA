import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
const { parseKeyCombo, validateAction, validateMarks } = createRequire(import.meta.url)("../monlocal/control.cjs");

describe("MonLocal control: validación", () => {
  it("acepta combinaciones normales", () => {
    expect(parseKeyCombo("Ctrl+S").vks).toEqual([0x11, 0x53]);
    expect(parseKeyCombo("enter").vks).toEqual([0x0d]);
    expect(parseKeyCombo("ctrl+shift+t").vks).toEqual([0x11, 0x10, 0x54]);
    expect(parseKeyCombo("f5").vks).toEqual([0x74]);
  });
  it("bloquea teclas Windows, Alt+F4 y Ctrl+Alt+Supr", () => {
    expect(() => parseKeyCombo("win+r")).toThrow();
    expect(() => parseKeyCombo("alt+f4")).toThrow();
    expect(() => parseKeyCombo("ctrl+alt+delete")).toThrow();
    expect(() => parseKeyCombo("ctrl+alt+shift+a+b")).toThrow();
    expect(() => parseKeyCombo("")).toThrow();
  });
  it("valida clics, texto y desplazamiento", () => {
    expect(validateAction({ type: "click", x: 0.5, y: 0.25, double: true })).toMatchObject({ type: "click", button: "left", double: true });
    expect(() => validateAction({ type: "click", x: 1.2, y: 0.2 })).toThrow();
    expect(() => validateAction({ type: "click", x: "a", y: 0.2 })).toThrow();
    expect(() => validateAction({ type: "type", text: "" })).toThrow();
    expect(() => validateAction({ type: "type", text: "a".repeat(501) })).toThrow();
    expect(validateAction({ type: "scroll", direction: "up", amount: 3 })).toMatchObject({ direction: "up", amount: 3 });
    expect(() => validateAction({ type: "scroll", amount: 50 })).toThrow();
    expect(() => validateAction({ type: "formatear" })).toThrow();
  });
  it("limpia las marcas del overlay", () => {
    const m = validateMarks([{ x: 0.1, y: 0.2, label: "<b>Hola</b>\n" }, { x: 5, y: 0 }, null]);
    expect(m).toHaveLength(1);
    expect(m[0].label).not.toMatch(/[<>\n]/);
  });
});
