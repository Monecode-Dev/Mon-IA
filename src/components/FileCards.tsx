import { isBinaryContent } from "../lib/projectFiles";
import { useEffect, useMemo, useRef, useState } from "react";
import { Code2, Download, Eye, FileArchive, FileAudio, FileCode2, FileDown, FileSpreadsheet, FileText, History, Maximize2, MessageSquarePlus, Pencil, Play, Presentation, Rocket, X } from "lucide-react";
import { sys, fmtTime } from "../lib/systems";
import { call } from "../lib/api";
import PublishDialog from "./PublishDialog";
import { CONVERTED, bytes, downloadBlob, exportDocx, exportPdf, exportPptx, exportXlsx, extOf, extractFiles, firstTable, realBlob, sizeLabel, toCsv, zipFiles, type ProjectFile } from "../lib/files";

/** Texto → audio narrado (MP3; WAV si el servidor solo pudo con Gemini). */
async function speakBlob(text: string): Promise<Blob> {
  const r = await call.speak(text);
  const bin = atob(r.audio); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: r.type });
}
const convert = (f: Pick<ProjectFile, "path" | "content">) => realBlob(f, speakBlob);
const KIND_LABEL: Record<string, string> = { pdf: "PDF", docx: "Word", pptx: "PowerPoint", xlsx: "Excel", mp3: "Audio MP3", wav: "Audio" };
const fileIcon = (ext: string) => ext === "mp3" || ext === "wav" ? <FileAudio size={18}/> : ext === "xlsx" || ext === "csv" ? <FileSpreadsheet size={18}/> : ext === "pptx" ? <Presentation size={18}/> : ext === "pdf" || ext === "docx" || ext === "txt" || ext === "md" ? <FileText size={18}/> : <FileCode2 size={18}/>;

/** Archivos que la IA entregó en su respuesta: descargar uno, verlo o bajar todo en ZIP. */
export interface ArtifactActions { signedIn: boolean; onLogin: () => void; onOpenInCode: (files: Record<string, string>, name: string) => void; onPlans: () => void }
/** Mon Artifacts: editar el artefacto de un mensaje, ver sus versiones y pedirle cambios a Mon. */
export interface ArtifactEdit { chatId: string; messageId: string; versions: { content: string; atMs: number; note?: string }[]; onAsk: (text: string) => void }
/** Límites de los artefactos del chat (lo más grande es trabajo de Mon Code). */
export const CHAT_ARTIFACT_MAX = 150_000;
/**
 * Tarjetas de archivos y artefacto en vivo. Por defecto lee los bloques ```ext:ruta del texto; también acepta la lista
 * de archivos directamente (`files`) y, para la vista previa, el proyecto completo (`projectFiles`).
 */
