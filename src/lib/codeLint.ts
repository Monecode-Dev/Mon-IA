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

/** Compila sin ejecutar: devuelve el mensaje del error de sintaxis, "" si compila, o null si este navegador no deja compilar. */
type Compile = (code: string, asModule: boolean) => string | null;
const AsyncFn = Object.getPrototypeOf(async function () { /* vacío */ }).constructor as new (body: string) => unknown;
export const compileJs: Compile = (code, asModule) => {
  try { if (asModule) new AsyncFn(`"use strict";\n${code}`); else new Function(code); return ""; }
  catch (e) { return e instanceof SyntaxError ? e.message : null; }
};

/** Quita import/export (que solo valen en módulos) para poder compilar el módulo como función. Mantiene las líneas. */
export function moduleBody(code: string): string {
  return code
    .replace(/^\s*import\s+(?:[\w$*{}\s,]+?\s+from\s+)?["'][^"']+["']\s*;?/gm, m => m.replace(/[^\n]/g, " "))
    .replace(/^\s*import\s*\{[\s\S]*?\}\s*from\s*["'][^"']+["']\s*;?/gm, m => m.replace(/[^\n]/g, " "))
    .replace(/^\s*export\s*(?:\*(?:\s+as\s+[\w$]+)?|\{[\s\S]*?\})\s*(?:from\s*["'][^"']+["'])?\s*;?/gm, m => m.replace(/[^\n]/g, " "))
    .replace(/^(\s*)export\s+default\s+/gm, "$10, ")
    .replace(/^(\s*)export\s+(?=(?:async\s+)?function|const|let|var|class)/gm, "$1")
    .replace(/\bimport\.meta\b/g, "({})");
}

/**
 * Zona aproximada del error: compila el código hasta cada final de instrucción de primer nivel (llaves cerradas y
 * «;» o «}» al final de la línea). El primer corte que falla con el MISMO mensaje marca el tramo del error.
 */
function errorSpan(code: string, asModule: boolean, compile: Compile, msg: string): [number, number] | null {
  const lines = code.split("\n");
  const cuts: number[] = []; let prefix = "";
  for (let i = 0; i < lines.length; i++) {
    prefix += (i ? "\n" : "") + lines[i];
    if (/[;}]\s*$/.test(lines[i]) && braceDepth(prefix) === 0) cuts.push(i + 1);
  }
  const step = Math.max(1, Math.ceil(cuts.length / 150));
  let prev = 0;
  for (let k = 0; k < cuts.length; k += step) {
    const n = cuts[k];
    if (compile(lines.slice(0, n).join("\n"), asModule) === msg) return n - prev <= 40 ? [prev + 1, n] : null;
    prev = n;
  }
  return lines.length - prev <= 40 ? [prev + 1, lines.length] : null;
}

/** Errores de sintaxis en .js y en los <script> del HTML, antes de ejecutar nada. También JSON mal escrito. */
export function syntaxProblems(files: Record<string, string>, compile: Compile = compileJs): string[] {
  const out: string[] = [];
  const check = (where: string, code: string, asModule: boolean) => {
    if (!code.trim() || code.length > 200_000) return;
    const body = asModule ? moduleBody(code) : code;
    const msg = compile(body, asModule);
    if (msg === null) throw new Error("sin-compilador");
    if (!msg) return;
    const depth = braceDepth(body);
    if (depth > 0 && !where.includes(" (script") && !/[;})\]]/.test(code.trimEnd().slice(-1))) return; // lo avisa «parece cortado»
    if (depth > 0) { out.push(`${where} tiene ${depth} llave(s) «{» sin cerrar: el navegador no lo puede ejecutar. Ciérralas o entrégalo completo.`); return; }
    const span = errorSpan(body, asModule, compile, msg);
    const at = span ? (span[0] === span[1] ? ` en la línea ${span[0]}` : ` entre las líneas ${span[0]} y ${span[1]}`) : "";
    out.push(`${where} tiene un error de sintaxis${at} («${msg.slice(0, 120)}»): el navegador no lo puede ejecutar; corrígelo.`);
  };
  try {
    const modules = new Set<string>();
    for (const [p, src] of Object.entries(files)) {
      if (!/\.html?$/i.test(p)) continue;
      for (const m of src.matchAll(/<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>/gi)) if (/type\s*=\s*["']?module/i.test(m[1] + m[3]) && !isRemote(m[2])) modules.add(resolvePath(p, m[2]).toLowerCase());
    }
    for (const [p, src] of Object.entries(files)) {
      if (/\.json$/i.test(p) && src.trim()) { try { JSON.parse(src); } catch (e) { out.push(`${p} no es un JSON válido («${(e as Error).message.slice(0, 100)}»): corrígelo.`); } continue; }
      if (/\.(?:m?js|cjs)$/i.test(p)) {
        const isModule = /\.mjs$/i.test(p) || modules.has(p.toLowerCase()) || /^\s*(?:import\s|export\s)/m.test(src);
        check(p, src, isModule);
        continue;
      }
      if (/\.html?$/i.test(p)) {
        let n = 0;
        for (const m of src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
          n++;
          if (/\bsrc\s*=/i.test(m[1])) continue;
          const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[1])?.[1]?.toLowerCase() ?? "";
          if (type && !/^(?:module|text\/javascript|application\/javascript)$/.test(type)) continue;
          const before = src.slice(0, m.index ?? 0).split("\n").length;
          const where = `${p} (script ${n}, empieza en la línea ${before})`;
          check(where, m[2], type === "module");
        }
      }
    }
  } catch { return []; }
  return out;
}

/** Variables de nivel superior (let, const, class) declaradas dos veces en scripts normales de la misma página. */
export function duplicateGlobals(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [p, src] of Object.entries(files)) {
    if (!/\.html?$/i.test(p)) continue;
    const seen = new Map<string, string>();
    for (const m of src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/type\s*=\s*["']?module/i.test(m[1])) continue;
      const srcRef = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
      let code = m[2], name = `${p} (script en línea)`;
      if (srcRef) { if (isRemote(srcRef)) continue; const t = resolvePath(p, srcRef); const k = Object.keys(files).find(f => f.toLowerCase() === t.toLowerCase()); if (!k) continue; code = files[k]; name = k; }
      const mine = new Set<string>();
      for (const d of code.matchAll(/^(?:let|const|class)\s+([A-Za-z_$][\w$]*)/gm)) {
        const id = d[1]; if (mine.has(id)) continue; mine.add(id);
        const prev = seen.get(id);
        if (prev && prev !== name) out.push(`«${id}» se declara en ${prev} y otra vez en ${name}, y los dos se cargan en ${p}: el navegador dará «Identifier '${id}' has already been declared». Deja una sola declaración.`);
        else seen.set(id, name);
      }
    }
  }
  return out;
}

/** Problemas encontrados, cada uno en una línea clara para la IA (vacío = nada que corregir). */
export function lintProject(files: Record<string, string>): string[] {
  // 0. Errores de sintaxis y declaraciones repetidas: se ven antes de ejecutar y son los más graves.
  const out: string[] = [...syntaxProblems(files), ...duplicateGlobals(files)];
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
