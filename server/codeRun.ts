// Mon Code: ejecutar proyectos que no son web (Python, Rust, C, C++, Java, Go, Node, C#…) y simular placas
// (Arduino, ESP32, Raspberry Pi, MicroPython) en un servidor de compilación externo y gratuito.
// Lo puro (elegir compilador, armar la petición, leer la respuesta) está separado para probarlo sin red.

import { ARDUINO_H, ARDUINO_LIBS, PY_BOARD_RUNNER, SIM_SECONDS, arduinoProgram } from "./boardMocks.js";

export const RUN_ENDPOINT = "https://wandbox.org/api";

interface LangRun {
  /** nombres del campo «language» de la lista de compiladores */ names: string[];
  /** preferir compiladores cuyo nombre cumpla esto */ prefer?: RegExp; avoid?: RegExp;
  /** extensiones de los archivos que se mandan junto al principal */ exts: string[];
  /** archivos que hay que compilar junto al principal (se nombran en las opciones del compilador) */ compileExts?: string[];
  options?: string[];
  /** opciones al ejecutar (por ejemplo, la codificación de Java) */ runtime?: string[];
}
export const RUN_LANGS: Record<string, LangRun> = {
  python: { names: ["Python"], prefer: /^cpython-3/, avoid: /pypy/, exts: ["py", "txt", "json", "csv"] },
  raspberrypi: { names: ["Python"], prefer: /^cpython-3/, avoid: /pypy/, exts: ["py", "txt", "json", "csv"] },
  micropython: { names: ["Python"], prefer: /^cpython-3/, avoid: /pypy/, exts: ["py", "txt", "json", "csv"] },
  rust: { names: ["Rust"], exts: ["rs"], options: ["--edition=2021"] },
  c: { names: ["C"], prefer: /^gcc/, exts: ["c", "h"], compileExts: ["c"], options: ["-std=gnu17", "-O2"] },
  cpp: { names: ["C++"], prefer: /^gcc/, exts: ["cpp", "cc", "cxx", "hpp", "hh", "h"], compileExts: ["cpp", "cc", "cxx"], options: ["-std=gnu++20", "-O2"] },
  arduino: { names: ["C++"], prefer: /^gcc/, exts: ["h", "hpp", "cpp"], compileExts: ["cpp"], options: ["-std=gnu++17", "-I.", "-O1", "-w"] },
  esp32: { names: ["C++"], prefer: /^gcc/, exts: ["h", "hpp", "cpp"], compileExts: ["cpp"], options: ["-std=gnu++17", "-I.", "-O1", "-w"] },
  java: { names: ["Java"], exts: ["java"], runtime: ["-Dstdout.encoding=UTF-8", "-Dfile.encoding=UTF-8"] },
  go: { names: ["Go"], exts: ["go"] },
  node: { names: ["JavaScript"], prefer: /^nodejs/, exts: ["js", "mjs", "cjs", "json"] },
  typescript: { names: ["TypeScript"], exts: ["ts", "json"] },
  csharp: { names: ["C#"], prefer: /^mono/, exts: ["cs"] },
  ruby: { names: ["Ruby"], exts: ["rb"] },
  php: { names: ["PHP"], exts: ["php"] },
  lua: { names: ["Lua"], exts: ["lua"] },
  bash: { names: ["Bash script", "Bash"], exts: ["sh"] },
  swift: { names: ["Swift"], exts: ["swift"] },
  haskell: { names: ["Haskell"], exts: ["hs"] }
};
/** Compiladores de reserva si no se pudo leer la lista (se usan solo si la lista falla). */
const FALLBACK: Record<string, string> = {
  python: "cpython-3.12.7", rust: "rust-1.82.0", c: "gcc-13.2.0-c", cpp: "gcc-13.2.0", java: "openjdk-jdk-22+36", go: "go-1.23.2",
  node: "nodejs-20.17.0", typescript: "typescript-5.6.2", csharp: "mono-6.12.0.199", ruby: "ruby-3.4.1", php: "php-8.3.12",
  lua: "lua-5.4.7", bash: "bash", swift: "swift-6.0.1", haskell: "ghc-9.10.1"
};
FALLBACK.raspberrypi = FALLBACK.micropython = FALLBACK.python; FALLBACK.arduino = FALLBACK.esp32 = FALLBACK.cpp;

export const canRun = (lang: string) => lang in RUN_LANGS;
/** El servidor de pruebas no aceptó la petición (429: demasiadas seguidas; 5xx: caído). */
export class RunBusy extends Error { readonly status: number; constructor(status: number) { super(`El servidor de pruebas respondió ${status}.`); this.status = status; } }

