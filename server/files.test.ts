import { describe, expect, it } from "vitest";
import { extractFiles, firstTable, mdBlocks, safePath, toCsv } from "../src/lib/files.js";
describe("archivos de la IA", () => {
  it("rutas seguras", () => {
    expect(safePath("src/app.js")).toBe("src/app.js"); expect(safePath("./index.html")).toBe("index.html");
    expect(safePath("/abs/x.js")).toBe("abs/x.js"); // se vuelve relativa, nunca sale del proyecto
    for (const bad of ["../etc/passwd", "a/../../b.js", "virus.exe", "a/.ssh/id.txt", "x<y>.js", "C:\\\\win\\\\x.js"]) expect(safePath(bad), bad).toBeNull();
  });
  it("detecta archivos con varias formas de nombrarlos", () => {
    const md = "Aquí está:\n```html:index.html\n<h1>Hola</h1>\n```\n**style.css**\n```css\nh1{color:red}\n```\n```js src/main.js\nconsole.log(1)\n```\n```python\nprint('sin nombre')\n```\n```js:../hack.js\nx\n```";
    const f = extractFiles(md);
    expect(f.map(x => x.path)).toEqual(["index.html", "style.css", "src/main.js"]);
    expect(f[1].content).toBe("h1{color:red}");
  });
  it("tablas a CSV y bloques de documento", () => {
    const md = "# Título\nTexto\n\n| Nombre | Edad |\n|---|---|\n| Ana | 12 |\n| Luis, Jr | 9 |\n\n- uno\n- **dos**";
    expect(firstTable(md)).toEqual([["Nombre", "Edad"], ["Ana", "12"], ["Luis, Jr", "9"]]);
    expect(toCsv(firstTable(md)!)).toBe('\ufeffNombre,Edad\r\nAna,12\r\n"Luis, Jr",9');
    expect(mdBlocks(md).map(b => b.type)).toEqual(["h1", "p", "table", "li", "li"]);
    expect(mdBlocks(md)[4].text).toBe("dos");
  });
});
import { lineDiff, parseAgentReply, syntaxProblems } from "../src/lib/codeProjects.js";
describe("agente de Mon Code", () => {
  it("lee plan, archivos nuevos/modificados/eliminados y cuenta líneas", () => {
    const cur = { "index.html": "<h1>a</h1>\n<p>b</p>", "old.js": "x\ny" };
    const txt = "## Plan\n1. Cambiar título\n```html:index.html\n<h1>Nuevo</h1>\n<p>b</p>\n```\n```js:src/juego.js\nconst a = 1;\n```\nELIMINAR: old.js\n## Cambios\n- listo";
    const r = parseAgentReply(txt, cur);
    expect(r.changes.map(c => [c.path, c.kind, c.added, c.removed])).toEqual([["index.html", "modificado", 1, 1], ["src/juego.js", "nuevo", 1, 0], ["old.js", "eliminado", 0, 2]]);
    expect(r.notes).toMatch(/## Plan/); expect(r.notes).not.toMatch(/ELIMINAR/); expect(r.notes).not.toMatch(/```/);
  });
  it("no propone cambios si el archivo quedó igual, ni borra archivos que no existen", () => {
    expect(parseAgentReply("```html:index.html\nigual\n```\nELIMINAR: nada.js", { "index.html": "igual" }).changes).toEqual([]);
  });
  it("diferencias por líneas", () => { expect(lineDiff("a\nb\nc", "a\nx\nc\nd")).toEqual({ added: 2, removed: 1 }); expect(lineDiff("", "a")).toEqual({ added: 1, removed: 0 }); });
  it("detecta errores de sintaxis sin ejecutar el código", () => {
    expect(syntaxProblems("a.json", '{"a":1,}')[0].message).toBeTruthy();
    expect(syntaxProblems("a.js", "let x = ;")).toHaveLength(1);
    expect(syntaxProblems("a.js", "globalThis.__ran = true;")).toEqual([]); expect((globalThis as { __ran?: boolean }).__ran).toBeUndefined();
    expect(syntaxProblems("a.js", "import x from 'y'")).toEqual([]);
  });
});
