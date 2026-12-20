// Codemon Mirror · Empacar: convierte un juego o app en una PWA instalable (ZIP), en un solo archivo HTML o en un
// paquete para Android con PWABuilder, y le añade el Mon SDK (guardado, controles, sonidos, logros e IA de Mon IA).
import { useEffect, useMemo, useState } from "react";
import { Download, FileCode2, Image as ImageIcon, Loader2, Package, RefreshCw, Smartphone, Upload } from "lucide-react";
import { downloadBlob, sizeLabel } from "../../lib/files";
import { freshImport } from "../../lib/freshImport";
import { idbAll } from "../../lib/mirrorStore";
import { ANDROID_GUIDE, SDK_DOC, SDK_DTS, SDK_VERSION, injectSdk, inspectProject, monSdk, slugOf } from "../../lib/mirrorSdk";
import { buildPwa, iconDataUrl, iconSet, type IconOptions, type PwaOptions } from "../../lib/pwa";
import { dataUrlToBytes, decodeText, isBinaryContent, bytesToDataUrl, mimeFor, projectPath } from "../../lib/projectFiles";
import { bundleHtml } from "../FileCards";
import ErrorCard from "../ErrorCard";
import type { MirrorProject } from "./MirrorCode";

export default function MirrorPack({ initial, onPlans }: { initial: MirrorProject | null; onPlans: () => void }) {
  const [projects, setProjects] = useState<MirrorProject[]>([]);
  const [src, setSrc] = useState<MirrorProject | null>(initial);
  const [opt, setOpt] = useState<PwaOptions>({ name: initial?.name ?? "Mi juego", color: "#5b5bf5", background: "#0b1430", display: "standalone", description: "" });
  const [icon, setIcon] = useState<IconOptions>({ kind: "emoji", value: "🎮", color: "#5b5bf5" });
  const [sdk, setSdk] = useState(true); const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [done, setDone] = useState("");
  const [previewKey, setPreviewKey] = useState(0);

  useEffect(() => { void idbAll<MirrorProject>("code").then(l => setProjects(l.filter(p => p?.files).sort((a, b) => b.updatedAt - a.updatedAt))).catch(() => undefined); }, []);
  useEffect(() => { if (initial) { setSrc(initial); setOpt(o => ({ ...o, name: initial.name })); } }, [initial]);
  useEffect(() => { setIcon(i => ({ ...i, color: opt.color })); }, [opt.color]);

  const info = useMemo(() => (src ? inspectProject(src.files, src.name) : null), [src]);
  const appId = slugOf(opt.name);
  const withSdk = (files: Record<string, string>): Record<string, string> => {
    if (!sdk) return files;
    const html = info?.html; if (!html) return files;
    return { ...files, [html]: injectSdk(files[html]), "mon-sdk.js": monSdk(appId), "mon-sdk.d.ts": SDK_DTS, "MON-SDK.md": SDK_DOC };
  };
  const single = useMemo(() => {
    if (!src || !info?.html) return "";
    const all = Object.entries(src.files).map(([path, content]) => ({ path, content }));
    const html = bundleHtml({ path: info.html, content: src.files[info.html] }, all);
    return sdk ? injectSdk(html, monSdk(appId)) : html;
  }, [src, info, sdk, appId, previewKey]);
  const iconPreview = useMemo(() => { try { return iconDataUrl(icon, 128); } catch { return ""; } }, [icon]);

  const pickUpload = async (list: FileList | null) => {
    if (!list?.length) return; setError(null); setBusy("Leyendo…");
    try {
      const f = list[0];
      if (/\.zip$/i.test(f.name)) {
        const { default: JSZip } = await freshImport(() => import("jszip"));
        const zip = await JSZip.loadAsync(f); const entries = Object.values(zip.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|node_modules|\.git)\//.test(e.name));
        const tops = new Set(entries.map(e => e.name.split("/")[0])); const prefix = tops.size === 1 && entries.every(e => e.name.includes("/")) ? `${[...tops][0]}/` : "";
        const files: Record<string, string> = {};
        for (const e of entries.slice(0, 5000)) {
          const r = projectPath(e.name.slice(prefix.length)); if (!r.path) continue; const bytes = await e.async("uint8array");
          const t = /\.(png|jpe?g|gif|webp|ico|mp3|wav|ogg|mp4|webm|woff2?|ttf|glb|wasm)$/i.test(r.path) ? null : decodeText(bytes);
          files[r.path] = t ? t.text : bytesToDataUrl(bytes, mimeFor(r.path));
        }
        setSrc({ id: "zip", name: f.name.replace(/\.zip$/i, ""), files, updatedAt: Date.now() }); setOpt(o => ({ ...o, name: f.name.replace(/\.zip$/i, "") }));
      } else if (/\.html?$/i.test(f.name)) {
        setSrc({ id: "html", name: f.name.replace(/\.html?$/i, ""), files: { "index.html": await f.text() }, updatedAt: Date.now() }); setOpt(o => ({ ...o, name: f.name.replace(/\.html?$/i, "") }));
      } else throw new Error("Sube un archivo .zip con tu proyecto o un .html.");
      setDone("");
    } catch (e) { setError(e); } finally { setBusy(""); }
  };
  const pickIconImage = async (f: File | undefined) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = await new Promise<HTMLImageElement | null>(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = url; });
    if (!img) { setError("No pude abrir esa imagen."); return; }
    setIcon(i => ({ ...i, kind: "image", image: img }));
  };

  const packPwa = async (android: boolean) => {
    if (!src || !info?.html) return; setBusy("Empacando…"); setError(null); setDone("");
    try {
      const { default: JSZip } = await freshImport(() => import("jszip"));
      const zip = new JSZip(); const root = zip.folder(appId)!;
      const files = buildPwa(withSdk(src.files), { ...opt, shortName: opt.shortName || opt.name.slice(0, 12) });
      if (android) files["ANDROID.txt"] = ANDROID_GUIDE(opt.name);
      for (const [p, c] of Object.entries(files)) root.file(p, isBinaryContent(c) ? dataUrlToBytes(c) : c);
      for (const [p, b] of Object.entries(await iconSet(icon))) root.file(p, b);
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      downloadBlob(blob, `${appId}${android ? "-android" : "-pwa"}.zip`);
      setDone(android ? `Listo (${sizeLabel(blob.size)}). Publica la carpeta y sigue ANDROID.txt para sacar el APK con PWABuilder.` : `Listo (${sizeLabel(blob.size)}). Sube la carpeta a Netlify Drop, Vercel o GitHub Pages; LEEME.txt trae los pasos.`);
    } catch (e) { setError(e); } finally { setBusy(""); }
  };
  const packHtml = () => {
    if (!single) return;
    const blob = new Blob([single], { type: "text/html" }); downloadBlob(blob, `${appId}.html`);
    setDone(`Listo: un solo archivo de ${sizeLabel(blob.size)} con todo adentro. Se abre con doble clic en cualquier navegador.`);
  };
  const packSdk = async () => {
    const { default: JSZip } = await freshImport(() => import("jszip"));
    const zip = new JSZip(); zip.file("mon-sdk.js", monSdk(appId)); zip.file("mon-sdk.d.ts", SDK_DTS); zip.file("MON-SDK.md", SDK_DOC);
    downloadBlob(await zip.generateAsync({ type: "blob" }), `mon-sdk-${SDK_VERSION}.zip`);
  };

  return <div className="mirror-pack">
    <div className="mirror-video-grid">
      <div className="mirror-stage">
        <div className="panel mirror-card">
          <h3><Package size={15}/> ¿Qué quieres empacar?</h3>
          <div className="row wrap">
            <select value={src?.id ?? ""} onChange={e => { const p = projects.find(x => x.id === e.target.value); if (p) { setSrc(p); setOpt(o => ({ ...o, name: p.name })); setDone(""); } }} aria-label="Proyecto">
              <option value="" disabled>Elige un proyecto de Código</option>
              {src && !projects.some(p => p.id === src.id) && <option value={src.id}>{src.name}</option>}
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <label className="secondary file-btn"><Upload size={14}/> Subir ZIP o HTML<input type="file" accept=".zip,.html,.htm" hidden onChange={e => { void pickUpload(e.target.files); e.target.value = ""; }}/></label>
          </div>
          {info && <ul className="tiny mirror-checks">
            <li>{info.files} archivos · {sizeLabel(info.size)} · entrada: {info.html ?? "falta"}</li>
            <li>{info.usesSdk ? "Ya usa el Mon SDK." : "No usa el Mon SDK todavía (se puede agregar igual)."}</li>
            {info.usesMonIA && <li>Usa la IA de Mon IA: funciona cuando la app se abre dentro de Mon IA; fuera muestra un aviso.</li>}
            {info.warnings.map(w => <li key={w} className="warn">{w}</li>)}
          </ul>}
        </div>
        {single ? <div className="mirror-screen mirror-pack-preview">
          <iframe key={previewKey} title="Vista previa de la app" sandbox="allow-scripts allow-pointer-lock" srcDoc={single}/>
        </div> : <div className="mirror-screen mirror-pack-preview"><div className="mirror-empty"><Package size={30}/><b>La vista previa aparecerá aquí</b><span>Elige un proyecto de Código o sube un ZIP.</span></div></div>}
        {single && <button className="ghost small" onClick={() => setPreviewKey(k => k + 1)}><RefreshCw size={13}/> Reiniciar vista previa</button>}
      </div>

      <aside className="mirror-side">
        <div className="panel mirror-card">
          <h3>Nombre e ícono</h3>
          <label className="mirror-field"><span>Nombre</span><input value={opt.name} maxLength={45} onChange={e => setOpt({ ...opt, name: e.target.value })}/></label>
          <label className="mirror-field"><span>Nombre corto (debajo del ícono)</span><input value={opt.shortName ?? ""} maxLength={12} placeholder={opt.name.slice(0, 12)} onChange={e => setOpt({ ...opt, shortName: e.target.value })}/></label>
          <label className="mirror-field"><span>Descripción</span><input value={opt.description ?? ""} maxLength={120} onChange={e => setOpt({ ...opt, description: e.target.value })}/></label>
          <div className="row wrap">
            <label className="mirror-check"><input type="color" value={opt.color} onChange={e => setOpt({ ...opt, color: e.target.value })} aria-label="Color principal"/> Color</label>
            <label className="mirror-check"><input type="color" value={opt.background ?? "#000000"} onChange={e => setOpt({ ...opt, background: e.target.value })} aria-label="Fondo al abrir"/> Fondo al abrir</label>
            <select value={opt.display} onChange={e => setOpt({ ...opt, display: e.target.value as PwaOptions["display"] })} aria-label="Pantalla"><option value="standalone">Ventana de app</option><option value="fullscreen">Pantalla completa (juegos)</option></select>
          </div>
          <div className="mirror-icon-row">
            {iconPreview && <img src={iconPreview} alt="Ícono" width={64} height={64}/>}
            <div className="row wrap">
              <select value={icon.kind} onChange={e => setIcon({ ...icon, kind: e.target.value as IconOptions["kind"] })} aria-label="Tipo de ícono"><option value="emoji">Emoji</option><option value="letter">Letras</option><option value="image" disabled={!icon.image}>Imagen</option></select>
              {icon.kind !== "image" && <input className="mirror-icon-value" value={icon.value} maxLength={icon.kind === "emoji" ? 4 : 2} onChange={e => setIcon({ ...icon, value: e.target.value })} aria-label="Emoji o letras del ícono"/>}
              <label className="ghost small file-btn"><ImageIcon size={13}/> Imagen<input type="file" accept="image/*" hidden onChange={e => { void pickIconImage(e.target.files?.[0]); e.target.value = ""; }}/></label>
            </div>
          </div>
          <label className="mirror-check"><input type="checkbox" checked={sdk} onChange={e => setSdk(e.target.checked)}/> Incluir Mon SDK {SDK_VERSION}</label>
        </div>

        <div className="panel mirror-card">
          <h3><Download size={15}/> Descargar</h3>
          <button className="primary full" disabled={!info?.html || !!busy} onClick={() => void packPwa(false)}><Package size={14}/> App instalable (PWA, .zip)</button>
          <button className="secondary full" disabled={!info?.html || !!busy} onClick={() => void packPwa(true)}><Smartphone size={14}/> Para Android (PWA + guía de APK)</button>
          <button className="secondary full" disabled={!single || !!busy} onClick={packHtml}><FileCode2 size={14}/> Un solo archivo HTML</button>
          <button className="ghost small" onClick={() => void packSdk()}><Download size={13}/> Solo el Mon SDK (para usarlo en otro proyecto)</button>
          {busy && <p className="tiny muted"><Loader2 size={12} className="spin"/> {busy}</p>}
          {done && <p className="tiny mirror-note">{done}</p>}
          <p className="tiny muted">Todo se arma en tu navegador y es gratis. La PWA funciona sin internet y se puede instalar en computadora, Android e iPhone.</p>
        </div>

        <details className="panel mirror-card"><summary><b>Qué trae el Mon SDK</b></summary>
          <ul className="tiny mirror-checks">
            <li><code>Mon.save / Mon.load</code>: guardar partidas.</li>
            <li><code>Mon.input</code>: teclado, mando y toque con un mismo código.</li>
            <li><code>Mon.loop</code>: bucle de juego estable que se pausa solo.</li>
            <li><code>Mon.sfx</code>, <code>Mon.achievements</code>, <code>Mon.scores</code>: sonidos, logros y récords.</li>
            <li><code>Mon.toast</code>, <code>Mon.vibrate</code>, <code>Mon.fullscreen</code>, <code>Mon.share</code>.</li>
            <li><code>Mon.ai</code>: la IA de Mon IA cuando la app corre dentro de Mon IA.</li>
          </ul>
        </details>
      </aside>
    </div>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
  </div>;
}
