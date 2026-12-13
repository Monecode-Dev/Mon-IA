// Corre el kit de dibujo y el reproductor de Mon Videos con un lienzo falso, para encontrar errores sin navegador.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { buildMovieHtml, movieFromSource, movieToSource, movieDuration, bitrateFor, type Movie } from "../src/lib/videoMovie.ts";

const KIT = readFileSync(new URL("../src/lib/videoKit.js", import.meta.url), "utf8");
const PLAYER = readFileSync(new URL("../src/lib/videoPlayer.js", import.meta.url), "utf8");

/** Contexto 2D falso: acepta cualquier llamada y cuenta los errores de números inválidos. */
function fakeCtx(w: number, h: number) {
  const bad: string[] = [];
  const grad = { addColorStop: (o: number, c: string) => { if (!(o >= 0 && o <= 1)) bad.push(`addColorStop ${o}`); if (typeof c !== "string" || c.includes("NaN") || c.includes("undefined")) bad.push(`color ${c}`); } };
  const state: Record<string, unknown> = { canvas: { width: w, height: h } };
  const check = (name: string, args: unknown[]) => { for (const a of args) if (typeof a === "number" && !Number.isFinite(a)) bad.push(`${name}(${args.join(",")})`); };
  const ctx = new Proxy(state, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return (...a: unknown[]) => { check(prop, a); if (prop === "createRadialGradient" && ((a[2] as number) < 0 || (a[5] as number) < 0)) bad.push(`${prop} radio negativo`); return grad; };
      if (prop === "measureText") return (s: string) => ({ width: String(s).length * 10 });
      if (prop === "getImageData") return (_x: number, _y: number, gw: number, gh: number) => ({ data: new Uint8ClampedArray(gw * gh * 4) });
      if (prop === "arc" || prop === "ellipse") return (...a: unknown[]) => { check(prop, a); const r = prop === "arc" ? [a[2]] : [a[2], a[3]]; if (r.some(x => (x as number) < 0)) bad.push(`${prop} radio negativo ${a.join(",")}`); };
      if (prop === "reset") return undefined;
      return (...a: unknown[]) => { check(prop, a); };
    },
    set(target, prop: string, v) { if (typeof v === "number" && !Number.isFinite(v)) bad.push(`${prop}=${v}`); if (typeof v === "string" && /NaN|undefined/.test(v)) bad.push(`${prop}=${v}`); target[prop] = v; return true; }
  });
  return { ctx, bad };
}
const makeKit = (ctx: unknown, W: number, H: number) => new Function("ctx", "W", "H", `${KIT}\nreturn makeKit(ctx, W, H);`)(ctx, W, H) as Record<string, (...a: unknown[]) => unknown>;

