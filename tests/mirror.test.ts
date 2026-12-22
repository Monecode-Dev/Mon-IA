// Codemon Mirror: línea de tiempo del video, código por secciones para archivos largos y el Mon SDK (piezas puras).
import { describe, expect, it } from "vitest";
import {
  applyAiPlan, audioChunks, canvasSize, clipFor, clipLength, fixClip, formatTime, frameAt, moveClip, musicGain, musicSource, newProject, parseAiPlan,
  pickRecorderType, placeClips, sanitizeProject, splitAt, subtitleLines, textsAt, totalDuration, type Clip, type MirrorMedia
} from "../src/lib/mirrorVideo";
import { applyReply, buildPrompt, fileMap, pickSections, replaceProject, requestedSections, searchProject, sections, stripNumbers } from "../src/lib/mirrorCode";
import { injectSdk, inspectProject, monSdk, slugOf } from "../src/lib/mirrorSdk";

const vid = (id: string, duration = 10): MirrorMedia => ({ id, name: `${id}.mp4`, kind: "video", duration, width: 1920, height: 1080, size: 1 });
const img = (id: string): MirrorMedia => ({ id, name: `${id}.jpg`, kind: "image", duration: 0, width: 800, height: 600, size: 1 });
const clip = (m: MirrorMedia, over: Partial<Clip> = {}): Clip => ({ ...clipFor(m), ...over });

