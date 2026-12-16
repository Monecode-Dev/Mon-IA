// Mon Code Evolution: herramientas del editor (buscar en todo el proyecto, pendientes, cambios sin guardar). Piezas puras.
import { isBinaryContent } from "./projectFiles";

export interface Hit { path: string; line: number; col: number; text: string }

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/** Expresión de búsqueda. null si el texto está vacío o la expresión regular no es válida. */
export function searchRegex(q: string, opts: { regex?: boolean; caseSensitive?: boolean; word?: boolean } = {}): RegExp | null {
  if (!q) return null;
  let src = opts.regex ? q : escapeRe(q);
  if (opts.word) src = `\\b${src}\\b`;
  try { return new RegExp(src, opts.caseSensitive ? "g" : "gi"); } catch { return null; }
}

/** Busca en todos los archivos. Máximo `limit` resultados para no trabar la pantalla. */
export function searchProject(files: Record<string, string>, re: RegExp | null, limit = 300): Hit[] {
  if (!re) return [];
  const hits: Hit[] = [];
  for (const path of Object.keys(files).sort()) {
    if (isBinaryContent(files[path])) continue; // imágenes, sonidos…: no se busca dentro
    const lines = files[path].split("\n");
    for (let i = 0; i < lines.length; i++) {
      re.lastIndex = 0;
      const m = re.exec(lines[i]);
      if (m && m[0] !== "") {
        hits.push({ path, line: i + 1, col: m.index + 1, text: lines[i].trim().slice(0, 160) });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

/** Reemplaza en todos los archivos. Devuelve los archivos nuevos y cuántos cambios hubo. */
export function replaceProject(files: Record<string, string>, re: RegExp | null, replacement: string, only?: string[]): { files: Record<string, string>; count: number; changed: string[] } {
  if (!re) return { files, count: 0, changed: [] };
  const out = { ...files }; let count = 0; const changed: string[] = [];
  for (const path of Object.keys(files)) {
    if (only && !only.includes(path)) continue;
    if (isBinaryContent(files[path])) continue; // nunca se reemplaza dentro de un binario (lo rompería)
    let n = 0;
    const next = files[path].replace(re, (...args) => {
      const m = args[0] as string;
      if (m === "") return m;
      n++;
      return replacement.replace(/\$(\d)/g, (_, d) => String(args[Number(d)] ?? ""));
    });
    if (n) { out[path] = next; count += n; changed.push(path); }
  }
  return { files: out, count, changed };
}

/** Comentarios TODO, FIXME, PENDIENTE y HACK del proyecto. */
export function findTodos(files: Record<string, string>): Hit[] {
  return searchProject(files, /\b(TODO|FIXME|PENDIENTE|HACK|XXX)\b[:\s]?/g, 200);
}

/** Resumen de cambios de un archivo respecto a la versión guardada (líneas añadidas y quitadas). */
export function lineDiff(before: string, after: string): { added: number; removed: number } {
  const a = before.split("\n"), b = after.split("\n");
  const count = new Map<string, number>();
  for (const l of a) count.set(l, (count.get(l) ?? 0) + 1);
  let kept = 0;
  for (const l of b) { const c = count.get(l) ?? 0; if (c > 0) { kept++; count.set(l, c - 1); } }
  return { added: b.length - kept, removed: a.length - kept };
}

/** Archivos que cambiaron respecto a la versión guardada. */
export function changedFiles(saved: Record<string, string>, files: Record<string, string>): { path: string; kind: "nuevo" | "cambiado" | "eliminado"; added: number; removed: number }[] {
  const out: { path: string; kind: "nuevo" | "cambiado" | "eliminado"; added: number; removed: number }[] = [];
  for (const p of Object.keys(files).sort()) {
    if (!(p in saved)) out.push({ path: p, kind: "nuevo", added: files[p].split("\n").length, removed: 0 });
    else if (saved[p] !== files[p]) out.push({ path: p, kind: "cambiado", ...lineDiff(saved[p], files[p]) });
  }
  for (const p of Object.keys(saved).sort()) if (!(p in files)) out.push({ path: p, kind: "eliminado", added: 0, removed: saved[p].split("\n").length });
  return out;
}

/** Abrir rápido: ordena los archivos por parecido con lo escrito (letras en orden). */
export function fuzzyFiles(paths: string[], q: string, limit = 12): string[] {
  const t = q.trim().toLowerCase();
  if (!t) return paths.slice().sort().slice(0, limit);
  const scored: { p: string; s: number }[] = [];
  for (const p of paths) {
    const low = p.toLowerCase(); let i = 0, s = 0, last = -1;
    for (const ch of t) {
      const k = low.indexOf(ch, i);
      if (k < 0) { s = -1; break; }
      s += k === last + 1 ? 3 : 1; last = k; i = k + 1;
    }
    if (s < 0) continue;
    if (low.split("/").pop()!.startsWith(t)) s += 10;
    scored.push({ p, s: s - p.length / 100 });
  }
  return scored.sort((x, y) => y.s - x.s).slice(0, limit).map(x => x.p);
}
