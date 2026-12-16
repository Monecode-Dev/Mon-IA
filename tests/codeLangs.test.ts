// Mon Code en casi cualquier lenguaje: detección del lenguaje, archivo principal, plantillas e informe de la ejecución.
import { describe, expect, it } from "vitest";
import { LANGS, TEMPLATES, detectLang, howToRun, langById, langFromInstruction, mainFile } from "../src/lib/codeLangs";
import { STARTER_FILES_FOR_TEST } from "./codeLangs.fixtures";
import { checkFailed, describeCheck, describeRun, runFailed, type RunInfo } from "../src/lib/codeEdits";

describe("detectar el lenguaje", () => {
  it("cada plantilla se detecta como su lenguaje", () => {
    for (const t of TEMPLATES) expect(detectLang(t.files)).toBe(t.lang);
  });
  it("un proyecto web sigue siendo web", () => {
    expect(detectLang(STARTER_FILES_FOR_TEST)).toBe("web");
    expect(detectLang({})).toBe("web");
  });
  it("placas: Arduino, ESP32, Raspberry Pi y MicroPython", () => {
    expect(detectLang({ "luz/luz.ino": "void setup(){} void loop(){}" })).toBe("arduino");
    expect(detectLang({ "wifi/wifi.ino": "#include <WiFi.h>\nvoid setup(){} void loop(){}" })).toBe("esp32");
    expect(detectLang({ "main.py": "from gpiozero import LED\nled = LED(17)" })).toBe("raspberrypi");
    expect(detectLang({ "main.py": "import RPi.GPIO as GPIO" })).toBe("raspberrypi");
    expect(detectLang({ "main.py": "from machine import Pin\nimport time" })).toBe("micropython");
  });
  it("lenguajes por archivo", () => {
    expect(detectLang({ "Cargo.toml": "[package]", "src/main.rs": "fn main(){}" })).toBe("rust");
    expect(detectLang({ "go.mod": "module x", "main.go": "package main" })).toBe("go");
    expect(detectLang({ "Main.java": "public class Main {}" })).toBe("java");
    expect(detectLang({ "main.cpp": "int main(){}", "util.hpp": "" })).toBe("cpp");
    expect(detectLang({ "main.c": "int main(void){}" })).toBe("c");
    expect(detectLang({ "index.js": "const fs = require('fs')", "package.json": "{}" })).toBe("node");
    expect(detectLang({ "Program.cs": "class P{}" })).toBe("csharp");
  });
  it("lee el lenguaje de la petición (con faltas comunes)", () => {
    expect(langFromInstruction("Hazme una calculadora en Phyton")).toBe("python");
    expect(langFromInstruction("un juego en Rust para la terminal")).toBe("rust");
    expect(langFromInstruction("Un semáforo con Arduino y un botón")).toBe("arduino");
    expect(langFromInstruction("encender un LED con la Raspberry Pi")).toBe("raspberrypi");
    expect(langFromInstruction("el LED de la Raspberry Pi Pico")).toBe("micropython");
    expect(langFromInstruction("conectar el ESP32 al wifi")).toBe("esp32");
    expect(langFromInstruction("una agenda en C++")).toBe("cpp");
    expect(langFromInstruction("un programa en Java")).toBe("java");
    expect(langFromInstruction("una página con JavaScript")).toBeNull();
    expect(langFromInstruction("un juego de plataformas con menú")).toBeNull();
  });
});

describe("archivo principal e instrucciones", () => {
  it("encuentra el principal aunque no se llame como el de por defecto", () => {
    expect(mainFile("rust", { "Cargo.toml": "", "src/main.rs": "" })).toBe("src/main.rs");
    expect(mainFile("arduino", { "semaforo/semaforo.ino": "" })).toBe("semaforo/semaforo.ino");
    expect(mainFile("java", { "Juego.java": "public class Juego { public static void main(String[] a){} }", "Util.java": "class Util {}" })).toBe("Juego.java");
    expect(mainFile("cpp", { "util.hpp": "", "app.cpp": "int main() { return 0; }" })).toBe("app.cpp");
    expect(mainFile("python", { "app.py": "", "helpers.py": "" })).toBe("app.py");
    expect(mainFile("python", {})).toBeNull();
  });
  it("cada lenguaje tiene cómo instalarlo y comandos para ejecutarlo", () => {
    for (const l of LANGS) { expect(l.local.length).toBeGreaterThan(0); expect(howToRun(l.id)).toContain(l.install); }
    expect(langById("no-existe").id).toBe("web");
  });
});

describe("informe de la ejecución para el agente", () => {
  const base: RunInfo = { lang: "python", main: "main.py", ok: true, stage: "run", exitCode: 0, signal: "", timedOut: false, compileOutput: "", stdout: "Hola\n", stderr: "", simulated: false };
  it("éxito: no hay nada que corregir y muestra la salida", () => {
    expect(runFailed(base)).toBe(false);
    expect(describeRun(base)).toContain("Terminó bien");
    expect(describeRun(base)).toContain("Hola");
    expect(checkFailed({ logs: [], shots: [], timedOut: false, run: base })).toBe(false);
  });
  it("error de compilación, error al ejecutar y corte por tiempo cuentan como fallos", () => {
    const comp = { ...base, ok: false, stage: "compile" as const, exitCode: 1, compileOutput: "main.rs:3:5: error: expected `;`" };
    expect(runFailed(comp)).toBe(true); expect(describeCheck({ logs: [], shots: [], timedOut: false, run: comp })).toContain("NO COMPILÓ");
    const crash = { ...base, ok: false, exitCode: 1, stderr: "ZeroDivisionError: division by zero" };
    expect(runFailed(crash)).toBe(true); expect(describeRun(crash)).toContain("ZeroDivisionError");
    const slow = { ...base, ok: false, exitCode: null, signal: "Killed", timedOut: true };
    expect(runFailed(slow)).toBe(true); expect(describeRun(slow)).toContain("SE CORTÓ POR TIEMPO");
  });
  it("en placas aclara que es una simulación y sugiere qué hacer con librerías que faltan", () => {
    const sim = { ...base, lang: "arduino", main: "s/s.ino", simulated: true, ok: false, stage: "compile" as const, exitCode: 1, compileOutput: "s.ino:1:10: fatal error: Adafruit_GFX.h: No such file or directory" };
    const t = describeRun(sim);
    expect(t).toContain("simulador"); expect(t).toContain("librería");
  });
});
