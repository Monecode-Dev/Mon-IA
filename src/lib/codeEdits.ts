// Mon Code: ediciones parciales (BUSCAR/REEMPLAZAR), plan por pasos e informe de la prueba automática.
// Todo es puro (sin Firebase ni DOM) para poder probarlo con Node.

/** Un cambio parcial: reemplaza un trozo exacto de un archivo que ya existe. */
export interface EditPair { find: string; replace: string }
export interface EditBlock { path: string; pairs: EditPair[] }

/** Bloques ```editar:ruta (o ```edit:ruta) con pares «<<<<<<< BUSCAR / ======= / >>>>>>> FIN». */
const EDIT_FENCE = /(?:^|\n)```(?:editar|edit|cambiar|parche|patch):([^\n`]+)\n([\s\S]*?)```/gi;
const PAIR = /<{5,9} ?(?:BUSCAR|SEARCH)[^\n]*\n([\s\S]*?)\n?={5,9}[^\n]*\n([\s\S]*?)\n?>{5,9} ?(?:FIN|REEMPLAZAR|REPLACE|END)[^\n]*/g;

/** Saca los bloques de edición del texto. Devuelve los bloques y el texto sin ellos (para leer los archivos completos). */
export function extractEdits(text: string, clean: (p: string) => string | null = p => p.trim() || null): { edits: EditBlock[]; rest: string } {
  const edits: EditBlock[] = [];
  const rest = text.replace(EDIT_FENCE, (_m, rawPath: string, body: string) => {
    const path = clean(rawPath.trim());
    const pairs: EditPair[] = [];
    for (const m of body.matchAll(PAIR)) pairs.push({ find: m[1], replace: m[2] });
    if (path && pairs.length) {
      const prev = edits.find(e => e.path === path);
      if (prev) prev.pairs.push(...pairs); else edits.push({ path, pairs });
    }
    return "\n";
  });
  return { edits, rest };
}

const norm = (l: string) => l.replace(/\s+$/, "").replace(/^\s+/, "");
/**
 * Busca el trozo en el archivo: primero exacto; si no está, línea por línea ignorando la sangría
 * y los espacios del final (los modelos gratis a veces cambian la sangría). Devuelve [inicio, fin] o null.
 */
export function locate(content: string, find: string): [number, number] | null {
  if (!find.trim()) return null;
  const exact = content.indexOf(find);
  if (exact >= 0) return [exact, exact + find.length];
  const lines = content.split("\n");
  const want = find.split("\n").map(norm);
  while (want.length && !want[want.length - 1]) want.pop();
  while (want.length && !want[0]) want.shift();
  if (!want.length) return null;
  const offsets: number[] = []; let o = 0;
  for (const l of lines) { offsets.push(o); o += l.length + 1; }
  for (let i = 0; i + want.length <= lines.length; i++) {
    let ok = true;
    for (let j = 0; j < want.length; j++) if (norm(lines[i + j]) !== want[j]) { ok = false; break; }
    if (ok) { const last = i + want.length - 1; return [offsets[i], offsets[last] + lines[last].length]; }
  }
  return null;
}

/** Aplica los pares en orden. Los que no se encuentran se informan (para que la IA los rehaga). */
export function applyEdits(content: string, pairs: EditPair[]): { content: string; failed: string[] } {
  let out = content; const failed: string[] = [];
  for (const p of pairs) {
    const at = locate(out, p.find);
    if (!at) { failed.push(p.find.split("\n").find(l => l.trim())?.trim().slice(0, 80) ?? "(vacío)"); continue; }
    // Si la coincidencia fue por líneas, se respeta la sangría original de la primera línea.
    let rep = p.replace;
    if (out.slice(at[0], at[1]) !== p.find) {
      const indent = /^[ \t]*/.exec(out.slice(at[0]))?.[0] ?? "";
      const own = /^[ \t]*/.exec(p.find.split("\n").find(l => l.trim()) ?? "")?.[0] ?? "";
      if (indent !== own) rep = rep.split("\n").map(l => (l.trim() ? indent + l.slice(Math.min(own.length, (/^[ \t]*/.exec(l)?.[0].length ?? 0))) : l)).join("\n");
    }
    out = out.slice(0, at[0]) + rep + out.slice(at[1]);
  }
  return { content: out, failed };
}

/** Pasos del plan: la lista numerada de la sección «## Plan» (o la primera lista numerada). Máximo 6. */
export function parsePlan(text: string): string[] {
  const sec = /##\s*Plan[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i.exec(text)?.[1] ?? text;
  const steps: string[] = [];
  for (const line of sec.split("\n")) {
    const m = /^\s*(?:\d+[.)]|[-*]\s*\d+[.)]?)\s+(.+)$/.exec(line);
    if (m) steps.push(m[1].replace(/\*\*/g, "").trim().slice(0, 200));
  }
  return steps.filter(Boolean).slice(0, 6);
}

/** ¿Conviene construir por pasos? Al crear algo nuevo y grande, o si el proyecto todavía es el de ejemplo. */
/** Pedido corto de una app pequeña y conocida, que cabe en un solo archivo. */
export function isSimpleApp(instruction: string): boolean {
  const t = instruction.trim();
  if (t.length > 140) return false;
  if (/\b(niveles?|multijugador|base de datos|login|inicio de sesi[oó]n|tienda|varias pantallas|completo|completa|profesional|github|firebase|monbase)\b/i.test(t)) return false;
  return /\b(calculadora|reloj|cron[oó]metro|temporizador|contador|conversor|convertidor|lista de (tareas|compras|pendientes)|to-?do|notas?|bloc|dado|ruleta|generador de (contrase[nñ]as|colores|nombres)|tres en raya|gato|tic.?tac.?toe|piedra,? papel|adivina el n[uú]mero|reloj|alarma|calendario|clima|cuenta regresiva|bmi|imc|propina|cotizador|paleta de colores|pomodoro)\b/i.test(t);
}

export function wantsSteps(mode: string, instruction: string, files: Record<string, string>, starter: Record<string, string>): boolean {
  if (mode === "explicar" || mode === "corregir" || mode === "optimizar") return false;
  // Apps pequeñas (calculadora, reloj, contador…): se hacen de una sola vez. Planear 3 a 5 pasos las hacía lentas y con más fallos.
  if (isSimpleApp(instruction)) return false;
  const isStarter = Object.keys(files).length === 0 || Object.keys(files).every(p => starter[p] === files[p]);
  const chars = Object.values(files).reduce((n, c) => n + c.length, 0);
  const big = instruction.length > 60 || /\b(juego|game|app|aplicaci[oó]n|p[aá]gina|web|sitio|tienda|plataformas?|niveles?|men[uú]|completo|completa)\b/i.test(instruction);
  if (mode === "crear") return big || isStarter;
  return (isStarter || chars < 1500) && big;
}

export interface Probe {
  title: string; elements: number; text: string; canvases: { w: number; h: number; blank: boolean }[];
  overflowX: boolean; blank: boolean; clicked: string;
}
export interface CheckLog { type: "error" | "warn" | "log"; msg: string }
export interface CheckReport {
  logs: CheckLog[]; open?: Probe; after?: Probe; shots: { src: string; caption: string }[]; timedOut: boolean;
  /** Problemas que la revisión del código encontró sin ejecutarlo (archivos que faltan, ids, código a medias…). */
  lint?: string[];
  /** true: no se ejecutó porque la revisión de antes de ejecutar ya encontró errores que el navegador no puede leer. */
  precheck?: boolean;
  /** Proyectos que no son web: resultado de compilar y ejecutar (o simular la placa) en el servidor de pruebas. */
  run?: RunInfo;
}
/** Resultado de ejecutar un proyecto que no es web (Python, Rust, Arduino simulado…). */
export interface RunInfo {
  lang: string; main: string; ok: boolean; stage: "compile" | "run"; exitCode: number | null; signal: string; timedOut: boolean;
  compileOutput: string; stdout: string; stderr: string; simulated: boolean; stdin?: string;
}
const tail = (s: string, n: number) => (s.length > n ? `… ${s.slice(-n)}` : s);
const head = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)} …` : s);
/** Informe de la ejecución en texto para la IA. */
export function describeRun(r: RunInfo): string {
  const where = r.simulated ? "con el simulador de placas (no es la placa real; reloj acelerado)" : "en el servidor de pruebas";
  if (r.stage === "compile") return [
    `Informe de la ejecución (${r.main}): NO COMPILÓ ${where}. Errores del compilador (archivo:línea):`,
    head(r.compileOutput.trim(), 2400),
    /No such file or directory|fatal error: .*\.h/i.test(r.compileOutput) && r.simulated ? "Si el error es una librería que falta: el simulador solo trae las librerías comunes; si la librería es necesaria, déjala y avisa que se prueba en la placa real. Si no es necesaria, quítala." : ""
  ].filter(Boolean).join("\n").slice(0, 3500);
  return [
    `Informe de la ejecución (${r.main}) ${where}:`,
    r.stdin ? `- Entrada que recibió: «${head(r.stdin.trim(), 200)}»` : "- Sin datos de entrada (la entrada estándar estaba vacía).",
    r.timedOut ? "- SE CORTÓ POR TIEMPO: el programa no terminó (bucle infinito, espera de algo que no llega o un servidor que se queda escuchando). Haz que termine solo." : "",
    r.exitCode !== null && r.exitCode !== 0 ? `- Terminó con ERROR (código ${r.exitCode}${r.signal ? `, señal ${r.signal}` : ""}).` : r.timedOut ? "" : "- Terminó bien (código 0).",
    r.compileOutput.trim() ? `- Avisos del compilador:\n${head(r.compileOutput.trim(), 600)}` : "",
    r.stderr.trim() ? `- Errores (salida de error):\n${tail(r.stderr.trim(), 1400)}` : "",
    r.stdout.trim() ? `- Salida:\n${head(r.stdout.trim(), 1600)}` : "- No mostró nada en la salida.",
    "Comprueba que la salida es la que pidió la persona; si hay errores, arregla la causa."
  ].filter(Boolean).join("\n").slice(0, 3500);
}
/** ¿La ejecución encontró algo que corregir? */
export const runFailed = (r: RunInfo) => r.stage === "compile" || r.timedOut || (r.exitCode !== null && r.exitCode !== 0) || !!r.signal;

