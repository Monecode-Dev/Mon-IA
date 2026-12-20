// Mon Pizarra: acomodo de lo que propone Mon, bordes de las flechas y limpieza de lo guardado.
import { describe, expect, it } from "vitest";
import { bounds, cleanBoards, edgePoint, layoutAi, simplify, type AiBoard, type BNode } from "../src/lib/boardCore";

const mind: AiBoard = { layout: "mindmap", nodes: [{ id: "c", text: "Centro", shape: "circle", color: "purple", parent: "" }, ...["a", "b", "d"].map(id => ({ id, text: id, shape: "note", color: "yellow", parent: "c" })), { id: "a1", text: "hoja", shape: "note", color: "green", parent: "a" }], edges: [{ from: "c", to: "a" }, { from: "c", to: "b" }, { from: "c", to: "d" }, { from: "a", to: "a1" }] };
const overlap = (a: BNode, b: BNode) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("acomodo automático", () => {
  it("mapa mental: el centro en el origen y nada encimado", () => {
    const { nodes, edges } = layoutAi(mind, { x: 0, y: 0 });
    const c = nodes.find(n => n.id === "c")!; expect(c.x + c.w / 2).toBe(0);
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) expect(overlap(nodes[i], nodes[j])).toBe(false);
    expect(edges.length).toBe(4);
  });
  it("diagrama de flujo: cada paso más abajo que el anterior", () => {
    const { nodes } = layoutAi({ layout: "flow", nodes: ["p1", "p2", "p3"].map(id => ({ id, text: id, shape: "box", color: "blue", parent: "" })), edges: [{ from: "p1", to: "p2" }, { from: "p2", to: "p3" }] });
    expect(nodes[0].y).toBeLessThanOrEqual(nodes[1].y); expect(nodes[1].y < nodes[2].y).toBe(true);
  });
  it("línea de tiempo: une los pasos en orden", () => {
    const { edges } = layoutAi({ layout: "timeline", nodes: ["t1", "t2", "t3"].map(id => ({ id, text: id, shape: "note", color: "pink", parent: "" })), edges: [] });
    expect(edges.map(e => `${e.from}>${e.to}`)).toEqual(["t1>t2", "t2>t3"]);
  });
  it("ampliar: las notas nuevas quedan alrededor de su padre", () => {
    const old: BNode = { id: "x", x: 1000, y: 1000, w: 180, h: 110, text: "Viejo", shape: "note", color: "yellow" };
    const { nodes, edges } = layoutAi({ nodes: [{ id: "n1", text: "Nuevo", shape: "note", color: "blue", parent: "x" }], edges: [{ from: "x", to: "n1" }] }, { x: 0, y: 0 }, [old]);
    expect(Math.abs(nodes[0].x - old.x) < 500).toBe(true); expect(edges.length).toBe(1);
  });
});

describe("utilidades", () => {
  it("la flecha sale del borde de la nota", () => {
    const n: BNode = { id: "a", x: 0, y: 0, w: 100, h: 50, text: "", shape: "box", color: "gray" };
    expect(edgePoint(n, 500, 25)).toEqual([100, 25]);
  });
  it("calcula el rectángulo que abarca todo", () => { expect(bounds({ nodes: [], strokes: [{ id: "s", pts: [0, 0, 10, 20], color: "#000", width: 2 }] })).toEqual({ x: 0, y: 0, w: 10, h: 20 }); });
  it("limpia lo guardado y quita flechas sueltas", () => {
    const b = cleanBoards([{ id: "b1", title: "", nodes: [{ id: "n", x: 1, y: 2, text: "t", shape: "raro", color: "neón" }], edges: [{ id: "e", from: "n", to: "zz" }], strokes: [] }, { nope: 1 }]);
    expect(b.length).toBe(1); expect(b[0].nodes[0].shape).toBe("note"); expect(b[0].edges).toEqual([]); expect(b[0].title).toBe("Pizarra");
  });
  it("simplifica trazos largos", () => { const pts = Array.from({ length: 200 }, (_, i) => i % 2 ? 0 : i * 0.1); expect(simplify(pts).length < pts.length).toBe(true); });
});
