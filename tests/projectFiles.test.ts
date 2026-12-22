// Mon Code acepta cualquier archivo y no lo daña: rutas, codificaciones, binarios, saltos de línea y BOM.
import { describe, expect, it } from "vitest";
import { BOM, binaryForAI, binarySize, dataUrlToBytes, decodeText, fileBytes, isBinaryContent, keepShape, projectPath, readProjectFile, usesCRLF } from "../src/lib/projectFiles";
import { parseAgentReply } from "../src/lib/codeReply";

const enc = (s: string) => new TextEncoder().encode(s);
describe("rutas de cualquier archivo", () => {
  it("acepta cualquier extensión, sin extensión y carpetas ocultas", () => {
    for (const p of ["datos.xyz", "LICENSE", "Makefile", ".github/workflows/ci.yml", ".vscode/settings.json", "src/nivel.tmx", "assets/sprite.aseprite", "Procfile", "a b/c d.txt"]) expect(projectPath(p).path).toBe(p);
  });
  it("rechaza lo peligroso o lo que no debe entrar, con el motivo", () => {
    for (const p of ["../x", "a/../../b", ".git/config", "node_modules/x/index.js", "x<y>.js", ".env", ".env.local"]) { const r = projectPath(p); expect(r.path).toBeNull(); expect(typeof r.reason).toBe("string"); }
    expect(projectPath(".env.example").path).toBe(".env.example");
  });
});
describe("leer archivos", () => {
  it("UTF-8, UTF-8 con BOM, UTF-16 y Windows-1252", () => {
    expect(decodeText(enc("hola ñ"))).toEqual({ text: "hola ñ", encoding: "utf-8" });
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...enc("x")]))).toEqual({ text: "x", encoding: "utf-8-bom" });
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x68, 0, 0x69, 0]))).toEqual({ text: "hi", encoding: "utf-16le" });
    expect(decodeText(new Uint8Array([0x61, 0xf1, 0x6f]))).toEqual({ text: "año", encoding: "windows-1252" });
  });
  it("los binarios se guardan tal cual y salen idénticos", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 255, 254]);
    const r = readProjectFile("img/logo.png", png);
    if ("reason" in r) throw new Error(r.reason);
    expect(isBinaryContent(r.content)).toBe(true); expect(r.content.startsWith("data:image/png;base64,")).toBe(true);
    expect(Array.from(fileBytes(r.content))).toEqual(Array.from(png)); expect(binarySize(r.content)).toBe(png.length);
    expect(Array.from(dataUrlToBytes(r.content))).toEqual(Array.from(png));
    expect(binaryForAI("img/logo.png", r.content)).toContain("img/logo.png");
  });
  it("un texto con BOM conserva el BOM; uno en Latin-1 avisa que se pasó a UTF-8", () => {
    const a = readProjectFile("a.txt", new Uint8Array([0xef, 0xbb, 0xbf, ...enc("hola")]));
    expect("content" in a && a.content).toBe(`${BOM}hola`);
    const b = readProjectFile("b.ino", new Uint8Array([0x2f, 0x2f, 0x20, 0x61, 0xf1, 0x6f]));
    expect("content" in b && b.content).toBe("// año"); expect("note" in b && b.note).toContain("UTF-8");
  });
  it("dice por qué no entra un archivo", () => {
    const big = readProjectFile("video.bin", new Uint8Array(400 * 1024));
    expect("reason" in big && big.reason).toContain("KB");
    expect("reason" in readProjectFile(".env", enc("CLAVE=1")) && "ok").toBe("ok");
    expect(isBinaryContent("data: esto es texto normal")).toBe(false);
  });
});
describe("conservar la forma del archivo", () => {
  it("CRLF, BOM y salto final se mantienen al editar", () => {
    const orig = `${BOM}uno\r\ndos\r\n`;
    expect(usesCRLF(orig)).toBe(true);
    expect(keepShape(orig, "uno\ndos\ntres")).toBe(`${BOM}uno\r\ndos\r\ntres\r\n`);
    expect(keepShape("a\nb", "a\nc")).toBe("a\nc");
    expect(keepShape(undefined, "nuevo")).toBe("nuevo");
  });
  it("las ediciones de la IA funcionan en archivos CRLF y no cambian el resto de líneas", () => {
    const cur = { "main.c": "#include <stdio.h>\r\nint main(void) {\r\n  int x = 1;\r\n  return 0;\r\n}\r\n" };
    const F = "```";
    const { changes, failed } = parseAgentReply(`${F}editar:main.c\n<<<<<<< BUSCAR\n  int x = 1;\n=======\n  int x = 2;\n>>>>>>> FIN\n${F}`, cur);
    expect(failed).toEqual([]);
    expect(changes[0].content).toBe("#include <stdio.h>\r\nint main(void) {\r\n  int x = 2;\r\n  return 0;\r\n}\r\n");
    expect(changes[0].added).toBe(1); expect(changes[0].removed).toBe(1);
  });
  it("la IA no puede pisar un binario con texto", () => {
    const img = `data:image/png;base64,${btoa("\x89PNG")}`;
    const F = "```";
    const { changes, failed } = parseAgentReply(`${F}png:logo.png\nhola\n${F}`, { "logo.png": img, "index.html": "<img src=logo.png>" });
    expect(changes).toEqual([]); expect(failed[0]).toContain("binario");
  });
  it("un archivo con extensión rara que ya existe se puede editar", () => {
    const F = "```";
    const { changes } = parseAgentReply(`${F}ini:juego.cfgx\nvelocidad=3\n${F}`, { "juego.cfgx": "velocidad=1\n" });
    expect(changes[0]).toMatchObject({ path: "juego.cfgx", content: "velocidad=3\n" });
  });
});