/** Resume la prueba automática en texto para la IA (corto: cuida la cuota del plan gratis). */
export function describeCheck(r: CheckReport): string {
  if (r.run) return describeRun(r.run);
  const errs = [...new Set(r.logs.filter(l => l.type === "error").map(l => l.msg))];
  const warns = [...new Set(r.logs.filter(l => l.type === "warn").map(l => l.msg))];
  const probe = (p?: Probe) => !p ? "no respondió (¿la página se colgó o tardó demasiado?)"
    : `${p.elements} elementos visibles${p.text ? `, texto: «${p.text.slice(0, 160)}»` : ", sin texto visible"}`
      + (p.canvases.length ? `, ${p.canvases.map(c => `lienzo ${c.w}×${c.h}${c.blank ? " (sin nada dibujado)" : ""}`).join(", ")}` : "")
      + (p.overflowX ? ", se sale a lo ancho (barra horizontal)" : "") + (p.blank ? ". LA PANTALLA SE VE VACÍA" : "");
  if (r.precheck) return [
    "Informe de la revisión antes de ejecutar: Mon Code NO ejecutó el proyecto porque el código tiene errores que el navegador no puede leer. Corrígelos primero:",
    ...(r.lint ?? []).slice(0, 8).map(e => `  · ${e}`)
  ].join("\n").slice(0, 3500);
  return [
    "Informe de la prueba automática (Mon Code ejecutó el proyecto en un navegador aislado, sin localStorage):",
    `- Al abrir: ${probe(r.open)}.`,
    `- Después de ${r.after?.clicked || "tocar la pantalla"} y pulsar Enter, Espacio y flechas: ${probe(r.after)}.`,
    errs.length ? `- Errores (${errs.length}):\n${errs.slice(0, 8).map(e => `  · ${e}`).join("\n")}` : "- Sin errores en la consola.",
    warns.length ? `- Advertencias: ${warns.slice(0, 3).join(" | ")}` : "",
    r.timedOut ? "- La prueba se cortó por tiempo: puede haber un bucle infinito o algo muy lento." : "",
    r.lint?.length ? `- Revisión del código (sin ejecutarlo), corrige también esto:\n${r.lint.slice(0, 8).map(e => `  · ${e}`).join("\n")}` : ""
  ].filter(Boolean).join("\n").slice(0, 3500);
}
/** ¿La prueba encontró algo que corregir? */
export const checkFailed = (r: CheckReport) => (r.run ? runFailed(r.run) : false) || r.timedOut || r.logs.some(l => l.type === "error") || !!r.open?.blank && !!r.after?.blank || !!r.lint?.some(i => !i.startsWith("Aviso:"));
