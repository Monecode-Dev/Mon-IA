// Mon Code: ejecutar proyectos que no son web desde el navegador (lo hace el servidor) y convertir el resultado
// en el informe que usa el agente para corregir.
import { call } from "./api";
import { langById, mainFile } from "./codeLangs";
import type { CheckReport, RunInfo } from "./codeEdits";
import { isBinaryContent } from "./projectFiles";

export type RunResult = Awaited<ReturnType<typeof call.codeRun>>;
/** Lo que se muestra en el panel de ejecución (el último resultado, venga del botón o del agente). */
export interface RunView extends RunInfo { at: number; ms: number; compiler: string }

/** ¿Mon Code puede ejecutar este lenguaje aquí? */
export const runsHere = (lang: string) => { const r = langById(lang).runner; return r === "cloud" || r === "board"; };

/** Ejecuta el proyecto. Devuelve null si el lenguaje no se ejecuta aquí o no hay archivo principal. */
export async function runRemote(lang: string, files: Record<string, string>, stdin: string, signal?: AbortSignal, main = mainFile(lang, files)): Promise<RunView | null> {
  if (!runsHere(lang) || !main || !(main in files)) return null;
  const t0 = performance.now();
  // Solo los textos: los binarios del proyecto (imágenes, sonidos) no sirven para compilar y ocuparían espacio.
  const r = await call.codeRun({ lang, main, stdin, files: Object.entries(files).filter(([, c]) => !isBinaryContent(c)).map(([path, content]) => ({ path, content })) }, signal);
  return { lang, main, ok: r.ok, stage: r.stage, exitCode: r.exitCode, signal: r.signal, timedOut: r.timedOut, compileOutput: r.compileOutput, stdout: r.stdout, stderr: r.stderr,
    simulated: r.simulated, stdin, at: Date.now(), ms: Math.round(performance.now() - t0), compiler: r.compiler };
}

/** Informe de prueba del agente a partir de una ejecución. */
export const runCheck = (v: RunView): CheckReport => ({ logs: [], shots: [], timedOut: false, run: v });

/** Resumen de una línea para la persona. */
export function runSummary(v: RunView): string {
  const what = v.simulated ? "Simulación" : "Ejecución";
  if (v.stage === "compile") return `${what}: no compiló. Revisa los errores del compilador.`;
  if (v.timedOut) return `${what}: se cortó por tiempo (el programa no terminó).`;
  if (v.exitCode !== null && v.exitCode !== 0) return `${what}: terminó con error (código ${v.exitCode}).`;
  return `${what} sin errores${v.ms ? ` · ${(v.ms / 1000).toFixed(1)} s` : ""}.`;
}
