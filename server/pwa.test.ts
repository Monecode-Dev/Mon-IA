import { describe, expect, it } from "vitest";
import { buildPwa, injectPwa, manifestFor } from "../src/lib/pwa.js";
const O = { name: "Atrapa Estrellas Pro", color: "#10a36b", display: "fullscreen" as const };
describe("PWA descargable", () => {
  it("manifiesto completo e instalable", () => {
    const m = JSON.parse(manifestFor(O));
    expect([m.short_name, m.start_url, m.scope, m.display, m.theme_color]).toEqual(["Atrapa Estre", "./", "./", "fullscreen", "#10a36b"]);
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(["192x192", "512x512", "512x512"]); expect(m.icons[2].purpose).toBe("maskable");
  });
  it("inyecta manifiesto y service worker una sola vez", () => {
    const once = injectPwa("<!doctype html><html><head><title>x</title></head><body><h1>Hola</h1></body></html>", O);
    expect(once).toMatch(/<link rel="manifest" href="manifest.webmanifest">/); expect(once).toMatch(/serviceWorker\.register\("sw.js"\)[\s\S]*<\/body>/);
    expect(injectPwa(once, O)).toBe(once);
    expect(injectPwa("<h1>solo un trozo</h1>", O)).toMatch(/^<!doctype html>[\s\S]*<head>[\s\S]*manifest[\s\S]*<body>\n<h1>solo un trozo<\/h1>/);
  });
  it("el service worker guarda todos los archivos (y los íconos) y cambia de versión si cambian", () => {
    const a = buildPwa({ "index.html": "<h1>a</h1>", "js/juego.js": "x" }, O); const b = buildPwa({ "index.html": "<h1>b</h1>", "js/juego.js": "x" }, O);
    expect(a["sw.js"]).toMatch(/"\.\/js\/juego\.js"/); expect(a["sw.js"]).toMatch(/"\.\/icons\/icon-512\.png"/); expect(a["sw.js"]).toMatch(/"\.\/manifest\.webmanifest"/);
    expect(a["sw.js"]).not.toMatch(/"\.\/sw\.js"/); expect(a["sw.js"].match(/app-\w+/)![0]).not.toBe(b["sw.js"].match(/app-\w+/)![0]);
    expect(Object.keys(a)).toEqual(expect.arrayContaining(["index.html", "manifest.webmanifest", "sw.js", "LEEME.txt"]));
  });
  it("si no hay index.html usa el HTML que exista, y sin HTML avisa", () => {
    expect(buildPwa({ "juego.html": "<p>x</p>" }, O)["index.html"]).toMatch(/manifest/);
    expect(() => buildPwa({ "a.js": "x" }, O)).toThrow(/index.html/);
  });
});
