// Mon Code: ejecutar proyectos que no son web y simular placas (piezas puras, sin red).
import { describe, expect, it } from "vitest";
import { buildRun, canRun, normalizeRun, pickCompiler, resetCompilerCache, runAllowed, runProject, type Compiler } from "./codeRun.js";
import { arduinoProgram, sketchPrototypes } from "./boardMocks.js";

const LIST: Compiler[] = [
  { name: "cpython-3.11.10", version: "3.11.10", language: "Python" }, { name: "cpython-3.13.0", version: "3.13.0", language: "Python" },
  { name: "cpython-head", version: "3.14.0a0", language: "Python" }, { name: "pypy-3.10-v7.3.17", version: "3.10", language: "Python" },
  { name: "gcc-13.2.0", version: "13.2.0", language: "C++" }, { name: "gcc-14.2.0", version: "14.2.0", language: "C++" }, { name: "clang-19.1.0", version: "19.1.0", language: "C++" },
  { name: "gcc-14.2.0-c", version: "14.2.0", language: "C" }, { name: "rust-1.82.0", version: "1.82.0", language: "Rust" }, { name: "rust-head", version: "1.85.0-nightly", language: "Rust" },
  { name: "openjdk-jdk-22+36", version: "22+36", language: "Java" }, { name: "dotnetcore-8.0.402", version: "8.0.402", language: "C#" }, { name: "mono-6.12.0.199", version: "6.12.0.199", language: "C#" }
];

describe("elegir el compilador", () => {
  it("el más nuevo estable, sin head ni pypy", () => {
    expect(pickCompiler(LIST, "python")).toBe("cpython-3.13.0");
    expect(pickCompiler(LIST, "rust")).toBe("rust-1.82.0");
    expect(pickCompiler(LIST, "cpp")).toBe("gcc-14.2.0");
    expect(pickCompiler(LIST, "c")).toBe("gcc-14.2.0-c");
    expect(pickCompiler(LIST, "arduino")).toBe("gcc-14.2.0");
    expect(pickCompiler(LIST, "csharp")).toBe("mono-6.12.0.199");
    expect(pickCompiler(LIST, "raspberrypi")).toBe("cpython-3.13.0");
  });
  it("sin compilador o lenguaje desconocido: null", () => {
    expect(pickCompiler(LIST, "go")).toBeNull();
    expect(pickCompiler(LIST, "kotlin")).toBeNull();
    expect(canRun("kotlin")).toBe(false); expect(canRun("rust")).toBe(true);
  });
});

describe("armar la petición", () => {
  const files = [{ path: "src/main.rs", content: "mod util; fn main(){ util::hola(); }" }, { path: "src/util.rs", content: "pub fn hola(){}" }, { path: "Cargo.toml", content: "[package]" }, { path: "README.md", content: "#" }];
  it("el principal como programa y los vecinos con su ruta relativa", () => {
    const b = buildRun("rust", files, "src/main.rs", "", "rust-1.82.0");
    expect(b.code).toContain("mod util"); expect(b.codes).toEqual([{ file: "util.rs", code: "pub fn hola(){}" }]);
    expect(b["compiler-option-raw"]).toBe("--edition=2021"); expect(b.save).toBe(false);
  });
  it("C y C++ compilan todos sus archivos fuente", () => {
    const b = buildRun("cpp", [{ path: "main.cpp", content: "int main(){}" }, { path: "util.cpp", content: "" }, { path: "util.hpp", content: "" }], "main.cpp", "", "gcc");
    expect(b["compiler-option-raw"]).toContain("util.cpp"); expect(b.codes.map(c => c.file).sort()).toEqual(["util.cpp", "util.hpp"]);
    expect(buildRun("c", [{ path: "main.c", content: "" }], "main.c", "", "gcc-c")["compiler-option-raw"]).toContain("-lm");
  });
  it("Raspberry Pi: el simulador es el programa y el código de la persona va al lado", () => {
    const b = buildRun("raspberrypi", [{ path: "main.py", content: "from gpiozero import LED" }], "main.py", "hola", "cpython");
    expect(b.code).toContain("gpiozero"); expect(b.code).toContain('open("main.py"'); expect(b.codes[0]).toEqual({ file: "main.py", code: "from gpiozero import LED" });
    expect(b.stdin).toBe("hola"); expect(b.code).not.toContain("__MON_");
  });
  it("Arduino: núcleo falso, librerías simuladas y pestañas juntas", () => {
    const b = buildRun("arduino", [{ path: "s/s.ino", content: "void setup(){ extra(); }\nvoid loop(){}" }, { path: "s/b.ino", content: "void extra(){}" }], "s/s.ino", "", "gcc");
    expect(b.code).toContain('#include "Arduino.h"'); expect(b.code).toContain("void extra();"); expect(b.code).toContain('#line 1 "s.ino"');
    expect(b.codes.map(c => c.file)).toContain("Arduino.h"); expect(b.codes.map(c => c.file)).toContain("Servo.h");
    expect(b.codes.find(c => c.file === "Arduino.h")!.code).not.toContain("__MON_");
    expect(b["compiler-option-raw"]).toContain("-I.");
  });
  it("Java: la clase pública del principal compila aunque el servidor lo llame prog.java", () => {
    const b = buildRun("java", [{ path: "Main.java", content: "import java.util.*;\npublic class Main {\n  public static void main(String[] a) {}\n  public static class Interna {}\n}\n" }], "Main.java", "", "openjdk");
    expect(b.code).toContain("\nclass Main {"); expect(b.code).toContain("public static void main"); expect(b.code).toContain("  public static class Interna");
  });
  it("Java fuerza UTF-8 para que los acentos se vean bien", () => {
    expect(buildRun("java", [{ path: "Main.java", content: "" }], "Main.java", "", "openjdk")["runtime-option-raw"]).toContain("UTF-8");
  });
  it("sin archivo principal o lenguaje desconocido: error claro", () => {
    expect(() => buildRun("python", [], "main.py", "", "x")).toThrow(/principal/);
    expect(() => buildRun("kotlin", [{ path: "Main.kt", content: "" }], "Main.kt", "", "x")).toThrow();
  });
});

