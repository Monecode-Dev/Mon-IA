import { useEffect, useMemo, useRef, useState } from "react";
import { Code2, Download, Eye, FileArchive, FileCode2, FileDown, FileText, Maximize2, Play, Rocket, X } from "lucide-react";
import PublishDialog from "./PublishDialog";
import { bytes, downloadBlob, exportDocx, exportPdf, exportPptx, exportXlsx, extOf, extractFiles, fileBlob, firstTable, sizeLabel, toCsv, zipFiles, type ProjectFile } from "../lib/files";

/** Archivos que la IA entregó en su respuesta: descargar uno, verlo o bajar todo en ZIP. */
export interface ArtifactActions { signedIn: boolean; onLogin: () => void; onOpenInCode: (files: Record<string, string>, name: string) => void; onPlans: () => void }
/**
 * Tarjetas de archivos y artefacto en vivo. Por defecto lee los bloques ```ext:ruta del texto; también acepta la lista
 * de archivos directamente (`files`) y, para la vista previa, el proyecto completo (`projectFiles`).
 */
export function FileCards({ content = "", files: given, projectFiles, title = "Mi app", autoOpen = false, actions }: { content?: string; files?: ProjectFile[]; projectFiles?: ProjectFile[]; title?: string; autoOpen?: boolean; actions?: ArtifactActions }) {
  const files = useMemo(() => given ?? extractFiles(content), [given, content]);
  const runFiles = projectFiles ?? files;
  const [preview, setPreview] = useState<ProjectFile | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  if (!files.length) return null;
  const total = files.reduce((s, f) => s + bytes(f.content), 0);
  const entry = runFiles.find(f => f.path === "index.html") ?? runFiles.find(f => /\.html?$/.test(f.path));
  return <>{entry && <Artifact entry={entry} files={runFiles} title={title} autoOpen={autoOpen} actions={actions}/>}<div className="file-cards">
    <div className="file-cards-head"><FileArchive size={15}/> <b>{files.length} archivo{files.length > 1 ? "s" : ""}</b> <span className="muted">· {sizeLabel(total)}</span>
      {files.length > 1 && <button className="secondary small" disabled={busy} onClick={() => { setBusy(true); setErr(""); zipFiles(files, "proyecto-mon-ia").then(b => downloadBlob(b, "proyecto-mon-ia.zip")).catch(e => setErr((e as Error).message)).finally(() => setBusy(false)); }}>
        <Download size={13}/> {busy ? "Creando ZIP…" : "Descargar todo (.zip)"}</button>}</div>
    {files.map(f => <div className="file-card" key={f.path}>
      <FileCode2 size={18}/><div className="file-meta"><b title={f.path}>{f.path}</b><small className="muted">{extOf(f.path).toUpperCase()} · {sizeLabel(bytes(f.content))}</small></div>
      {(["html", "htm", "svg", "md", "txt", "css", "js", "json", "csv"].includes(extOf(f.path))) && <button className="ghost small" onClick={() => setPreview(f)} aria-label={`Ver ${f.path}`}><Eye size={14}/></button>}
      <button className="ghost small" onClick={() => downloadBlob(fileBlob(f), f.path.split("/").pop()!)} aria-label={`Descargar ${f.path}`}><Download size={14}/></button>
    </div>)}
    {err && <small className="warn">{err}</small>}
    {preview && <Preview file={preview} files={files} onClose={() => setPreview(null)}/>}
  </div></>;
}

/** Artefacto: la app o el juego que creó la IA, funcionando dentro del chat (aislado). */
function Artifact({ entry, files, title, autoOpen, actions }: { entry: ProjectFile; files: ProjectFile[]; title: string; autoOpen: boolean; actions?: ArtifactActions }) {
  const [open, setOpen] = useState(autoOpen); const [run, setRun] = useState(0); const [full, setFull] = useState(false); const [publish, setPublish] = useState(false);
  const html = useMemo(() => bundleHtml(entry, files), [entry, files]);
  const map = () => Object.fromEntries(files.map(f => [f.path, f.content]));
  const frame = (cls: string) => <iframe key={run} className={cls} title={`Artefacto: ${title}`} sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={html}/>;
  return <div className="artifact">
    <div className="artifact-head"><Play size={14}/><b>Artefacto</b><span className="muted tiny">· {entry.path}{files.length > 1 ? ` + ${files.length - 1} archivo(s)` : ""}</span><span className="spacer"/>
      {open ? <>
        <button className="ghost small" onClick={() => setRun(r => r + 1)} title="Reiniciar">↻</button>
        <button className="ghost small" onClick={() => setFull(true)} title="Pantalla completa" aria-label="Pantalla completa"><Maximize2 size={14}/></button>
      </> : <button className="secondary small" onClick={() => setOpen(true)}><Play size={13}/> Ver en vivo</button>}
    </div>
    {open && frame("artifact-frame")}
    {actions && <div className="artifact-actions">
      <button className="secondary small" onClick={() => (actions.signedIn ? actions.onOpenInCode(map(), title) : actions.onLogin())}><Code2 size={13}/> Abrir en Mon Code</button>
      <button className="secondary small" onClick={() => (actions.signedIn ? setPublish(true) : actions.onLogin())}><Rocket size={13}/> Publicar e instalar</button>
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
  return entry.content
    .replace(/<link\b[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (m, href) => { const f = find(href); return f ? `<style data-file="${f.path}">\n${f.content}\n</style>` : m; })
    .replace(/<script\b([^>]*)src=["']([^"']+\.m?js)["']([^>]*)><\/script>/gi, (m, a, src, b) => { const f = find(src); return f ? `<script${a}${b} data-file="${f.path}">\n${f.content.replace(/<\/script>/gi, "<\\/script>")}\n</script>` : m; });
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
