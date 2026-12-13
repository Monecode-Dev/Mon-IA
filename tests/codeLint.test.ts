import { describe, expect, it } from "vitest";
import { lintProject, parseRequirements, reviewClean } from "../src/lib/codeLint";
import { checkFailed, describeCheck } from "../src/lib/codeEdits";

describe("revisión estática de Mon Code", () => {
  it("un juego sano no da alarmas", () => {
    const ok = { "index.html": `<!doctype html><html><head><link rel="stylesheet" href="style.css"></head><body><canvas id="c"></canvas><button id="go">Jugar</button><script src="main.js"></script></body></html>`,
      "style.css": "body{margin:0}", "main.js": `const c=document.getElementById("c");const b=document.querySelector("#go");const re=/[({]/;b.onclick=()=>{start()};function start(){if(re.test("x")){}}` };
    expect(lintProject(ok)).toEqual([]);
  });
  it("encuentra elementos y archivos que faltan, código a medias y archivos cortados", () => {
    const bad = { "index.html": `<!doctype html><html><body><div id="score"></div><script src="js/game.js"></script>`, "main.js": `// ... resto del código\nconst s=document.getElementById("vidas");function a(){ if(x){ ` };
    const r = lintProject(bad).join("\n");
    expect(r).toContain("#vidas"); expect(r).toContain("js/game.js"); expect(r).toContain("no termina con </html>"); expect(r).toContain("a medias"); expect(r).toContain("llaves sin cerrar");
  });
  it("no se queja de elementos que el código crea, y avisa de botones sin acción", () => {
    expect(lintProject({ "index.html": `<html><body><div id="app"></div><script src="main.js"></script></body></html>`, "main.js": `document.getElementById("app").innerHTML='<p id="msg"></p>';document.getElementById("msg").textContent="hi";` })).toEqual([]);
    const idle = lintProject({ "index.html": `<html><body><span id="record">0</span><button onclick="x()" id="b2">b</button><script src="main.js"></script></body></html>`, "main.js": `function x(){}` });
    expect(idle).toHaveLength(1); expect(idle[0]).toMatch(/^Aviso:.*#record/);
  });
  it("los avisos van al informe pero no fuerzan corrección; lo grave sí", () => {
    const base = { logs: [], shots: [], timedOut: false };
    expect(checkFailed({ ...base, static: ["Aviso: x"] })).toBe(false);
    expect(checkFailed({ ...base, static: ["falta #vidas"] })).toBe(true);
    expect(describeCheck({ ...base, static: ["falta #vidas"] })).toContain("Revisión del código (1)");
  });
  it("lee los requisitos del plan y la respuesta «SIN CAMBIOS»", () => {
    expect(parseRequirements("## Idea\nx\n## Plan\n1. a\n2. b\n## Requisitos\n- **Tres** vidas\n- Botón reiniciar\n")).toEqual(["Tres vidas", "Botón reiniciar"]);
    expect(parseRequirements("## Plan\n1. a")).toEqual([]);
    expect(reviewClean("SIN CAMBIOS. Todo cumple.")).toBe(true);
    expect(reviewClean("Fallo: el botón no reinicia")).toBe(false);
  });
});
