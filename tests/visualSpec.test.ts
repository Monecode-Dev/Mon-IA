import { describe, it, expect } from "vitest";
import { parseSlides, parseDiagram, slidesToMarkdown, safeImage, iconOf, treeShape } from "../src/lib/visualSpec";
describe("hojitas", () => {
  it("lee hojitas con pasos, icono e imagen segura", () => {
    const s = parseSlides('```mon-slides\n{"title":"Plantar","slides":[{"title":"Cava","text":"Haz un hoyo","steps":["a","b"],"icon":"planta","image":"javascript:alert(1)"},{"title":"Riega","image":"https://x.com/a.png","chart":{"type":"bar","data":[1,2]}}],}\n```')!;
    expect(s.title).toBe("Plantar"); expect(s.slides).toHaveLength(2);
    expect(s.slides[0]).toMatchObject({ icon: "plant", image: "", steps: ["a", "b"] });
    expect(s.slides[1].image).toBe("https://x.com/a.png"); expect(s.slides[1].visual).toContain("bar");
    expect(slidesToMarkdown(s)).toContain("## Cava");
  });
  it("rechaza lo que no son hojitas", () => { expect(parseSlides('{"a":1}')).toBeNull(); expect(parseSlides("nada")).toBeNull(); });
  it("acepta rutas de la biblioteca y rechaza http", () => { expect(safeImage("/api/libraryImage?id=ab_1")).toBe("/api/libraryImage?id=ab_1"); expect(safeImage("http://x.com/a.png")).toBe(""); expect(iconOf("Lightbulb")).toBe("idea"); });
});
describe("diagramas", () => {
  it("árbol", () => { const d = parseDiagram('{"type":"árbol","title":"Seres vivos","root":{"label":"Vida","children":[{"label":"Animales","children":["Aves","Peces"]},"Plantas"]}}')!; expect(d.type).toBe("tree"); expect(treeShape(d.root!)).toEqual({ leaves: 3, depth: 3 }); });
  it("mapa mental sin root", () => { expect(parseDiagram('{"type":"mapa mental","title":"Agua","branches":["Ciclo","Usos"]}')!.root!.label).toBe("Agua"); });
  it("flujo, línea de tiempo y ciclo", () => {
    expect(parseDiagram('{"type":"flow","steps":["A","B","C"]}')!.items).toHaveLength(3);
    expect(parseDiagram('{"type":"timeline","items":[{"date":"1492","label":"Llegada"},{"date":"1821","label":"Independencia"}]}')!.items[1].date).toBe("1821");
    expect(parseDiagram('{"type":"ciclo","items":["a"]}')).toBeNull();
  });
  it("comparación y venn", () => {
    expect(parseDiagram('{"type":"compare","columns":[{"title":"A","items":["x"]},{"title":"B","items":["y"]}]}')!.columns).toHaveLength(2);
    expect(parseDiagram('{"type":"venn","sets":[{"title":"Gatos"},{"title":"Perros"}],"overlap":["mascotas"]}')!.overlap).toBe("mascotas");
  });
  it("tipo desconocido", () => { expect(parseDiagram('{"type":"pizza","items":["a","b"]}')).toBeNull(); });
});
