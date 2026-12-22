import { describe, expect, it } from "vitest";
import { preflight } from "../src/lib/codePreflight";

describe("Mon Code: revisión antes de subir a GitHub", () => {
  it("deja pasar un proyecto limpio", () => {
    const f = { "index.html": "<!doctype html><title>x</title>", "main.js": "const a = 1;\nconsole.log(a);\n" };
    expect(preflight(f, ["index.html", "main.js"])).toEqual({ blocking: [], warnings: [] });
  });
  it("frena tokens de GitHub, llaves privadas y archivos .env", () => {
    const f = { "main.js": `const t = "ghp_${"a".repeat(36)}";\n`, ".env": "X=1", "k.txt": "-----BEGIN PRIVATE KEY-----\nabc" };
    const r = preflight(f, ["main.js", ".env", "k.txt"]);
    expect(r.blocking.some(b => b.includes("token de GitHub") && b.includes("línea 1"))).toBe(true);
    expect(r.blocking.some(b => b.startsWith(".env"))).toBe(true);
    expect(r.blocking.some(b => b.includes("llave privada"))).toBe(true);
  });
  it("no frena la config pública de Firebase, solo avisa si la llave está suelta", () => {
    const key = "AIza" + "B".repeat(35);
    expect(preflight({ "a.js": `const firebaseConfig = { apiKey: "${key}", authDomain: "x.firebaseapp.com" };` }, ["a.js"]).warnings).toEqual([]);
    expect(preflight({ "b.js": `const k = "${key}";` }, ["b.js"]).warnings[0]).toContain("llave de Google");
  });
  it("solo mira lo que se sube", () => {
    const f = { "viejo.js": `const t = "ghp_${"a".repeat(36)}";`, "nuevo.js": "let a = 1;" };
    expect(preflight(f, ["nuevo.js"]).blocking).toEqual([]);
  });
  it("avisa de archivos grandes y de sistema", () => {
    const f = { "big.js": "x".repeat(210_000), ".DS_Store": "" };
    expect(preflight(f, ["big.js", ".DS_Store"]).warnings.length).toBe(2);
  });
});
