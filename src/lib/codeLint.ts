// Mon Code: revisión estática del proyecto (sin ejecutarlo) para los errores que más cometen los modelos de IA:
// archivos que no existen, ids que no están en el HTML, código a medias («// ... resto igual») y archivos cortados.
// Puro (sin DOM): se prueba con Node. Prefiere callar antes que avisar de algo que no es un error.

const isRemote = (u: string) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\$\{|\{\{)/i.test(u) || !u.trim();

/** Ruta de un archivo enlazado desde «from» (./x.js, ../x.js, /x.js, x.js), sin ?consulta ni #ancla. */
export function resolvePath(from: string, ref: string): string {
  const clean = ref.split(/[?#]/)[0];
  const parts = clean.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const seg of clean.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop(); else parts.push(seg);
  }
  return parts.join("/");
}
const exists = (files: Record<string, string>, p: string) => p in files || Object.keys(files).some(k => k.toLowerCase() === p.toLowerCase());

/** Quita comentarios y textos de un JS para contar llaves (aproximado: suficiente para ver si el archivo quedó cortado). */
function braceDepth(code: string): number {
  let depth = 0; const tpl: number[] = []; // profundidad de llaves al abrir cada ${ dentro de una plantilla
  for (let i = 0; i < code.length; i++) {
    const c = code[i], n = code[i + 1];
    if (c === "/" && n === "/") { const e = code.indexOf("\n", i); i = e < 0 ? code.length : e; continue; }
    if (c === "/" && n === "*") { const e = code.indexOf("*/", i + 2); i = e < 0 ? code.length : e + 1; continue; }
    if (c === "'" || c === '"') { for (i++; i < code.length && code[i] !== c && code[i] !== "\n"; i++) if (code[i] === "\\") i++; continue; }
    if (c === "`" || (c === "}" && tpl.length && tpl[tpl.length - 1] === depth)) {
      if (c === "}") tpl.pop();
      for (i++; i < code.length; i++) {
        if (code[i] === "\\") { i++; continue; }
        if (code[i] === "`") break;
        if (code[i] === "$" && code[i + 1] === "{") { i++; tpl.push(depth); break; }
      }
      continue;
    }
    if (c === "{") depth++; else if (c === "}") depth--;
  }
  return depth;
}

const PLACEHOLDER = /^\s*(?:\/\/|\/\*|<!--|#|\*)\s*(?:\.{3}|…)|(?:^|[\s;{}(])(?:\/\/|\/\*|<!--)[^\n]*(?:resto del (?:c[oó]digo|archivo)|(?:igual|mismo) que (?:antes|arriba)|existing code|rest of (?:the )?code|c[oó]digo anterior aqu[ií]|aqu[ií] va (?:el|tu) c[oó]digo)/im;

/** Problemas encontrados, cada uno en una línea clara para la IA (vacío = nada que corregir). */
export function lintProject(files: Record<string, string>): string[] {
  const out: string[] = [];
  const paths = Object.keys(files);
  const all = Object.values(files).join("\n");
  // 1. Archivos enlazados que no existen en el proyecto.
  for (const p of paths) {
    const src = files[p]; const refs: string[] = [];
    if (/\.html?$/i.test(p)) {
      for (const m of src.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) refs.push(m[1]);
      for (const m of src.matchAll(/<link\b[^>]*>/gi)) {
        if (!/\brel\s*=\s*["']?stylesheet/i.test(m[0])) continue;
        const h = /\bhref\s*=\s*["']([^"']+)["']/i.exec(m[0]); if (h) refs.push(h[1]);
      }
    }
    if (/\.(?:m?js|tsx?|jsx)$/i.test(p) || /\.html?$/i.test(p)) {
      for (const m of src.matchAll(/(?:\bimport\s[^'"`;]*?from\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{0,2}\/[^"']+)["']/g)) refs.push(m[1]);
    }
    for (const r of new Set(refs)) {
      if (isRemote(r)) continue;
      const target = resolvePath(p, r);
      if (target && !exists(files, target)) out.push(`${p} carga «${r}», pero ese archivo no existe en el proyecto: créalo o corrige la ruta.`);
    }
  }
  // 2. Ids que el código busca y que nadie crea (ni en el HTML ni desde el JavaScript).
  const defined = new Set<string>();
  for (const m of all.matchAll(/\bid\s*=\s*["'`]([\w-]+)["'`]/g)) defined.add(m[1]);
  for (const m of all.matchAll(/\.id\s*=\s*["'`]([\w-]+)["'`]/g)) defined.add(m[1]);
  for (const m of all.matchAll(/setAttribute\(\s*["'`]id["'`]\s*,\s*["'`]([\w-]+)["'`]/g)) defined.add(m[1]);
  const lookups = new Map<string, string>();
  for (const p of paths) {
    if (!/\.(?:m?js|tsx?|jsx|html?)$/i.test(p)) continue;
    for (const m of files[p].matchAll(/getElementById\(\s*["'`]([\w-]+)["'`]\s*\)|querySelector\(\s*["'`]#([\w-]+)["'`]\s*\)/g)) {
      const id = m[1] ?? m[2]; if (!defined.has(id) && !lookups.has(id)) lookups.set(id, p);
    }
  }
  for (const [id, p] of lookups) {
    // Si el nombre aparece en otro texto (p. ej. una lista de ids que se crean en un bucle), no se avisa.
    const uses = [...all.matchAll(new RegExp(`["'\`]#?${id.replace(/-/g, "\\-")}["'\`]`, "g"))].length;
    const calls = [...all.matchAll(new RegExp(`(?:getElementById|querySelector)\\(\\s*["'\`]#?${id.replace(/-/g, "\\-")}["'\`]`, "g"))].length;
    if (uses <= calls) out.push(`${p} busca el elemento con id «${id}», pero ningún elemento tiene ese id: añádelo al HTML o usa el id correcto (devolverá null y fallará).`);
  }
  // 3. Código a medias: marcadores como «// ... resto del código igual».
  for (const p of paths) {
    if (!/\.(?:m?js|tsx?|jsx|html?|css)$/i.test(p)) continue;
    const m = PLACEHOLDER.exec(files[p]);
    if (m) out.push(`${p} tiene un marcador de código incompleto («${m[0].trim().slice(0, 60)}»): escribe el código real completo, el proyecto no puede rellenarlo.`);
  }
  // 4. Archivos cortados (la respuesta se interrumpió).
  for (const p of paths) {
    const src = files[p];
    if (/\.html?$/i.test(p) && /<html[\s>]/i.test(src) && !/<\/html>/i.test(src)) out.push(`${p} parece cortado: le falta el cierre </html>. Entrégalo completo.`);
    else if (/\.(?:m?js|jsx)$/i.test(p) && src.trim()) {
      const d = braceDepth(src); const last = src.trimEnd().slice(-1);
      if (d > 0 && !/[;})\]]/.test(last)) out.push(`${p} parece cortado: quedan ${d} llave(s) «{» sin cerrar al final. Entrégalo completo.`);
    }
  }
  // 5. Aviso (no cuenta como error): botones o marcadores del HTML que el código nunca usa
  // (un botón sin acción, un «Récord» que nunca cambia). La revisión final lo mira; no fuerza correcciones.
  const htmlSrc = paths.filter(p => /\.html?$/i.test(p)).map(p => files[p]).join("\n");
  const jsSrc = paths.filter(p => /\.(?:m?js|tsx?|jsx)$/i.test(p)).map(p => files[p]).join("\n")
    + "\n" + [...htmlSrc.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join("\n");
  if (htmlSrc && jsSrc.trim()) {
    const idle = [...htmlSrc.matchAll(/<(?:button|span|output|progress|meter|p)\b([^>]*?)\bid\s*=\s*["']([\w-]+)["']([^>]*)>/gi)]
      .filter(m => !/\bon\w+\s*=|\btype\s*=\s*["']submit/i.test(m[1] + m[3]))
      .map(m => m[2])
      .filter(id => !jsSrc.includes(id) && !(id.includes("-") && jsSrc.includes(id.replace(/-(\w)/g, (_x, c: string) => c.toUpperCase()))));
    if (idle.length) out.push(`Aviso: hay elementos en el HTML que el código nunca usa (botones sin acción o datos que nunca se llenan): ${idle.slice(0, 6).map(i => `#${i}`).join(", ")}.`);
  }
  return [...new Set(out)].slice(0, 12);
}

/** Requisitos del plan: la lista de la sección «## Requisitos». Máximo 8. */
export function parseRequirements(text: string): string[] {
  const sec = /##\s*Requisitos[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i.exec(text)?.[1] ?? "";
  return sec.split("\n").map(l => /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(l)?.[1]?.replace(/\*\*/g, "").trim() ?? "").filter(Boolean).map(r => r.slice(0, 200)).slice(0, 8);
}

/** ¿La revisión dijo que no hacía falta cambiar nada? */
export const reviewClean = (reply: string) => /^\s*\**\s*SIN CAMBIOS\b/im.test(reply);
