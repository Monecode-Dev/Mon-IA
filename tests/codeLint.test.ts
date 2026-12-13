// Mon Code: revisión estática del proyecto (errores típicos de los modelos de IA).
import { describe, expect, it } from "vitest";
import { lintProject, parseRequirements, resolvePath, reviewClean } from "../src/lib/codeLint";
import { checkFailed, describeCheck, type CheckReport } from "../src/lib/codeEdits";

const html = (body: string, head = "") => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

describe("revisión del código sin ejecutarlo", () => {
  it("un proyecto correcto no tiene avisos", () => {
    const files = {
      "index.html": html(`<canvas id="juego"></canvas><p id='puntos'>0</p><script type="module" src="./src/main.js"></script>`, `<link rel="stylesheet" href="style.css"><link rel="icon" href="falta.png">`),
      "style.css": "body{margin:0}",
      "src/main.js": `import { crear } from "./util.js";\nconst c = document.getElementById("juego");\nconst p = document.querySelector('#puntos');\nconst t = \`hola \${ {a:1}.a } }\`;\nfunction f(){ if (x) { return /{/.test(t); } }\n`,
      "src/util.js": "export const crear = () => ({ ...{} });\n"
    };
    expect(lintProject(files)).toEqual([]);
  });
  it("avisa de archivos que no existen", () => {
    const r = lintProject({ "index.html": html(`<script src="script.js"></script><script src="https://cdn.x/y.js"></script>`, `<link rel="stylesheet" href="css/estilos.css">`) });
    expect(r).toHaveLength(2);
    expect(r[0]).toMatch(/«script\.js».*no existe/); expect(r[1]).toMatch(/css\/estilos\.css/);
  });
  it("avisa de imports relativos que faltan", () => {
    const r = lintProject({ "index.html": html(`<script type="module" src="main.js"></script>`), "main.js": `import { a } from "./lib/a.js";\nimport "./b.js";` });
    expect(r.join("\n")).toMatch(/lib\/a\.js/); expect(r.join("\n")).toMatch(/b\.js/);
  });
  it("avisa de ids que nadie crea, pero no de los creados desde JavaScript", () => {
    const r = lintProject({
      "index.html": html(`<div id="app"></div><script src="a.js"></script>`),
      "a.js": `document.getElementById("marcador").textContent = 1;\nconst b = document.createElement("button"); b.id = "boton";\ndocument.getElementById("boton");\nfor (const k of ["vidas"]) { const e = document.createElement("i"); e.id = k; }\ndocument.getElementById("vidas");\ndocument.getElementById("app");`
    });
    expect(r).toEqual([expect.stringMatching(/id «marcador»/)]);
  });
  it("avisa de código a medias", () => {
    const r = lintProject({ "index.html": html(`<script src="a.js"></script>`), "a.js": "function mover() {\n  // ... resto del código igual\n}\n" });
    expect(r).toEqual([expect.stringMatching(/a\.js tiene un marcador de código incompleto/)]);
    expect(lintProject({ "a.js": "const b = [...a];\n// Pulsa ... para seguir\n" })).toEqual([]); // el «...» de JavaScript no cuenta
  });
  it("avisa de archivos cortados", () => {
    const r = lintProject({ "index.html": "<!doctype html><html><body><script src=\"a.js\"></script>", "a.js": "function loop() {\n  if (vivo) {\n    dibujar(" });
    expect(r.join("\n")).toMatch(/index\.html parece cortado/); expect(r.join("\n")).toMatch(/a\.js parece cortado: quedan 2/);
  });
  it("resuelve rutas relativas", () => {
    expect(resolvePath("src/juego/main.js", "../util.js?v=2")).toBe("src/util.js");
    expect(resolvePath("src/main.js", "/style.css")).toBe("style.css");
  });
  it("los avisos entran en el informe y hacen que Mon Code corrija", () => {
    const r: CheckReport = { logs: [], shots: [], timedOut: false, lint: ["a.js busca el elemento con id «x»…"] };
    expect(checkFailed(r)).toBe(true);
    expect(describeCheck(r)).toMatch(/Revisión del código[\s\S]*id «x»/);
    expect(checkFailed({ ...r, lint: [] })).toBe(false);
  });
});
describe("sin avisos falsos", () => {
  it("una URL con // no es un comentario", () => {
    expect(lintProject({ "a.js": 'const u = "https://x.com/resto del código igual";\n' })).toEqual([]);
  });
});
describe("revisión final de Mon Code", () => {
  it("avisa de botones o marcadores que el código nunca usa, sin forzar corrección", () => {
    const idle = lintProject({ "index.html": `<html><body><span id="record">0</span><p id="best">0</p><button onclick="x()" id="b2">b</button><script src="main.js"></script></body></html>`, "main.js": `function x(){}` });
    expect(idle).toHaveLength(1); expect(idle[0]).toMatch(/^Aviso:.*#record, #best/);
    const base: CheckReport = { logs: [], shots: [], timedOut: false };
    expect(checkFailed({ ...base, lint: idle })).toBe(false);
    expect(describeCheck({ ...base, lint: idle })).toContain("#record");
  });
  it("lee los requisitos del plan y la respuesta «SIN CAMBIOS»", () => {
    expect(parseRequirements("## Idea\nx\n## Plan\n1. a\n2. b\n## Requisitos\n- **Tres** vidas\n- Botón reiniciar\n")).toEqual(["Tres vidas", "Botón reiniciar"]);
    expect(parseRequirements("## Plan\n1. a")).toEqual([]);
    expect(reviewClean("SIN CAMBIOS. Todo cumple.")).toBe(true);
    expect(reviewClean("Fallo: el botón no reinicia")).toBe(false);
  });
});