describe("kit de dibujo", () => {
  for (const [W, H] of [[1280, 720], [720, 1280]]) it(`dibuja todo sin errores en ${W}x${H}`, () => {
    const { ctx, bad } = fakeCtx(W, H); const K = makeKit(ctx, W, H) as Record<string, any>;
    for (const t of [0, 0.37, 2.5, 7.99, 45, 179]) {
      K.sky("#0b1d3a", "#f48c5f", "#6a4c93"); K.sun(W * 0.7, H * 0.3, 60 * K.S, "#ffd166"); K.moon(W * 0.2, H * 0.2, 40 * K.S);
      K.stars(t, { n: 80, seed: 3, maxY: H * 0.6 }); K.cloud(W / 2, H / 4, 1, "#ffffff", 0.8); K.clouds(t, { n: 5 }); K.birds(t, { n: 4 });
      K.planet(W / 3, H / 3, 50, "#c77dff", { ring: true, t });
      K.mountains(H * 0.7, H * 0.3, "#2d3a5a", { seed: 2, offset: t * 20, snow: true }); K.hills(H * 0.8, 40, "#3a7d44", { offset: t * 50 });
      K.ground(H * 0.85, "#6ab04c", "#3d7a2a"); K.volcano(W / 2, H * 0.8, 300, 200, t, { lava: true, smoke: true }); K.water(H * 0.9, t, "#2a6f97");
      for (const kind of ["round", "pine", "palm"]) K.tree(W / 3, H * 0.85, 1, { kind, t });
      K.forest(H * 0.85, t, { n: 12, offset: t * 30 }); K.grass(H * 0.95, t, {}); K.flowers(H * 0.95, t, { n: 10 }); K.city(H * 0.8, t, { lights: true, offset: t * 40 }); K.house(W / 2, H * 0.85, 1, { lit: true });
      for (const kind of ["dot", "spark", "snow", "rain", "leaf", "bubble", "firefly", "confetti"]) K.particles(t, { n: 30, kind, color: ["#fff", "#f00"] });
      K.rain(t, { n: 60 }); K.snow(t, { n: 60 }); K.smoke(W / 2, H / 2, t, {}); K.fire(W / 2, H * 0.8, 1, t); K.explosion(W / 2, H / 2, (t % 1), 1);
      K.rocket(W / 2, H / 2, 1, t, { angle: 0.3 }); K.ufo(W / 2, H / 3, 1, t, { beam: true });
      for (const kind of ["bunny", "bear", "cat", "fox", "penguin", "dog", "panda"]) for (const pose of ["idle", "walk", "hop", "jump", "wave", "dance"]) for (const mood of ["happy", "surprised", "sad"]) {
        const r = K.plush(W / 2, H * 0.8, 200 * K.S, { kind, pose, mood, t, dir: -1 }) as { x: number; y: number; top: number };
        expect(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.top)).toBe(true);
      }
      K.bunny(W / 2, H * 0.8, 150, { t }); K.circle(10, 10, 5, "#fff", "#000", 2); K.ellipse(10, 10, 5, 3, "#fff", 0.3); K.rr(0, 0, 100, 50, 10); K.star(50, 50, 20, 8, 5); K.heart(50, 50, 30);
      K.blob(50, 50, 30, 2, t, 0.3); K.shadow(50, 50, 40, 0.3);
      ctx.save(); K.cam(1 + K.ease(t / 10) * 0.3, 20, -10, 0.05); ctx.restore(); K.withCam(() => K.circle(0, 0, 4, "#fff"), 1.2, 0, 0, 0);
      K.shake(t, 5); K.vignette(0.6); K.flash(0.4, "#fff"); K.letterbox(0.1); K.fog(H * 0.5, H, "#ffffff", 0.3); K.glow(W / 2, H / 2, 100, "#ffd166", 0.5); K.rays(W / 2, 0, t, { n: 8 });
      K.title("Hola Capi", W / 2, H / 2, { glow: true, font: "round", typing: (t % 3) / 3 }); K.caption("Una aventura", 0.8);
      for (const p of Object.values(K.pal as Record<string, string[]>)) expect(p.length).toBe(5);
      expect(K.mix("#000000", "#ffffff", 0.5)).toMatch(/^(#|rgb)/); expect(K.alpha("#ff0000", 0.5)).toMatch(/rgba?\(/); expect(typeof K.shade("#336699", -0.5)).toBe("string");
      expect(K.noise(t) >= 0 && K.noise(t) <= 1).toBe(true); expect(K.smooth(t, 1, 3) >= 0).toBe(true); expect(K.bounce(0.7)).toBeGreaterThan(0);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("no se rompe con parámetros que faltan", () => {
    const { ctx } = fakeCtx(1280, 720); const K = makeKit(ctx, 1280, 720) as Record<string, any>;
    for (const [name, fn] of Object.entries(K)) if (typeof fn === "function") expect(() => fn.call(K), name).not.toThrow();
  });
});

describe("formato de video por escenas", () => {
  it("lee videos viejos de una escena y nuevos de varias", () => {
    const old = movieFromSource("K.sky('#000','#111');");
    expect(old.scenes).toHaveLength(1); expect(movieDuration(old)).toBe(8);
    const m: Movie = { v: 2, title: "Prueba", scenes: [{ d: 10, code: "a()", desc: "uno", tr: "fade" }, { d: 12.5, code: "b()", tr: "white" }] };
    expect(movieFromSource(movieToSource(m))).toEqual(m);
    expect(movieDuration(m)).toBe(22.5);
  });
  it("la calidad baja en videos largos para que no pesen demasiado", () => {
    expect(bitrateFor(8)).toBe(6_000_000);
    expect(bitrateFor(60)).toBeLessThan(bitrateFor(15));
    expect(bitrateFor(180) * 180 / 8 / 1e6).toBeLessThan(50);
  });
  it("el código de una escena no puede cerrar la página", () => {
    const html = buildMovieHtml("/*kit*/", "/*player*/", { v: 2, title: "<b>x</b>", scenes: [{ d: 8, code: "var s='</script><script>alert(1)</script>';" }] }, 1280, 720, "play");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

/** Corre el reproductor dentro de una página falsa y devuelve los mensajes que manda a la app. */
function runPlayer(movie: Movie, mode: "test" | "relay" | "play" | "record", W = 1280, H = 720) {
  const html = buildMovieHtml(KIT, PLAYER, movie, W, H, mode);
  const script = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
  const sent: Record<string, any>[] = []; const listeners: ((e: unknown) => void)[] = []; const rafs: ((t: number) => void)[] = [];
  const bads: string[][] = [];
  const el = (): any => {
    const children: any[] = [];
    const node: any = { style: {}, className: "", classList: { toggle() {}, add() {}, remove() {} }, children, appendChild: (c: any) => children.push(c), setAttribute() {}, textContent: "" };
    let inner = "";
    Object.defineProperty(node, "innerHTML", { get: () => inner, set: (v: string) => { inner = v; } });
    node.querySelector = () => el();
    return node;
  };
  const canvas = (w = W, h = H) => { const f = fakeCtx(w, h); bads.push(f.bad); const c = el(); c.width = w; c.height = h; c.getContext = () => f.ctx; c.toDataURL = () => "data:image/jpeg;base64,AAAA"; c.captureStream = () => ({}); (c as any).bad = f.bad; return c; };
  const main = canvas();
  const parent = { postMessage: (m: any) => sent.push(m) };
  const sandbox: Record<string, unknown> = {
    parent, console, Math, JSON, Date, Number, String, Array, Object, Function, Promise, isFinite, Error,
    performance: { now: () => Date.now() },
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (f: (t: number) => void) => { rafs.push(f); return rafs.length; },
    createImageBitmap: async () => ({ close() {} }),
    document: { getElementById: () => main, createElement: (tag: string) => tag === "canvas" ? canvas(1, 1) : el(), body: el(), documentElement: el(), addEventListener() {} },
  };
  sandbox.window = { addEventListener: (_: string, f: (e: unknown) => void) => listeners.push(f), MediaRecorder: undefined };
  sandbox.addEventListener = (sandbox.window as any).addEventListener;
  vm.runInNewContext(script, sandbox);
  return { sent, listeners, rafs, parent, bad: () => bads.flat() };
}

const GOOD = "K.sky('#0b1d3a','#f48c5f'); K.mountains(H*0.7,H*0.3,'#2d3a5a',{offset:t*20}); K.plush(W*0.2+t*60*K.S,H*0.85,180*K.S,{kind:'fox',pose:'walk',t:t});";

describe("reproductor", () => {
  it("modo prueba: marca errores y da miniaturas", () => {
    const r = runPlayer({ v: 2, scenes: [{ d: 5, code: GOOD }, { d: 5, code: "throw new Error('ups')" }, { d: 5, code: "if (" }] }, "test");
    const msg = r.sent.find(m => m.type === "test")!;
    expect(msg.total).toBe(15);
    expect(msg.results[0].error).toBe("");
    expect(msg.results[0].thumb).toMatch(/^data:image/);
    expect(msg.results[1].error).toContain("ups");
    expect(msg.results[2].error).not.toBe("");
    expect(r.bad()).toEqual([]);
  });
  it("modo grabación con sonido: manda cuadros, avance por escena y final", async () => {
    const movie: Movie = { v: 2, scenes: [{ d: 0.6, code: GOOD, tr: "fade" }, { d: 0.6, code: GOOD, tr: "black" }, { d: 0.6, code: GOOD, tr: "white" }] };
    const r = runPlayer(movie, "relay");
    expect(r.sent[0].type).toBe("ready"); expect(Math.round(r.sent[0].total * 10)).toBe(18);
    r.listeners.forEach(f => f({ source: r.parent, data: { monStudio: 1, type: "go" } }));
    await new Promise(res => setTimeout(res, 2400));
    const types = r.sent.map(m => m.type);
    expect(types).toContain("frame");
    expect(types).toContain("progress");
    expect(r.sent.find(m => m.type === "end")).toMatchObject({ bad: false });
    expect(Math.max(...r.sent.filter(m => m.type === "progress").map(m => m.scene))).toBeGreaterThanOrEqual(1);
    expect(r.bad()).toEqual([]);
  });
  it("modo reproductor: avanza y repite sin errores, también en vertical", () => {
    const r = runPlayer({ v: 2, scenes: [{ d: 2, code: GOOD }, { d: 2, code: GOOD, tr: "cut" }] }, "play", 720, 1280);
    for (let k = 0; k < 60 && r.rafs.length; k++) r.rafs.shift()!(Date.now() + k * 100);
    expect(r.bad()).toEqual([]);
  });
  it("sin grabador en el navegador avisa en vez de quedarse colgado", () => {
    const r = runPlayer({ v: 2, scenes: [{ d: 1, code: GOOD }] }, "record");
    expect(r.sent[0]).toMatchObject({ type: "error", message: "recorder" });
  });
});
