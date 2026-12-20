// Mon Pizarra, Mon Paneles y Mon en reuniones: limpieza de lo que propone la IA.
import { describe, expect, it } from "vitest";
import { MAX_BOARD_NODES, boardBrief, isCanvasKind, looseObject, normalizeBoard, normalizeDashboard, normalizeMeetingNotes } from "./canvas.js";

describe("pizarra propuesta por la IA", () => {
  it("lee JSON con cercas de código y comas sobrantes", () => {
    expect(looseObject('Aquí está:\n```json\n{"title":"x","nodes":[{"id":"a","text":"Hola"},],}\n```')?.title).toBe("x");
    expect(looseObject("sin json")).toBeNull();
  });
  it("limpia ids repetidos, formas y colores inválidos y une hijos con su padre", () => {
    const b = normalizeBoard({ title: "Plan", layout: "raro", nodes: [{ id: "a", text: "Centro" }, { id: "a", text: "Repetido", shape: "estrella", color: "neón", parent: "a" }, { id: "c", text: "   " }] })!;
    expect(b.layout).toBe("mindmap");
    expect(b.nodes.length).toBe(2);
    expect(new Set(b.nodes.map(n => n.id)).size).toBe(2);
    expect(b.nodes[1].shape).toBe("note"); expect(b.nodes[1].color).toBe("yellow");
    expect(b.edges).toEqual([{ from: "a", to: b.nodes[1].id, label: "" }]);
  });
  it("descarta flechas hacia notas que no existen y limita el tamaño", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ id: `n${i}`, text: `Idea ${i}` }));
    const b = normalizeBoard({ nodes: many, edges: [{ from: "n1", to: "zz" }, { from: "n1", to: "n2" }, { from: "n1", to: "n2" }, { from: "n3", to: "n3" }] })!;
    expect(b.nodes.length).toBe(MAX_BOARD_NODES);
    expect(b.edges).toEqual([{ from: "n1", to: "n2", label: "" }]);
  });
  it("al ampliar, permite unir con notas que ya estaban y no reutiliza sus ids", () => {
    const b = normalizeBoard({ nodes: [{ id: "a", text: "Nueva", parent: "a" }, { id: "nuevo2", text: "Otra", parent: "viejo" }] }, ["a", "viejo"])!;
    expect(b.nodes[0].id).not.toBe("a");
    expect(b.nodes[1].parent).toBe("viejo");
    expect(b.edges.some(e => e.from === "viejo" && e.to === "nuevo2")).toBe(true);
  });
  it("sin notas no hay pizarra", () => { expect(normalizeBoard({ nodes: [] })).toBeNull(); expect(normalizeBoard("x")).toBeNull(); });
  it("resume la pizarra en líneas id: texto", () => { expect(boardBrief([{ id: "a", text: "Uno" }, { text: "sin id" }])).toBe("a: Uno"); });
  it("solo acepta los pedidos conocidos", () => { expect(isCanvasKind("board")).toBe(true); expect(isCanvasKind("borrarTodo")).toBe(false); });
});

describe("panel propuesto por la IA", () => {
  const cols = ["Fecha", "Producto", "Ventas"];
  it("solo usa columnas que existen", () => {
    const d = normalizeDashboard({ title: "Ventas", tiles: [{ label: "Total", col: "Ventas", agg: "sum" }, { label: "Malo", col: "Inventada", agg: "sum" }, { label: "Filas", agg: "count" }],
      charts: [{ title: "Por producto", type: "pie", x: "Producto", y: "Ventas", agg: "sum" }, { title: "x", type: "bar", x: "Nada", y: "Ventas" }], insights: ["Uno", ""] }, cols)!;
    expect(d.tiles.map(t => t.label)).toEqual(["Total", "Filas"]);
    expect(d.charts.length).toBe(1); expect(d.charts[0].type).toBe("pie");
    expect(d.insights).toEqual(["Uno"]);
  });
  it("gráfica sin columna numérica cuenta filas", () => {
    const d = normalizeDashboard({ charts: [{ title: "Cuántos", type: "bar", x: "Producto" }] }, cols)!;
    expect(d.charts[0].agg).toBe("count");
  });
  it("sin nada usable no hay panel", () => { expect(normalizeDashboard({ tiles: [{ label: "x", col: "nope", agg: "sum" }] }, cols)).toBeNull(); });
});

describe("notas de reunión", () => {
  it("limpia tareas y listas", () => {
    const n = normalizeMeetingNotes({ summary: "Se habló del lanzamiento.", tasks: [{ text: "Enviar el informe", who: "Ana" }, { text: "" }, "Llamar al cliente"], points: ["a", 3, ""] })!;
    expect(n.title).toBe("Reunión");
    expect(n.tasks.map(t => t.text)).toEqual(["Enviar el informe", "Llamar al cliente"]);
    expect(n.points).toEqual(["a", "3"]);
  });
  it("sin resumen ni tareas no hay notas", () => { expect(normalizeMeetingNotes({ title: "x" })).toBeNull(); });
});
