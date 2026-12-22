// Mon Videos: cada video con una dirección distinta y reglas de ritmo según la duración.
import { describe, expect, it } from "vitest";
import { LOOKS, directionNote, hasOwnStyle, pacing, pickLook, rememberLook, videoLength } from "./videoDirection.js";

describe("dirección creativa", () => {
  it("no repite los estilos de los últimos videos de la persona", () => {
    const recent = LOOKS.slice(0, 4).map(l => l.id);
    for (const r of [0, 0.3, 0.6, 0.99]) expect(recent).not.toContain(pickLook(recent, r).id);
    // Con valores distintos de rnd salen estilos distintos.
    expect(new Set([0, 0.2, 0.4, 0.6, 0.8].map(r => pickLook([], r).id)).size).toBe(5);
  });
  it("recuerda los últimos estilos sin repetir y como máximo 6", () => {
    expect(rememberLook(["a", "b"], "b")).toEqual(["b", "a"]);
    expect(rememberLook(["1", "2", "3", "4", "5", "6"], "7")).toEqual(["7", "1", "2", "3", "4", "5"]);
  });
  it("si la persona pidió un estilo, se respeta", () => {
    expect(hasOwnStyle("un gato en estilo anime")).toBe(true);
    expect(hasOwnStyle("hazlo en pixel art")).toBe(true);
    expect(hasOwnStyle("un conejito saltando en el parque")).toBe(false);
    expect(directionNote(null, 8)).not.toMatch(/DIRECCIÓN DE ESTE VIDEO/);
  });
  it("ritmo según la duración: gancho, tomas distintas y remate", () => {
    expect(videoLength(15)).toBe(15); expect(videoLength("15")).toBe(15); expect(videoLength(99)).toBe(8); expect(videoLength(undefined)).toBe(8);
    expect(pacing(8)).toMatch(/2 o 3 tomas/); expect(pacing(15)).toMatch(/4 o 5 tomas/);
    expect(pacing(15)).toMatch(/Gancho/); expect(pacing(15)).toMatch(/Nunca repitas/); expect(pacing(8)).toMatch(/Remate/);
    const note = directionNote(LOOKS[0], 15);
    expect(note).toMatch(/tráiler épico/); expect(note).toMatch(/manda lo que pidió/);
  });
});
