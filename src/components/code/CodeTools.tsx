// Mon Code Evolution: buscar y reemplazar en todo el proyecto, problemas antes de ejecutar, pendientes y cambios sin guardar.
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, GitCompare, ListTodo, Replace, Search } from "lucide-react";
import { lintProject } from "../../lib/codeLint";
import { changedFiles, findTodos, fuzzyFiles, replaceProject, searchProject, searchRegex } from "../../lib/codeTools";

type Tool = "buscar" | "problemas" | "pendientes" | "cambios";

export default function CodeTools({ files, saved, onOpen, onReplace }: {
  files: Record<string, string>; saved: Record<string, string>;
  onOpen: (path: string, line?: number) => void;
  onReplace: (next: Record<string, string>, note: string) => void;
}) {
  const [tool, setTool] = useState<Tool>("buscar");
  const [q, setQ] = useState(""); const [rep, setRep] = useState(""); const [showRep, setShowRep] = useState(false);
  const [opts, setOpts] = useState({ regex: false, caseSensitive: false, word: false });
  const re = useMemo(() => searchRegex(q, opts), [q, opts]);
  const hits = useMemo(() => (q ? searchProject(files, re) : []), [files, re, q]);
  const problems = useMemo(() => (tool === "problemas" ? lintProject(files) : []), [files, tool]);
  const todos = useMemo(() => (tool === "pendientes" ? findTodos(files) : []), [files, tool]);
  const changes = useMemo(() => (tool === "cambios" ? changedFiles(saved, files) : []), [saved, files, tool]);
  const badRegex = !!q && opts.regex && !re;

  function replaceAll() {
    const r = replaceProject(files, re, rep);
    if (!r.count) return;
    if (!confirm(`¿Reemplazar ${r.count} coincidencia${r.count > 1 ? "s" : ""} en ${r.changed.length} archivo${r.changed.length > 1 ? "s" : ""}? Se guarda una copia en el historial.`)) return;
    onReplace(r.files, `Antes de reemplazar «${q.slice(0, 40)}»`);
  }

  return <div className="code-tools">
    <div className="seg ct-tabs" role="tablist">
      <button role="tab" aria-selected={tool === "buscar"} className={tool === "buscar" ? "on" : ""} onClick={() => setTool("buscar")}><Search size={13}/> Buscar</button>
      <button role="tab" aria-selected={tool === "problemas"} className={tool === "problemas" ? "on" : ""} onClick={() => setTool("problemas")}><AlertTriangle size={13}/> Problemas</button>
      <button role="tab" aria-selected={tool === "pendientes"} className={tool === "pendientes" ? "on" : ""} onClick={() => setTool("pendientes")}><ListTodo size={13}/> Pendientes</button>
      <button role="tab" aria-selected={tool === "cambios"} className={tool === "cambios" ? "on" : ""} onClick={() => setTool("cambios")}><GitCompare size={13}/> Cambios</button>
    </div>
    {tool === "buscar" && <div className="ct-body">
      <div className="ct-search">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar en todo el proyecto" aria-label="Buscar en todo el proyecto" autoFocus/>
        <button className={`ghost small${showRep ? " on" : ""}`} title="Reemplazar" aria-label="Mostrar reemplazar" onClick={() => setShowRep(s => !s)}><Replace size={14}/></button>
      </div>
      {showRep && <div className="ct-search"><input value={rep} onChange={e => setRep(e.target.value)} placeholder="Reemplazar por" aria-label="Reemplazar por"/>
        <button className="secondary small" disabled={!hits.length} onClick={replaceAll}>Reemplazar todo</button></div>}
      <div className="ct-opts tiny">
        <label className="check"><input type="checkbox" checked={opts.caseSensitive} onChange={e => setOpts(o => ({ ...o, caseSensitive: e.target.checked }))}/> Mayúsculas</label>
        <label className="check"><input type="checkbox" checked={opts.word} onChange={e => setOpts(o => ({ ...o, word: e.target.checked }))}/> Palabra entera</label>
        <label className="check"><input type="checkbox" checked={opts.regex} onChange={e => setOpts(o => ({ ...o, regex: e.target.checked }))}/> Expresión regular</label>
      </div>
      {badRegex && <p className="tiny bad">La expresión regular no es válida.</p>}
      {q && !badRegex && <p className="tiny muted">{hits.length >= 300 ? "Más de 300 resultados" : `${hits.length} resultado${hits.length === 1 ? "" : "s"}`}</p>}
      <HitList hits={hits} onOpen={onOpen}/>
    </div>}
    {tool === "problemas" && <div className="ct-body">
      {problems.length ? <ul className="ct-list">{problems.map((p, i) => <li key={i} className="bad"><AlertTriangle size={13}/> <span>{p}</span></li>)}</ul>
        : <p className="tiny ok"><CheckCircle2 size={13}/> No encontré problemas antes de ejecutar.</p>}
      <p className="tiny muted">Revisa archivos que faltan, ids que no existen, errores de sintaxis y código a medias, sin ejecutar nada.</p>
    </div>}
    {tool === "pendientes" && <div className="ct-body">
      {todos.length ? <HitList hits={todos} onOpen={onOpen}/> : <p className="tiny muted">No hay comentarios TODO, FIXME ni PENDIENTE.</p>}
    </div>}
    {tool === "cambios" && <div className="ct-body">
      {changes.length ? <ul className="ct-list">{changes.map(c => <li key={c.path}><button className="ct-hit" onClick={() => c.kind !== "eliminado" && onOpen(c.path)}>
        <b>{c.path}</b> <span className="tiny muted">{c.kind}</span> <span className="tiny ok">+{c.added}</span> <span className="tiny bad">-{c.removed}</span></button></li>)}</ul>
        : <p className="tiny muted">Todo está guardado. No hay cambios desde la última vez.</p>}
    </div>}
  </div>;
}

