import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { ArrowLeftRight, ArrowUp, Bot, Check, ChevronDown, ChevronRight, Copy, Download, ExternalLink, Eye, EyeOff, File, FilePlus, Files, Folder, FolderPlus, History, LogIn,
  Maximize2, Minimize2, Monitor, Rocket, PanelBottom, PanelLeft, PanelRight, Pencil, Play, Plus, RefreshCw, Search, Smartphone, Sparkles, Square, Trash2, Upload, X } from "lucide-react";
import { db } from "../lib/firebase";
import { call, streamCall } from "../lib/api";
import { MONIA_BRIDGE, appAiModels, usesMonIA, wantsAppAi } from "../lib/appAi";
import { attachMonIA } from "../lib/appBridge";
import { EFFORTS, effortsForPlan, hasMonCode, modelsForPlan, type EffortId } from "../lib/plans";
import { downloadBlob, safePath, sizeLabel, unzipFiles, zipFiles } from "../lib/files";
import { CONSOLE_BRIDGE, MAX_PROJECT_CHARS, createProject, deleteProject, listHistory, parseAgentReply, projectChars, saveProject, snapshot, type AgentChange, type CodeProject } from "../lib/codeProjects";
import { FileCards, bundleHtml } from "./FileCards";
import type { ProjectFile } from "../lib/files";
import CodeEditor from "./code/CodeEditor";
import Markdown from "./Markdown";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import PublishDialog from "./PublishDialog";
import VoiceButton from "./VoiceButton";

