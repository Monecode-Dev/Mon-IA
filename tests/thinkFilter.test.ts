import { describe, expect, it } from "vitest";
import { stripThink, thinkFilter } from "../src/lib/thinkFilter";

const feed = (parts: string[]) => { const f = thinkFilter(); return parts.map(p => f.push(p)).join("") + f.end(); };

describe("thinkFilter", () => {
  it("quita el borrador completo", () => { expect(stripThink("<think>\npienso...\n</think>\n\nHola, ¿qué tal?")).toBe("Hola, ¿qué tal?"); });
  it("deja el texto normal igual", () => { expect(stripThink("Hola <b>mundo</b> 2 < 3")).toBe("Hola <b>mundo</b> 2 < 3"); });
  it("funciona con etiquetas partidas entre pedazos", () => {
    expect(feed(["<thi", "nk>bla bla</th", "ink>", "\n\nRes", "puesta"])).toBe("Respuesta");
    expect(feed(["Hola <", "think>x</think> adiós"])).toBe("Hola  adiós");
  });
  it("un borrador sin cerrar no se muestra", () => { expect(feed(["<think>todavía pensando"])).toBe(""); });
  it("un «<» suelto al final se entrega al terminar", () => { expect(feed(["a <"])).toBe("a <"); });
  it("no escribe nada mientras solo hay borrador", () => { const f = thinkFilter(); expect(f.push("<think>abc")).toBe(""); expect(f.push("</think>Hola")).toBe("Hola"); });
});
