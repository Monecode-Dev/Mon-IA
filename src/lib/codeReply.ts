// Lee la respuesta del agente de Mon Code y la convierte en cambios de archivos (pieza pura, sin Firebase).
import { extractFiles, safePath } from "./files";
import { isBinaryContent, keepShape, toLF } from "./projectFiles";
import { applyEdits, extractEdits } from "./codeEdits";

export interface AgentChange { path: string; kind: "nuevo" | "modificado" | "eliminado"; content: string; added: number; removed: number; via?: "edit" | "whole" | "delete" }
/** Lee la respuesta del agente: plan, archivos completos, ediciones parciales (BUSCAR/REEMPLAZAR) y archivos a borrar. */
export function parseAgentReply(full: string, current: Record<string, string>): { notes: string; changes: AgentChange[]; failed: string[] } {
  const changes: AgentChange[] = []; const failed: string[] = [];
  // Nombres que propone la IA: los seguros de siempre o cualquier archivo que YA esté en el proyecto (aunque tenga una extensión rara).
  const clean = (p: string) => { const s = safePath(p); if (s) return s; const q = p.trim().replace(/\\/g, "/").replace(/^\.?\/+/, ""); return q in current ? q : null; };
  const { edits, rest: text } = extractEdits(full, clean);
  const whole = extractFiles(text, clean);
  for (const e of edits) {
    if (whole.some(f => f.path === e.path)) continue; // si también mandó el archivo completo, manda el completo
    if (!(e.path in current)) { failed.push(`${e.path}: el archivo no existe (hay que crearlo completo)`); continue; }
    if (isBinaryContent(current[e.path])) { failed.push(`${e.path}: es un archivo binario (imagen, sonido…) y no se edita como texto`); continue; }
    // Se busca sobre el texto con saltos LF (la IA escribe así) y luego se devuelve con la forma original (CRLF, BOM…).
    const r = applyEdits(toLF(current[e.path]), e.pairs.map(p => ({ find: toLF(p.find), replace: toLF(p.replace) })));
    r.failed.forEach(f => failed.push(`${e.path}: no encontré «${f}»`));
    const next = keepShape(current[e.path], r.content);
    if (next === current[e.path]) continue;
    changes.push({ path: e.path, kind: "modificado", content: next, via: "edit", ...lineDiff(toLF(current[e.path]), r.content) });
  }
  for (const f of whole) {
    if (f.path in current && isBinaryContent(current[f.path])) { failed.push(`${f.path}: es un archivo binario (imagen, sonido…); no se reemplaza por texto`); continue; }
    const content = keepShape(current[f.path], f.content);
    if (current[f.path] === content) continue;
    const d = lineDiff(toLF(current[f.path] ?? ""), toLF(content));
    changes.push({ path: f.path, kind: f.path in current ? "modificado" : "nuevo", content, via: "whole", ...d });
  }
  for (const m of text.matchAll(/^\s*ELIMINAR:\s*(\S+)\s*$/gim)) {
    const p = safePath(m[1]);
    if (p && p in current && !changes.some(c => c.path === p)) changes.push({ path: p, kind: "eliminado", content: "", added: 0, removed: current[p].split("\n").length, via: "delete" });
  }
  const notes = text.replace(/```[\s\S]*?(```|$)/g, "").replace(/^\s*ELIMINAR:.*$/gim, "").replace(/\n{3,}/g, "\n\n").trim();
  return { notes, changes, failed };
}
/** Líneas añadidas y quitadas (comparación por líneas, suficiente para revisar cambios). */
export function lineDiff(a: string, b: string): { added: number; removed: number } {
  const A = a ? a.split("\n") : [], B = b ? b.split("\n") : [];
  if (A.length * B.length > 4_000_000) { const sa = new Set(A), sb = new Set(B); return { added: B.filter(l => !sa.has(l)).length, removed: A.filter(l => !sb.has(l)).length }; }
  const prev = new Uint32Array(B.length + 1); const cur = new Uint32Array(B.length + 1);
  for (let i = 1; i <= A.length; i++) { for (let j = 1; j <= B.length; j++) cur[j] = A[i - 1] === B[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]); prev.set(cur); }
  const lcs = prev[B.length];
  return { added: B.length - lcs, removed: A.length - lcs };
}