type Pos = "right" | "left" | "bottom" | "hidden";
interface Layout { pos: Pos; size: number; max: boolean; device: "desktop" | "mobile"; side: boolean; /** ancho del panel de archivos/agente (px) */ sideW: number; /** panel a la derecha */ sideRight: boolean }
const LAYOUT_KEY = "mon-code-layout";
const LAYOUT_DEFAULT: Layout = { pos: "right", size: 46, max: false, device: "desktop", side: true, sideW: 380, sideRight: false };
const loadLayout = (): Layout => { try { return { ...LAYOUT_DEFAULT, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") }; } catch { return LAYOUT_DEFAULT; } };
export const SIDE_MIN = 260;
/** Ancho del panel lateral: entre 260 px y el 75 % de Mon Code (deja sitio al editor). */
export const clampSide = (w: number, total: number) => Math.round(Math.max(SIDE_MIN, Math.min(w, Math.max(SIDE_MIN, total * 0.75))));
interface Log { type: "error" | "warn" | "log"; msg: string; at: number }
interface Turn { role: "user" | "assistant"; text: string; /** archivos que propuso la IA (se muestran como artefactos) */ files?: ProjectFile[]; project?: ProjectFile[] }

export default function MonCode({ uid, plan, dark, onLogin, onPlans }: { uid: string | null; plan: string; dark: boolean; onLogin: () => void; onPlans: () => void }) {
  if (!uid) return <section className="content-view feature-locked"><Mascot kind="code" size={120} title="Conejito de Mon Code"/><h1>Mon Code</h1>
    <p>Un editor de proyectos completo con vista previa al instante y un agente de IA que programa contigo. Inicia sesión para guardar tus proyectos.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Workspace uid={uid} plan={plan} dark={dark} onPlans={onPlans}/>;
}

function Workspace({ uid, plan, dark, onPlans }: { uid: string; plan: string; dark: boolean; onPlans: () => void }) {
  const [projects, setProjects] = useState<CodeProject[] | null>(null);
  const [currentId, setCurrentId] = useState(() => localStorage.getItem("mon-code-current") || "");
  const [name, setName] = useState(""); const [files, setFiles] = useState<Record<string, string>>({}); const [folders, setFolders] = useState<string[]>([]);
  const [saved, setSaved] = useState<Record<string, string>>({}); const [saveState, setSaveState] = useState<"ok" | "saving" | "error">("ok");
  const [tabs, setTabs] = useState<string[]>([]); const [active, setActive] = useState("");
  const [layout, setLayoutState] = useState<Layout>(loadLayout);
  const setLayout = (p: Partial<Layout>) => setLayoutState(o => { const n = { ...o, ...p }; localStorage.setItem(LAYOUT_KEY, JSON.stringify(n)); return n; });
  const [side, setSide] = useState<"files" | "ai">("files"); const [error, setError] = useState<unknown>(null); const [problems, setProblems] = useState(0);
  const [runKey, setRunKey] = useState(0); const [logs, setLogs] = useState<Log[]>([]); const [showConsole, setShowConsole] = useState(false);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listHistory>> | null>(null); const [publishing, setPublishing] = useState(false);
  // Modelo de la IA del proyecto (window.MonIA): solo modelos del plan; cada respuesta gasta 1 mensaje del plan.
  const [aiModel, setAiModelState] = useState(""); const aiRef = useRef(""); aiRef.current = aiModel;
  const nameRef = useRef(""); nameRef.current = name;
  const aiChoices = useMemo(() => appAiModels(modelsForPlan(plan)), [plan]);
  const frame = useRef<HTMLIFrameElement>(null); const zipIn = useRef<HTMLInputElement>(null); const mainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "users", uid, "codeProjects"), orderBy("updatedAt", "desc")), s => setProjects(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<CodeProject, "id">) }))), e => setError(e));
  }, [uid]);
  // Primer uso: se crea un proyecto (y se trae el de la versión anterior de Mon Code si existía).
  useEffect(() => {
    if (!projects || projects.length) return;
    let old = ""; try { old = JSON.parse(localStorage.getItem("mon-code-project") || "{}").code ?? ""; } catch { /* nada */ }
    void createProject(uid, old ? "Proyecto anterior" : "Mi primer proyecto", old ? { "index.html": old } : undefined).then(id => { setCurrentId(id); localStorage.removeItem("mon-code-project"); }).catch(setError);
  }, [projects, uid]);
  const current = projects?.find(p => p.id === currentId) ?? projects?.[0];
  const loadedId = useRef("");
  useEffect(() => {
    if (!current || loadedId.current === current.id) return;
    loadedId.current = current.id; localStorage.setItem("mon-code-current", current.id); setCurrentId(current.id);
    setName(current.name); setFiles(current.files ?? {}); setSaved(current.files ?? {}); setFolders(current.folders ?? []);
    const first = "index.html" in (current.files ?? {}) ? "index.html" : Object.keys(current.files ?? {})[0] ?? "";
    setTabs(first ? [first] : []); setActive(first); setLogs([]); setRunKey(k => k + 1);
    setAiModelState(""); const pid = current.id;
    void call.codeAiModel(pid).then(r => { if (loadedId.current === pid) setAiModelState(r.model); }).catch(() => undefined);
  }, [current]);
  const currentId2 = current?.id;
  const setAiModel = useCallback((m: string) => {
    if (!currentId2) return; setAiModelState(m);
    void call.codeAiModel(currentId2, m).catch(e => setError(e));
  }, [currentId2]);
  // Guardado automático (1,2 s después del último cambio).
  const dirty = useMemo(() => Object.keys(files).filter(p => files[p] !== saved[p]).concat(Object.keys(saved).filter(p => !(p in files))), [files, saved]);
  useEffect(() => {
    if (!current || (!dirty.length && name === current.name && JSON.stringify(folders) === JSON.stringify(current.folders ?? []))) return;
    const t = setTimeout(() => {
      setSaveState("saving");
      saveProject(uid, { id: current.id, name, files, folders, kind: "web" }).then(() => { setSaved(files); setSaveState("ok"); }).catch(e => { setSaveState("error"); setError(e); });
    }, 1200);
    return () => clearTimeout(t);
  }, [files, folders, name, dirty.length, current, uid]);

  // Vista previa aislada + errores de la consola.
  const entry = "index.html" in files ? "index.html" : Object.keys(files).find(p => /\.html?$/.test(p));
  const html = useMemo(() => {
    if (!entry) return "";
    const list = Object.entries(files).map(([path, content]) => ({ path, content }));
    const b = bundleHtml({ path: entry, content: files[entry] }, list);
    const bridges = CONSOLE_BRIDGE + MONIA_BRIDGE;
    return /<head[^>]*>/i.test(b) ? b.replace(/<head[^>]*>/i, m => m + bridges) : bridges + b;
  }, [runKey, entry]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data as { __monCode?: number; type?: Log["type"]; msg?: string };
      if (!d?.__monCode || e.source !== frame.current?.contentWindow) return;
      setLogs(l => [...l.slice(-199), { type: d.type ?? "log", msg: String(d.msg ?? ""), at: Date.now() }]);
      if (d.type === "error") setShowConsole(true);
    };
    window.addEventListener("message", on); return () => window.removeEventListener("message", on);
  }, []);
  // window.MonIA de la vista previa: la página reenvía las preguntas a Mon IA y paga quien usa la vista previa.
  const bridgeOpts = useMemo(() => ({ model: () => aiRef.current || undefined, appName: () => nameRef.current,
    onEvent: (ev: { kind: string; message?: string }) => { if (ev.kind === "error" && ev.message) setLogs(l => [...l.slice(-199), { type: "warn", msg: `IA: ${ev.message}`, at: Date.now() }]); } }), []);
  useEffect(() => attachMonIA(window, () => frame.current?.contentWindow, bridgeOpts), [bridgeOpts]);
  const projectUsesAi = useMemo(() => Object.values(files).some(usesMonIA), [files]);
  const run = useCallback(() => { setLogs([]); setRunKey(k => k + 1); }, []);
  function openTab() {
    const w = window.open("", "_blank"); if (!w) { setError("Tu navegador bloqueó la pestaña nueva. Permite ventanas emergentes."); return; }
    w.opener = null;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${(name || "Vista previa").replace(/</g, "")} · Mon Code</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}</style><iframe sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock"></iframe>`);
    w.document.close(); const f = w.document.querySelector("iframe") as HTMLIFrameElement; f.srcdoc = html;
    const detach = attachMonIA(w, () => f.contentWindow, bridgeOpts); w.addEventListener("pagehide", detach);
  }

  // Archivos y carpetas
  const openFile = (p: string) => { setTabs(t => (t.includes(p) ? t : [...t, p])); setActive(p); };
  const closeTab = (p: string) => { setTabs(t => { const n = t.filter(x => x !== p); if (active === p) setActive(n[n.length - 1] ?? ""); return n; }); };
  function setFile(p: string, c: string) {
    setFiles(f => { const n = { ...f, [p]: c }; if (projectChars(n) > MAX_PROJECT_CHARS) { setError("El proyecto llegó al máximo que se puede guardar (~750 KB)."); return f; } return n; });
  }
  function ask(label: string, def = ""): string | null {
    const v = prompt(label, def); if (v === null) return null;
    const p = safePath(v); if (!p) { setError(`«${v}» no es una ruta válida. Usa letras, números, guiones y una extensión conocida (por ejemplo juego/nivel1.js).`); return null; }
    return p;
  }
  function newFile(dir = "") { const p = ask("Nombre del archivo nuevo (puedes usar carpetas: juego/nivel1.js)", dir ? `${dir}/` : ""); if (!p) return; if (p in files) { setError("Ya existe un archivo con ese nombre."); return; } setFile(p, ""); openFile(p); }
  function newFolder(dir = "") {
    const v = prompt("Nombre de la carpeta", dir ? `${dir}/` : ""); if (!v) return;
    const f = v.trim().replace(/^\/+|\/+$/g, ""); if (!f || f.split("/").some(s => !/^[\w-]+$/.test(s))) { setError("Nombre de carpeta no válido (solo letras, números, - y _)."); return; }
    setFolders(x => [...new Set([...x, f])]);
  }
  function rename(p: string) {
    const n = ask("Nuevo nombre o ruta (para mover el archivo)", p); if (!n || n === p) return;
    if (n in files) { setError("Ya existe un archivo con ese nombre."); return; }
    setFiles(f => { const { [p]: c, ...rest } = f; return { ...rest, [n]: c }; });
    setTabs(t => t.map(x => (x === p ? n : x))); if (active === p) setActive(n);
  }
  function duplicate(p: string) { const dot = p.lastIndexOf("."); let n = `${p.slice(0, dot)}-copia${p.slice(dot)}`; let i = 2; while (n in files) n = `${p.slice(0, dot)}-copia${i++}${p.slice(dot)}`; setFile(n, files[p]); openFile(n); }
  function remove(p: string) { if (!confirm(`¿Eliminar ${p}?`)) return; setFiles(f => { const { [p]: _x, ...r } = f; return r; }); closeTab(p); }
  const [clip, setClip] = useState("");
  function paste(dir: string) { if (!clip || !(clip in files)) return; const base = clip.split("/").pop()!; let n = dir ? `${dir}/${base}` : base; if (n in files) { const d = n.lastIndexOf("."); n = `${n.slice(0, d)}-copia${n.slice(d)}`; } setFile(n, files[clip]); openFile(n); }

  // Proyectos
  async function newProject() { const n = prompt("Nombre del proyecto", "Proyecto nuevo"); if (!n) return; try { const id = await createProject(uid, n); loadedId.current = ""; setCurrentId(id); } catch (e) { setError(e); } }
  async function dupProject() { if (!current) return; try { const id = await createProject(uid, `${name} (copia)`, files, folders); loadedId.current = ""; setCurrentId(id); } catch (e) { setError(e); } }
  async function delProject() {
    if (!current || !confirm(`¿Eliminar el proyecto «${name}»? No se puede deshacer. Descarga un ZIP antes si quieres conservarlo.`)) return;
    try { await deleteProject(uid, current.id); loadedId.current = ""; setCurrentId(projects?.find(p => p.id !== current.id)?.id ?? ""); } catch (e) { setError(e); }
  }
  async function importZip(f: File) {
    try {
      const { files: list, skipped } = await unzipFiles(f);
      if (!list.length) throw new Error("El ZIP no tiene archivos de texto que Mon Code pueda abrir.");
      const map = Object.fromEntries(list.map(x => [x.path, x.content]));
      if (projectChars(map) > MAX_PROJECT_CHARS) throw new Error("El ZIP es demasiado grande para guardarlo (~750 KB de texto como máximo).");
      const id = await createProject(uid, f.name.replace(/\.zip$/i, ""), map); loadedId.current = ""; setCurrentId(id);
      if (skipped) setError(`Se importó el proyecto. Se omitieron ${skipped} archivo(s) (binarios, demasiado grandes o con rutas no permitidas).`);
    } catch (e) { setError(e); }
  }
  async function exportZip() { try { downloadBlob(await zipFiles(Object.entries(files).map(([path, content]) => ({ path, content })), slug(name)), `${slug(name)}.zip`); } catch (e) { setError(e); } }

  // Divisor del panel lateral (archivos / agente): se arrastra para cambiar su ancho.
  const bodyRef = useRef<HTMLDivElement>(null);
  function dragSide(e: RPointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    const box = bodyRef.current?.getBoundingClientRect(); if (!box) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setLayout({ sideW: clampSide(layout.sideRight ? box.right - ev.clientX : ev.clientX - box.left, box.width) });
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  const wideSide = () => { const w = bodyRef.current?.getBoundingClientRect().width ?? 1200; const big = clampSide(w * 0.6, w); setLayout({ side: true, sideW: layout.sideW >= big - 10 ? 380 : big }); };
  // Divisor arrastrable
  function drag(e: RPointerEvent) {
    const box = mainRef.current?.getBoundingClientRect(); if (!box) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const pct = layout.pos === "bottom" ? ((box.bottom - ev.clientY) / box.height) * 100 : layout.pos === "right" ? ((box.right - ev.clientX) / box.width) * 100 : ((ev.clientX - box.left) / box.width) * 100;
      setLayout({ size: Math.min(85, Math.max(15, Math.round(pct))) });
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  const errorsNow = logs.filter(l => l.type === "error");
  const showPreview = layout.pos !== "hidden" || layout.max;
  const previewPane = <div className={`mc-preview${layout.device === "mobile" ? " mobile" : ""}`}>
    <div className="mc-bar">
      <b className="tiny">Vista previa</b><span className="spacer"/>
      {(projectUsesAi || aiModel) && <select className="mini-select" value={aiModel} onChange={e => setAiModel(e.target.value)} aria-label="IA del proyecto"
        title="Modelo que usa la IA de tu app (window.MonIA). Cada respuesta gasta 1 mensaje de tu plan.">
        <option value="">IA del proyecto: sin elegir</option>{aiChoices.map(m => <option key={m} value={m}>IA: {m}</option>)}
        {aiModel && !aiChoices.includes(aiModel) && <option value={aiModel}>IA: {aiModel} (fuera de tu plan)</option>}</select>}
      <button title="Ejecutar de nuevo" aria-label="Ejecutar de nuevo" onClick={run}><RefreshCw size={14}/></button>
      <button title={layout.device === "mobile" ? "Vista de escritorio" : "Vista de celular"} aria-label="Cambiar dispositivo" onClick={() => setLayout({ device: layout.device === "mobile" ? "desktop" : "mobile" })}>{layout.device === "mobile" ? <Monitor size={14}/> : <Smartphone size={14}/>}</button>
      <button title="Abrir en otra pestaña" aria-label="Abrir en otra pestaña" onClick={openTab} disabled={!html}><ExternalLink size={14}/></button>
      <button title={layout.max ? "Volver al diseño anterior" : "Maximizar"} aria-label="Maximizar" onClick={() => setLayout({ max: !layout.max })}>{layout.max ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}</button>
      <button className={`mc-console-btn${errorsNow.length ? " bad" : ""}`} onClick={() => setShowConsole(s => !s)} title="Consola">Consola{errorsNow.length ? ` · ${errorsNow.length} error${errorsNow.length > 1 ? "es" : ""}` : ""}</button>
    </div>
    <div className="mc-frame-wrap">{html ? <iframe key={runKey} ref={frame} title="Vista previa de Mon Code" sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={html}/>
      : <p className="muted mc-empty">Crea un archivo <code>index.html</code> para ver la vista previa.</p>}</div>
    {showConsole && <div className="mc-console">{logs.length ? logs.map((l, i) => <div key={i} className={`mc-log ${l.type}`}>{l.msg}</div>) : <div className="muted tiny">Sin mensajes.</div>}</div>}
  </div>;
  const editorPane = <div className="mc-editor">
    <div className="mc-tabs" role="tablist">{tabs.map(t => <div key={t} role="tab" aria-selected={t === active} className={`mc-tab${t === active ? " on" : ""}`} onClick={() => setActive(t)}>
      <span>{t.split("/").pop()}{dirty.includes(t) && <i className="dot"/>}</span><button aria-label={`Cerrar ${t}`} onClick={e => { e.stopPropagation(); closeTab(t); }}><X size={12}/></button></div>)}</div>
    {active && active in files ? <CodeEditor key={`${current?.id}:${active}`} path={active} value={files[active]} onChange={v => setFile(active, v)} dark={dark} onProblems={setProblems}/>
      : <div className="mc-empty muted">Abre un archivo del explorador o crea uno nuevo.</div>}
    <div className="mc-status tiny"><span>{active || "—"}</span>{active && <span>{sizeLabel(new TextEncoder().encode(files[active] ?? "").length)}</span>}
      {problems > 0 && <span className="bad">{problems} error de sintaxis</span>}<span className="spacer"/>
      <span className={saveState === "error" ? "bad" : ""}>{saveState === "saving" ? "Guardando…" : saveState === "error" ? "No se pudo guardar" : dirty.length ? "Cambios sin guardar…" : "Guardado ✓"}</span></div>
  </div>;

  if (!projects || !current) return <section className="content-view"><p className="muted">Cargando proyectos…</p><ErrorCard error={error} onClose={() => setError(null)}/></section>;
  return <section className="mc">
    <div className="mc-top">
      <Mascot kind="code" size={34} busy={false} still/>
      <select className="mc-project" value={current.id} onChange={e => { loadedId.current = ""; setCurrentId(e.target.value); }} aria-label="Proyecto">
        {projects.map(p => <option key={p.id} value={p.id}>{p.id === current.id ? name : p.name}</option>)}</select>
      <button className="ghost small" title="Renombrar proyecto" onClick={() => { const n = prompt("Nombre del proyecto", name); if (n?.trim()) setName(n.trim().slice(0, 60)); }}><Pencil size={14}/></button>
      <button className="ghost small" title="Proyecto nuevo" onClick={() => void newProject()}><Plus size={15}/></button>
      <button className="ghost small" title="Duplicar proyecto" onClick={() => void dupProject()}><Copy size={14}/></button>
      <button className="ghost small" title="Historial de versiones" onClick={() => void listHistory(uid, current.id).then(setHistory).catch(setError)}><History size={14}/></button>
      <button className="ghost small" title="Importar ZIP" onClick={() => zipIn.current?.click()}><Upload size={14}/></button>
      <button className="ghost small" title="Descargar ZIP" onClick={() => void exportZip()}><Download size={14}/></button>
      <button className="ghost small" title="Eliminar proyecto" onClick={() => void delProject()}><Trash2 size={14}/></button>
      <input ref={zipIn} type="file" accept=".zip,application/zip" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importZip(f); }}/>
      <span className="spacer"/>
      <div className="mc-layout" role="group" aria-label="Posición de la vista previa">
        <button className={layout.pos === "left" ? "on" : ""} title="Vista previa a la izquierda" onClick={() => setLayout({ pos: "left", max: false })}><PanelLeft size={14}/></button>
        <button className={layout.pos === "bottom" ? "on" : ""} title="Vista previa abajo" onClick={() => setLayout({ pos: "bottom", max: false })}><PanelBottom size={14}/></button>
        <button className={layout.pos === "right" ? "on" : ""} title="Vista previa a la derecha" onClick={() => setLayout({ pos: "right", max: false })}><PanelRight size={14}/></button>
        <button className={layout.pos === "hidden" ? "on" : ""} title={layout.pos === "hidden" ? "Mostrar vista previa" : "Ocultar vista previa"} onClick={() => setLayout({ pos: layout.pos === "hidden" ? "right" : "hidden", max: false })}>{layout.pos === "hidden" ? <Eye size={14}/> : <EyeOff size={14}/>}</button>
      </div>
      <button className="secondary small" onClick={() => (entry ? setPublishing(true) : setError("Crea un index.html para publicar la app."))} title="Publicar e instalar como app"><Rocket size={14}/> Publicar</button>
      <button className="primary small" onClick={run}><Play size={14}/> Ejecutar</button>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact onPlans={onPlans}/>
    <div ref={bodyRef} className={`mc-body${layout.side ? "" : " no-side"}${layout.sideRight ? " side-right" : ""}`} style={{ ["--side" as string]: `${layout.sideW}px` }}>
      {layout.side && <aside className="mc-side">
        <div className="mc-side-head"><div className="seg mc-side-tabs"><button className={side === "files" ? "on" : ""} onClick={() => setSide("files")}><Files size={14}/> Archivos</button><button className={side === "ai" ? "on" : ""} onClick={() => setSide("ai")}><Sparkles size={14}/> Agente IA</button></div>
          <button className="ghost small" onClick={wideSide} title={layout.sideW > 500 ? "Panel normal" : "Agrandar el panel (más sitio para escribir)"} aria-label="Cambiar el ancho del panel">{layout.sideW > 500 ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}</button>
          <button className="ghost small" onClick={() => setLayout({ sideRight: !layout.sideRight })} title={layout.sideRight ? "Mover el panel a la izquierda" : "Mover el panel a la derecha"} aria-label="Mover el panel"><ArrowLeftRight size={14}/></button></div>
        {side === "files" ? <Explorer files={files} folders={folders} active={active} dirty={dirty} clip={clip} onOpen={openFile} onNewFile={newFile} onNewFolder={newFolder} onRename={rename} onDuplicate={duplicate} onDelete={remove} onCopy={setClip} onPaste={paste}/>
          : hasMonCode(plan) ? <Agent uid={uid} plan={plan} projectId={current.id} files={files} logs={logs} aiModel={aiModel} aiChoices={aiChoices} onAiModel={setAiModel} onApply={(next, note) => {
              void snapshot(uid, current.id, files, note).catch(() => undefined);
              setFiles(next); const changed = Object.keys(next).filter(p => next[p] !== files[p]); if (changed[0]) openFile(changed[0]); setLogs([]); setRunKey(k => k + 1);
            }}/>
          : <div className="mc-locked"><Mascot kind="code" size={70}/><p>El agente de Mon Code (crea y modifica proyectos completos contigo) está en los planes <b>Coding</b> y <b>Max</b>. El editor y la vista previa son gratis.</p><button className="primary small" onClick={onPlans}><Sparkles size={13}/> Ver planes</button></div>}
      </aside>}
      <div className="mc-side-split" onPointerDown={layout.side ? dragSide : undefined} role="separator" aria-label="Arrastra para cambiar el ancho del panel" tabIndex={layout.side ? 0 : -1}
        onKeyDown={e => { const d = e.key === "ArrowRight" ? 24 : e.key === "ArrowLeft" ? -24 : 0; if (d && layout.side) setLayout({ sideW: clampSide(layout.sideW + (layout.sideRight ? -d : d), bodyRef.current?.getBoundingClientRect().width ?? 1200) }); }}>
        <button className="mc-side-toggle" onClick={() => setLayout({ side: !layout.side })} aria-label={layout.side ? "Ocultar panel lateral" : "Mostrar panel lateral"} title={layout.side ? "Ocultar panel" : "Mostrar panel"}>{(layout.side !== layout.sideRight) ? <ChevronDown size={14} style={{ transform: "rotate(90deg)" }}/> : <ChevronRight size={14}/>}</button></div>
      <div ref={mainRef} className={`mc-main pos-${layout.max ? "max" : layout.pos}`} style={{ ["--pv" as string]: `${layout.size}%` }}>
        {!layout.max && editorPane}
        {showPreview && !layout.max && <div className="mc-divider" onPointerDown={drag} role="separator" aria-label="Cambiar tamaño de la vista previa" tabIndex={0}
          onKeyDown={e => { const d = e.key === "ArrowLeft" || e.key === "ArrowUp" ? 3 : e.key === "ArrowRight" || e.key === "ArrowDown" ? -3 : 0; if (d) setLayout({ size: Math.min(85, Math.max(15, layout.size + (layout.pos === "left" ? -d : d))) }); }}/>}
        {showPreview && previewPane}
      </div>
    </div>
    {publishing && entry && <PublishDialog html={bundleHtml({ path: entry, content: files[entry] }, Object.entries(files).map(([path, content]) => ({ path, content })))} files={files} name={name} source={current.id}
      aiModel={aiModel} aiChoices={aiChoices} usesAi={projectUsesAi} onAiModel={setAiModel} onClose={() => setPublishing(false)} onPlans={onPlans}/>}
    {history && <div className="modal-wrap" onClick={() => setHistory(null)}><div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="Historial">
      <div className="modal-head"><h2>Historial de «{name}»</h2><button className="ghost" onClick={() => setHistory(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <div className="modal-body">{!history.length ? <p className="muted">Todavía no hay versiones guardadas. Se guarda una antes de cada cambio de la IA y cuando pulsas «Guardar versión».</p>
        : history.map(h => <div key={h.id} className="row between kb-trash"><span><b>{h.note || "Versión"}</b> <small className="muted">· {h.at?.toDate().toLocaleString("es-GT")} · {Object.keys(h.files).length} archivos</small></span>
          <button className="secondary small" onClick={() => { if (!confirm("¿Restaurar esta versión? La actual se guarda en el historial.")) return; void snapshot(uid, current.id, files, "Antes de restaurar").catch(() => undefined); setFiles(h.files); setTabs(Object.keys(h.files).slice(0, 1)); setActive(Object.keys(h.files)[0] ?? ""); setHistory(null); run(); }}><RefreshCw size={13}/> Restaurar</button></div>)}
        <div className="row"><button className="secondary small" onClick={() => { void snapshot(uid, current.id, files, prompt("Nombre de la versión", "Versión manual") || "Versión manual").then(() => listHistory(uid, current.id)).then(setHistory).catch(setError); }}>Guardar versión ahora</button></div>
      </div></div></div>}
  </section>;
}
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proyecto";

interface Node { name: string; path: string; dir: boolean; kids: Node[] }
function tree(files: string[], folders: string[]): Node {
  const root: Node = { name: "", path: "", dir: true, kids: [] };
  const ensure = (parts: string[]) => { let n = root; let acc = ""; for (const p of parts) { acc = acc ? `${acc}/${p}` : p; let k = n.kids.find(x => x.dir && x.name === p); if (!k) { k = { name: p, path: acc, dir: true, kids: [] }; n.kids.push(k); } n = k; } return n; };
  folders.forEach(f => ensure(f.split("/")));
  for (const f of files) { const parts = f.split("/"); const parent = ensure(parts.slice(0, -1)); parent.kids.push({ name: parts[parts.length - 1], path: f, dir: false, kids: [] }); }
  const sort = (n: Node) => { n.kids.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1)); n.kids.forEach(sort); }; sort(root);
  return root;
}
function Explorer(p: { files: Record<string, string>; folders: string[]; active: string; dirty: string[]; clip: string; onOpen: (f: string) => void; onNewFile: (d?: string) => void; onNewFolder: (d?: string) => void;
  onRename: (f: string) => void; onDuplicate: (f: string) => void; onDelete: (f: string) => void; onCopy: (f: string) => void; onPaste: (d: string) => void }) {
  const [q, setQ] = useState(""); const [closed, setClosed] = useState<string[]>([]);
  const t = q.trim().toLowerCase();
  const list = Object.keys(p.files).filter(f => !t || f.toLowerCase().includes(t) || p.files[f].toLowerCase().includes(t));
  const root = useMemo(() => tree(list, t ? [] : p.folders), [list.join("|"), p.folders.join("|"), t]); // eslint-disable-line react-hooks/exhaustive-deps
  const render = (n: Node, depth: number): React.ReactNode => n.kids.map(k => k.dir
    ? <div key={k.path}><div className="mc-node dir" style={{ paddingLeft: 8 + depth * 14 }} onClick={() => setClosed(c => (c.includes(k.path) ? c.filter(x => x !== k.path) : [...c, k.path]))}>
        {closed.includes(k.path) ? <ChevronRight size={13}/> : <ChevronDown size={13}/>}<Folder size={14}/><span>{k.name}</span>
        <span className="mc-acts" onClick={e => e.stopPropagation()}><button title="Archivo nuevo aquí" onClick={() => p.onNewFile(k.path)}><FilePlus size={12}/></button><button title="Carpeta nueva aquí" onClick={() => p.onNewFolder(k.path)}><FolderPlus size={12}/></button>{p.clip && <button title="Pegar aquí" onClick={() => p.onPaste(k.path)}>📋</button>}</span></div>
      {!closed.includes(k.path) && render(k, depth + 1)}</div>
    : <div key={k.path} className={`mc-node${k.path === p.active ? " on" : ""}`} style={{ paddingLeft: 22 + depth * 14 }} onClick={() => p.onOpen(k.path)} title={k.path}>
        <File size={13}/><span>{k.name}</span>{p.dirty.includes(k.path) && <i className="dot" title="Cambios sin guardar"/>}
        <span className="mc-acts" onClick={e => e.stopPropagation()}><button title="Renombrar o mover" onClick={() => p.onRename(k.path)}><Pencil size={11}/></button><button title="Copiar" onClick={() => p.onCopy(k.path)}><Copy size={11}/></button>
          <button title="Duplicar" onClick={() => p.onDuplicate(k.path)}><Files size={11}/></button><button title="Eliminar" onClick={() => p.onDelete(k.path)}><Trash2 size={11}/></button></span></div>);
  return <div className="mc-explorer">
    <div className="row" style={{ marginTop: 6 }}>
      <div className="search"><Search size={13}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar archivos o texto" aria-label="Buscar en el proyecto"/></div>
      <button className="ghost small" title="Archivo nuevo" onClick={() => p.onNewFile()}><FilePlus size={15}/></button>
      <button className="ghost small" title="Carpeta nueva" onClick={() => p.onNewFolder()}><FolderPlus size={15}/></button>
      {p.clip && <button className="ghost small" title={`Pegar ${p.clip} en la raíz`} onClick={() => p.onPaste("")}>📋</button>}
    </div>
    <div className="mc-tree">{list.length ? render(root, 0) : <p className="muted tiny">Nada coincide.</p>}</div>
  </div>;
}