describe("línea de tiempo", () => {
  it("lienzo con medidas pares según formato y calidad", () => {
    expect(canvasSize("16:9", 1080)).toEqual({ w: 1920, h: 1080 });
    expect(canvasSize("9:16", 1080)).toEqual({ w: 1080, h: 1920 });
    expect(canvasSize("1:1", 720)).toEqual({ w: 720, h: 720 });
    const s = canvasSize("4:5", 1080); expect(s.w % 2).toBe(0); expect(s.h % 2).toBe(0);
  });
  it("duración con velocidad y superposición de fundidos", () => {
    const a = clip(vid("a"), { out: 4 }); const b = clip(vid("b"), { out: 6, speed: 2, transition: "fundido" });
    expect(clipLength(b)).toBe(3);
    const p = placeClips([a, b]);
    expect(p[1].start).toBeCloseTo(4 - 0.6); expect(totalDuration({ clips: [a, b], texts: [] })).toBeCloseTo(6.4);
    const c = clip(vid("c"), { out: 4, transition: "negro" });
    expect(placeClips([a, c])[1].start).toBe(4);
  });
  it("durante un fundido se ven dos clips con transparencia creciente", () => {
    const a = clip(vid("a"), { out: 4 }); const b = clip(vid("b"), { out: 4, transition: "fundido" });
    const f = frameAt([a, b], 3.7);
    expect(f.layers).toHaveLength(2);
    expect(f.layers[1].alpha).toBeCloseTo(0.5, 1);
    expect(frameAt([a, b], 1).layers).toHaveLength(1);
  });
  it("pasar por negro oscurece el corte", () => {
    const a = clip(vid("a"), { out: 4 }); const b = clip(vid("b"), { out: 4, transition: "negro" });
    expect(frameAt([a, b], 3.99).black).toBeGreaterThan(0.9);
    expect(frameAt([a, b], 4.01).black).toBeGreaterThan(0.9);
    expect(frameAt([a, b], 2).black).toBe(0);
  });
  it("el segundo del archivo respeta el recorte y la velocidad", () => {
    const a = clip(vid("a", 30), { in: 10, out: 20, speed: 2 });
    expect(frameAt([a], 2).layers[0].source).toBeCloseTo(14);
  });
  it("cortar divide el clip en el punto exacto", () => {
    const a = clip(vid("a"), { out: 10 });
    const out = splitAt([a], 4);
    expect(out).toHaveLength(2); expect(out[0].out).toBeCloseTo(4); expect(out[1].in).toBeCloseTo(4); expect(out[1].id).not.toBe(a.id);
    expect(splitAt([a], 0.05)).toHaveLength(1);
  });
  it("mover y corregir clips", () => {
    const a = clip(vid("a")), b = clip(vid("b"));
    expect(moveClip([a, b], b.id, -1).map(c => c.id)).toEqual([b.id, a.id]);
    expect(moveClip([a, b], a.id, -1)).toEqual([a, b]);
    const f = fixClip({ ...a, in: -3, out: 99, speed: 10, volume: -1 }, vid("a", 10));
    expect(f.in).toBe(0); expect(f.out).toBe(10); expect(f.speed).toBe(4); expect(f.volume).toBe(0);
  });
  it("textos con entrada, salida y máquina de escribir", () => {
    const t = { id: "t", text: "Hola mundo", start: 1, end: 3, pos: "abajo" as const, size: 1, color: "#ffffff", box: true, anim: "maquina" as const };
    expect(textsAt([t], 0.5)).toHaveLength(0);
    const v = textsAt([t], 1.1)[0]; expect(v.chars).toBeLessThan(t.text.length); expect(v.chars).toBeGreaterThan(0);
  });
  it("música con entrada suave y repetición", () => {
    const m = { id: "m", media: "x", start: 2, offset: 0, volume: 1, fade: true, loop: true };
    expect(musicGain(m, 1, 60, 30)).toBe(0); expect(musicGain(m, 2.75, 60, 30)).toBeCloseTo(0.5); expect(musicGain(m, 30, 60, 30)).toBe(1);
    expect(musicSource(m, 37, 30)).toBeCloseTo(5);
    expect(musicGain({ ...m, loop: false, fade: false }, 40, 60, 30)).toBe(0);
  });
  it("formato de tiempo", () => {
    expect(formatTime(75.4, true)).toBe("1:15.4"); expect(formatTime(3725)).toBe("1:02:05"); expect(formatTime(5)).toBe("0:05");
  });
  it("las fotos duran 4 s y se acercan despacio", () => {
    const c = clipFor(img("i")); expect(c.out).toBe(4); expect(c.kenBurns).toBe(true); expect(c.fit).toBe("contain");
  });
  it("repara proyectos guardados y quita clips de archivos que ya no existen", () => {
    const media = [vid("a")];
    const p = sanitizeProject({ name: "X", aspect: "raro", clips: [clip(vid("a")), clip(vid("borrado"))], texts: [{ text: "  " }, { text: "Hola", start: 2, end: 1 }], quality: 720 }, media);
    expect(p.aspect).toBe("16:9"); expect(p.quality).toBe(720); expect(p.clips).toHaveLength(1);
    expect(p.texts).toHaveLength(1); expect(p.texts[0].end).toBeGreaterThan(p.texts[0].start);
  });
  it("formato de grabación: MP4 si se puede, si no WebM", () => {
    expect(pickRecorderType(t => t.startsWith("video/webm"))?.ext).toBe("webm");
    expect(pickRecorderType(t => t === "video/mp4")?.ext).toBe("mp4");
    expect(pickRecorderType(() => false)).toBeNull();
  });
});

