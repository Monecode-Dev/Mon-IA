// Mon Code: contexto para proyectos grandes, diferencias por líneas y reintentos (piezas puras).
import { describe, expect, it } from "vitest";
import { guardUnseen, joinPath, linkedPaths, mentionedPaths, onlyReads, outline, pickContext, readRequests } from "../src/lib/codeContext";
import { diffHunks, diffLines, howToTry, jobChanges } from "../src/lib/codeDiff";
import { retryDelay } from "../src/lib/codeRetry";
import { parseAgentReply } from "../src/lib/codeReply";

const big = (n: number) => "x".repeat(n);
describe("contexto del proyecto", () => {
  it("si todo cabe, manda todo y sin mapa", () => {
    const r = pickContext({ "index.html": "<h1>hola</h1>", "a.js": "let a=1" }, { instruction: "cambia el título" });
    expect(r.sent).toEqual(["index.html", "a.js"]); expect(r.map).toBe(""); expect(r.omitted).toEqual([]);
  });
  it("en proyectos grandes manda reglas, lo mencionado y sus vecinos, y el resto en el mapa", () => {
    const files: Record<string, string> = {
      "MONCODE.md": "# Reglas\nUsa tabs.", "index.html": '<script type="module" src="js/main.js"></script>',
      "js/main.js": 'import { mover } from "./jugador.js";\nfunction iniciar(){}', "js/jugador.js": "export function mover(){}\n" + big(20_000),
      "js/enemigos.js": "export class Enemigo {}\n" + big(60_000), "datos/niveles.json": big(60_000)
    };
    const r = pickContext(files, { instruction: "haz que el jugador salte más alto en jugador.js", budget: 50_000 });
    expect(r.sent).toContain("MONCODE.md"); expect(r.sent).toContain("js/jugador.js"); expect(r.sent).toContain("index.html"); expect(r.sent).toContain("js/main.js");
    expect(r.omitted).toContain("js/enemigos.js"); expect(r.map).toContain("js/enemigos.js"); expect(r.map).toContain("Enemigo");
  });
  it("lo que la IA pidió leer entra aunque no se mencione", () => {
    const files = { "a.js": big(40_000), "b.js": big(40_000), "c.js": "function c(){}" };
    const r = pickContext(files, { instruction: "arregla", focus: ["b.js"], budget: 45_000 });
    expect(r.sent).toContain("b.js"); expect(r.sent).not.toContain("a.js");
  });
  it("une rutas relativas y encuentra lo que carga cada archivo", () => {
    expect(joinPath("src/ui/a.js", "../core/b.js")).toBe("src/core/b.js");
    const paths = ["index.html", "css/estilo.css", "src/app.ts", "src/util.ts", "main.py", "utils/helpers.py", "src/main.rs", "src/juego.rs"];
    expect(linkedPaths("index.html", '<link href="css/estilo.css"><script src="https://cdn.x/a.js"></script>', paths)).toEqual(["css/estilo.css"]);
    expect(linkedPaths("src/app.ts", 'import { x } from "./util";', paths)).toEqual(["src/util.ts"]);
    expect(linkedPaths("main.py", "from utils.helpers import f", paths)).toEqual(["utils/helpers.py"]);
    expect(linkedPaths("src/main.rs", "mod juego;\nfn main(){}", paths)).toEqual(["src/juego.rs"]);
  });
  it("menciona archivos por ruta o por nombre único", () => {
    expect(mentionedPaths("Error en js/a.js línea 3 y en estilo.css", ["js/a.js", "css/estilo.css", "b.js"])).toEqual(["js/a.js", "css/estilo.css"]);
    expect(mentionedPaths("el main.js", ["a/main.js", "b/main.js"])).toEqual([]);
  });
  it("resume qué define un archivo", () => {
    expect(outline("a.js", "export function saltar(){}\nclass Nivel {}")).toContain("saltar");
    expect(outline("a.py", "def correr():\n  pass")).toContain("correr");
    expect(outline("i.html", '<title>Juego</title><div id="vidas"></div>')).toContain("#vidas");
  });
  it("lee los pedidos de lectura", () => {
    const files = { "a.js": "1", "b.js": "2" };
    expect(readRequests("Necesito ver:\nLEER: b.js\nLEER: no-existe.js\nLEER: a.js", files, ["a.js"])).toEqual(["b.js"]);
    expect(onlyReads("LEER: b.js")).toBe(true);
    expect(onlyReads("LEER: b.js\n```js:a.js\nx\n```")).toBe(false);
  });
  it("no deja reescribir completo un archivo que la IA no vio, pero sí editarlo con BUSCAR", () => {
    const cur = { "a.js": "uno\ndos", "b.js": "tres" };
    const { changes } = parseAgentReply("```js:a.js\nnuevo\n```\n```editar:b.js\n<<<<<<< BUSCAR\ntres\n=======\nTRES\n>>>>>>> FIN\n```", cur);
    const g = guardUnseen(changes, cur, ["b.js"]);
    expect(g.blocked).toEqual(["a.js"]); expect(g.changes.map(c => c.path)).toEqual(["b.js"]);
    expect(guardUnseen(changes, cur, ["a.js", "b.js"]).blocked).toEqual([]);
  });
});

