// Mon Code: qué archivos se mandan a la IA en cada llamada (pieza pura, sin Firebase ni DOM).
// Proyectos pequeños: todo, como siempre. Proyectos grandes (o repos de GitHub): las reglas del proyecto, los archivos
// que importan para el pedido y sus vecinos completos, y del resto un «mapa» (ruta, tamaño y qué define cada archivo).
// La IA puede pedir leer más con líneas «LEER: ruta» y nunca reescribe completo un archivo que no vio.
import { binaryForAI, isBinaryContent } from "./projectFiles";

/** Archivos de reglas del proyecto (como AGENTS.md en Codex): siempre van completos y primero. */
export const RULES_FILE = /^(?:moncode|agents|claude|gemini)\.md$|^\.moncode\/[^/]+\.md$/i;
export const isRulesFile = (path: string) => RULES_FILE.test(path);
/** Presupuesto por llamada (el servidor acepta hasta 150 000 caracteres y 80 archivos). */
export const CONTEXT_BUDGET = 110_000;
export const CONTEXT_MAX_FILES = 70;
const MAP_BUDGET = 14_000;

export interface ContextPick {
  /** Archivos que van completos (los binarios, como descripción corta). */
  files: { path: string; content: string }[];
  /** Mapa de los archivos que NO van completos («» si va todo). */
  map: string;
  /** Rutas que la IA vio completas en esta llamada. */
  sent: string[];
  omitted: string[];
}

const base = (p: string) => p.split("/").pop() ?? p;
const dir = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");
/** Une una ruta relativa («../css/a.css», «./util») con la carpeta del archivo que la usa. */
export function joinPath(from: string, rel: string): string {
  const parts = (rel.startsWith("/") ? rel.slice(1) : dir(from) + rel).split("/");
  const out: string[] = [];
  for (const p of parts) { if (!p || p === ".") continue; if (p === "..") out.pop(); else out.push(p); }
  return out.join("/");
}