describe("montaje de la IA y subtítulos", () => {
  const a = clip(vid("a")), b = clip(vid("b")), c = clip(vid("c"));
  it("lee el JSON con números de clip y lo aplica", () => {
    const reply = "Aquí va:\n```json\n{\"order\":[3,1],\"transitions\":{\"1\":\"fundido\",\"2\":\"inventada\"},\"trims\":{\"2\":{\"in\":1,\"out\":5}},\"texts\":[{\"text\":\"Título\",\"start\":0,\"end\":2,\"pos\":\"centro\"}]}\n```";
    const plan = parseAiPlan(reply, [a, b, c])!;
    expect(plan.order).toEqual([c.id, a.id, b.id]);
    expect(plan.transitions).toEqual({ [a.id]: "fundido" });
    const p = applyAiPlan({ ...newProject(), clips: [a, b, c], texts: [{ id: "s", text: "sub", start: 0, end: 1, pos: "abajo", size: 1, color: "#ffffff", box: true, anim: "aparecer", subtitle: true }] }, plan, [vid("a"), vid("b"), vid("c")]);
    expect(p.clips.map(x => x.id)).toEqual([c.id, a.id, b.id]);
    expect(p.clips[2].in).toBe(1); expect(p.clips[2].out).toBe(5);
    expect(p.texts.map(x => x.text)).toEqual(["sub", "Título"]);
  });
  it("rechaza respuestas sin JSON útil", () => {
    expect(parseAiPlan("no sé", [a])).toBeNull(); expect(parseAiPlan("{roto", [a])).toBeNull(); expect(parseAiPlan("{}", [a])).toBeNull();
  });
  it("reparte el texto en subtítulos cortos dentro del tramo", () => {
    const lines = subtitleLines("Hola a todos. Hoy les enseño cómo hice mi juego de plataformas con Mon IA en una tarde", 10, 20);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0].start).toBe(10); expect(lines[lines.length - 1].end).toBeCloseTo(20);
    expect(lines.every(l => l.subtitle && l.text.split(" ").length <= 7)).toBe(true);
  });
  it("tramos de 20 s para transcribir", () => {
    expect(audioChunks(45)).toEqual([[0, 20], [20, 40], [40, 45]]); expect(audioChunks(0.1)).toEqual([]);
  });
});

describe("código por secciones (archivos largos)", () => {
  const big = ["// juego", "const W = 800;", "", ...Array.from({ length: 40 }, (_, i) => [`function nivel${i}() {`, `  return ${i};`, "  // relleno", "}"]).flat(),
    "function guardarPuntuacion(p) {", "  localStorage.setItem('record', p);", "}", "class Jugador {", "  saltar() {}", "  mover() {}", "}"].join("\n");
  it("encuentra funciones y clases con sus líneas", () => {
    const s = sections("juego.js", big);
    expect(s[0].name).toBe("Inicio"); expect(s.some(x => x.name === "guardarPuntuacion")).toBe(true);
    const j = s.find(x => x.name === "Jugador")!; expect(j.end).toBe(big.split("\n").length);
    for (let i = 1; i < s.length; i++) expect(s[i].start).toBe(s[i - 1].end + 1);
  });
  it("secciones de HTML y CSS", () => {
    const html = "<!doctype html>\n<html>\n<head>\n<style>\nbody{}\n.a{}\n</style>\n</head>\n<body>\n<main>\n<p>hola</p>\n<p>chao</p>\n</main>\n<script>\nlet x=1;\nlet y=2;\n</script>\n</body>\n</html>";
    const names = sections("index.html", html).map(s => s.name);
    expect(names).toContain("<style>"); expect(names).toContain("<script>");
    const css = sections("a.css", ".boton {\n  color: red;\n  padding: 4px;\n}\n.menu {\n  display: flex;\n  gap: 2px;\n}").map(s => s.name);
    expect(css).toEqual(expect.arrayContaining([".boton", ".menu"]));
  });
  it("elige las secciones que tienen que ver con el pedido sin pasarse del presupuesto", () => {
    const s = sections("juego.js", big);
    const picked = pickSections(big, s, "guarda la puntuación más alta con guardarPuntuacion", 800);
    expect(picked.some(x => x.name === "guardarPuntuacion")).toBe(true);
    expect(picked.length).toBeLessThan(s.length);
    const forced = s.findIndex(x => x.name === "Jugador");
    expect(pickSections(big, s, "algo", 2000, [forced]).some(x => x.name === "Jugador")).toBe(true);
  });
  it("el mensaje lleva mapa, números de línea y pedido; el mapa se recorta", () => {
    const s = sections("juego.js", big);
    const msg = buildPrompt("juego.js", big, s, [s[s.length - 1]], "haz que salte más");
    expect(msg).toContain("## Mapa del archivo"); expect(msg).toMatch(/\d+\| +saltar/); expect(msg).toContain("haz que salte más");
    expect(fileMap(s, 120)).toContain("secciones más");
  });
  it("aplica BUSCAR/REEMPLAZAR aunque la IA copie los números de línea", () => {
    const reply = "Cambio el salto.\n```editar:juego.js\n<<<<<<< BUSCAR\n  167|   saltar() {}\n=======\n  saltar() { this.vy = -12; }\n>>>>>>> FIN\n```";
    const r = applyReply("juego.js", big, reply);
    expect(r.changed).toBe(true); expect(r.content).toContain("this.vy = -12"); expect(r.note).toBe("Cambio el salto.");
    expect(applyReply("otro.js", big, reply).changed).toBe(false);
  });
  it("pide leer secciones por nombre", () => {
    const s = sections("juego.js", big);
    expect(requestedSections("LEER: Jugador, guardarPuntuacion", s).map(i => s[i].name)).toEqual(["Jugador", "guardarPuntuacion"]);
    expect(stripNumbers("  1| a\n  2| b")).toBe("a\nb"); expect(stripNumbers("normal")).toBe("normal");
  });
  it("busca y reemplaza en todo el proyecto", () => {
    const files = { "a.js": "let vidas = 3;\nvidas--;", "b.js": "// vidas", "img.png": "data:image/png;base64,AAAA" };
    expect(searchProject(files, "vidas")).toHaveLength(3);
    expect(searchProject(files, "VIDAS", { caseSensitive: true })).toHaveLength(0);
    expect(searchProject(files, "[", { regex: true })).toEqual([]);
    const r = replaceProject(files, "vidas", "corazones"); expect(r.count).toBe(3); expect(r.files["img.png"]).toBe(files["img.png"]);
    expect(replaceProject({ "a.js": "x1 x2" }, "x(\\d)", "y$1", { regex: true }).files["a.js"]).toBe("y1 y2");
  });
});

