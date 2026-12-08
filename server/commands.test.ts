import { describe, expect, it } from "vitest";
import { parseCommand, suggest } from "../src/lib/commands.js";
describe("comandos con /", () => {
  it("reconoce comandos y argumentos", () => {
    expect(parseCommand("/esfuerzo alto")).toMatchObject({ name: "esfuerzo", arg: "alto" });
    expect(parseCommand("/nuevo")?.def?.name).toBe("nuevo");
    expect(parseCommand("/Pelaje Chocolate")).toMatchObject({ name: "pelaje", arg: "Chocolate" });
    expect(parseCommand("/inventado")?.def).toBeUndefined();
  });
  it("//learn// y textos normales no son comandos", () => {
    expect(parseCommand("//learn// hola")).toBeNull(); expect(parseCommand("hola /nuevo")).toBeNull(); expect(parseCommand("/ruta/a/archivo.txt es mía")).toBeNull();
  });
  it("sugiere comandos y argumentos", () => {
    expect(suggest("/es").map(s => s.insert)).toEqual(["/esfuerzo "]);
    expect(suggest("/esfuerzo a").map(s => s.insert)).toEqual(["/esfuerzo alto"]);
    expect(suggest("/modelo mon-7", { modelo: ["Mon-7.5", "Mon-7.7"] }).length).toBe(2);
    expect(suggest("hola")).toEqual([]); expect(suggest("//learn")).toEqual([]);
  });
});
