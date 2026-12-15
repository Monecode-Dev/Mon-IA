// Mods: validación de lo que crea o sube el admin, temas de uno en uno y comandos con /.
import { describe, expect, it } from "vitest";
import { BUILTIN_MODS, cleanMod, cleanModsConfig, countText, expandModCommand, modCatalog, toggleMod } from "../src/lib/modsCore";

describe("mods", () => {
  it("los que trae Mon IA son válidos y sus comandos no chocan con los de la app", () => {
    expect(BUILTIN_MODS.length).toBeGreaterThanOrEqual(10);
    const names = BUILTIN_MODS.flatMap(m => m.commands?.map(c => c.name) ?? []);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain("nuevo");
    for (const m of BUILTIN_MODS.filter(x => x.kind === "tema")) expect(m.theme?.vars["--accent"]).toMatch(/^#/);
  });
  it("acepta temas con colores y rechaza CSS o código", () => {
    const ok = cleanMod({ id: "volcan", name: "Volcán", kind: "tema", theme: { scheme: "dark", vars: { "--bg": "#140606", "--text": "#fff1ea", "--accent": "rgb(255, 90, 31)", "--hack": "red" } } });
    expect(ok?.theme?.vars["--accent"]).toBe("rgb(255, 90, 31)");
    expect(ok?.theme?.vars["--bg2"]).toBe("#140606");
    expect("--hack" in (ok?.theme?.vars ?? {})).toBe(false);
    expect(cleanMod({ id: "malo", name: "Malo", kind: "tema", theme: { vars: { "--bg": "url(javascript:alert(1))", "--text": "#fff", "--accent": "#f00" } } })).toBeNull();
    expect(cleanMod({ id: "x", name: "Corto", kind: "tema" })).toBeNull();
    expect(cleanMod({ id: "codigo", name: "Código", kind: "panel", code: "alert(1)" })).toBeNull();
  });
  it("valida comandos: solo letras y sin pisar los de la app", () => {
    const m = cleanMod({ id: "cocina", name: "Cocina", kind: "comando", commands: [{ name: "receta", desc: "Receta", prompt: "Receta de {texto}" }, { name: "nuevo", prompt: "x" }, { name: "mal-nombre", prompt: "x" }] });
    expect(m?.commands?.map(c => c.name)).toEqual(["receta"]);
    expect(cleanMod({ id: "vacio", name: "Vacío", kind: "comando", commands: [{ name: "nuevo", prompt: "x" }] })).toBeNull();
  });
  it("valida avisos", () => {
    expect(cleanMod({ id: "agua", name: "Agua", kind: "aviso", notice: { text: "Toma agua", everyMin: 30 } })?.notice?.everyMin).toBe(30);
    expect(cleanMod({ id: "agua", name: "Agua", kind: "aviso", notice: { text: "Toma agua", everyMin: 1 } })).toBeNull();
  });
  it("el catálogo quita los que el admin apagó y los comandos repetidos", () => {
    const cfg = cleanModsConfig({ disabled: ["tema-bosque", "no-existe"], custom: [{ id: "otro", name: "Otro", kind: "comando", commands: [{ name: "resume", prompt: "x" }] }, { id: "cocina", name: "Cocina", kind: "comando", enabled: false, commands: [{ name: "receta", prompt: "x" }] }] });
    expect(cfg.disabled).toEqual(["tema-bosque"]);
    expect(cfg.custom.map(c => c.id)).toEqual(["cocina"]);
    const cat = modCatalog(cfg);
    expect(cat.some(m => m.id === "tema-bosque")).toBe(false);
    expect(cat.some(m => m.id === "cocina")).toBe(false);
  });
  it("solo un tema encendido a la vez", () => {
    let on = toggleMod([], "tema-bosque", BUILTIN_MODS);
    on = toggleMod(on, "barra-estado", BUILTIN_MODS);
    on = toggleMod(on, "tema-papel", BUILTIN_MODS);
    expect(on).toEqual(["barra-estado", "tema-papel"]);
    expect(toggleMod(on, "tema-papel", BUILTIN_MODS)).toEqual(["barra-estado"]);
  });
  it("arma el pedido de un comando, con o sin texto", () => {
    const cmd = BUILTIN_MODS.find(m => m.id === "comandos-escritura")!.commands![0];
    expect(expandModCommand(cmd, "la fotosíntesis", "")).toContain("la fotosíntesis");
    expect(expandModCommand(cmd, "", "Última respuesta")).toContain("Última respuesta");
    expect(() => expandModCommand(cmd, "", "")).toThrow(/Escribe el texto/);
  });
  it("cuenta palabras y caracteres", () => {
    expect(countText("  hola  mundo ")).toEqual({ words: 2, chars: 14 });
    expect(countText("")).toEqual({ words: 0, chars: 0 });
  });
});
