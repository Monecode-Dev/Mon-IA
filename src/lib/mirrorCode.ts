// Codemon Mirror · Código: trabajar con archivos muy largos (miles de líneas) sin mandarlos enteros a la IA.
// El archivo se parte en secciones (funciones, clases, estilos, bloques HTML…); la IA recibe el mapa del archivo
// y solo las secciones que tienen que ver con el pedido, y responde con cambios BUSCAR/REEMPLAZAR (codeEdits.ts).
// Lógica pura (sin DOM ni Firebase) para poder probarla.
import { applyEdits, extractEdits, type EditBlock } from "./codeEdits";

export interface Section { name: string; start: number; end: number; /** 1-based, inclusivas */ }

const STARTS: RegExp[] = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\*?\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function/,
  /^\s*(?:export\s+)?(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/, /^\s*class\s+([A-Za-z_]\w*)\s*[:(]/,
  /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:fn|struct|enum|trait|impl)\s+([A-Za-z_]\w*)/, /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/,
  /^\s*(?:local\s+)?function\s+([\w.:]+)/,
  /^\s*(?:public|private|protected|static|final|override|virtual|\s)+[\w<>[\],\s]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*\{?\s*$/,
  /^\/\/\s*[─=#-]{2,}\s*(.{2,50}?)\s*[─=#-]*\s*$/, /^#{1,3}\s+(.{1,60})$/, /^\s*\/\*\s*[─=#-]{2,}\s*(.{2,50}?)\s*[─=#-]*\s*\*\/\s*$/
];
const HTML_BLOCK = /^\s*<(script|style|section|header|footer|main|nav|article|aside|template|div\s+(?:id|class)=["']([\w-]+)["'])/i;
const CSS_RULE = /^\s*(@media[^{]*|[.#]?[\w-][^{]{0,60})\{\s*$/;

/** Parte un archivo en secciones con nombre. Lo que queda entre dos secciones se une a la anterior. */
export function sections(path: string, content: string, minLines = 3): Section[] {
  const lines = content.split("\n"); const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const marks: { name: string; line: number }[] = [];
  lines.forEach((l, i) => {
    if (l.length > 400) return;
    let name: string | undefined;
    if (/^(html?|vue|svelte)$/.test(ext)) { const m = HTML_BLOCK.exec(l); if (m && /^\s{0,4}</.test(l)) name = m[2] ? `<${m[1].split(/\s/)[0]} ${m[2]}>` : `<${m[1]}>`; }
    if (!name && /^(css|scss|less)$/.test(ext)) { const m = CSS_RULE.exec(l); if (m && /^\S/.test(l)) name = m[1].trim(); }
    if (!name) for (const re of STARTS) { const m = re.exec(l); if (m) { name = m[1].trim(); break; } }
    if (name && (/^\S/.test(l) || /^\s{1,4}\S/.test(l))) marks.push({ name: name.slice(0, 60), line: i + 1 });
  });
  if (!marks.length || marks[0].line > 1) marks.unshift({ name: "Inicio", line: 1 });
  const out: Section[] = [];
  marks.forEach((m, k) => {
    const end = k + 1 < marks.length ? marks[k + 1].line - 1 : lines.length;
    if (end < m.line) return;
    const prev = out[out.length - 1];
    if (prev && end - m.line + 1 < minLines && m.name !== "Inicio") { prev.end = end; return; }
    out.push({ name: m.name, start: m.line, end });
  });
  return out;
}

/** Texto de una sección con número de línea al principio de cada una (la IA se ubica mejor). */
export function sectionText(content: string, s: Section, numbered = true): string {
  const lines = content.split("\n").slice(s.start - 1, s.end);
  return numbered ? lines.map((l, i) => `${String(s.start + i).padStart(5)}| ${l}`).join("\n") : lines.join("\n");
}

const words = (t: string) => new Set(t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z_$][\w$]{2,}/g) ?? []);

/**
 * Elige qué secciones mandar: primero las que nombra el pedido o la elegida a mano, luego las que comparten más
 * palabras con el pedido, sin pasar del presupuesto de caracteres. Devuelve las secciones en orden de archivo.
 */
export function pickSections(content: string, secs: Section[], instruction: string, budget: number, forced: number[] = []): Section[] {
  const want = words(instruction);
  const scored = secs.map((s, i) => {
    const text = sectionText(content, s, false); const own = words(text); const name = s.name.toLowerCase();
    let score = 0; for (const w of want) { if (name.includes(w)) score += 6; if (own.has(w)) score += 1; }
    if (forced.includes(i)) score += 1e6;
    return { i, s, score, size: text.length + (s.end - s.start + 1) * 8 };
  }).sort((a, b) => b.score - a.score || a.i - b.i);
  const chosen: { i: number; s: Section }[] = []; let used = 0;
  for (const x of scored) {
    if (x.score <= 0 && chosen.length) break;
    if (used + x.size > budget) { if (!chosen.length) chosen.push({ i: x.i, s: { ...x.s, end: Math.min(x.s.end, x.s.start + Math.floor(budget / 90)) } }); continue; }
    chosen.push(x); used += x.size;
  }
  return chosen.sort((a, b) => a.i - b.i).map(x => x.s);
}

/** Mapa del archivo: nombre de cada sección y sus líneas. */
export function fileMap(secs: Section[], maxChars = 6000): string {
  const out: string[] = []; let used = 0;
  for (let i = 0; i < secs.length; i++) {
    const line = `- ${secs[i].name} (líneas ${secs[i].start}–${secs[i].end})`;
    if (used + line.length > maxChars) { out.push(`- … y ${secs.length - i} secciones más (pide «LEER: nombre» si necesitas alguna)`); break; }
    out.push(line); used += line.length + 1;
  }
  return out.join("\n");
}

/** Presupuesto de caracteres para el código según el máximo del plan (deja sitio a las instrucciones). */
export const codeBudget = (maxInputChars: number) => Math.max(4000, Math.floor(maxInputChars * 0.78) - 1500);

export const MIRROR_CODE_SYSTEM = `Eres el programador de Codemon Mirror, especialista en archivos muy largos. Solo ves algunas secciones del archivo (con número de línea al principio, que NO forma parte del código) y el mapa de todas sus secciones.
Responde así:
1. Una o dos frases en español con lo que vas a cambiar.
2. Los cambios, SOLO con bloques de edición parcial (nunca reescribas el archivo entero):
\`\`\`editar:RUTA
<<<<<<< BUSCAR
(líneas exactas que ya existen, copiadas SIN el número de línea ni la barra)
=======
(cómo deben quedar)
>>>>>>> FIN
\`\`\`
- El trozo BUSCAR debe copiarse letra por letra de las secciones que ves y ser único en el archivo: incluye 2 o 3 líneas de contexto.
- Puedes poner varios pares BUSCAR/REEMPLAZAR en el mismo bloque.
- Si necesitas ver otra sección para hacerlo bien, responde solo con: LEER: nombre de la sección.
- No inventes funciones que no ves en el mapa sin crearlas tú.`;

/** Mensaje para la IA con el pedido, el mapa y las secciones elegidas. */
export function buildPrompt(path: string, content: string, secs: Section[], picked: Section[], instruction: string, mapChars = 6000): string {
  const total = content.split("\n").length;
  return [
    `Archivo: ${path} (${total} líneas, ${secs.length} secciones).`,
    `## Mapa del archivo\n${fileMap(secs, mapChars)}`,
    `## Secciones que puedes ver\n${picked.map(s => `### ${s.name} (líneas ${s.start}–${s.end})\n\`\`\`\n${sectionText(content, s)}\n\`\`\``).join("\n\n")}`,
    `## Pedido\n${instruction.trim()}`
  ].join("\n\n");
}

/** Secciones que la IA pide leer («LEER: nombre»). */
export function requestedSections(reply: string, secs: Section[]): number[] {
  const out: number[] = [];
  for (const m of reply.matchAll(/^\s*[-*]?\s*(?:LEER|READ)\s*:\s*(.+)$/gim)) {
    for (const part of m[1].split(/[,;]/)) {
      const q = part.trim().toLowerCase().replace(/[«»"'`]/g, "").replace(/\s*\(l[ií]neas.*$/, "");
      const i = secs.findIndex(s => s.name.toLowerCase() === q) ;
      const j = i >= 0 ? i : secs.findIndex(s => q && s.name.toLowerCase().includes(q));
      if (j >= 0 && !out.includes(j)) out.push(j);
    }
  }
  return out;
}

/** Quita los números de línea si la IA los copió por error («  120| código»). */
export const stripNumbers = (t: string) => /^\s*\d+\| /m.test(t) && t.split("\n").every(l => !l.trim() || /^\s*\d+\| ?/.test(l)) ? t.split("\n").map(l => l.replace(/^\s*\d+\| ?/, "")).join("\n") : t;

/** Aplica la respuesta de la IA al archivo. Solo toca la ruta pedida. */
export function applyReply(path: string, content: string, reply: string): { content: string; changed: boolean; failed: string[]; note: string; edits: EditBlock[] } {
  const { edits, rest } = extractEdits(reply);
  const mine = edits.filter(e => e.path === path || e.path.split("/").pop() === path.split("/").pop());
  let out = content; const failed: string[] = [];
  for (const e of mine) {
    const r = applyEdits(out, e.pairs.map(p => ({ find: stripNumbers(p.find), replace: stripNumbers(p.replace) })));
    out = r.content; failed.push(...r.failed);
  }
  return { content: out, changed: out !== content, failed, note: rest.replace(/^\s*(?:LEER|READ)\s*:.*$/gim, "").trim().slice(0, 1500), edits: mine };
}

export interface SearchHit { path: string; line: number; text: string }
/** Búsqueda en todo el proyecto (texto o expresión regular), con tope de resultados. */
export function searchProject(files: Record<string, string>, query: string, opts: { regex?: boolean; caseSensitive?: boolean; max?: number } = {}): SearchHit[] {
  if (!query) return [];
  let re: RegExp;
  try { re = new RegExp(opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), opts.caseSensitive ? "" : "i"); } catch { return []; }
  const hits: SearchHit[] = []; const max = opts.max ?? 300;
  for (const [path, content] of Object.entries(files)) {
    if (content.startsWith("data:")) continue;
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) { hits.push({ path, line: i + 1, text: lines[i].trim().slice(0, 160) }); if (hits.length >= max) return hits; }
  }
  return hits;
}

/** Reemplazar en todo el proyecto. Devuelve los archivos cambiados y cuántos reemplazos hubo. */
export function replaceProject(files: Record<string, string>, query: string, replacement: string, opts: { regex?: boolean; caseSensitive?: boolean } = {}): { files: Record<string, string>; count: number } {
  if (!query) return { files, count: 0 };
  let re: RegExp;
  try { re = new RegExp(opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), opts.caseSensitive ? "g" : "gi"); } catch { return { files, count: 0 }; }
  let count = 0; const out: Record<string, string> = {};
  for (const [p, c] of Object.entries(files)) {
    if (c.startsWith("data:")) { out[p] = c; continue; }
    out[p] = c.replace(re, (...m) => { count++; return opts.regex ? replacement.replace(/\$(\d)/g, (_x, d) => String(m[Number(d)] ?? "")) : replacement; });
  }
  return { files: out, count };
}