describe("leer la respuesta", () => {
  it("éxito", () => {
    const r = normalizeRun({ status: "0", program_output: "hola\n" }, "cpython", false, "main.py");
    expect(r).toMatchObject({ ok: true, stage: "run", exitCode: 0, stdout: "hola\n", timedOut: false });
  });
  it("error de compilación con el nombre real del archivo", () => {
    const r = normalizeRun({ status: "1", compiler_error: "prog.rs:3:5: error: expected `;`" }, "rust", false, "main.rs");
    expect(r.stage).toBe("compile"); expect(r.ok).toBe(false); expect(r.compileOutput).toContain("main.rs:3:5"); expect(r.compileOutput).not.toContain("prog.rs");
  });
  it("error al ejecutar y corte por tiempo", () => {
    const r = normalizeRun({ status: "1", program_error: 'Traceback:\n  File "/home/jail/prog.py", line 2\nZeroDivisionError' }, "cpython", false, "main.py");
    expect(r.stage).toBe("run"); expect(r.stderr).toContain('File "main.py"');
    expect(normalizeRun({ signal: "Killed", program_output: "..." }, "x", false).timedOut).toBe(true);
  });
});

describe("ejecutar (con un servidor falso)", () => {
  it("pide la lista una vez, elige el compilador y devuelve la salida", async () => {
    resetCompilerCache();
    const calls: string[] = [];
    const fake = async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url.endsWith("list.json")) return new Response(JSON.stringify(LIST));
      const body = JSON.parse(String(init?.body));
      expect(body.compiler).toBe("cpython-3.13.0");
      return new Response(JSON.stringify({ status: "0", program_output: `entrada=${body.stdin}` }));
    };
    const r = await runProject("python", [{ path: "main.py", content: "print(input())" }], "main.py", "7", fake as typeof fetch);
    expect(r.stdout).toBe("entrada=7");
    await runProject("python", [{ path: "main.py", content: "" }], "main.py", "", fake as typeof fetch);
    expect(calls.filter(c => c.endsWith("list.json"))).toHaveLength(1);
  });
  it("si la lista falla usa un compilador de reserva", async () => {
    resetCompilerCache();
    const fake = async (url: string, init?: RequestInit) => url.endsWith("list.json") ? new Response("x", { status: 500 }) : new Response(JSON.stringify({ status: "0", program_output: JSON.parse(String(init?.body)).compiler }));
    expect((await runProject("rust", [{ path: "main.rs", content: "" }], "main.rs", "", fake as typeof fetch)).stdout).toMatch(/^rust-/);
  });
  it("tope por persona", () => {
    const t = 1_000_000;
    for (let i = 0; i < 15; i++) expect(runAllowed("u-tope", t + i)).toBe(true);
    expect(runAllowed("u-tope", t + 20)).toBe(false);
    expect(runAllowed("u-tope", t + 61_000)).toBe(true);
  });
});

describe("prototipos del sketch (como el IDE de Arduino)", () => {
  it("declara funciones usadas antes de definirse, sin setup/loop ni tipos desconocidos", () => {
    const p = sketchPrototypes("struct P { int x; };\nvoid setup() { a(1); }\nvoid loop() {}\nint a(int v) { if (v) { return 1; } return 0; }\nfloat leer(const String &s, int n[]) { return 0; }\nP hacer() { return P(); }\nvoid conDef(int x = 3) {}\n");
    expect(p).toContain("int a(int v);"); expect(p).toContain("float leer(const String &s, int n[]);");
    expect(p.some(x => x.includes("setup") || x.includes("loop"))).toBe(false);
    expect(p.some(x => x.includes("hacer"))).toBe(false); expect(p.some(x => x.includes("conDef"))).toBe(false);
  });
  it("no confunde if/while ni llamadas dentro de funciones", () => {
    const p = sketchPrototypes("void loop() {\n  if (x) {\n  }\n  while (y) { }\n}\n");
    expect(p).toEqual([]);
  });
  it("mantiene los números de línea del sketch", () => {
    const prog = arduinoProgram("#include <Servo.h>\n// hola\nvoid setup(){ f(); }\nvoid loop(){}\nvoid f(){}\n", "s.ino");
    expect(prog).toContain('#line 3 "s.ino"'); expect(prog.indexOf("void f();")).toBeLessThan(prog.indexOf('#line 3 "s.ino"'));
  });
});