describe("Mon SDK y empaquetado", () => {
  it("el SDK es JavaScript válido y separa el guardado por app", () => {
    const code = monSdk("Mi Juego!");
    expect(() => new Function(code)).not.toThrow();
    expect(code).toContain('"MiJuego"');
  });
  it("mete el SDK una sola vez", () => {
    const html = "<!doctype html><html><head><title>x</title></head><body><script src=\"main.js\"></script></body></html>";
    const once = injectSdk(html); expect(once).toContain("mon-sdk.js"); expect(injectSdk(once)).toBe(once);
    const inline = injectSdk(html, monSdk("a")); expect(inline).toContain("window.Mon"); expect(injectSdk(inline, monSdk("a"))).toBe(inline);
    expect(injectSdk("<p>sin head</p>")).toMatch(/^<script src="mon-sdk.js"><\/script>/);
  });
  it("revisa el proyecto antes de empacar", () => {
    const info = inspectProject({ "index.html": '<link href="style.css"><script src="falta.js"></script><img src="https://x.com/a.png">', "style.css": "", "main.js": "Mon.save('a',1); MonIA.ask('hola')" }, "X");
    expect(info.html).toBe("index.html"); expect(info.usesSdk).toBe(true); expect(info.usesMonIA).toBe(true);
    expect(info.warnings.some(w => w.includes("falta.js"))).toBe(true); expect(info.warnings.some(w => w.includes("style.css"))).toBe(false);
    expect(inspectProject({ "a.js": "" }, "Y").warnings[0]).toContain("index.html");
  });
  it("nombre de carpeta seguro", () => { expect(slugOf("Pingüi Rush 2!")).toBe("pingui-rush-2"); expect(slugOf("???")).toBe("mi-app"); });
});