export function FileCards({ content = "", files: given, projectFiles, title = "Mi app", autoOpen = false, actions, edit }: { content?: string; files?: ProjectFile[]; projectFiles?: ProjectFile[]; title?: string; autoOpen?: boolean; actions?: ArtifactActions; edit?: ArtifactEdit }) {
  const files = useMemo(() => given ?? extractFiles(content), [given, content]);
  const runFiles = projectFiles ?? files;
  const [preview, setPreview] = useState<ProjectFile | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [one, setOne] = useState("");
  const [audio, setAudio] = useState<Record<string, string>>({});
  async function download(f: ProjectFile) {
    setOne(f.path); setErr("");
    try {
      const blob = await convert(f); let name = f.path.split("/").pop()!;
      if (blob.type === "audio/wav") name = name.replace(/\.mp3$/i, ".wav");
      if (blob.type.startsWith("audio/")) setAudio(a => ({ ...a, [f.path]: URL.createObjectURL(blob) }));
      downloadBlob(blob, name);
    } catch (e) { setErr(`No se pudo crear «${f.path}»: ${(e as Error).message}`); } finally { setOne(""); }
  }
  if (!files.length) return null;
  const total = files.reduce((s, f) => s + bytes(f.content), 0);
  const entry = runFiles.find(f => f.path === "index.html") ?? runFiles.find(f => /\.html?$/.test(f.path));
  return <>{entry && <Artifact entry={entry} files={runFiles} title={title} autoOpen={autoOpen} actions={actions} edit={edit} message={content}/>}<div className="file-cards">
    <div className="file-cards-head"><FileArchive size={15}/> <b>{files.length} archivo{files.length > 1 ? "s" : ""}</b> <span className="muted">· {sizeLabel(total)}</span>
      {<button className="secondary small" disabled={busy} onClick={() => { setBusy(true); setErr(""); zipFiles(files, files.length > 1 ? "proyecto-mon-ia" : "", convert).then(b => downloadBlob(b, "proyecto-mon-ia.zip")).catch(e => setErr((e as Error).message)).finally(() => setBusy(false)); }}>
        <FileArchive size={13}/> {busy ? "Creando ZIP…" : files.length > 1 ? "Descargar todo (.zip)" : "Descargar en .zip"}</button>}</div>
    {files.map(f => { const ext = extOf(f.path); return <div className="file-card" key={f.path}>
      {fileIcon(ext)}<div className="file-meta"><b title={f.path}>{f.path}</b><small className="muted">{KIND_LABEL[ext] ?? ext.toUpperCase()} · {CONVERTED.has(ext) ? (ext === "mp3" || ext === "wav" ? "se narra al descargar" : "se crea al descargar") : sizeLabel(bytes(f.content))}</small>
        {audio[f.path] && <audio className="file-audio" controls src={audio[f.path]}/>}</div>
      {(["html", "htm", "svg", "md", "txt", "css", "js", "json", "csv", "pdf", "docx", "pptx", "xlsx", "mp3", "wav", "ics", "srt", "log"].includes(ext)) && <button className="ghost small" onClick={() => setPreview(f)} aria-label={`Ver ${f.path}`} title={CONVERTED.has(ext) ? "Ver el contenido" : "Ver"}><Eye size={14}/></button>}
      <button className={CONVERTED.has(ext) ? "secondary small" : "ghost small"} disabled={one === f.path} onClick={() => void download(f)} aria-label={`Descargar ${f.path}`}>
        {one === f.path ? (ext === "mp3" || ext === "wav" ? "Creando audio…" : "Creando…") : <><Download size={14}/>{CONVERTED.has(ext) ? ` ${KIND_LABEL[ext]}` : ""}</>}</button>
    </div>; })}
    {err && <small className="warn">{err}</small>}
    {preview && <Preview file={preview} files={files} onClose={() => setPreview(null)}/>}
  </div></>;
}