describe("diferencias", () => {
  it("marca líneas añadidas y quitadas", () => {
    const d = diffLines("a\nb\nc", "a\nB\nc\nd");
    expect(d.map(l => l.type)).toEqual(["same", "del", "add", "same", "add"]);
  });
  it("agrupa en bloques con contexto", () => {
    const a = Array.from({ length: 30 }, (_, i) => `l${i}`).join("\n");
    const b = a.replace("l2\n", "L2\n").replace("l25", "L25");
    const h = diffHunks(a, b, 2);
    expect(h).toHaveLength(2); expect(h[0].lines.some(l => l.text === "L2" && l.type === "add")).toBe(true);
  });
  it("resume los cambios de un trabajo", () => {
    expect(jobChanges({ "a.js": "1", "b.js": "x" }, { "a.js": "1\n2", "c.js": "n" })).toEqual([
      { path: "a.js", kind: "modificado", added: 1, removed: 0 }, { path: "b.js", kind: "eliminado", added: 0, removed: 1 }, { path: "c.js", kind: "nuevo", added: 1, removed: 0 }]);
  });
  it("saca la comprobación", () => {
    expect(howToTry("## Cambios\n- x\n## Comprobación\n1. Pulsa Jugar\n2. Salta con Espacio")).toEqual(["Pulsa Jugar", "Salta con Espacio"]);
  });
});

describe("reintentos", () => {
  it("reintenta cortes y modelos ocupados, no el límite del plan", () => {
    expect(retryDelay({ code: "functions/unavailable", details: { kind: "partial" } }, 0)).toBe(3000);
    expect(retryDelay({ code: "functions/resource-exhausted", details: { kind: "providers", retryAtMs: 20_000 } }, 0, 0)).toBe(20_000);
    expect(retryDelay({ code: "functions/resource-exhausted", details: { kind: "user_limit" } }, 0)).toBeNull();
    expect(retryDelay({ code: "functions/unavailable", details: { kind: "offline" } }, 0)).toBeNull();
    expect(retryDelay({ code: "functions/unavailable" }, 2)).toBe(15_000);
    expect(retryDelay({ code: "functions/unavailable" }, 3)).toBeNull();
    expect(retryDelay({ code: "functions/resource-exhausted", details: { kind: "providers" } }, 4, 0)).toBe(30_000);
    expect(retryDelay({ code: "functions/resource-exhausted", details: { kind: "providers" } }, 5, 0)).toBeNull();
    expect(retryDelay({ name: "AbortError" }, 0)).toBeNull();
  });
});