export interface Compiler { name: string; version?: string; language: string }
const verKey = (v: string) => (v.match(/\d+/g) ?? []).slice(0, 4).map(n => n.padStart(6, "0")).join(".");
/** Elige el compilador más nuevo y estable para el lenguaje (sin versiones «head» si hay otra). */
export function pickCompiler(list: Compiler[], lang: string): string | null {
  const r = RUN_LANGS[lang]; if (!r) return null;
  const names = r.names.map(n => n.toLowerCase());
  let c = list.filter(x => names.includes(String(x.language).toLowerCase()) && !(r.avoid && r.avoid.test(x.name)));
  if (lang === "c" || lang === "cpp" || lang === "arduino" || lang === "esp32") c = c.filter(x => lang === "c" ? /-c$/.test(x.name) || String(x.language) === "C" : !/-c$/.test(x.name));
  if (!c.length) return null;
  const stable = c.filter(x => !/head|snapshot|dev|nightly|preview/i.test(`${x.name} ${x.version ?? ""}`));
  const pool = stable.length ? stable : c;
  const preferred = r.prefer ? pool.filter(x => r.prefer!.test(x.name)) : [];
  const final = preferred.length ? preferred : pool;
  return [...final].sort((a, b) => verKey(b.version || b.name).localeCompare(verKey(a.version || a.name)))[0].name;
}

export interface RunFile { path: string; content: string }
export interface RunBody { compiler: string; code: string; codes: { file: string; code: string }[]; stdin: string; "compiler-option-raw"?: string; "runtime-option-raw"?: string; save: false }

const ext = (p: string) => (p.includes(".") ? p.split(".").pop()!.toLowerCase() : "");
const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");

/**
 * Arma la petición: el archivo principal va como programa y los demás archivos de su carpeta (y subcarpetas) al lado,
 * con su ruta relativa. Placas: el simulador va como programa y el código de la persona al lado.
 */
export function buildRun(lang: string, files: RunFile[], main: string, stdin: string, compiler: string): RunBody {
  const r = RUN_LANGS[lang]; if (!r) throw new Error(`No sé ejecutar ${lang}.`);
  const mainFile = files.find(f => f.path === main); if (!mainFile) throw new Error(`No encuentro el archivo principal ${main}.`);
  const base = dirOf(main);
  const near = files.filter(f => f.path !== main && f.path.startsWith(base) && r.exts.includes(ext(f.path)) && f.path.length - base.length <= 100);
  const rel = (p: string) => p.slice(base.length);
  const opts = [...(r.options ?? [])];
  let code = mainFile.content; let codes = near.map(f => ({ file: rel(f.path), code: f.content }));
  if (lang === "raspberrypi" || lang === "micropython") {
    codes = [{ file: rel(main), code: mainFile.content }, ...codes];
    code = PY_BOARD_RUNNER.replace("__MON_LIMIT_S__", String(SIM_SECONDS)).replace(/__MON_MAIN__/g, rel(main).replace(/["\\]/g, ""));
  } else if (lang === "arduino" || lang === "esp32") {
    // Arduino junta todas las pestañas .ino de la carpeta (la principal primero, las demás por nombre).
    const tabs = files.filter(f => f.path !== main && dirOf(f.path) === base && ext(f.path) === "ino").sort((a, b) => a.path.localeCompare(b.path));
    const sketch = [mainFile.content, ...tabs.map(t => t.content)].join("\n");
    code = arduinoProgram(sketch, rel(main));
    const own = new Set(codes.map(c => c.file));
    codes = [{ file: "Arduino.h", code: ARDUINO_H.replace("__MON_LIMIT_MS__", String(SIM_SECONDS * 1000)) },
      ...Object.entries(ARDUINO_LIBS).filter(([n]) => !own.has(n)).map(([file, c]) => ({ file, code: c })), ...codes];
  } else if (lang === "java") {
    // El servidor guarda el principal como prog.java: una clase pública con otro nombre no compilaría ahí.
    // Se quita «public» solo de las clases de nivel superior del principal; el resto queda igual.
    code = code.replace(/^(\s*)public\s+((?:final\s+|abstract\s+)*(?:class|interface|enum|record)\s)/gm, "$1$2");
  } else if (lang === "go") {
    // Varios archivos del mismo paquete: se compilan juntos (go run *.go). Los nombres van en las opciones.
    for (const f of near) if (ext(f.path) === "go" && !f.path.slice(base.length).includes("/")) opts.push(rel(f.path));
  }
  if (r.compileExts) for (const f of near) if (r.compileExts.includes(ext(f.path))) opts.push(rel(f.path));
  if (lang === "c") opts.push("-lm");
  return { compiler, code, codes, stdin: stdin.slice(0, 20_000), ...(opts.length ? { "compiler-option-raw": opts.join("\n") } : {}), ...(r.runtime ? { "runtime-option-raw": r.runtime.join("\n") } : {}), save: false };
}

export interface RunResult {
  ok: boolean; stage: "compile" | "run"; exitCode: number | null; signal: string; timedOut: boolean;
  compileOutput: string; stdout: string; stderr: string; truncated: boolean; compiler: string; simulated: boolean;
}
const LIMIT = 24_000;
const cut = (s: unknown) => { const t = typeof s === "string" ? s : ""; return t.length > LIMIT ? `${t.slice(0, LIMIT)}\n… (salida recortada)` : t; };
/** Lee la respuesta del servidor de compilación y la deja en un formato fijo. */
export function normalizeRun(raw: Record<string, unknown>, compiler: string, simulated: boolean, mainName = ""): RunResult {
  // El servidor llama «prog.ext» al archivo principal: se cambia por su nombre real para que los errores se entiendan.
  const fix = (s: unknown) => typeof s === "string" && mainName ? s.replace(/(?:\/[\w.-]+)*\/?\bprog\.(py|rs|c|cc|cpp|java|go|js|ts|cs|rb|php|lua|sh|swift|hs)\b/g, mainName) : s;
  raw = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, fix(v)]));
  const status = raw.status === undefined || raw.status === null || raw.status === "" ? null : Number(raw.status);
  const signal = typeof raw.signal === "string" ? raw.signal : "";
  const compileOutput = cut([raw.compiler_output, raw.compiler_error].filter(x => typeof x === "string" && x).join("\n"));
  const stdout = cut(raw.program_output); const stderr = cut(raw.program_error);
  const timedOut = /kill|xcpu|terminated|timeout/i.test(signal);
  const compileFailed = !stdout && !stderr && !!raw.compiler_error && status !== 0;
  return {
    ok: status === 0 && !signal, stage: compileFailed ? "compile" : "run", exitCode: Number.isFinite(status as number) ? status : null, signal, timedOut,
    compileOutput, stdout, stderr, truncated: [raw.program_output, raw.program_error, raw.compiler_error].some(x => typeof x === "string" && x.length > LIMIT),
    compiler, simulated
  };
}

