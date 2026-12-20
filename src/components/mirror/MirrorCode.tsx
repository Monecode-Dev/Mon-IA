// Codemon Mirror · Código: espacio de trabajo local para proyectos y archivos largos (sin el límite de ~750 KB de la nube),
// con mapa de secciones, búsqueda y reemplazo en todo el proyecto, y una IA que cambia archivos enormes por partes.
import { useEffect, useMemo, useRef, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { Code2, Download, FilePlus, FolderOpen, ListTree, Loader2, Package, Pencil, Plus, Replace, RotateCcw, Search, Send, Sparkles, Trash2, Upload, X } from "lucide-react";
import { db } from "../../lib/firebase";
import { DEFAULT_PLAN_LIMITS, hasMonCode } from "../../lib/plans";
import { downloadBlob, sizeLabel, zipFiles } from "../../lib/files";
import { createProject, MAX_PROJECT_CHARS, projectChars, STARTER } from "../../lib/codeProjects";
import { bytesToDataUrl, decodeText, isBinaryContent, mimeFor, projectPath } from "../../lib/projectFiles";
import { freshImport } from "../../lib/freshImport";
import { idbAll, idbDel, idbPut } from "../../lib/mirrorStore";
import { MIRROR_CODE_SYSTEM, applyReply, buildPrompt, codeBudget, pickSections, replaceProject, requestedSections, searchProject, sections, type Section } from "../../lib/mirrorCode";
import { uid as newId } from "../../lib/mirrorVideo";
import CodeEditor from "../code/CodeEditor";
import DiffView from "../code/DiffView";
import ErrorCard from "../ErrorCard";
import { askMirror, useMirrorModel } from "./mirrorAi";

export interface MirrorProject { id: string; name: string; files: Record<string, string>; updatedAt: number }
type Pane = "files" | "editor" | "sections" | "ai" | "search";
const LAST_KEY = "mirror-code-last";
const QUICK = [
  { label: "Arregla los errores", text: "Busca y arregla los errores de esta parte del código sin cambiar lo que ya funciona." },
  { label: "Explica esta parte", text: "Explícame en palabras sencillas qué hace esta parte del código. No cambies nada." },
  { label: "Hazlo más rápido", text: "Haz que esta parte sea más rápida y ligera, sin cambiar cómo se comporta." },
  { label: "Comentarios en español", text: "Agrega comentarios cortos en español que expliquen las partes importantes." }
];
const MAX_TEXT = 20_000_000; const MAX_BIN = 25 * 1024 * 1024; const MAX_FILES = 5000;

export default function MirrorCode({ uid, plan, dark, onPlans, onPack, onOpenTab }: { uid: string; plan: string; dark: boolean; onPlans: () => void; onPack: (p: MirrorProject) => void; onOpenTab: (t: string) => void }) {
  const [projects, setProjects] = useState<MirrorProject[]>([]);
  const [proj, setProj] = useState<MirrorProject | null>(null);
  const [active, setActive] = useState(""); const [pane, setPane] = useState<Pane>("editor");
  const [filter, setFilter] = useState(""); const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [note, setNote] = useState("");
  const [jump, setJump] = useState<{ line: number; key: number } | undefined>(undefined);
  const [forced, setForced] = useState<number | null>(null);
  const [ask, setAsk] = useState(""); const [models, model, setModel] = useMirrorModel(plan, "mirror-code-model");
  const [preview, setPreview] = useState<{ path: string; before: string; after: string; note: string; failed: string[] } | null>(null);
  const [showDiff, setShowDiff] = useState(false); const [undo, setUndo] = useState<{ path: string; content: string }[]>([]);
  const [q, setQ] = useState(""); const [rep, setRep] = useState(""); const [regex, setRegex] = useState(false); const [caseS, setCaseS] = useState(false);
  const [monCode, setMonCode] = useState<{ id: string; name: string; files: Record<string, string> }[] | null>(null);
  const filesIn = useRef<HTMLInputElement>(null); const dirIn = useRef<HTMLInputElement>(null); const zipIn = useRef<HTMLInputElement>(null);
  const maxInput = (DEFAULT_PLAN_LIMITS as Record<string, { maxInputChars: number }>)[plan]?.maxInputChars ?? 12000;

  useEffect(() => {
    void idbAll<MirrorProject>("code").then(list => {
      const sorted = list.filter(p => p && p.files).sort((a, b) => b.updatedAt - a.updatedAt); setProjects(sorted);
      const last = sorted.find(p => p.id === localStorage.getItem(LAST_KEY)) ?? sorted[0];
      if (last) { setProj(last); setActive(firstFile(last.files)); }
    }).catch(setError);
  }, []);
  // Guardado automático.
  useEffect(() => {
    if (!proj) return;
    const id = setTimeout(() => {
      void idbPut("code", proj.id, proj).then(() => { localStorage.setItem(LAST_KEY, proj.id); setProjects(l => [proj, ...l.filter(p => p.id !== proj.id)]); }).catch(setError);
    }, 600);
    return () => clearTimeout(id);
  }, [proj]);

  const files = proj?.files ?? {};
  const paths = useMemo(() => Object.keys(files).sort((a, b) => a.localeCompare(b)), [files]);
  const content = active && files[active] != null ? files[active] : "";
  const binary = isBinaryContent(content);
  const secs = useMemo(() => (active && !binary ? sections(active, content) : []), [active, content, binary]);
  const shown = paths.filter(p => p.toLowerCase().includes(filter.trim().toLowerCase()));
  const hits = useMemo(() => (q.length >= 2 ? searchProject(files, q, { regex, caseSensitive: caseS }) : []), [files, q, regex, caseS]);

  const setFiles = (fn: (f: Record<string, string>) => Record<string, string>) => setProj(p => p && ({ ...p, files: fn(p.files), updatedAt: Date.now() }));
  const setFile = (path: string, text: string) => setFiles(f => ({ ...f, [path]: text }));
  const open = (p: MirrorProject) => { setProj(p); setActive(firstFile(p.files)); setPreview(null); setUndo([]); setForced(null); };
  const create = (name: string, f: Record<string, string>) => { const p: MirrorProject = { id: newId("p"), name: name.slice(0, 60) || "Proyecto", files: f, updatedAt: Date.now() }; open(p); setPane("editor"); return p; };

  // ── Importar ──
  const readFiles = async (list: FileList | null, folder: boolean) => {
    if (!list?.length) return; setError(null); setBusy("Leyendo archivos…");
    try {
      const out: Record<string, string> = {}; const skipped: string[] = []; const arr = [...list].slice(0, MAX_FILES);
      const rootName = folder ? (arr[0] as File & { webkitRelativePath?: string }).webkitRelativePath?.split("/")[0] ?? "Carpeta" : "";
      for (const f of arr) {
        const rel = folder ? ((f as File & { webkitRelativePath?: string }).webkitRelativePath ?? f.name).split("/").slice(1).join("/") : f.name;
        if (/(^|\/)(node_modules|\.git|dist|build|\.next)\//.test(rel)) continue;
        const r = await readOne(rel, new Uint8Array(await f.arrayBuffer()));
        if (typeof r === "string") skipped.push(r); else out[r.path] = r.content;
      }
      if (list.length > MAX_FILES) skipped.push(`${list.length - MAX_FILES} archivos (máximo ${MAX_FILES})`);
      if (!Object.keys(out).length) throw new Error("No encontré archivos que se puedan abrir.");
      if (folder || !proj) create(rootName || arr[0].name.replace(/\.[^.]+$/, ""), out);
      else setFiles(f => ({ ...f, ...out }));
      setNote(`Abrí ${Object.keys(out).length} archivos${skipped.length ? `. No abrí: ${skipped.slice(0, 4).join(", ")}${skipped.length > 4 ? "…" : ""}` : ""}.`);
    } catch (e) { setError(e); } finally { setBusy(""); if (filesIn.current) filesIn.current.value = ""; if (dirIn.current) dirIn.current.value = ""; }
  };
  const readZip = async (f: File | undefined) => {
    if (!f) return; setError(null); setBusy("Abriendo el ZIP…");
    try {
      if (f.size > 250 * 1024 * 1024) throw new Error("El ZIP pesa más de 250 MB.");
      const { default: JSZip } = await freshImport(() => import("jszip"));
      const zip = await JSZip.loadAsync(f); const entries = Object.values(zip.files).filter(e => !e.dir && !/(^|\/)(node_modules|\.git|__MACOSX)\//.test(e.name));
      const tops = new Set(entries.map(e => e.name.split("/")[0])); const prefix = tops.size === 1 && entries.every(e => e.name.includes("/")) ? `${[...tops][0]}/` : "";
      const out: Record<string, string> = {}; const skipped: string[] = [];
      for (const e of entries.slice(0, MAX_FILES)) { const r = await readOne(e.name.slice(prefix.length), await e.async("uint8array")); if (typeof r === "string") skipped.push(r); else out[r.path] = r.content; }
      if (!Object.keys(out).length) throw new Error("El ZIP no tiene archivos que se puedan abrir.");
      create(f.name.replace(/\.zip$/i, ""), out);
      setNote(`Abrí ${Object.keys(out).length} archivos del ZIP${skipped.length ? `. No abrí: ${skipped.slice(0, 4).join(", ")}${skipped.length > 4 ? "…" : ""}` : ""}.`);
    } catch (e) { setError(e); } finally { setBusy(""); if (zipIn.current) zipIn.current.value = ""; }
  };
  const loadMonCode = async () => {
    if (!db) return; setBusy("Buscando tus proyectos de Mon Code…"); setError(null);
    try { const snap = await getDocs(collection(db, "users", uid, "codeProjects")); setMonCode(snap.docs.map(d => ({ id: d.id, name: String(d.get("name") ?? "Proyecto"), files: (d.get("files") ?? {}) as Record<string, string> }))); }
    catch (e) { setError(e); } finally { setBusy(""); }
  };
  const sendToMonCode = async () => {
    if (!proj) return;
    if (!hasMonCode(plan)) { setError("El agente completo de Mon Code está en los planes Coding y Max. Aquí puedes seguir editando y usando la IA por secciones."); return; }
    if (projectChars(proj.files) > MAX_PROJECT_CHARS) { setError(`Este proyecto pesa ${sizeLabel(projectChars(proj.files))}: Mon Code guarda en la nube hasta unos 750 KB. Sigue en Codemon Mirror, que no tiene ese límite.`); return; }
    setBusy("Copiando a Mon Code…");
    try { const id = await createProject(uid, proj.name, proj.files); localStorage.setItem("mon-code-current", id); setNote("Copiado a Mon Code. Si ya tenías Mon Code abierto, elige el proyecto en su lista."); onOpenTab("code"); }
    catch (e) { setError(e); } finally { setBusy(""); }
  };

  // ── Archivos ──
  const addFile = () => { const raw = prompt("Nombre del archivo nuevo (puede llevar carpeta, ej.: js/juego.js)"); if (!raw) return; const r = projectPath(raw); if (!r.path) { setError(r.reason ?? "Nombre no válido."); return; } if (files[r.path] != null) { setActive(r.path); return; } setFile(r.path, ""); setActive(r.path); setPane("editor"); };
  const renameFile = (p: string) => { const raw = prompt("Nuevo nombre", p); if (!raw || raw === p) return; const r = projectPath(raw); if (!r.path) { setError(r.reason ?? "Nombre no válido."); return; } setFiles(f => { const n = { ...f }; n[r.path!] = n[p]; delete n[p]; return n; }); if (active === p) setActive(r.path); };
  const deleteFile = (p: string) => { if (!confirm(`¿Borrar «${p}»?`)) return; setFiles(f => { const n = { ...f }; delete n[p]; return n; }); if (active === p) setActive(""); };
  const removeProject = async () => {
    if (!proj || !confirm(`¿Borrar el proyecto «${proj.name}» de este navegador? No se puede deshacer.`)) return;
    await idbDel("code", proj.id).catch(setError); const rest = projects.filter(p => p.id !== proj.id); setProjects(rest);
    if (rest[0]) open(rest[0]); else { setProj(null); setActive(""); }
  };
  const exportZip = async () => { if (!proj) return; setBusy("Preparando el ZIP…"); try { downloadBlob(await zipFiles(Object.entries(proj.files).map(([path, content]) => ({ path, content })), proj.name), `${proj.name || "proyecto"}.zip`); } catch (e) { setError(e); } finally { setBusy(""); } };

  // ── IA por secciones ──
  const runAi = async () => {
    const instruction = ask.trim(); if (!instruction || !active || !model || binary) return;
    setBusy("Mon está leyendo las partes que importan…"); setError(null); setPreview(null);
    try {
      let budget = codeBudget(maxInput); let force = forced != null ? [forced] : [];
      const mapChars = Math.min(6000, Math.floor(maxInput * 0.12));
      let reply = ""; let prompt = "";
      for (let round = 0; round < 3; round++) {
        let picked: Section[] = pickSections(content, secs, instruction, budget, force);
        prompt = buildPrompt(active, content, secs, picked, instruction, mapChars);
        while (prompt.length > maxInput - 200 && budget > 2000) { budget = Math.floor(budget * 0.8); picked = pickSections(content, secs, instruction, budget, force); prompt = buildPrompt(active, content, secs, picked, instruction, mapChars); }
        setBusy(round ? "Mon pidió ver otra parte del archivo…" : `Mon trabaja con ${picked.length} de ${secs.length} secciones…`);
        reply = await askMirror({ model, system: MIRROR_CODE_SYSTEM, messages: [{ role: "user", content: prompt }], maxTokens: 4096 });
        const more = requestedSections(reply, secs).filter(i => !picked.includes(secs[i]));
        if (/```(?:editar|edit|cambiar|parche|patch):/i.test(reply) || !more.length) break;
        force = [...force, ...more];
      }
      const r = applyReply(active, content, reply);
      if (!r.changed) { setNote(r.note || (r.failed.length ? `Mon propuso cambios que no encajan con el archivo (${r.failed.length}). Prueba a elegir la sección en «Secciones» y pedirlo otra vez.` : "Mon no propuso cambios.")); return; }
      setPreview({ path: active, before: content, after: r.content, note: r.note, failed: r.failed });
    } catch (e) { setError(e); } finally { setBusy(""); }
  };
  const applyPreview = () => {
    if (!preview || !proj) return;
    if (files[preview.path] !== preview.before) { setError("El archivo cambió mientras Mon trabajaba. Pídelo otra vez."); setPreview(null); return; }
    setUndo(u => [...u.slice(-19), { path: preview.path, content: preview.before }]); setFile(preview.path, preview.after);
    setNote(`Cambios aplicados en ${preview.path}.${preview.failed.length ? ` ${preview.failed.length} cambios no encajaron y se omitieron.` : ""}`); setPreview(null); setAsk("");
  };
  const undoLast = () => { const last = undo[undo.length - 1]; if (!last) return; setFile(last.path, last.content); setActive(last.path); setUndo(u => u.slice(0, -1)); };

  const goto = (path: string, line: number) => { setActive(path); setJump({ line, key: Date.now() }); setPane("editor"); };
  const replaceAll = () => {
    if (!q || !confirm(`¿Reemplazar todas las coincidencias de «${q}» en el proyecto?`)) return;
    const r = replaceProject(files, q, rep, { regex, caseSensitive: caseS }); setFiles(() => r.files); setNote(`${r.count} reemplazos hechos.`);
  };

  if (!proj) return <div className="mirror-code mirror-start">
    <div className="panel mirror-card">
      <h3><Code2 size={16}/> Abre o crea un proyecto</h3>
      <p className="tiny muted">Se guarda en este navegador, sin el límite de tamaño de la nube: archivos de miles de líneas y proyectos de muchos megas.</p>
      <div className="row wrap">
        <button className="primary" onClick={() => create("Mi proyecto", { ...STARTER })}><Plus size={14}/> Proyecto nuevo</button>
        <button className="secondary" onClick={() => dirIn.current?.click()}><FolderOpen size={14}/> Abrir carpeta</button>
        <button className="secondary" onClick={() => zipIn.current?.click()}><Upload size={14}/> Abrir ZIP</button>
        <button className="secondary" onClick={() => filesIn.current?.click()}><FilePlus size={14}/> Abrir archivos</button>
        <button className="secondary" onClick={() => void loadMonCode()}><Code2 size={14}/> Traer de Mon Code</button>
      </div>
      {monCode && <MonCodeList list={monCode} onPick={p => { create(p.name, p.files); setMonCode(null); }} onClose={() => setMonCode(null)}/>}
    </div>
    {busy && <p className="tiny muted"><Loader2 size={12} className="spin"/> {busy}</p>}
    <Inputs filesIn={filesIn} dirIn={dirIn} zipIn={zipIn} onFiles={readFiles} onZip={readZip}/>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
  </div>;

  const total = projectChars(files);
  return <div className="mirror-code">
    <div className="mirror-bar">
      <select value={proj.id} onChange={e => { const p = projects.find(x => x.id === e.target.value); if (p) open(p); }} aria-label="Elegir proyecto">
        {!projects.some(p => p.id === proj.id) && <option value={proj.id}>{proj.name}</option>}
        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <input className="mirror-name" value={proj.name} maxLength={60} onChange={e => setProj({ ...proj, name: e.target.value, updatedAt: Date.now() })} aria-label="Nombre del proyecto"/>
      <button className="secondary" onClick={() => create(`Proyecto ${projects.length + 1}`, { ...STARTER })}><Plus size={14}/> Nuevo</button>
      <button className="secondary" onClick={() => dirIn.current?.click()}><FolderOpen size={14}/> Carpeta</button>
      <button className="secondary" onClick={() => zipIn.current?.click()}><Upload size={14}/> ZIP</button>
      <button className="secondary" onClick={() => void exportZip()}><Download size={14}/> Descargar</button>
      <button className="secondary" onClick={() => onPack(proj)}><Package size={14}/> Empacar</button>
      <button className="ghost small" onClick={() => void sendToMonCode()}><Send size={13}/> A Mon Code</button>
      <button className="ghost small" onClick={() => void removeProject()}><Trash2 size={13}/> Borrar</button>
    </div>
    <div className="mirror-panes" role="tablist" aria-label="Partes del espacio de código">
      {(["files", "editor", "sections", "ai", "search"] as Pane[]).map(p => <button key={p} role="tab" aria-selected={pane === p} className={pane === p ? "on" : ""} onClick={() => setPane(p)}>
        {p === "files" ? "Archivos" : p === "editor" ? "Editor" : p === "sections" ? "Secciones" : p === "ai" ? "IA" : "Buscar"}</button>)}
    </div>
    {busy && <p className="tiny muted"><Loader2 size={12} className="spin"/> {busy}</p>}
    {note && <p className="tiny mirror-note">{note} <button className="ghost small" onClick={() => setNote("")} aria-label="Cerrar aviso"><X size={12}/></button></p>}

    <div className={`mirror-code-grid pane-${pane}`}>
      <div className="panel mirror-files">
        <div className="row between"><b className="tiny">{paths.length} archivos · {sizeLabel(total)}</b><button className="ghost small" onClick={addFile} aria-label="Archivo nuevo"><FilePlus size={14}/></button></div>
        <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar archivos" aria-label="Filtrar archivos"/>
        <ul>{shown.slice(0, 800).map(p => <li key={p} className={p === active ? "on" : ""}>
          <button className="mirror-file" onClick={() => { setActive(p); setPane("editor"); setForced(null); }} title={p}>{p}<small>{isBinaryContent(files[p]) ? "binario" : `${files[p].split("\n").length} lín.`}</small></button>
          <button className="ghost small" onClick={() => renameFile(p)} aria-label={`Renombrar ${p}`}><Pencil size={12}/></button>
          <button className="ghost small" onClick={() => deleteFile(p)} aria-label={`Borrar ${p}`}><Trash2 size={12}/></button>
        </li>)}</ul>
        {shown.length > 800 && <p className="tiny muted">Hay {shown.length - 800} más: usa el filtro.</p>}
        <button className="ghost small" onClick={() => filesIn.current?.click()}><Upload size={13}/> Agregar archivos</button>
      </div>

      <div className="mirror-editor">
        <div className="mirror-editor-head"><code className="mirror-ellipsis">{active || "Elige un archivo"}</code>{active && !binary && <small className="muted">{content.split("\n").length} líneas · {secs.length} secciones</small>}
          {undo.length > 0 && <button className="ghost small" onClick={undoLast}><RotateCcw size={12}/> Deshacer IA</button>}</div>
        {active && !binary ? <CodeEditor key={`${proj.id}:${active}`} path={active} value={content} onChange={v => setFile(active, v)} dark={dark} jump={jump}/>
          : active ? <p className="tiny muted mirror-pad">Es un archivo binario ({mimeFor(active)}). Se incluye tal cual al empacar.</p> : <p className="tiny muted mirror-pad">Elige un archivo en «Archivos».</p>}
      </div>

      <div className="panel mirror-sections">
        <h3><ListTree size={15}/> Secciones de {active ? active.split("/").pop() : "…"}</h3>
        <p className="tiny muted">Toca una para ir a ella. Con «Para la IA» Mon la leerá seguro en tu próximo pedido.</p>
        <ul>{secs.map((s, i) => <li key={`${s.start}-${s.name}`} className={forced === i ? "on" : ""}>
          <button className="mirror-file" onClick={() => setJump({ line: s.start, key: Date.now() })}>{s.name}<small>{s.start}–{s.end}</small></button>
          <button className="ghost small" onClick={() => { setForced(forced === i ? null : i); }} aria-pressed={forced === i}>{forced === i ? "Elegida" : "Para la IA"}</button>
        </li>)}</ul>
      </div>

      <div className="panel mirror-ai">
        <h3><Sparkles size={15}/> IA para archivos largos</h3>
        <p className="tiny muted">Mon lee el mapa de <b>{active || "tu archivo"}</b> y solo las partes que tienen que ver con tu pedido, y cambia únicamente esas líneas. Gasta 1 mensaje por vuelta (máximo 3 si pide ver más).</p>
        {forced != null && secs[forced] && <p className="tiny">Sección elegida: <b>{secs[forced].name}</b> <button className="ghost small" onClick={() => setForced(null)} aria-label="Quitar sección elegida"><X size={12}/></button></p>}
        <div className="mirror-quick">{QUICK.map(x => <button key={x.label} className="chip" onClick={() => setAsk(x.text)}>{x.label}</button>)}</div>
        <textarea rows={4} maxLength={2000} value={ask} onChange={e => setAsk(e.target.value)} placeholder="Ej.: cuando el jugador pierda, guarda la puntuación más alta y muéstrala en el menú" onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void runAi(); }}/>
        <div className="row between wrap">
          {models.length > 1 && <select value={model} onChange={e => setModel(e.target.value)} aria-label="Modelo">{models.map(m => <option key={m}>{m}</option>)}</select>}
          <button className="primary" disabled={!ask.trim() || !active || binary || !!busy || !model} onClick={() => void runAi()}><Sparkles size={14}/> Pedir cambio</button>
        </div>
        {preview && <div className="mirror-preview">
          <p className="tiny"><b>Cambios listos en {preview.path}</b>{preview.note ? `: ${preview.note}` : ""}</p>
          {preview.failed.length > 0 && <p className="tiny muted">{preview.failed.length} cambios no encajaron y se omitirán.</p>}
          <div className="row wrap"><button className="secondary" onClick={() => setShowDiff(true)}>Ver cambios</button><button className="primary" onClick={applyPreview}>Aplicar</button><button className="ghost small" onClick={() => setPreview(null)}>Descartar</button></div>
        </div>}
      </div>

      <div className="panel mirror-search">
        <h3><Search size={15}/> Buscar en todo el proyecto</h3>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Texto a buscar" aria-label="Texto a buscar"/>
        <div className="row wrap"><label className="mirror-check"><input type="checkbox" checked={regex} onChange={e => setRegex(e.target.checked)}/> Expresión regular</label><label className="mirror-check"><input type="checkbox" checked={caseS} onChange={e => setCaseS(e.target.checked)}/> Mayúsculas exactas</label></div>
        <div className="row"><input value={rep} onChange={e => setRep(e.target.value)} placeholder="Reemplazar por" aria-label="Reemplazar por"/><button className="secondary" disabled={!q || !hits.length} onClick={replaceAll}><Replace size={13}/> Todo</button></div>
        <p className="tiny muted">{q.length < 2 ? "Escribe al menos 2 letras." : `${hits.length}${hits.length >= 300 ? "+" : ""} resultados`}</p>
        <ul>{hits.map((h, i) => <li key={i}><button className="mirror-file" onClick={() => goto(h.path, h.line)}><span className="mirror-ellipsis">{h.text}</span><small>{h.path}:{h.line}</small></button></li>)}</ul>
      </div>
    </div>
    {showDiff && preview && <DiffView path={preview.path} before={preview.before} after={preview.after} onClose={() => setShowDiff(false)}/>}
    {monCode && <div className="panel mirror-card"><MonCodeList list={monCode} onPick={p => { create(p.name, p.files); setMonCode(null); }} onClose={() => setMonCode(null)}/></div>}
    <p className="tiny muted">¿Quieres el agente completo que crea y prueba proyectos solo? Está en <button className="link" onClick={() => onOpenTab("code")}>Mon Code</button>. <button className="link" onClick={() => void loadMonCode()}>Traer un proyecto de Mon Code</button></p>
    <Inputs filesIn={filesIn} dirIn={dirIn} zipIn={zipIn} onFiles={readFiles} onZip={readZip}/>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
  </div>;
}

function Inputs({ filesIn, dirIn, zipIn, onFiles, onZip }: { filesIn: React.RefObject<HTMLInputElement>; dirIn: React.RefObject<HTMLInputElement>; zipIn: React.RefObject<HTMLInputElement>; onFiles: (l: FileList | null, folder: boolean) => void; onZip: (f: File | undefined) => void }) {
  const dirProps = { webkitdirectory: "", directory: "" } as Record<string, string>;
  return <>
    <input ref={filesIn} type="file" multiple hidden onChange={e => onFiles(e.target.files, false)}/>
    <input ref={dirIn} type="file" multiple hidden {...dirProps} onChange={e => onFiles(e.target.files, true)}/>
    <input ref={zipIn} type="file" accept=".zip,application/zip" hidden onChange={e => onZip(e.target.files?.[0])}/>
  </>;
}

function MonCodeList({ list, onPick, onClose }: { list: { id: string; name: string; files: Record<string, string> }[]; onPick: (p: { name: string; files: Record<string, string> }) => void; onClose: () => void }) {
  return <div className="mirror-moncode">
    <div className="row between"><b className="tiny">Tus proyectos de Mon Code</b><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={13}/></button></div>
    {!list.length ? <p className="tiny muted">No tienes proyectos en Mon Code todavía.</p>
      : list.map(p => <button key={p.id} className="mirror-file" onClick={() => onPick(p)}>{p.name}<small>{Object.keys(p.files).length} archivos</small></button>)}
  </div>;
}

/** Lee un archivo: texto (hasta 20 millones de caracteres) o binario como data URL (hasta 25 MB). Devuelve el motivo si no se puede. */
async function readOne(raw: string, bytes: Uint8Array): Promise<{ path: string; content: string } | string> {
  const r = projectPath(raw); if (!r.path) return raw;
  const text = /\.(png|jpe?g|gif|webp|avif|ico|bmp|mp3|wav|ogg|m4a|mp4|webm|woff2?|ttf|otf|pdf|zip|glb|gltf|bin|wasm)$/i.test(r.path) ? null : decodeText(bytes);
  if (text) { if (text.text.length > MAX_TEXT) return `${r.path} (texto de más de 20 millones de caracteres)`; return { path: r.path, content: text.text }; }
  if (bytes.length > MAX_BIN) return `${r.path} (más de 25 MB)`;
  return { path: r.path, content: bytesToDataUrl(bytes, mimeFor(r.path)) };
}
const firstFile = (f: Record<string, string>) => (f["index.html"] != null ? "index.html" : Object.keys(f).sort()[0] ?? "");
