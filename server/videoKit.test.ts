import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { KIT_DOC, cleanSceneCode, cleanSeconds, maxSceneCalls, parsePlan, planPrompt, sceneCodeProblem, sceneCountFor, scenePrompt, singlePlan, soundPrompt, splitDurations, videoCost } from "./videoKit.js";

describe("Mon Videos: duración y costo", () => {
  it("acepta solo las duraciones ofrecidas, hasta 3 minutos", () => {
    expect(cleanSeconds(8)).toBe(8);
    expect(cleanSeconds(180)).toBe(180);
    expect(cleanSeconds(999)).toBe(180);
    expect(cleanSeconds("x")).toBe(8);
    expect(cleanSeconds(100)).toBe(120);
  });
  it("reparte el video en escenas de unos 11 segundos", () => {
    expect(sceneCountFor(8)).toBe(1);
    expect(sceneCountFor(15)).toBe(2);
    expect(sceneCountFor(60)).toBe(5);
    expect(sceneCountFor(180)).toBe(16);
    expect(maxSceneCalls(16)).toBe(34);
  });
  it("cobra 1 mensaje hasta 1 minuto y 1 por minuto después", () => {
    expect(videoCost(30)).toBe(1);
    expect(videoCost(60)).toBe(1);
    expect(videoCost(120)).toBe(2);
    expect(videoCost(180)).toBe(3);
  });
  it("las duraciones de las escenas suman exacto", () => {
    for (const [w, total] of [[[10, 10, 10], 30], [[1, 50], 30], [[], 60], [[5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], 180]] as [number[], number][]) {
      const d = splitDurations(w.length ? w : [1, 1, 1, 1, 1], total);
      expect(Math.round(d.reduce((a, b) => a + b, 0) * 10) / 10).toBe(total);
      expect(Math.min(...d)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("Mon Videos: guion", () => {
  it("lee el guion aunque venga con bloque de código y ajusta el número de escenas", () => {
    const answer = "```json\n" + JSON.stringify({ title: "Zorrito", style: "atardecer", characters: "zorro naranja", scenes: [{ d: 10, desc: "a", tr: "cut" }, { d: 10, desc: "b", tr: "zzz" }] }) + "\n```";
    const p = parsePlan(answer, 30, 3, "idea")!;
    expect(p.title).toBe("Zorrito");
    expect(p.scenes).toHaveLength(3);
    expect(p.scenes[0].tr).toBe("fade");
    expect(p.scenes[1].tr).toBe("fade");
    expect(Math.round(p.scenes.reduce((a, s) => a + s.d, 0))).toBe(30);
    expect(p.scenes.every(s => s.desc.length > 0)).toBe(true);
  });
  it("rechaza respuestas que no son guion", () => {
    expect(parsePlan("no sé", 30, 3, "idea")).toBeNull();
  });
  it("un video corto es una sola escena con la idea", () => {
    const p = singlePlan("conejito saltando", 8);
    expect(p.scenes).toEqual([{ d: 8, desc: "conejito saltando", tr: "fade" }]);
  });
  it("los pedidos llevan la información necesaria", () => {
    const p = singlePlan("conejito", 8);
    expect(planPrompt("idea", 60, 5, true)).toContain("5 escenas");
    expect(planPrompt("más rápido", 60, 5, false, "{}")).toContain("guion actual");
    expect(scenePrompt(p, 0, false, "conejito")).toContain("8 segundos");
    expect(scenePrompt(p, 0, false, "conejito", { code: "K.sky()", problem: "sale vacía" })).toContain("sale vacía");
    expect(soundPrompt({ ...p, scenes: [{ d: 5, desc: "a", tr: "fade" }, { d: 5, desc: "b", tr: "cut" }] }, "x", 10)).toContain("desde el segundo 5");
  });
});

describe("Mon Videos: código de escena", () => {
  it("quita envolturas de función", () => {
    expect(cleanSceneCode("```js\nfunction draw(ctx,t,W,H,rand,K){ K.sky('#000','#111'); }\n```")).toBe("K.sky('#000','#111');");
    expect(cleanSceneCode("(ctx, t, W, H, rand, K) => {\n ctx.fillRect(0,0,W,H);\n}")).toBe("ctx.fillRect(0,0,W,H);");
  });
  it("detecta escenas vacías, peligrosas o con errores de sintaxis", () => {
    const good = "K.sky('#123','#456'); for (let i=0;i<10;i++){ K.circle(W*i/10, H/2+Math.sin(t+i)*40, 20*K.S, '#fff'); }";
    expect(sceneCodeProblem(good)).toBe("");
    expect(sceneCodeProblem("x")).not.toBe("");
    expect(sceneCodeProblem(good + " fetch('https://x');")).not.toBe("");
    expect(sceneCodeProblem(good + " document.body.innerHTML='';")).not.toBe("");
    expect(sceneCodeProblem(good + " if (")).not.toBe("");
  });
});

describe("Mon Videos: el kit documentado existe", () => {
  it("cada función K.x que se le explica al modelo está en el kit", () => {
    const kit = readFileSync(new URL("../src/lib/videoKit.js", import.meta.url), "utf8");
    const named = new Set([...KIT_DOC.matchAll(/K\.([a-zA-Z]+)/g)].map(m => m[1]));
    const missing = [...named].filter(n => !new RegExp(`K\\.${n}\\s*=|[{,]\\s*${n}\\s*:`).test(kit));
    expect(missing).toEqual([]);
  });
});
