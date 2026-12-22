// Mon Code Evolution: buscar y reemplazar en el proyecto, pendientes, cambios y abrir rápido.
import { describe, expect, it } from "vitest";
import { changedFiles, findTodos, fuzzyFiles, lineDiff, replaceProject, searchProject, searchRegex } from "../src/lib/codeTools";

const files = { "index.html": "<div id=\"total\"></div>\n<script src=\"js/app.js\"></script>", "js/app.js": "let total = 0;\n// TODO: limpiar\ntotal += 1;" };

describe("buscar y reemplazar en todo el proyecto", () => {
  it("encuentra en varios archivos con línea", () => {
    const hits = searchProject(files, searchRegex("total"));
    expect(hits.length).toBe(3);
    expect(hits[1]).toEqual({ path: "js/app.js", line: 1, col: 5, text: "let total = 0;" });
  });
  it("una expresión inválida no rompe", () => {
    expect(searchRegex("(", { regex: true })).toBe(null);
  });
  it("reemplaza y cuenta", () => {
    const r = replaceProject(files, searchRegex("total", { word: true }), "suma");
    expect(r.count).toBe(3);
    expect(r.files["js/app.js"].startsWith("let suma = 0;")).toBe(true);
    expect(r.changed.length).toBe(2);
  });
});

describe("pendientes, cambios y abrir rápido", () => {
  it("lista los TODO", () => { expect(findTodos(files).length).toBe(1); });
  it("cuenta líneas añadidas y quitadas", () => {
    expect(lineDiff("a\nb\nc", "a\nx\nc\nd")).toEqual({ added: 2, removed: 1 });
    expect(changedFiles({ "a.js": "1", "b.js": "2" }, { "a.js": "1", "c.js": "3" }).map(c => c.kind)).toEqual(["nuevo", "eliminado"]);
  });
  it("abre rápido por nombre", () => {
    expect(fuzzyFiles(["index.html", "js/app.js", "css/style.css"], "app")[0]).toBe("js/app.js");
  });
});
