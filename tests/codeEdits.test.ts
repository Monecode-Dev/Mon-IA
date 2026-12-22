// Mon Code: ediciones BUSCAR/REEMPLAZAR, plan por pasos e informe de la prueba automática (piezas puras).
import { describe, expect, it } from "vitest";
import { applyEdits, checkFailed, describeCheck, extractEdits, locate, parsePlan, wantsSteps, type CheckReport, isSimpleApp } from "../src/lib/codeEdits";

const F = "```";
describe("bloques de edición", () => {
  it("saca los bloques y deja el resto del texto", () => {
    const reply = `## Plan\n1. Cambiar velocidad\n${F}editar:juego.js\n<<<<<<< BUSCAR\nconst v = 2;\n=======\nconst v = 4;\n>>>>>>> FIN\n<<<<<<< BUSCAR\nlet vidas = 3;\n=======\nlet vidas = 5;\n>>>>>>> FIN\n${F}\n${F}css:style.css\nbody{}\n${F}\n## Cambios\n- más rápido`;
    const { edits, rest } = extractEdits(reply);
    expect(edits).toEqual([{ path: "juego.js", pairs: [{ find: "const v = 2;", replace: "const v = 4;" }, { find: "let vidas = 3;", replace: "let vidas = 5;" }] }]);
    expect(rest).toContain("css:style.css"); expect(rest).not.toContain("BUSCAR");
  });
  it("acepta SEARCH/REPLACE en inglés y une bloques del mismo archivo", () => {
    const { edits } = extractEdits(`${F}edit:a.js\n<<<<<<< SEARCH\nx\n=======\ny\n>>>>>>> REPLACE\n${F}\n${F}editar:a.js\n<<<<<<< BUSCAR\nz\n=======\nw\n>>>>>>> FIN\n${F}`);
    expect(edits).toHaveLength(1); expect(edits[0].pairs).toHaveLength(2);
  });
  it("aplica en orden y avisa lo que no encuentra", () => {
    const r = applyEdits("a\nb\nc", [{ find: "b", replace: "B" }, { find: "no existe", replace: "?" }]);
    expect(r.content).toBe("a\nB\nc"); expect(r.failed).toEqual(["no existe"]);
  });
  it("encuentra el trozo aunque la sangría sea distinta y respeta la del archivo", () => {
    const file = "function f() {\n    if (x) {\n        y();\n    }\n}";
    expect(locate(file, "if (x) {\n    y();\n}")).not.toBeNull();
    const r = applyEdits(file, [{ find: "if (x) {\n    y();\n}", replace: "if (x) {\n    y();\n    z();\n}" }]);
    expect(r.failed).toEqual([]);
    expect(r.content).toBe("function f() {\n    if (x) {\n        y();\n        z();\n    }\n}");
  });
  it("no acepta un BUSCAR vacío", () => { expect(locate("abc", "  \n")).toBeNull(); });
});

describe("plan por pasos", () => {
  it("lee la lista numerada de ## Plan", () => {
    expect(parsePlan("## Idea\nUn juego.\n## Plan\n1. Base con el personaje que se mueve\n2) **Enemigos** y monedas\n3. Menú y sonido\n")).toEqual(["Base con el personaje que se mueve", "Enemigos y monedas", "Menú y sonido"]);
  });
  it("como máximo 6 pasos", () => { expect(parsePlan(Array.from({ length: 9 }, (_, i) => `${i + 1}. paso ${i}`).join("\n"))).toHaveLength(6); });
  it("planea al crear algo grande o con el proyecto de ejemplo, no al corregir", () => {
    const starter = { "index.html": "x" };
    expect(wantsSteps("automatico", "Haz un juego de plataformas con menú", starter, starter)).toBe(true);
    expect(wantsSteps("corregir", "Haz un juego de plataformas con menú", starter, starter)).toBe(false);
    expect(wantsSteps("automatico", "cambia el color del botón", { "index.html": "y".repeat(5000) }, starter)).toBe(false);
    expect(wantsSteps("crear", "algo", { "a.js": "1" }, starter)).toBe(false);
  });
});

describe("informe de la prueba", () => {
  const probe = { title: "Juego", elements: 4, text: "Pulsa Jugar", canvases: [{ w: 800, h: 600, blank: false }], overflowX: false, blank: false, clicked: "pulsar «Jugar»" };
  it("resume errores sin repetirlos", () => {
    const r: CheckReport = { logs: [{ type: "error", msg: "TypeError: x is undefined (línea 3)" }, { type: "error", msg: "TypeError: x is undefined (línea 3)" }], open: probe, after: probe, shots: [], timedOut: false };
    const t = describeCheck(r);
    expect(t).toContain("Errores (1)"); expect(t).toContain("pulsar «Jugar»"); expect(checkFailed(r)).toBe(true);
  });
  it("sin errores y con dibujo no hay que corregir", () => {
    expect(checkFailed({ logs: [], open: probe, after: probe, shots: [], timedOut: false })).toBe(false);
  });
  it("pantalla vacía o cuelgue cuentan como fallo", () => {
    const blank = { ...probe, text: "", canvases: [], blank: true };
    expect(checkFailed({ logs: [], open: blank, after: blank, shots: [], timedOut: false })).toBe(true);
    expect(checkFailed({ logs: [], shots: [], timedOut: true })).toBe(true);
  });
});

describe("apps pequeñas en Mon Code", () => {
  it("una calculadora se hace de una vez", () => {
    expect(isSimpleApp("Haz una calculadora")).toBe(true);
    expect(wantsSteps("automatico", "Haz una app de calculadora bonita", {}, {})).toBe(false);
    expect(wantsSteps("crear", "crea un cronómetro", {}, {})).toBe(false);
  });
  it("un juego con niveles sigue planeándose por pasos", () => {
    expect(isSimpleApp("Haz un juego de plataformas con niveles")).toBe(false);
    expect(wantsSteps("automatico", "Haz un juego de plataformas con niveles", {}, {})).toBe(true);
  });
});
