import { peekPrefill } from "../lib/voiceCommands";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { Wrench, ArrowLeftRight, ChevronDown, ChevronRight, Copy, Download, ExternalLink, Eye, EyeOff, File, FilePlus, Files, Folder, FolderPlus, History, LogIn,
  Maximize2, Minimize2, Rocket, PanelBottom, PanelLeft, PanelRight, Pencil, Play, Plus, RefreshCw, RotateCw, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import { db } from "../lib/firebase";
import { call } from "../lib/api";
import { MONIA_BRIDGE, appAiModels, usesMonIA } from "../lib/appAi";
import { attachMonIA } from "../lib/appBridge";
import { ALL_MODELS, hasMonCode, modelsForPlan } from "../lib/plans";
import { downloadBlob, sizeLabel, unzipFiles, zipFiles } from "../lib/files";
import { PREVIEW_STORE_MAX, loadPreviewStore, previewStoreKey, storageBridge } from "../lib/previewStore";
import { CONSOLE_BRIDGE, MAX_PROJECT_CHARS, createProject, deleteProject, listHistory, projectChars, saveProject, snapshot, type CodeProject } from "../lib/codeProjects";
import { bundleHtml } from "./FileCards";
import CodeEditor from "./code/CodeEditor";
import CodeAgent from "./code/CodeAgent";
import GithubPanel from "./code/GithubPanel";
import MoncomPanel from "./code/MoncomPanel";
import CodeTools, { QuickOpen } from "./code/CodeTools";
import ConnectorLogo from "./ConnectorLogo";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import PublishDialog from "./PublishDialog";
import { publishActiveProject } from "../lib/workMode";
import { TEMPLATES, detectLang, langById, mainFile } from "../lib/codeLangs";
import type { RunView } from "../lib/codeRunner";
import RunPanel from "./code/RunPanel";
import DeviceFrame, { DEVICES, type DevicePreset } from "./code/DeviceFrame";
import { binaryKind, binarySize, fileBytes, isBinaryContent, projectPath, readProjectFile, type Skipped } from "../lib/projectFiles";

type Pos = "right" | "left" | "bottom" | "hidden";
interface Layout { pos: Pos; size: number; max: boolean; device: "desktop" | "mobile"; /** qué dispositivo simula la vista de celular */ phone?: DevicePreset; /** girado */ land?: boolean; side: boolean; /** ancho del panel de archivos/agente (px) */ sideW: number; /** panel a la derecha */ sideRight: boolean }
const LAYOUT_KEY = "mon-code-layout";
const LAYOUT_DEFAULT: Layout = { pos: "right", size: 46, max: false, device: "desktop", side: true, sideW: 380, sideRight: false };
const loadLayout = (): Layout => { try { return { ...LAYOUT_DEFAULT, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") }; } catch { return LAYOUT_DEFAULT; } };
export const SIDE_MIN = 260;
/** Ancho del panel lateral: entre 260 px y el 75 % de Mon Code (deja sitio al editor). */
export const clampSide = (w: number, total: number) => Math.round(Math.max(SIDE_MIN, Math.min(w, Math.max(SIDE_MIN, total * 0.75))));
interface Log { type: "error" | "warn" | "log"; msg: string; at: number }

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
  const [quick, setQuick] = useState(false);
  const [side, setSide] = useState<"files" | "ai" | "tools">(() => peekPrefill("code") || window.matchMedia("(max-width: 900px)").matches ? "ai" : "files");
  // Pedido por voz para Mon Code: se abre el panel de la IA para que lo tome.
  useEffect(() => { const f = (e: Event) => { if ((e as CustomEvent<{ tab?: string }>).detail?.tab === "code") setSide("ai"); }; window.addEventListener("mon:prefill", f); return () => window.removeEventListener("mon:prefill", f); }, []); const [error, setError] = useState<unknown>(null); const [problems, setProblems] = useState(0);
  const [runKey, setRunKey] = useState(0); const [logs, setLogs] = useState<Log[]>([]); const [showConsole, setShowConsole] = useState(false);
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listHistory>> | null>(null); const [publishing, setPublishing] = useState(false); const [github, setGithub] = useState(false); const [pushNote, setPushNote] = useState<string | undefined>(undefined); const [moncom, setMoncom] = useState(false);
  // Modelo de la IA del proyecto (window.MonIA): solo modelos del plan; cada respuesta gasta 1 mensaje del plan.
  const [aiModel, setAiModelState] = useState(""); const aiRef = useRef(""); aiRef.current = aiModel;
  const nameRef = useRef(""); nameRef.current = name;
  const aiChoices = useMemo(() => appAiModels(modelsForPlan(plan)), [plan, ALL_MODELS.length]);
  const frame = useRef<HTMLIFrameElement>(null); const zipIn = useRef<HTMLInputElement>(null); const mainRef = useRef<HTMLDivElement>(null);
  // Lenguaje del proyecto: se detecta por los archivos; la persona (o el agente) puede fijarlo para este proyecto.
  const [langPick, setLangPick] = useState<string | null>(null);
  const [runReq, setRunReq] = useState(0); const [runView, setRunView] = useState<RunView | null>(null); const [stdin, setStdin] = useState("");
  const [newOpen, setNewOpen] = useState(false);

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
    loadedId.current = current.id; localStorage.setItem("mon-code-current", current.id); localStorage.setItem("mon-code-current-name", current.name); publishActiveProject({ id: current.id, name: current.name }, uid); setCurrentId(current.id);
    setName(current.name); setFiles(current.files ?? {}); setSaved(current.files ?? {}); setFolders(current.folders ?? []);
    const first = "index.html" in (current.files ?? {}) ? "index.html" : Object.keys(current.files ?? {})[0] ?? "";
    setTabs(first ? [first] : []); setActive(first); setLogs([]); setRunKey(k => k + 1);
    try { setLangPick(localStorage.getItem(`mon-code-lang:${current.id}`)); } catch { setLangPick(null); }
    setRunView(null); setStdin("");
    setAiModelState(""); const pid = current.id;
    void call.codeAiModel(pid).then(r => { if (loadedId.current === pid) setAiModelState(r.model); }).catch(() => undefined);
  }, [current]);
  const currentId2 = current?.id;
  const autoLang = useMemo(() => detectLang(files), [files]);
  const lang = langPick ?? autoLang; const langInfo = langById(lang); const isWeb = langInfo.runner === "web";
  const mainPath = useMemo(() => (isWeb ? null : mainFile(lang, files)), [isWeb, lang, files]);
  const pickLang = useCallback((l: string | null) => {
    setLangPick(l); setRunView(null);
    try { if (currentId2) { if (l) localStorage.setItem(`mon-code-lang:${currentId2}`, l); else localStorage.removeItem(`mon-code-lang:${currentId2}`); } } catch { /* nada */ }
  }, [currentId2]);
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
      saveProject(uid, { id: current.id, name, files, folders, kind: isWeb ? "web" : "general" }).then(() => { setSaved(files); setSaveState("ok"); }).catch(e => { setSaveState("error"); setError(e); });
    }, 1200);
    return () => clearTimeout(t);
  }, [files, folders, name, dirty.length, current, uid, isWeb]);

  // El chat normal recibe el contexto del proyecto activo sin abrir otra sección de agente.
  useEffect(() => { if (current) publishActiveProject({ id: current.id, name: name || current.name }, uid); }, [current?.id, name]);

  // Vista previa aislada + errores de la consola.
  const entry = "index.html" in files ? "index.html" : Object.keys(files).find(p => /\.html?$/.test(p));
  const storeId = useRef(""); storeId.current = current?.id ?? ""; // a qué proyecto pertenece lo que guarda la vista previa
  const html = useMemo(() => {
    if (!entry) return "";
    const list = Object.entries(files).map(([path, content]) => ({ path, content }));
    const b = bundleHtml({ path: entry, content: files[entry] }, list);
    const bridges = storageBridge(current ? loadPreviewStore(current.id) : {}) + CONSOLE_BRIDGE + MONIA_BRIDGE;
    return /<head[^>]*>/i.test(b) ? b.replace(/<head[^>]*>/i, m => m + bridges) : bridges + b;
  }, [runKey, entry]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data as { __monCode?: number; __monStore?: number; data?: unknown; type?: Log["type"]; msg?: string };
      if (e.source !== frame.current?.contentWindow) return;
      // Lo que la app guardó (su localStorage) se conserva para la próxima vez que se abra la vista previa.
      if (d?.__monStore && storeId.current && d.data && typeof d.data === "object") {
        try { const json = JSON.stringify(d.data); if (json.length <= PREVIEW_STORE_MAX) localStorage.setItem(previewStoreKey(storeId.current), json); } catch { /* sin espacio */ }
        return;
      }
      if (!d?.__monCode) return;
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
  const run = useCallback(() => { if (!isWeb) { setRunReq(n => n + 1); if (layout.pos === "hidden") setLayout({ pos: "right" }); return; } setLogs([]); setRunKey(k => k + 1); }, [isWeb, layout.pos]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const { path: p, reason } = projectPath(v); if (!p) { setError(`«${v}» no se puede usar como nombre de archivo: ${reason}.`); return null; }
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
  async function newProject(n: string, template: string) {
    const t = TEMPLATES.find(x => x.id === template);
    try {
      const id = await createProject(uid, n || "Proyecto nuevo", t ? t.files : undefined, [], undefined, t ? "general" : "web");
      try { if (t) localStorage.setItem(`mon-code-lang:${id}`, t.lang); } catch { /* nada */ }
      loadedId.current = ""; setCurrentId(id); setNewOpen(false);
    } catch (e) { setError(e); }
  }
  async function dupProject() { if (!current) return; try { const id = await createProject(uid, `${name} (copia)`, files, folders); loadedId.current = ""; setCurrentId(id); } catch (e) { setError(e); } }
  async function delProject() {
    if (!current || !confirm(`¿Eliminar el proyecto «${name}»? No se puede deshacer. Descarga un ZIP antes si quieres conservarlo.`)) return;
    try { await deleteProject(uid, current.id); loadedId.current = ""; setCurrentId(projects?.find(p => p.id !== current.id)?.id ?? ""); } catch (e) { setError(e); }
  }
  async function importZip(f: File) {
    try {
      const { files: list, skippedList, notes } = await unzipFiles(f);
      if (!list.length) throw new Error(skippedList.length ? `El ZIP no tiene archivos que Mon Code pueda guardar. ${skippedList.slice(0, 3).map(s => `${s.path}: ${s.reason}`).join("; ")}` : "El ZIP está vacío.");
      const fit = fitProject(Object.fromEntries(list.map(x => [x.path, x.content])));
      if (!fit.ok) throw new Error("El ZIP es demasiado grande para guardarlo: el texto pasa de ~750 KB. Importa solo la carpeta del proyecto (sin node_modules, dist ni builds).");
      const id = await createProject(uid, f.name.replace(/\.zip$/i, ""), fit.files, [], undefined, langById(detectLang(fit.files)).runner === "web" ? "web" : "general"); loadedId.current = ""; setCurrentId(id);
      const left = [...skippedList, ...fit.dropped];
      if (left.length || notes.length) setError(importNote(Object.keys(fit.files).length, left, notes));
    } catch (e) { setError(e); }
  }
  /** Subir archivos sueltos (cualquier tipo) a una carpeta del proyecto. */
  async function uploadFiles(list: File[], dir = "") {
    const add: Record<string, string> = {}; const left: Skipped[] = []; const notes: string[] = [];
    for (const f of Array.from(list).slice(0, 100)) {
      if (f.size > 2 * 1024 * 1024) { left.push({ path: f.name, reason: `pesa ${(f.size / 1048576).toFixed(1)} MB (máximo 2 MB por archivo)` }); continue; }
      const r = readProjectFile(dir ? `${dir}/${f.name}` : f.name, new Uint8Array(await f.arrayBuffer()));
      if ("reason" in r) { left.push(r); continue; }
      if (r.note) notes.push(r.note);
      add[r.path] = r.content;
    }
    const fit = fitProject({ ...files, ...add }, Object.keys(add));
    const added = Object.keys(add).filter(p => p in fit.files);
    if (added.length) { void snapshot(uid, current!.id, files, "Antes de subir archivos").catch(() => undefined); setFiles(fit.files); openFile(added[0]); }
    if (left.length || fit.dropped.length || notes.length || !added.length) setError(importNote(added.length, [...left, ...fit.dropped], notes, "Se subieron"));
  }
  /** Descarga un archivo del proyecto tal cual (los binarios salen idénticos). */
  function downloadFile(p: string) { const c = files[p]; if (c === undefined) return; downloadBlob(new Blob([fileBytes(c)]), p.split("/").pop() || "archivo"); }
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
  const previewPane = !isWeb ? <RunPanel lang={lang} autoLang={autoLang} onLang={pickLang} files={files} main={mainPath} runReq={runReq} result={runView} onResult={setRunView} stdin={stdin} onStdin={setStdin}/>
    : <div className={`mc-preview${layout.device === "mobile" ? " mobile" : ""}`}>
    <div className="mc-bar">
      <b className="tiny">Vista previa</b><span className="spacer"/>
      {(projectUsesAi || aiModel) && <select className="mini-select" value={aiModel} onChange={e => setAiModel(e.target.value)} aria-label="IA del proyecto"
        title="Modelo que usa la IA de tu app (window.MonIA). Cada respuesta gasta 1 mensaje de tu plan.">
        <option value="">IA del proyecto: sin elegir</option>{aiChoices.map(m => <option key={m} value={m}>IA: {m}</option>)}
        {aiModel && !aiChoices.includes(aiModel) && <option value={aiModel}>IA: {aiModel} (fuera de tu plan)</option>}</select>}
      <button title="Ejecutar de nuevo" aria-label="Ejecutar de nuevo" onClick={run}><RefreshCw size={14}/></button>
      <select className="mini-select mc-device" value={layout.device === "mobile" ? layout.phone ?? "phone" : "desktop"} aria-label="Ver como" title="Ver cómo se ve en otro dispositivo"
        onChange={e => { const v = e.target.value; if (v === "desktop") setLayout({ device: "desktop" }); else setLayout({ device: "mobile", phone: v as DevicePreset }); }}>
        <option value="desktop">Compu</option>{(Object.keys(DEVICES) as DevicePreset[]).map(k => <option key={k} value={k}>{DEVICES[k].name}</option>)}</select>
      {layout.device === "mobile" && <button title={layout.land ? "Poner vertical" : "Poner horizontal"} aria-label="Girar el dispositivo" onClick={() => setLayout({ land: !layout.land })}><RotateCw size={14}/></button>}
      <button title="Abrir en otra pestaña" aria-label="Abrir en otra pestaña" onClick={openTab} disabled={!html}><ExternalLink size={14}/></button>
      <button title={layout.max ? "Volver al diseño anterior" : "Maximizar"} aria-label="Maximizar" onClick={() => setLayout({ max: !layout.max })}>{layout.max ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}</button>
      <button className={`mc-console-btn${errorsNow.length ? " bad" : ""}`} onClick={() => setShowConsole(s => !s)} title="Consola">Consola{errorsNow.length ? ` · ${errorsNow.length} error${errorsNow.length > 1 ? "es" : ""}` : ""}</button>
    </div>
    <div className="mc-frame-wrap">{html ? layout.device === "mobile"
      ? <DeviceFrame preset={layout.phone ?? "phone"} land={!!layout.land}>{(w, h) => <iframe key={runKey} ref={frame} title="Vista previa de Mon Code" sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={html} style={{ width: w, height: h, flex: "none", maxWidth: "none" }}/>}</DeviceFrame>
      : <iframe key={runKey} ref={frame} title="Vista previa de Mon Code" sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={html}/>
      : <p className="muted mc-empty">Crea un archivo <code>index.html</code> para ver la vista previa.</p>}</div>
    {showConsole && <div className="mc-console">{logs.length ? logs.map((l, i) => <div key={i} className={`mc-log ${l.type}`}>{l.msg}</div>) : <div className="muted tiny">Sin mensajes.</div>}</div>}
  </div>;
  const editorPane = <div className="mc-editor">
    <div className="mc-tabs" role="tablist">{tabs.map(t => <div key={t} role="tab" aria-selected={t === active} className={`mc-tab${t === active ? " on" : ""}`} onClick={() => setActive(t)}>
      <span>{t.split("/").pop()}{dirty.includes(t) && <i className="dot"/>}</span><button aria-label={`Cerrar ${t}`} onClick={e => { e.stopPropagation(); closeTab(t); }}><X size={12}/></button></div>)}</div>
    {active && active in files && isBinaryContent(files[active]) ? <BinaryView path={active} content={files[active]} onDownload={() => downloadFile(active)}/>
      : active && active in files ? <CodeEditor key={`${current?.id}:${active}`} path={active} value={files[active]} onChange={v => setFile(active, v)} dark={dark} onProblems={setProblems}/>
      : <div className="mc-empty muted">Abre un archivo del explorador o crea uno nuevo.</div>}
    <div className="mc-status tiny"><span>{active || "—"}</span>{active && <span>{sizeLabel(isBinaryContent(files[active] ?? "") ? binarySize(files[active]) : new TextEncoder().encode(files[active] ?? "").length)}</span>}
      {problems > 0 && <span className="bad">{problems} error de sintaxis</span>}<span className="spacer"/>
      <span className={saveState === "error" ? "bad" : ""}>{saveState === "saving" ? "Guardando…" : saveState === "error" ? "No se pudo guardar" : dirty.length ? "Cambios sin guardar…" : "Guardado ✓"}</span></div>
  </div>;

  // Abrir rápido (Ctrl+P / ⌘P): solo mientras Mon Code está en pantalla.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "p" && bodyRef.current?.offsetParent) { e.preventDefault(); setQuick(true); }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!projects || !current) return <section className="content-view"><p className="muted">Cargando proyectos…</p><ErrorCard error={error} onClose={() => setError(null)}/></section>;
  return <section className="mc">
    {quick && <QuickOpen paths={Object.keys(files)} onOpen={openFile} onClose={() => setQuick(false)}/>}
    <div className="mc-top">
      <Mascot kind="code" size={34} busy={false} still/>
      <select className="mc-project" value={current.id} onChange={e => { loadedId.current = ""; setCurrentId(e.target.value); }} aria-label="Proyecto">
        {projects.map(p => <option key={p.id} value={p.id}>{p.id === current.id ? name : p.name}</option>)}</select>
      <button className="ghost small" title="Renombrar proyecto" onClick={() => { const n = prompt("Nombre del proyecto", name); if (n?.trim()) setName(n.trim().slice(0, 60)); }}><Pencil size={14}/></button>
      <button className="ghost small" title="Proyecto nuevo (web, Python, Rust, Arduino, Raspberry Pi…)" onClick={() => setNewOpen(true)}><Plus size={15}/></button>
      <button className="ghost small" title="Duplicar proyecto" onClick={() => void dupProject()}><Copy size={14}/></button>
      <button className="ghost small" title="Historial de versiones" onClick={() => void listHistory(uid, current.id).then(setHistory).catch(setError)}><History size={14}/></button>
      <button className="ghost small" title="Importar ZIP" onClick={() => zipIn.current?.click()}><Upload size={14}/></button>
      <button className="ghost small" title="Descargar ZIP" onClick={() => void exportZip()}><Download size={14}/></button>
      <button className={`ghost small${current.github ? " gh-linked" : ""}`} title={current.github ? `GitHub: ${current.github.repo} (${current.github.branch})` : "GitHub: abrir, guardar o crear repositorios"} onClick={() => setGithub(true)}><ConnectorLogo id="github" name="GitHub" size={18}/></button>
      <button className="ghost small" title="Publicar en Moncom (tu hosting gratis)" onClick={() => setMoncom(true)}><ConnectorLogo id="moncom" name="Moncom" size={18}/></button>
      <button className="ghost small" title="Eliminar proyecto" onClick={() => void delProject()}><Trash2 size={14}/></button>
      <input ref={zipIn} type="file" accept=".zip,application/zip" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importZip(f); }}/>
      <span className="spacer"/>
      <div className="mc-layout" role="group" aria-label="Posición de la vista previa">
        <button className={layout.pos === "left" ? "on" : ""} title="Vista previa a la izquierda" onClick={() => setLayout({ pos: "left", max: false })}><PanelLeft size={14}/></button>
        <button className={layout.pos === "bottom" ? "on" : ""} title="Vista previa abajo" onClick={() => setLayout({ pos: "bottom", max: false })}><PanelBottom size={14}/></button>
        <button className={layout.pos === "right" ? "on" : ""} title="Vista previa a la derecha" onClick={() => setLayout({ pos: "right", max: false })}><PanelRight size={14}/></button>
        <button className={layout.pos === "hidden" ? "on" : ""} title={layout.pos === "hidden" ? "Mostrar vista previa" : "Ocultar vista previa"} onClick={() => setLayout({ pos: layout.pos === "hidden" ? "right" : "hidden", max: false })}>{layout.pos === "hidden" ? <Eye size={14}/> : <EyeOff size={14}/>}</button>
      </div>
      {isWeb && <button className="secondary small" onClick={() => (entry ? setPublishing(true) : setError("Crea un index.html para publicar la app."))} title="Publicar e instalar como app"><Rocket size={14}/> Publicar</button>}
      <button className="primary small" onClick={run} title={isWeb ? "Ejecutar de nuevo la vista previa" : langInfo.runner === "board" ? "Simular la placa" : `Ejecutar (${langInfo.name})`}><Play size={14}/> {langInfo.runner === "board" ? "Simular" : "Ejecutar"}</button>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact onPlans={onPlans}/>
    <div ref={bodyRef} className={`mc-body${layout.side ? "" : " no-side"}${layout.sideRight ? " side-right" : ""}${side === "ai" ? " ai-side" : ""}`} style={{ ["--side" as string]: `${layout.sideW}px` }}>
      {layout.side && <aside className="mc-side">
        <div className="mc-side-head"><div className="seg mc-side-tabs"><button className={side === "files" ? "on" : ""} onClick={() => setSide("files")}><Files size={14}/> Archivos</button><button className={side === "ai" ? "on" : ""} onClick={() => setSide("ai")}><Sparkles size={14}/> Agente IA</button><button className={side === "tools" ? "on" : ""} onClick={() => setSide("tools")} title="Buscar, problemas, pendientes y cambios"><Wrench size={14}/> Herramientas</button></div>
          <button className="ghost small" onClick={wideSide} title={layout.sideW > 500 ? "Panel normal" : "Agrandar el panel (más sitio para escribir)"} aria-label="Cambiar el ancho del panel">{layout.sideW > 500 ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}</button>
          <button className="ghost small" onClick={() => setLayout({ sideRight: !layout.sideRight })} title={layout.sideRight ? "Mover el panel a la izquierda" : "Mover el panel a la derecha"} aria-label="Mover el panel"><ArrowLeftRight size={14}/></button></div>
        {side === "tools" ? <CodeTools files={files} saved={saved} onOpen={p => openFile(p)} onReplace={(next, note) => { void snapshot(uid, current.id, files, note).catch(() => undefined); setFiles(next); setRunKey(k => k + 1); }}/>
          : side === "files" ? <Explorer files={files} folders={folders} active={active} dirty={dirty} clip={clip} onUpload={(l, d) => void uploadFiles(l, d)} onOpen={openFile} onNewFile={newFile} onNewFolder={newFolder} onRename={rename} onDuplicate={duplicate} onDelete={remove} onCopy={setClip} onPaste={paste}/>
          : hasMonCode(plan) ? <CodeAgent projectId={current.id} plan={plan} files={files} logs={logs} mobile={layout.device === "mobile"} lang={lang} stdin={stdin} onLang={pickLang} onRun={setRunView} aiModel={aiModel} aiChoices={aiChoices} onAiModel={setAiModel}
              github={current.github ? { repo: current.github.repo, branch: current.github.branch } : undefined} onGithubPush={t => { setPushNote(t); setGithub(true); }} onApply={(next, note, snap) => {
              if (snap) void snapshot(uid, current.id, files, note).catch(() => undefined);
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
    {moncom && <MoncomPanel projectId={current.id} name={name} files={files} onClose={() => setMoncom(false)}/>}
    {github && <GithubPanel uid={uid} project={current} name={name} files={files} suggest={pushNote} onOpened={id => { loadedId.current = ""; setCurrentId(id); }} onClose={() => { setGithub(false); setPushNote(undefined); }}/>}
    {newOpen && <NewProject onCreate={(n, t) => void newProject(n, t)} onClose={() => setNewOpen(false)}/>}
    {history && <div className="modal-wrap" onClick={() => setHistory(null)}><div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="Historial">
      <div className="modal-head"><h2>Historial de «{name}»</h2><button className="ghost" onClick={() => setHistory(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <div className="modal-body">{!history.length ? <p className="muted">Todavía no hay versiones guardadas. Se guarda una antes de cada cambio de la IA y cuando pulsas «Guardar versión».</p>
        : history.map(h => <div key={h.id} className="row between kb-trash"><span><b>{h.note || "Versión"}</b> <small className="muted">· {h.at?.toDate().toLocaleString("es-GT")} · {Object.keys(h.files).length} archivos</small></span>
          <button className="secondary small" onClick={() => { if (!confirm("¿Restaurar esta versión? La actual se guarda en el historial.")) return; void snapshot(uid, current.id, files, "Antes de restaurar").catch(() => undefined); setFiles(h.files); setTabs(Object.keys(h.files).slice(0, 1)); setActive(Object.keys(h.files)[0] ?? ""); setHistory(null); run(); }}><RefreshCw size={13}/> Restaurar</button></div>)}
        <div className="row"><button className="secondary small" onClick={() => { void snapshot(uid, current.id, files, prompt("Nombre de la versión", "Versión manual") || "Versión manual").then(() => listHistory(uid, current.id)).then(setHistory).catch(setError); }}>Guardar versión ahora</button></div>
      </div></div></div>}
  </section>;
}
/**
 * Cabe en un proyecto (~750 KB): si no cabe, se dejan fuera primero los binarios más grandes entre `candidates`
 * (o entre todos). Nunca se deja fuera un texto: si los textos solos no caben, ok = false.
 */
function fitProject(map: Record<string, string>, candidates = Object.keys(map)): { ok: boolean; files: Record<string, string>; dropped: Skipped[] } {
  const out = { ...map }; const dropped: Skipped[] = [];
  const bins = candidates.filter(p => isBinaryContent(out[p] ?? "")).sort((a, b) => out[b].length - out[a].length);
  while (projectChars(out) > MAX_PROJECT_CHARS && bins.length) { const p = bins.shift()!; dropped.push({ path: p, reason: `no cabe en el proyecto (${binaryKind(out[p])} de ${sizeLabel(binarySize(out[p]))}); el proyecto guarda ~750 KB en total` }); delete out[p]; }
  return { ok: projectChars(out) <= MAX_PROJECT_CHARS, files: out, dropped };
}
/** Aviso claro de lo que entró, lo que no y por qué. */
function importNote(n: number, left: Skipped[], notes: string[], verb = "Se importaron"): string {
  return [`${verb} ${n} archivo(s).`, left.length ? `No entraron ${left.length}: ${left.slice(0, 6).map(s => `${s.path} (${s.reason})`).join("; ")}${left.length > 6 ? "…" : ""}.` : "",
    notes.length ? `Codificación: ${notes.slice(0, 4).join("; ")}.` : ""].filter(Boolean).join(" ");
}
/** Vista de un archivo binario: no se edita como texto (se rompería); se ve y se descarga tal cual. */
function BinaryView({ path, content, onDownload }: { path: string; content: string; onDownload: () => void }) {
  const kind = binaryKind(content); const mime = content.slice(5, content.indexOf(";"));
  return <div className="mc-binary">
    {mime.startsWith("image/") ? <img src={content} alt={path}/> : mime.startsWith("audio/") ? <audio controls src={content}/> : mime.startsWith("video/") ? <video controls src={content}/> : <File size={42}/>}
    <p><b>{path.split("/").pop()}</b> · {kind} · {sizeLabel(binarySize(content))}</p>
    <p className="tiny muted">Es un archivo binario: Mon Code lo guarda tal cual y no lo cambia. Úsalo en tu código por su ruta (<code>{path}</code>). El agente lo ve, pero no lo reescribe.</p>
    <button className="secondary small" onClick={onDownload}><Download size={13}/> Descargar</button>
  </div>;
}
/** Proyecto nuevo: nombre y plantilla (web, Python, Rust, Arduino, Raspberry Pi, Pico, C++, Java, Go…). */
function NewProject({ onCreate, onClose }: { onCreate: (name: string, template: string) => void; onClose: () => void }) {
  const [name, setName] = useState("Proyecto nuevo"); const [t, setT] = useState("web");
  const list = [{ id: "web", name: "Web", desc: "Página, app o juego en el navegador" }, ...TEMPLATES];
  return <div className="modal-wrap" onClick={onClose}><div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="Proyecto nuevo">
    <div className="modal-head"><h2>Proyecto nuevo</h2><button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body">
      <label className="field"><span>Nombre</span><input value={name} maxLength={60} onChange={e => setName(e.target.value)} autoFocus/></label>
      <p className="tiny muted">¿En qué lo vas a hacer? También puedes empezar en blanco y pedirle al agente «hazme en Rust…»: detecta el lenguaje solo.</p>
      <div className="mc-templates">{list.map(x => <button key={x.id} className={t === x.id ? "on" : ""} onClick={() => setT(x.id)}><b>{x.name}</b><small className="muted">{x.desc}</small></button>)}</div>
      <div className="row"><button className="primary small" onClick={() => onCreate(name.trim().slice(0, 60), t)}><Plus size={14}/> Crear</button><button className="ghost small" onClick={onClose}>Cancelar</button></div>
    </div></div></div>;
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
function Explorer(p: { files: Record<string, string>; folders: string[]; active: string; dirty: string[]; clip: string; onUpload: (l: File[], dir?: string) => void; onOpen: (f: string) => void; onNewFile: (d?: string) => void; onNewFolder: (d?: string) => void;
  onRename: (f: string) => void; onDuplicate: (f: string) => void; onDelete: (f: string) => void; onCopy: (f: string) => void; onPaste: (d: string) => void }) {
  const [q, setQ] = useState(""); const [closed, setClosed] = useState<string[]>([]);
  const t = q.trim().toLowerCase();
  const up = useRef<HTMLInputElement>(null); const upDir = useRef("");
  const list = Object.keys(p.files).filter(f => !t || f.toLowerCase().includes(t) || !isBinaryContent(p.files[f]) && p.files[f].toLowerCase().includes(t));
  const root = useMemo(() => tree(list, t ? [] : p.folders), [list.join("|"), p.folders.join("|"), t]); // eslint-disable-line react-hooks/exhaustive-deps
  const render = (n: Node, depth: number): React.ReactNode => n.kids.map(k => k.dir
    ? <div key={k.path}><div className="mc-node dir" style={{ paddingLeft: 8 + depth * 14 }} onClick={() => setClosed(c => (c.includes(k.path) ? c.filter(x => x !== k.path) : [...c, k.path]))}>
        {closed.includes(k.path) ? <ChevronRight size={13}/> : <ChevronDown size={13}/>}<Folder size={14}/><span>{k.name}</span>
        <span className="mc-acts" onClick={e => e.stopPropagation()}><button title="Archivo nuevo aquí" onClick={() => p.onNewFile(k.path)}><FilePlus size={12}/></button><button title="Subir archivos aquí" onClick={() => { upDir.current = k.path; up.current?.click(); }}><Upload size={12}/></button><button title="Carpeta nueva aquí" onClick={() => p.onNewFolder(k.path)}><FolderPlus size={12}/></button>{p.clip && <button title="Pegar aquí" onClick={() => p.onPaste(k.path)}>📋</button>}</span></div>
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
      <button className="ghost small" title="Subir archivos (cualquier tipo: código, imágenes, sonidos, datos…)" onClick={() => { upDir.current = ""; up.current?.click(); }}><Upload size={15}/></button>
      <input ref={up} type="file" multiple hidden onChange={e => { const l = Array.from(e.target.files ?? []); e.target.value = ""; if (l.length) p.onUpload(l, upDir.current); }}/>
      {p.clip && <button className="ghost small" title={`Pegar ${p.clip} en la raíz`} onClick={() => p.onPaste("")}>📋</button>}
    </div>
    <div className="mc-tree">{list.length ? render(root, 0) : <p className="muted tiny">Nada coincide.</p>}</div>
  </div>;
}