let listCache: { at: number; list: Compiler[] } | null = null;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export async function compilerList(fetchFn: Fetch = fetch): Promise<Compiler[]> {
  if (listCache && Date.now() - listCache.at < 6 * 3600_000) return listCache.list;
  const r = await fetchFn(`${RUN_ENDPOINT}/list.json`, { signal: AbortSignal.timeout(12_000), headers: { "User-Agent": "MonCode/1.0" } });
  if (!r.ok) throw new Error(`lista ${r.status}`);
  const list = (await r.json()) as Compiler[];
  if (!Array.isArray(list) || !list.length) throw new Error("lista vacía");
  listCache = { at: Date.now(), list: list.map(x => ({ name: String(x.name), version: String(x.version ?? ""), language: String(x.language) })) };
  return listCache.list;
}
export const resetCompilerCache = () => { listCache = null; };

/** Ejecuta el proyecto y devuelve su salida. fetchFn se puede cambiar en las pruebas. */
export async function runProject(lang: string, files: RunFile[], main: string, stdin: string, fetchFn: Fetch = fetch): Promise<RunResult> {
  let compiler = "";
  try { compiler = pickCompiler(await compilerList(fetchFn), lang) ?? ""; } catch { /* se usa el de reserva */ }
  compiler ||= FALLBACK[lang] ?? "";
  if (!compiler) throw new Error(`No hay un compilador para ${lang}.`);
  const body = buildRun(lang, files, main, stdin, compiler);
  const send = () => fetchFn(`${RUN_ENDPOINT}/compile.json`, {
    method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "MonCode/1.0" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000)
  });
  let r = await send();
  // Muchas pruebas seguidas: el servidor pide esperar. Se espera un poco (máx. 6 s) y se intenta una vez más.
  if (r.status === 429) { const wait = Math.min(6, Math.max(2, Number(r.headers.get("retry-after")) || 4)); await new Promise(ok => setTimeout(ok, wait * 1000)); r = await send(); }
  if (!r.ok) { if (r.status >= 500) resetCompilerCache(); throw new RunBusy(r.status); }
  const board = lang === "arduino" || lang === "esp32" || lang === "raspberrypi" || lang === "micropython";
  return normalizeRun((await r.json()) as Record<string, unknown>, compiler, board, board ? "simulador" : main.split("/").pop() ?? "");
}

// Tope por persona (en esta instancia): evita que alguien use Mon Code como ejecutor masivo.
const runs = new Map<string, number[]>();
export function runAllowed(uid: string, now = Date.now(), perMinute = 15, perHour = 240): boolean {
  const list = (runs.get(uid) ?? []).filter(t => now - t < 3600_000);
  if (list.filter(t => now - t < 60_000).length >= perMinute || list.length >= perHour) { runs.set(uid, list); return false; }
  list.push(now); runs.set(uid, list); if (runs.size > 20_000) runs.clear();
  return true;
}
