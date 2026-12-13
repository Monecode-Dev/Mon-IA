// Revisión estática del proyecto antes de entregarlo: encuentra fallos que la prueba en el navegador
// no siempre ve (un botón que no existe, un archivo enlazado que falta, código a medias o cortado).

const ID_IN_JS = /(?:getElementById\(\s*["'`]([\w-]+)["'`]\s*\)|querySelector(?:All)?\(\s*["'`]#([\w-]+)["'`]\s*\))/g;
const LOCAL_REF = /<(?:script|link|img|audio|source|video)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'#?]+)["']/gi;
const PLACEHOLDER = /(?:\/\/|\/\*|<!--)\s*(?:(?:\.\.\.|…)\s*(?:$|\*\/|-->|resto|el resto|igual|aqu[ií])|(?:resto del c[oó]digo|aqu[ií] va (?:el|la|lo)|igual que antes|TODO|FIXME)\b)|^\s*(?:\.\.\.|…)\s*$/im;

const clean = (p: string) => p.replace(/^\.?\//, "");
const isRemote = (p: string) => /^(?:[a-z]+:|\/\/|data:|blob:)/i.test(p);

/** Une la ruta de un recurso con la carpeta del HTML que lo enlaza. */
function resolve(from: string, ref: string): string {
  if (ref.startsWith("/")) return ref.slice(1);
  const parts = from.split("/").slice(0, -1);
  for (const seg of ref.split("/")) {
    if (seg === "..") parts.pop(); else if (seg && seg !== ".") parts.push(seg);
  }
  return parts.join("/");
}

/** Lista de problemas encontrados (en español, cortos). Vacía si todo cuadra. */
export function lintProject(files: Record<string, string>): string[] {
  const out: string[] = [];
  const paths = new Set(Object.keys(files).map(clean));
  const html = Object.entries(files).filter(([p]) => /\.html?$/i.test(p));
  const js = Object.entries(files).filter(([p]) => /\.(?:m?js|jsx|ts|tsx)$/i.test(p));
  const inlineJs = html.map(([, c]) => [...c.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join("\n")).join("\n");
  const allJs = js.map(([, c]) => c).join("\n") + "\n" + inlineJs;
  const allHtml = html.map(([, c]) => c).join("\n");

  // 1) Elementos que el código busca por id y no existen ni se crean.
  const defined = new Set([...allHtml.matchAll(/\bid\s*=\s*["']([\w-]+)["']/g)].map(m => m[1]));
  const created = /createElement|innerHTML|insertAdjacentHTML|outerHTML|\.id\s*=|setAttribute\(\s*["']id["']/.test(allJs);
  const used = new Set([...allJs.matchAll(ID_IN_JS)].map(m => m[1] || m[2]));
  const missing = [...used].filter(id => !defined.has(id) && !(created && new RegExp(`["'\`]${id}["'\`]`).test(allJs.replace(ID_IN_JS, ""))));
  if (html.length && missing.length) out.push(`El código busca elementos que no existen en el HTML: ${missing.slice(0, 6).map(i => `#${i}`).join(", ")}.`);

  // 1b) Botones y marcadores del HTML que el código nunca usa (un botón que no hace nada, un «Récord» que nunca cambia).
  if (html.length && allJs.trim()) {
    const idle = [...allHtml.matchAll(/<(?:button|span|output|progress|meter)\b([^>]*?)\bid\s*=\s*["']([\w-]+)["']([^>]*)>/gi)]
      .filter(m => !/\bon\w+\s*=|\btype\s*=\s*["']submit/i.test(m[1] + m[3]))
      .map(m => m[2])
      .filter(id => !allJs.includes(id) && !(id.includes("-") && allJs.includes(id.replace(/-(\w)/g, (_x, c: string) => c.toUpperCase()))));
    if (idle.length) out.push(`Aviso: hay elementos en el HTML que el código nunca usa (botones sin acción o datos que nunca se llenan): ${idle.slice(0, 6).map(i => `#${i}`).join(", ")}.`);
  }

  // 2) Archivos locales enlazados que no están en el proyecto.
  for (const [path, content] of html) {
    for (const m of content.matchAll(LOCAL_REF)) {
      const ref = m[1].trim();
      if (!ref || isRemote(ref)) continue;
      const target = resolve(clean(path), ref);
      if (!paths.has(target)) out.push(`${path} enlaza «${ref}», pero ese archivo no está en el proyecto.`);
    }
  }

  // 3) Código a medias y archivos cortados.
  for (const [path, content] of Object.entries(files)) {
    if (/\.(?:html?|css|m?js|jsx|ts|tsx)$/i.test(path) && PLACEHOLDER.test(content)) out.push(`${path} tiene partes a medias («...», TODO o «resto del código»).`);
    if (/\.html?$/i.test(path) && /<html\b/i.test(content) && !/<\/html>/i.test(content)) out.push(`${path} parece cortado: no termina con </html>.`);
    if (/\.(?:m?js)$/i.test(path) && unbalanced(content)) out.push(`${path} parece cortado o con llaves sin cerrar.`);
  }
  return [...new Set(out)].slice(0, 10);
}

/** ¿Las llaves y paréntesis quedan sin cerrar? (ignora textos y comentarios de forma sencilla) */
function unbalanced(code: string): boolean {
  const s = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").replace(/`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, "\"\"");
  let curly = 0, paren = 0;
  for (const ch of s) {
    if (ch === "{") curly++; else if (ch === "}") curly--;
    else if (ch === "(") paren++; else if (ch === ")") paren--;
  }
  // Umbral 2: una expresión regular con «(» o «{» suelta no debe dar falsa alarma; un archivo cortado deja varias abiertas.
  return curly > 1 || paren > 1;
}

/** Requisitos del plan: la lista de la sección «## Requisitos». Máximo 8. */
export function parseRequirements(text: string): string[] {
  const sec = /##\s*Requisitos[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i.exec(text)?.[1] ?? "";
  return sec.split("\n").map(l => /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/.exec(l)?.[1]?.replace(/\*\*/g, "").trim() ?? "").filter(Boolean).map(r => r.slice(0, 200)).slice(0, 8);
}

/** ¿La revisión dijo que no hacía falta cambiar nada? */
export const reviewClean = (reply: string) => /^\s*\**\s*SIN CAMBIOS\b/im.test(reply);
