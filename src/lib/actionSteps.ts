// Convierte un consejo en pasos que se pueden pasar a tareas de Duet (sin IA extra: lee las listas de la respuesta).
const clean = (s: string) => s
  .replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/[*_`~]+/g, "").replace(/^\s*(paso\s*\d+\s*[:.)-]\s*)/i, "").replace(/\s+/g, " ").trim();

/** Pasos de una respuesta: la sección «Siguiente paso» (si existe) y luego las listas numeradas o con viñetas. Máx. 8. */
export function extractSteps(md: string, max = 8, nextOnly = false): string[] {
  const text = md.replace(/```[\s\S]*?```/g, "");
  const out: string[] = [];
  const push = (s: string) => { const v = clean(s).slice(0, 200); if (v.length >= 6 && !out.some(x => x.toLowerCase() === v.toLowerCase())) out.push(v); };
  // «## Siguiente paso» de /judge u otras respuestas: es el paso más importante.
  const next = /^#{1,4}\s*(siguiente paso|pr[oó]ximo paso|qu[eé] hacer hoy)[^\n]*\n+([\s\S]*?)(?=\n#{1,4}\s|\s*$)/im.exec(text);
  if (next) { const first = next[2].split(/\n\s*\n/)[0]; push(first.replace(/^\s*[-*+]\s+|^\s*\d+[.)]\s+/gm, "")); }
  if (nextOnly) return out.slice(0, 1);
  const numbered = [...text.matchAll(/^\s*\d+[.)]\s+(.+)$/gm)].map(m => m[1]);
  const bullets = [...text.matchAll(/^\s*[-*+]\s+(?!\[)(.+)$/gm)].map(m => m[1]);
  // Las listas numeradas suelen ser los pasos; si no hay, se usan las viñetas.
  (numbered.length >= 2 ? numbered : bullets).forEach(push);
  return out.slice(0, max);
}