function Agent({ plan, files, logs, onApply, aiModel, aiChoices, onAiModel }: { uid: string; plan: string; projectId: string; files: Record<string, string>; logs: Log[]; onApply: (next: Record<string, string>, note: string) => void;
  aiModel: string; aiChoices: string[]; onAiModel: (m: string) => void }) {
  const models = useMemo(() => modelsForPlan(plan), [plan]); const efforts = useMemo(() => effortsForPlan(plan), [plan]);
  const [model, setModel] = useState(() => (models.includes("Mon-6.8-Code") ? "Mon-6.8-Code" : models[0])); const [effort, setEffort] = useState<EffortId>("medio");
  const [mode, setMode] = useState<"automatico" | "crear" | "corregir" | "explicar" | "optimizar">("automatico");
  const [text, setText] = useState(""); const [turns, setTurns] = useState<Turn[]>([]); const [busy, setBusy] = useState(false); const [status, setStatus] = useState("");
  const [live, setLive] = useState(""); const [error, setError] = useState<unknown>(null); const [autoFix, setAutoFix] = useState(true);
  const [review, setReview] = useState<{ notes: string; changes: AgentChange[]; accepted: string[]; instruction: string; fix: boolean } | null>(null);
  const [checking, setChecking] = useState<{ since: number; fixTried: boolean } | null>(null);
  /** Pedido que lleva IA dentro y espera a que se elija su modelo. */
  const [askAi, setAskAi] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null); const logRef = useRef<HTMLDivElement>(null);
  const logsNow = useRef(logs); logsNow.current = logs; // la consola más reciente (no la del momento en que se programó la revisión)
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [turns.length, live, review, status, askAi]);
  /** ai: modelo de la IA del proyecto; "none" = seguir sin IA aunque el pedido la mencione. */
  async function send(instruction = text.trim(), errors = "", fix = false, ai = aiModel) {
    if (!instruction || busy) return;
    // Si el pedido lleva IA dentro (un NPC que habla, un chatbot…), primero se elige el modelo entre los del plan.
    if (!fix && !ai && wantsAppAi(instruction) && aiChoices.length) { setText(""); setAskAi(instruction); return; }
    setAskAi(null);
    setText(""); setBusy(true); setError(null); setLive(""); setReview(null); setStatus("Analizando solicitud");
    setTurns(t => [...t, { role: "user", text: fix ? "🔧 Corrige los errores de la consola" : instruction }]);
    abort.current = new AbortController(); let acc = "";
    try {
      const list = Object.entries(files).map(([path, content]) => ({ path, content }));
      const r = await streamCall<{ text: string }>("monCode", { instruction, files: list, model, effort, errors, mode, ...(ai && ai !== "none" ? { aiModel: ai } : {}) }, d => {
        acc += d; setLive(acc); setStatus(acc.includes("```") ? (Object.keys(files).some(p => acc.includes(`:${p}\n`)) ? "Modificando archivos" : "Escribiendo archivos") : "Planificando proyecto");
      }, abort.current.signal, setStatus);
      setStatus("Preparando cambios para revisar");
      const { notes, changes } = parseAgentReply(r.text, files);
      // Los programas llegan como artefactos: tarjetas de archivo y la app funcionando, antes de aplicarlos.
      const proposed = changes.filter(c => c.kind !== "eliminado").map(c => ({ path: c.path, content: c.content, lang: c.path.split(".").pop() ?? "" }));
      const merged = { ...files }; changes.forEach(c => { if (c.kind === "eliminado") delete merged[c.path]; else merged[c.path] = c.content; });
      setTurns(t => [...t, { role: "assistant", text: notes || (changes.length ? "Listo. Revisa los cambios." : r.text), ...(proposed.length ? { files: proposed, project: Object.entries(merged).map(([path, content]) => ({ path, content, lang: path.split(".").pop() ?? "" })) } : {}) }]);
      if (changes.length) setReview({ notes, changes, accepted: changes.map(c => c.path), instruction, fix }); else setStatus("Trabajo terminado");
    } catch (e) { if ((e as Error).name !== "AbortError") { setError(e); setText(instruction); } setStatus(""); }
    finally { setBusy(false); setLive(""); }
  }
  function apply() {
    if (!review) return;
    const next = { ...files };
    for (const c of review.changes) if (review.accepted.includes(c.path)) { if (c.kind === "eliminado") delete next[c.path]; else next[c.path] = c.content; }
    onApply(next, `Antes de: ${review.instruction.slice(0, 120)}`);
    setStatus("Ejecutando y revisando errores"); setChecking({ since: Date.now(), fixTried: review.fix }); setReview(null);
  }
  // Después de aplicar: se mira la consola 2,5 s; si hay errores, se ofrece (o se pide solo una vez) corregirlos.
  useEffect(() => {
    if (!checking) return;
    const t = setTimeout(() => {
      const errs = logsNow.current.filter(l => l.type === "error" && l.at >= checking.since);
      setChecking(null);
      if (!errs.length) { setStatus("Trabajo terminado ✓ sin errores en la consola"); return; }
      setStatus(`Se encontraron ${errs.length} error(es) en la consola`);
      if (autoFix && !checking.fixTried) void send("Corrige los errores de la consola sin cambiar lo que ya funciona.", errs.map(e => e.msg).join("\n").slice(0, 3500), true);
    }, 2500);
    return () => clearTimeout(t);
  }, [checking]); // eslint-disable-line react-hooks/exhaustive-deps
  const recentErrors = logs.filter(l => l.type === "error");
  return <div className="mc-agent">
    <div className="mc-agent-log" ref={logRef}>
      {!turns.length && !busy && <div className="code-empty"><p>Pídele al agente que cree o cambie tu proyecto. Hace un plan, escribe los archivos y tú revisas los cambios antes de aplicarlos.</p>
        <div className="chips">{["Un juego de plataformas con 3 niveles, monedas, enemigos y menú", "Añade sonidos y controles táctiles", "Haz que se vea moderno y que funcione en celular"].map(s => <button key={s} className="chip" onClick={() => void send(s)}>{s}</button>)}</div></div>}
      {turns.map((t, i) => <div key={i} className={`code-turn ${t.role}`}>{t.role === "assistant" ? <><Markdown text={t.text}/>{t.files && <FileCards files={t.files} projectFiles={t.project} title="Propuesta del agente" autoOpen={i === turns.length - 1}/>}</> : t.text}</div>)}
      {busy && <div className="code-turn assistant working"><Mascot kind="code" size={30} busy/> <span><b>{status || "Trabajando"}…</b>{live && <small className="muted"> · {Math.round(live.length / 1000)} mil caracteres</small>}</span></div>}
      {askAi !== null && !busy && <div className="mc-review mc-ask-ai">
        <b>Tu proyecto va a tener IA. ¿Qué modelo quieres que use?</b>
        <p className="tiny muted">Puedes usar los modelos de tu plan. Cada respuesta de la IA gasta 1 mensaje de tu plan: en la vista previa, de quien la prueba; en la app publicada, del tuyo, con un tope diario que tú eliges al publicar.</p>
        <div className="chips">{aiChoices.map(m => <button key={m} className="chip" onClick={() => { onAiModel(m); void send(askAi, "", false, m); }}>{m}</button>)}</div>
        <div className="row"><button className="ghost small" onClick={() => void send(askAi, "", false, "none")}>Seguir sin IA</button>
          <button className="ghost small" onClick={() => { setText(askAi); setAskAi(null); }}><X size={13}/> Cancelar</button></div>
      </div>}
      {review && <div className="mc-review">
        <b>Cambios propuestos ({review.changes.length})</b><p className="tiny muted">Elige cuáles aplicar. Se guarda una copia en el historial antes de cambiar nada.</p>
        {review.changes.map(c => <label key={c.path} className="mc-change">
          <input type="checkbox" checked={review.accepted.includes(c.path)} onChange={e => setReview({ ...review, accepted: e.target.checked ? [...review.accepted, c.path] : review.accepted.filter(x => x !== c.path) })}/>
          <span className={`mc-kind ${c.kind}`}>{c.kind}</span><code>{c.path}</code><span className="spacer"/><small><span className="add">+{c.added}</span> <span className="del">−{c.removed}</span></small></label>)}
        <div className="row"><button className="primary small" disabled={!review.accepted.length} onClick={apply}><Check size={13}/> Aplicar {review.accepted.length}</button><button className="ghost small" onClick={() => { setReview(null); setStatus("Cambios descartados"); }}><X size={13}/> Descartar</button></div>
      </div>}
      {!busy && !review && status && <div className={`mc-state${/Se encontraron/.test(status) ? " bad" : ""}`}>{status}
        {/Se encontraron/.test(status) && recentErrors.length > 0 && <button className="secondary small" onClick={() => void send("Corrige los errores de la consola sin cambiar lo que ya funciona.", recentErrors.map(e => e.msg).join("\n").slice(0, 3500), true)}>🔧 Corregir con la IA</button>}</div>}
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} onRetry={() => void send()} compact/>
    <div className="composer">
      <textarea value={text} onChange={e => setText(e.target.value)} rows={2} placeholder="¿Qué creamos o cambiamos?" aria-label="Instrucción para el agente"
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}/>
      <div className="composer-bar">
        <select className="mini-select" value={model} onChange={e => setModel(e.target.value)} aria-label="Modelo">{models.map(m => <option key={m}>{m}</option>)}</select>
        <select className="mini-select" value={mode} onChange={e => setMode(e.target.value as typeof mode)} aria-label="Modo de trabajo"><option value="automatico">Automático</option><option value="crear">Crear</option><option value="corregir">Corregir</option><option value="explicar">Explicar</option><option value="optimizar">Optimizar</option></select>
        <select className="mini-select" value={effort} onChange={e => setEffort(e.target.value as EffortId)} aria-label="Esfuerzo">{EFFORTS.filter(x => efforts.includes(x.id)).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <span className="spacer"/>
        {!busy && <VoiceButton value={text} onChange={setText}/>}
        {busy ? <button className="send" onClick={() => abort.current?.abort()} aria-label="Cancelar"><Square size={14}/></button>
          : <button className="send" onClick={() => void send()} disabled={!text.trim()} aria-label="Enviar"><ArrowUp size={17}/></button>}
      </div>
    </div>
    <label className="check tiny"><input type="checkbox" checked={autoFix} onChange={e => setAutoFix(e.target.checked)}/> Si aparecen errores al ejecutar, pedir una corrección automática (una vez)</label>
    <p className="tiny muted"><Bot size={11}/> Tus archivos se envían a la IA solo cuando le pides algo.</p>
  </div>;
}