/** Artefacto: la app o el juego que creó la IA, funcionando dentro del chat (aislado). */
function Artifact({ entry, files, title, autoOpen, actions, edit, message = "" }: { entry: ProjectFile; files: ProjectFile[]; title: string; autoOpen: boolean; actions?: ArtifactActions; edit?: ArtifactEdit; message?: string }) {
  const [open, setOpen] = useState(autoOpen); const [run, setRun] = useState(0); const [full, setFull] = useState(false); const [publish, setPublish] = useState(false);
  const [draft, setDraft] = useState<string | null>(null); const [tried, setTried] = useState<string | null>(null); const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  const [showVersions, setShowVersions] = useState(false); const [ask, setAsk] = useState<string | null>(null);
  const html = useMemo(() => bundleHtml(tried !== null ? { ...entry, content: tried } : entry, files), [entry, files, tried]);
  const map = () => Object.fromEntries(files.map(f => [f.path, f.content]));
  // En el chat: un solo archivo y no muy grande. Lo demás se edita y se publica desde Mon Code.
  const big = files.length > 1 || html.length > CHAT_ARTIFACT_MAX;
  const canEdit = !!edit && !big && message.includes(entry.content);
  async function saveDraft() {
    if (draft === null || !edit) return;
    const i = message.indexOf(entry.content); if (i < 0) { setErr("No encontré el código en el mensaje. Ábrelo en Mon Code para editarlo."); return; }
    setBusy("save"); setErr("");
    try { await sys.artifact(edit.chatId, edit.messageId, "save", { content: message.slice(0, i) + draft + message.slice(i + entry.content.length), note: "Edición a mano" }); setDraft(null); setTried(null); setRun(r => r + 1); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  }
  async function restore(index: number) {
    if (!edit) return;
    setBusy(`v${index}`); setErr("");
    try { await sys.artifact(edit.chatId, edit.messageId, "restore", { index }); setShowVersions(false); setTried(null); setRun(r => r + 1); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  }
  const frame = (cls: string) => <iframe key={run} className={cls} title={`Artefacto: ${title}`} sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={html}/>;
  return <div className="artifact">
    <div className="artifact-head"><Play size={14}/><b>Artefacto</b><span className="muted tiny">· {entry.path}{files.length > 1 ? ` + ${files.length - 1} archivo(s)` : ""}</span><span className="spacer"/>
      {open ? <>
        <button className="ghost small" onClick={() => setRun(r => r + 1)} title="Reiniciar">↻</button>
        <button className="ghost small" onClick={() => setFull(true)} title="Pantalla completa" aria-label="Pantalla completa"><Maximize2 size={14}/></button>
      </> : <button className="secondary small" onClick={() => setOpen(true)}><Play size={13}/> Ver en vivo</button>}
    </div>
    {open && <div className={draft !== null ? "artifact-split" : ""}>
      {draft !== null && <div className="artifact-editor">
        <textarea value={draft} onChange={e => setDraft(e.target.value)} spellCheck={false} aria-label={`Código de ${entry.path}`}/>
        <div className="row"><button className="secondary small" onClick={() => { setTried(draft); setRun(r => r + 1); }}><Play size={13}/> Probar</button>
          <button className="primary small" disabled={busy === "save" || draft === entry.content} onClick={() => void saveDraft()}>{busy === "save" ? "Guardando…" : "Guardar versión"}</button>
          <button className="ghost small" onClick={() => { setDraft(null); setTried(null); setRun(r => r + 1); }}>Cancelar</button></div>
      </div>}
      {frame("artifact-frame")}
    </div>}
    {ask !== null && edit && <div className="artifact-ask"><input autoFocus value={ask} onChange={e => setAsk(e.target.value)} placeholder="Ejemplo: que el fondo sea azul y que tenga sonido al ganar"
      onKeyDown={e => { if (e.key === "Enter" && ask.trim()) { edit.onAsk(`Cambia el artefacto «${entry.path}»: ${ask.trim()}`); setAsk(null); } if (e.key === "Escape") setAsk(null); }}/>
      <button className="primary small" disabled={!ask.trim()} onClick={() => { edit.onAsk(`Cambia el artefacto «${entry.path}»: ${ask.trim()}`); setAsk(null); }}>Pedir</button>
      <button className="ghost small" onClick={() => setAsk(null)} aria-label="Cancelar"><X size={13}/></button></div>}
    {showVersions && edit && <div className="artifact-versions"><b>Versiones anteriores</b>
      {!edit.versions.length ? <small className="muted">Todavía no hay versiones anteriores. Se guardan cuando editas o vuelves a una.</small>
        : [...edit.versions].map((v, i) => ({ v, i })).reverse().map(({ v, i }) => <div key={i} className="row between"><span className="tiny">{fmtTime(v.atMs)} · {v.note ?? "Versión"}</span>
          <button className="secondary small" disabled={!!busy} onClick={() => void restore(i)}>{busy === `v${i}` ? "Volviendo…" : "Volver a esta"}</button></div>)}</div>}
    {err && <small className="warn">{err}</small>}
    {actions && <div className="artifact-actions">
      {canEdit && draft === null && <button className="secondary small" onClick={() => { setOpen(true); setDraft(entry.content); }}><Pencil size={13}/> Editar código</button>}
      {canEdit && <button className="secondary small" onClick={() => setAsk("")}><MessageSquarePlus size={13}/> Pedir un cambio</button>}
      {canEdit && <button className="ghost small" onClick={() => setShowVersions(v => !v)}><History size={13}/> Versiones{edit!.versions.length ? ` (${edit!.versions.length})` : ""}</button>}
      <button className="secondary small" onClick={() => (actions.signedIn ? actions.onOpenInCode(map(), title) : actions.onLogin())}><Code2 size={13}/> Abrir en Mon Code</button>
      {!big ? <button className="secondary small" onClick={() => (actions.signedIn ? setPublish(true) : actions.onLogin())}><Rocket size={13}/> Publicar en Apps y juegos</button>
        : <small className="muted tiny">Este proyecto es grande o tiene varios archivos: edítalo y publícalo desde Mon Code.</small>}
    </div>}
    {full && <div className="modal-wrap" onClick={() => setFull(false)}><div className="code-big" onClick={e => e.stopPropagation()}>
      <button className="ghost code-big-close" onClick={() => setFull(false)} aria-label="Cerrar"><X size={18}/></button>{frame("code-frame")}</div></div>}
    {publish && <PublishDialog html={html} files={map()} name={title} onClose={() => setPublish(false)} onPlans={actions?.onPlans}/>}
  </div>;
}

/** Vista previa aislada: el HTML corre en un marco sin acceso a tu sesión (sandbox sin «allow-same-origin»). */
function Preview({ file, files, onClose }: { file: ProjectFile; files: ProjectFile[]; onClose: () => void }) {
  const html = ["html", "htm"].includes(extOf(file.path)) ? bundleHtml(file, files) : extOf(file.path) === "svg" ? file.content : null;
  return <div className="modal-wrap" onClick={onClose}><div className="modal file-preview" onClick={e => e.stopPropagation()} role="dialog" aria-label={`Vista previa de ${file.path}`}>
    <div className="modal-head"><h2>{file.path}</h2><button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    {html !== null ? <iframe title={file.path} sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={html}/> : <pre className="file-text">{file.content}</pre>}
  </div></div>;
}

/** Une un HTML con sus CSS/JS del mismo proyecto (rutas relativas) para verlo sin servidor. */
export function bundleHtml(entry: Pick<ProjectFile, "path" | "content">, files: Pick<ProjectFile, "path" | "content">[]): string {
  const dir = entry.path.includes("/") ? entry.path.slice(0, entry.path.lastIndexOf("/") + 1) : "";
  const find = (ref: string) => {
    if (/^(https?:|data:|\/\/)/i.test(ref)) return null;
    const parts = (dir + ref.replace(/^\.\//, "")).split("/"); const out: string[] = [];
    for (const p of parts) { if (p === "..") out.pop(); else if (p && p !== ".") out.push(p); }
    return files.find(f => f.path === out.join("/")) ?? null;
  };
  // Imágenes, sonidos y fuentes del proyecto (guardados como data URL): se ponen dentro de la página para que la vista previa los vea.
  const bins = files.filter(f => isBinaryContent(f.content));
  const asset = (ref: string, from = dir) => {
    if (!bins.length || /^(https?:|data:|\/\/|#)/i.test(ref)) return null;
    const clean = ref.split(/[?#]/)[0]; const parts = (from + clean.replace(/^\.\//, "")).split("/"); const out: string[] = [];
    for (const p of parts) { if (p === "..") out.pop(); else if (p && p !== ".") out.push(p); }
    return bins.find(f => f.path === out.join("/"))?.content ?? null;
  };
  const inCss = (css: string, from: string) => bins.length ? css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, _q, u) => { const d = asset(u, from); return d ? `url("${d}")` : m; }) : css;
  const inJs = (js: string) => bins.length ? js.replace(/(["'`])((?:\.{0,2}\/)?[\w\-./ ]+\.[A-Za-z0-9]{2,5})\1/g, (m, q, u) => { const d = asset(u); return d ? `${q}${d}${q}` : m; }) : js;
  const dirOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");
  const html = entry.content
    .replace(/<link\b[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (m, href) => { const f = find(href); return f ? `<style data-file="${f.path}">\n${inCss(f.content, dirOf(f.path))}\n</style>` : m; })
    .replace(/<script\b([^>]*)src=["']([^"']+\.m?js)["']([^>]*)><\/script>/gi, (m, a, src, b) => { const f = find(src); return f ? `<script${a}${b} data-file="${f.path}">\n${inJs(f.content).replace(/<\/script>/gi, "<\\/script>")}\n</script>` : m; });
  if (!bins.length) return html;
  return html
    .replace(/(<(?:img|audio|video|source|track|input|embed|link)\b[^>]*?\s(?:src|href|poster)=)(["'])([^"']+)\2/gi, (m, pre, q, u) => { const d = asset(u); return d ? `${pre}${q}${d}${q}` : m; })
    .replace(/<style\b(?![^>]*data-file)([^>]*)>([\s\S]*?)<\/style>/gi, (_m, a, css) => `<style${a}>${inCss(css, dir)}</style>`)
    .replace(/<script\b(?![^>]*\bsrc=)(?![^>]*data-file)([^>]*)>([\s\S]*?)<\/script>/gi, (_m, a, js) => `<script${a}>${inJs(js)}</script>`);
}

/** Menú para exportar una respuesta: PDF, Word, PowerPoint, Markdown, texto y, si hay tabla, CSV y Excel. */
export function ExportMenu({ content, title }: { content: string; title: string }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(""); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const c = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", c); return () => document.removeEventListener("mousedown", c); }, [open]);
  const table = useMemo(() => (open ? firstTable(content) : null), [open, content]);
  const name = title.replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 40).replace(/\s+/g, "-") || "respuesta-mon-ia";
  async function run(kind: string) {
    setBusy(kind);
    try {
      const blob = kind === "pdf" ? await exportPdf(content, title) : kind === "docx" ? await exportDocx(content, title) : kind === "pptx" ? await exportPptx(content, title)
        : kind === "xlsx" ? await exportXlsx(table!) : kind === "csv" ? new Blob([toCsv(table!)], { type: "text/csv;charset=utf-8" })
        : new Blob([kind === "md" ? content : content.replace(/[*_`#>]/g, "")], { type: kind === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" });
      downloadBlob(blob, `${name}.${kind}`); setOpen(false);
    } catch (e) { alert(`No se pudo crear el archivo: ${(e as Error).message}`); } finally { setBusy(""); }
  }
  const opts: [string, string][] = [["pdf", "PDF"], ["docx", "Word (.docx)"], ["pptx", "PowerPoint (.pptx)"], ["md", "Markdown (.md)"], ["txt", "Texto (.txt)"], ...(table ? [["xlsx", "Excel (.xlsx) — tabla"], ["csv", "CSV — tabla"]] as [string, string][] : [])];
  return <div className="model-menu export-menu" ref={ref}>
    <button className="ghost small" title="Descargar como archivo" aria-label="Descargar como archivo" aria-expanded={open} onClick={() => setOpen(o => !o)}><FileDown size={14}/></button>
    {open && <div className="model-pop export-pop" role="menu">{opts.map(([k, l]) => <button key={k} role="menuitem" className="model-opt" disabled={!!busy} onClick={() => void run(k)}>
      <FileText size={15}/><span className="mo-text"><b>{busy === k ? "Creando…" : l}</b></span></button>)}</div>}
  </div>;
}
