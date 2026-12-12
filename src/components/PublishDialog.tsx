import { useEffect, useMemo, useRef, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { Check, Copy, Download, ExternalLink, ImagePlus, Rocket, Sparkles, Trash2, X } from "lucide-react";
import { iconDataUrl, zipPwa, type IconOptions } from "../lib/pwa";
import { downloadBlob } from "../lib/files";
import { auth, db } from "../lib/firebase";
import { call, type AppCategory } from "../lib/api";
import { slugify, validSlug } from "../lib/pubs";
import ErrorCard from "./ErrorCard";

const COLORS = ["#2a8cff", "#0b1430", "#10a36b", "#7c5cff", "#e03d8f", "#e8700f", "#111111"];
const EMOJIS = ["⭐", "🎮", "🐰", "🚀", "🧠", "🎨", "🎵", "📚", "⚽", "🐉", "🍕", "💡", "🧮", "🌎", "🔥", "💎"];
/** Publica un HTML como app instalable con su propio enlace (/a/{id}). */
export default function PublishDialog({ html, files, name: initialName, source, onClose, onPlans, aiModel = "", aiChoices = [], usesAi = false, onAiModel }: { html: string; files?: Record<string, string>; name: string; source?: string; onClose: () => void; onPlans?: () => void;
  /** IA de la app (window.MonIA): modelo del proyecto, modelos del plan y si el código la usa. */
  aiModel?: string; aiChoices?: string[]; usesAi?: boolean; onAiModel?: (m: string) => void }) {
  const showAi = !!onAiModel && (usesAi || !!aiModel);
  const [aiOn, setAiOn] = useState(true); const [aiCap, setAiCap] = useState(50);
  const [name, setName] = useState(initialName.slice(0, 40)); const [color, setColor] = useState(COLORS[0]); const [display, setDisplay] = useState<"standalone" | "fullscreen">("standalone");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [url, setUrl] = useState(""); const [copied, setCopied] = useState(false);
  const [mine, setMine] = useState<{ id: string; name: string; size: number; source: string }[]>([]);
  // Nombre del enlace (/a/nombre): corto, fácil de buscar y único.
  const [slug, setSlug] = useState(() => slugify(initialName) || "mi-app"); const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<{ s: "idle" | "checking" | "ok" | "taken" | "bad"; suggestion?: string }>({ s: "idle" });
  const [listed, setListed] = useState(true); const [category, setCategory] = useState<AppCategory>("juego");
  const current = useMemo(() => (source ? mine.find(a => a.source === source) : undefined), [mine, source]);
  useEffect(() => { if (current && validSlug(current.id) && !slugTouched) setSlug(current.id); }, [current, slugTouched]);
  useEffect(() => {
    if (!validSlug(slug)) { setSlugState({ s: "bad" }); return; }
    if (!auth?.currentUser) { setSlugState({ s: "idle" }); return; }
    setSlugState({ s: "checking" });
    const t = setTimeout(() => { void call.checkAppSlug(slug, source).then(r => setSlugState(r.ok ? { s: "ok" } : { s: r.reason === "bad" ? "bad" : "taken", suggestion: r.suggestion })).catch(() => setSlugState({ s: "idle" })); }, 450);
    return () => clearTimeout(t);
  }, [slug, source]);
  const [icon, setIcon] = useState<IconOptions>({ kind: "emoji", value: "⭐", color: COLORS[0] }); const imgRef = useRef<HTMLInputElement>(null);
  const preview = useMemo(() => { try { return iconDataUrl({ ...icon, color }, 128); } catch { return ""; } }, [icon, color]);
  const [zipBusy, setZipBusy] = useState(false);
  async function downloadPwa() {
    setZipBusy(true); setError(null);
    try { downloadBlob(await zipPwa(files ?? { "index.html": html }, { name, color, display }, { ...icon, color }), `${name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-") || "mi-app"}-pwa.zip`); }
    catch (e) { setError(e instanceof Error ? e.message : e); } finally { setZipBusy(false); }
  }
  useEffect(() => {
    const uid = auth?.currentUser?.uid; if (!db || !uid) return;
    return onSnapshot(query(collection(db, "publishedApps"), where("owner", "==", uid)), s => setMine(s.docs.filter(d => !d.data().aliasOf).map(d => ({ id: d.id, name: String(d.data().name), size: Number(d.data().size ?? 0), source: String(d.data().source ?? "") }))), () => undefined);
  }, []);
  async function publish() {
    setBusy(true); setError(null);
    try {
      const ic = { ...icon, color };
      const ai = showAi && aiOn && aiModel ? { aiModel, aiDailyCap: aiCap } : {};
      const r = await call.publishApp({ html, name, color, display, source, icon192: iconDataUrl(ic, 192), icon512: iconDataUrl(ic, 512), iconMask: iconDataUrl(ic, 512, true), slug, listed, category, ...ai });
      setUrl(`${location.origin}${r.url}`);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="modal-wrap" onClick={onClose}><div className="modal publish" onClick={e => e.stopPropagation()} role="dialog" aria-label="Publicar app">
    <div className="modal-head"><h2><Rocket size={17}/> Publicar e instalar</h2><button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body">
      {!url ? <>
        <p className="tiny muted">Tu app tendrá su propio enlace para compartirla y se podrá <b>instalar</b> en el celular o la computadora. Corre aislada: no puede ver la cuenta de nadie.</p>
        <label className="field">Nombre de la app<input value={name} maxLength={40} onChange={e => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value) || "mi-app"); }}/></label>
        <label className="field">Enlace de la app
          <span className="slug-row"><span className="slug-base">{location.host}/a/</span><input value={slug} maxLength={40} aria-label="Nombre del enlace" autoCapitalize="none" spellCheck={false}
            onChange={e => { setSlugTouched(true); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-").slice(0, 40)); }}/></span></label>
        <p className={`tiny slug-msg ${slugState.s}`}>{slugState.s === "checking" ? "Revisando si está libre…" : slugState.s === "ok" ? "✓ Este nombre está libre."
          : slugState.s === "bad" ? "Usa de 3 a 40 letras sin tilde, números o guiones (sin guion al inicio ni al final)."
          : slugState.s === "taken" ? <>Ya existe una app con ese nombre.{slugState.suggestion && <> <button className="linkish" onClick={() => { setSlugTouched(true); setSlug(slugState.suggestion!); }}>Usar «{slugState.suggestion}»</button></>}</> : "Así la encuentran y la comparten más fácil."}
          {current && current.id !== slug ? " El enlace anterior seguirá abriendo tu app." : ""}</p>
        <label className="check tiny pub-listed"><input type="checkbox" checked={listed} onChange={e => setListed(e.target.checked)}/> Mostrarla en Publicaciones para que otras personas la encuentren</label>
        {listed && <div className="seg">{([["juego", "Juego"], ["app", "App"], ["web", "Página web"]] as const).map(([v, l]) => <button key={v} className={category === v ? "on" : ""} onClick={() => setCategory(v)}>{l}</button>)}</div>}
        <div className="field">Ícono de la app</div>
        <div className="icon-pick">
          {preview && <img className="icon-preview" src={preview} alt="Vista previa del ícono" width={72} height={72}/>}
          <div className="icon-opts">
            <div className="seg">{([["emoji", "Emoji"], ["letter", "Letra"], ["image", "Imagen"]] as const).map(([k, l]) => <button key={k} className={icon.kind === k ? "on" : ""} onClick={() => (k === "image" ? imgRef.current?.click() : setIcon({ ...icon, kind: k, value: k === "letter" ? name.slice(0, 1) || "A" : "⭐" }))}>{l}</button>)}</div>
            {icon.kind === "emoji" && <div className="row emoji-pick">{EMOJIS.map(em => <button key={em} className={icon.value === em ? "on" : ""} onClick={() => setIcon({ ...icon, value: em })} aria-label={`Ícono ${em}`}>{em}</button>)}</div>}
            {icon.kind === "letter" && <input value={icon.value} maxLength={2} onChange={e => setIcon({ ...icon, value: e.target.value })} aria-label="Letras del ícono"/>}
            {icon.kind === "image" && <button className="secondary small" onClick={() => imgRef.current?.click()}><ImagePlus size={13}/> Cambiar imagen</button>}
          </div>
          <input ref={imgRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const im = new Image(); im.onload = () => setIcon({ ...icon, kind: "image", value: f.name, image: im }); im.onerror = () => setError("No se pudo abrir esa imagen."); im.src = URL.createObjectURL(f); }}/>
        </div>
        <div className="field">Color</div><div className="swatches">{COLORS.map(c => <button key={c} className={`swatch${color === c ? " on" : ""}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Color ${c}`}/>)}</div>
        <div className="field">Al instalarla se abre</div>
        <div className="seg">{([["standalone", "Como app"], ["fullscreen", "Pantalla completa (juegos)"]] as const).map(([v, l]) => <button key={v} className={display === v ? "on" : ""} onClick={() => setDisplay(v)}>{l}</button>)}</div>
        {showAi && <div className="publish-ai">
          <div className="field"><Sparkles size={13}/> IA dentro de la app</div>
          <label className="check tiny"><input type="checkbox" checked={aiOn} onChange={e => setAiOn(e.target.checked)}/> Activar la IA en la app publicada</label>
          {aiOn && <>
            <label className="field">Modelo<select value={aiModel} onChange={e => onAiModel?.(e.target.value)}>
              <option value="">Elige un modelo</option>{aiChoices.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
            <label className="field">Respuestas de IA por día (como máximo)<input type="number" min={1} max={2000} value={aiCap} onChange={e => setAiCap(Math.max(1, Math.min(2000, Math.round(Number(e.target.value) || 1))))}/></label>
            <p className="tiny muted">Cada respuesta gasta 1 mensaje de tu plan, aunque la use otra persona. Cuando se llega al tope del día, la IA de la app se pausa hasta mañana. Cada visitante puede pedir hasta 30 respuestas al día. En la versión descargada (.zip) la IA no funciona.</p>
            {!aiModel && <p className="tiny bad">Elige un modelo o desactiva la IA para publicar.</p>}
          </>}
        </div>}
        <ErrorCard error={error} onClose={() => setError(null)} compact onPlans={onPlans}/>
        <div className="publish-choices">
          <div><button className="primary" disabled={busy || !name.trim() || slugState.s === "bad" || slugState.s === "taken" || slugState.s === "checking" || (showAi && aiOn && !aiModel)} onClick={() => void publish()}><Rocket size={15}/> {busy ? "Publicando…" : source && mine.length ? "Publicar / actualizar en Mon IA" : "Publicar en Mon IA"}</button>
            <small className="muted">Enlace al instante, se instala desde ahí.</small></div>
          <div><button className="secondary" disabled={zipBusy || !name.trim()} onClick={() => void downloadPwa()}><Download size={15}/> {zipBusy ? "Creando…" : "Descargar como PWA (.zip)"}</button>
            <small className="muted">App independiente: súbela gratis a Netlify, Vercel o GitHub Pages. Funciona sin internet.</small></div>
        </div>
      </> : <div className="publish-done">
        <p><Check size={16}/> <b>¡Publicada!</b> Ábrela y pulsa <b>«Instalar app»</b> (o el ícono de instalar del navegador).</p>
        <div className="row"><input readOnly value={url} onFocus={e => e.target.select()}/><button className="secondary small" onClick={() => { void navigator.clipboard.writeText(url); setCopied(true); }}><Copy size={13}/> {copied ? "Copiado" : "Copiar"}</button></div>
        <div className="row"><a className="btn primary" href={url} target="_blank" rel="noopener"><ExternalLink size={14}/> Abrir e instalar</a></div>
      </div>}
      {mine.length > 0 && <div className="publish-mine"><div className="field">Mis apps publicadas ({mine.length})</div>
        {mine.map(a => <div key={a.id} className="row between kb-trash"><a href={`/a/${a.id}`} target="_blank" rel="noopener">{a.name}</a>
          <button className="ghost small" title="Despublicar" aria-label={`Despublicar ${a.name}`} onClick={() => { if (confirm(`¿Quitar «${a.name}»? Su enlace dejará de funcionar.`)) void call.unpublishApp(a.id).catch(setError); }}><Trash2 size={13}/></button></div>)}</div>}
    </div>
  </div></div>;
}