/** Archivos del proyecto que este archivo carga (script src, link href, import, require, include, mod, from x import). */
export function linkedPaths(path: string, content: string, paths: string[]): string[] {
  if (isBinaryContent(content)) return [];
  const set = new Set(paths); const found = new Set<string>();
  const tryAdd = (rel: string) => {
    if (!rel || /^(?:[a-z]+:)?\/\//i.test(rel) || rel.startsWith("data:")) return;
    const clean = rel.split(/[?#]/)[0];
    const full = joinPath(path, clean);
    for (const cand of [full, `${full}.js`, `${full}.ts`, `${full}.tsx`, `${full}.jsx`, `${full}.mjs`, `${full}/index.js`, `${full}/index.ts`, `${full}.py`, `${full}.rs`, `${full}.h`, `${full}.hpp`, `${full}.lua`, `${full}.rb`]) {
      if (set.has(cand) && cand !== path) { found.add(cand); return; }
    }
  };
  const text = content.length > 200_000 ? content.slice(0, 200_000) : content;
  for (const m of text.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) tryAdd(m[1]);
  for (const m of text.matchAll(/(?:import|export)\s[^'"`;]*?from\s*["']([^"']+)["']|import\s*\(?\s*["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)|@import\s+(?:url\()?["']([^"']+)["']/g)) tryAdd(m[1] ?? m[2] ?? m[3] ?? m[4]);
  for (const m of text.matchAll(/#include\s+"([^"]+)"/g)) tryAdd(m[1]);
  for (const m of text.matchAll(/^\s*(?:pub\s+)?mod\s+([a-z_][a-z0-9_]*)\s*;/gim)) { tryAdd(`${m[1]}.rs`); tryAdd(`${m[1]}/mod.rs`); }
  for (const m of text.matchAll(/^\s*(?:from\s+\.?([\w.]+)\s+import|import\s+([\w.]+))/gm)) tryAdd(`${(m[1] ?? m[2]).replace(/\./g, "/")}.py`);
  for (const m of text.matchAll(/require_relative\s+["']([^"']+)["']|require(?:_once)?\s*\(?\s*(?:__DIR__\s*\.\s*)?["']\/?([^"']+)["']/g)) tryAdd(m[1] ?? m[2]);
  return [...found];
}

/** Lo que define un archivo, en una línea: funciones, clases, exportaciones o ids (para el mapa del proyecto). */
export function outline(path: string, content: string): string {
  if (isBinaryContent(content)) return binaryForAI(path, content);
  const names = new Set<string>();
  const add = (n?: string) => { if (n && n.length < 40) names.add(n); };
  const ext = base(path).split(".").pop()?.toLowerCase() ?? "";
  const text = content.length > 120_000 ? content.slice(0, 120_000) : content;
  if (/^html?$/.test(ext)) {
    const title = /<title>([^<]{1,60})<\/title>/i.exec(text)?.[1]; if (title) add(`título «${title.trim()}»`);
    for (const m of text.matchAll(/\bid\s*=\s*["']([\w-]{1,30})["']/g)) { add(`#${m[1]}`); if (names.size > 14) break; }
  } else if (/^(css|scss|less)$/.test(ext)) {
    for (const m of text.matchAll(/^\s*([.#][\w-]{1,30})[^{\n]*\{/gm)) { add(m[1]); if (names.size > 12) break; }
  } else if (ext === "md" || ext === "txt") {
    for (const m of text.matchAll(/^#{1,3}\s+(.{1,40})$/gm)) { add(m[1].trim()); if (names.size > 6) break; }
  } else {
    const pats = [
      /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\*?\s+([A-Za-z_$][\w$]*)/gm, /^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/gm,
      /^\s*export\s+(?:const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm, /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\(|function)/gm,
      /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/gm, /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:fn|struct|enum|trait|impl)\s+([A-Za-z_]\w*)/gm,
      /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/gm, /^\s*(?:public|private|protected|static|\s)*\s*(?:class|interface|record)\s+([A-Za-z_]\w*)/gm,
      /^[A-Za-z_][\w:<>,\s*&]*?\s+\**([A-Za-z_]\w*)\s*\([^;{]*\)\s*\{/gm, /^\s*(?:local\s+)?function\s+([\w.:]+)/gm
    ];
    for (const re of pats) { for (const m of text.matchAll(re)) { add(m[1]); if (names.size > 14) break; } if (names.size > 14) break; }
  }
  const lines = content.split("\n").length;
  const list = [...names].slice(0, 14);
  return `${lines} líneas${list.length ? `: ${list.join(", ")}` : ""}`;
}

/** Rutas del proyecto que aparecen en un texto (por ruta completa o por nombre de archivo, si no se repite). */
export function mentionedPaths(text: string, paths: string[]): string[] {
  if (!text) return [];
  const low = text.toLowerCase(); const out = new Set<string>();
  const byName = new Map<string, string[]>();
  for (const p of paths) { const b = base(p).toLowerCase(); byName.set(b, [...(byName.get(b) ?? []), p]); }
  for (const p of paths) if (low.includes(p.toLowerCase())) out.add(p);
  for (const [b, ps] of byName) {
    if (ps.length !== 1 || b.length < 4 || !b.includes(".")) continue;
    const at = low.indexOf(b);
    if (at >= 0 && !/[\w-]/.test(low[at - 1] ?? " ") && !/[\w-]/.test(low[at + b.length] ?? " ")) out.add(ps[0]);
  }
  return [...out];
}

/** Archivos de entrada de un proyecto (los que casi siempre hacen falta para entenderlo). */
const ENTRY = /^(?:index\.html?|main\.(?:py|js|ts|rs|go|c|cpp|java|cs|rb|lua|kt|swift)|Main\.(?:java|kt|hs)|Program\.cs|src\/main\.rs|app\.(?:js|py|ts)|package\.json|Cargo\.toml|go\.mod|README\.md|[\w-]+\/[\w-]+\.ino)$/i;

/**
 * Elige qué va completo. focus: rutas que la IA pidió leer o que cambiaron en este trabajo. extra: errores e informes.
 * Si todo cabe, va todo (como siempre). Si no, por puntos: reglas > pedidas/cambiadas > mencionadas > entrada > vecinas > pequeñas.
 */
export function pickContext(files: Record<string, string>, opts: { instruction: string; extra?: string; focus?: string[]; main?: string; budget?: number; maxFiles?: number }): ContextPick {
  const budget = opts.budget ?? CONTEXT_BUDGET; const maxFiles = opts.maxFiles ?? CONTEXT_MAX_FILES;
  const paths = Object.keys(files);
  const sized = (p: string) => (isBinaryContent(files[p]) ? binaryForAI(p, files[p]) : files[p]);
  const total = paths.reduce((n, p) => n + sized(p).length + p.length, 0);
  if (total <= budget && paths.length <= maxFiles) {
    return { files: paths.map(p => ({ path: p, content: sized(p) })), map: "", sent: paths, omitted: [] };
  }
  const score = new Map<string, number>(paths.map(p => [p, 0]));
  const bump = (p: string, n: number) => { if (score.has(p)) score.set(p, Math.max(score.get(p)!, n)); };
  for (const p of paths) if (isRulesFile(p)) bump(p, 10_000);
  for (const p of opts.focus ?? []) bump(p, 1_000);
  for (const p of mentionedPaths(`${opts.instruction}\n${opts.extra ?? ""}`, paths)) bump(p, 600);
  if (opts.main) bump(opts.main, 400);
  for (const p of paths) if (ENTRY.test(p)) bump(p, 300 - p.split("/").length * 10);
  // Vecinos: lo que cargan los archivos importantes y quién los carga (una vuelta).
  const important = paths.filter(p => score.get(p)! >= 250);
  const links = new Map(paths.map(p => [p, linkedPaths(p, files[p], paths)]));
  for (const p of important) for (const q of links.get(p) ?? []) bump(q, Math.min(score.get(p)!, 600) / 3);
  for (const p of paths) if ((links.get(p) ?? []).some(q => important.includes(q) && score.get(q)! >= 600)) bump(p, 150);
  // Desempate: los pequeños primero (caben más y suelen ser configuración o utilidades).
  const order = [...paths].sort((a, b) => score.get(b)! - score.get(a)! || sized(a).length - sized(b).length || a.localeCompare(b));
  const picked: string[] = []; let used = 0;
  for (const p of order) {
    const size = sized(p).length + p.length;
    if (picked.length >= maxFiles - 1) break;
    if (used + size > budget) continue; // no cabe: va al mapa (se puede pedir con LEER)
    picked.push(p); used += size;
  }
  const omitted = paths.filter(p => !picked.includes(p));
  let map = ""; const lines: string[] = [];
  for (const p of omitted) {
    const line = `- ${p} (${Math.max(1, Math.round(files[p].length / 1024))} KB, ${outline(p, files[p])})`;
    if (map.length + line.length > MAP_BUDGET) { lines.push(`- …y ${omitted.length - lines.length} archivo(s) más.`); break; }
    lines.push(line); map += line;
  }
  return { files: picked.map(p => ({ path: p, content: sized(p) })), map: lines.join("\n"), sent: picked, omitted };
}

/** Líneas «LEER: ruta» de la respuesta (solo rutas que existen y que la IA no tenía). Máximo 8. */
export function readRequests(reply: string, files: Record<string, string>, sent: string[]): string[] {
  const out: string[] = [];
  for (const m of reply.matchAll(/^\s*[-*]?\s*(?:LEER|READ|ABRIR)\s*:\s*`?([^\s`]+)`?\s*$/gim)) {
    const p = m[1].replace(/^\.?\//, "");
    if (p in files && !sent.includes(p) && !out.includes(p)) out.push(p);
  }
  return out.slice(0, 8);
}
/** ¿La respuesta es solo un pedido de lectura (sin cambios de archivos)? */
export const onlyReads = (reply: string) => /^\s*[-*]?\s*(?:LEER|READ|ABRIR)\s*:/im.test(reply) && !/```[^\n`]*:[^\n`]+\n/.test(reply);

/** Cambios que reescriben COMPLETO un archivo existente que la IA no vio: se rechazan (podría borrar lo que no conocía). */
export function guardUnseen<C extends { path: string; kind: string; via?: string }>(changes: C[], current: Record<string, string>, sent: string[]): { changes: C[]; blocked: string[] } {
  if (sent.length >= Object.keys(current).length) return { changes, blocked: [] };
  const seen = new Set(sent); const blocked: string[] = [];
  const kept = changes.filter(c => {
    if (c.path in current && !seen.has(c.path) && c.via === "whole") { blocked.push(c.path); return false; }
    return true;
  });
  return { changes: kept, blocked };
}