function HitList({ hits, onOpen }: { hits: { path: string; line: number; text: string }[]; onOpen: (p: string, line?: number) => void }) {
  return <ul className="ct-list">{hits.map((h, i) => <li key={`${h.path}:${h.line}:${i}`}>
    <button className="ct-hit" onClick={() => onOpen(h.path, h.line)}><span className="tiny muted">{h.path}:{h.line}</span><code>{h.text}</code></button></li>)}</ul>;
}

/** Abrir rápido (Ctrl+P): escribe parte del nombre y pulsa Enter. */
export function QuickOpen({ paths, onOpen, onClose }: { paths: string[]; onOpen: (p: string) => void; onClose: () => void }) {
  const [q, setQ] = useState(""); const [sel, setSel] = useState(0);
  const list = useMemo(() => fuzzyFiles(paths, q), [paths, q]);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => { setSel(0); }, [q]);
  return <div className="modal-wrap palette-wrap" onClick={onClose}>
    <div className="palette" role="dialog" aria-label="Abrir archivo" onClick={e => e.stopPropagation()}>
      <div className="palette-search"><Search size={16}/><input ref={box} value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre del archivo" aria-label="Nombre del archivo"
        onKeyDown={e => {
          if (e.key === "Escape") onClose();
          else if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(s + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
          else if (e.key === "Enter" && list[sel]) { onOpen(list[sel]); onClose(); }
        }}/><kbd>Esc</kbd></div>
      <div className="palette-list" role="listbox">{list.length ? list.map((p, i) =>
        <button key={p} role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseEnter={() => setSel(i)} onClick={() => { onOpen(p); onClose(); }}><span>{p}</span></button>)
        : <p className="muted tiny" style={{ padding: 12 }}>Ningún archivo coincide.</p>}</div>
      <small className="palette-foot muted">Abre archivos rápido con Ctrl+P (o ⌘P en Mac).</small>
    </div></div>;
}
