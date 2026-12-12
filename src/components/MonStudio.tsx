import { useCallback, useEffect, useRef, useState } from "react";
import { Download, LogIn, Sparkles, Upload, Wand2 } from "lucide-react";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import VoiceButton from "./VoiceButton";
import { call, type MediaJob, type MediaKind } from "../lib/api";
import { notify } from "../lib/notify";

const IDEAS: Record<MediaKind, string[]> = {
  video: ["Un conejito blanco de peluche caminando por el parque central de Villanueva al atardecer", "Toma aérea de un volcán de Guatemala con nubes, estilo cine", "Un robot pequeño regando plantas en una azotea, animación 3D"],
  music: ["Marimba alegre con ritmo de cumbia para un video de la municipalidad", "Lo-fi tranquilo para estudiar, con lluvia suave", "Música épica orquestal para la presentación de un proyecto"]
};
const TEXT: Record<MediaKind, { title: string; desc: string; placeholder: string; button: string; noun: string }> = {
  video: { title: "Mon Videos", desc: "Crea videos con IA a partir de una descripción, con modelos como Google Veo, Runway o los de fal.ai.", placeholder: "Describe la escena: qué pasa, dónde, cómo se mueve la cámara y el estilo…", button: "Crear video", noun: "video" },
  music: { title: "Mon Música", desc: "Crea canciones y pistas instrumentales con IA. Describe el género, el ánimo y los instrumentos.", placeholder: "Describe la música: género, ánimo, instrumentos, ritmo…", button: "Crear música", noun: "canción" }
};

export default function MonStudio({ kind, uid, onLogin, onPlans }: { kind: MediaKind; uid: string | null; onLogin: () => void; onPlans: () => void }) {
  const t = TEXT[kind]; const mk = kind === "video" ? "video" : "music";
  if (!uid) return <section className="content-view feature-locked"><div className="studio-hero-mascot"><Mascot kind={mk} size={110} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><h1>{t.title}</h1>
    <p>{t.desc} Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio kind={kind} onPlans={onPlans}/>;
}

const EDIT_IDEAS = ["Hazlo estilo anime", "Cambia el día por un atardecer", "Que llueva suavemente", "Hazlo en blanco y negro como película antigua"];
const MAX_UPLOAD = 3 * 1024 * 1024;

/** Lee un video subido como data URI y revisa tamaño y duración (máx. 10 s). */
async function readVideo(f: File): Promise<string> {
  if (!/^video\/(mp4|webm|quicktime)$/.test(f.type)) throw new Error("Sube un video MP4, WebM o MOV.");
  if (f.size > MAX_UPLOAD) throw new Error("El video pesa más de 3 MB. Usa uno más corto o de menor calidad.");
  const url = URL.createObjectURL(f);
  try {
    const secs = await new Promise<number>(res => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => res(v.duration); v.onerror = () => res(0); v.src = url; });
    if (secs > 10.5) throw new Error("El video dura más de 10 segundos. Recórtalo y vuelve a subirlo.");
  } finally { URL.revokeObjectURL(url); }
  return await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("No pude leer el video.")); r.readAsDataURL(f); });
}

function Studio({ kind, onPlans }: { kind: MediaKind; onPlans: () => void }) {
  const t = TEXT[kind]; const mk = kind === "video" ? "video" : "music";
  const [prompt, setPrompt] = useState(""); const [vertical, setVertical] = useState(false);
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [sourceId, setSourceId] = useState(""); const [upload, setUpload] = useState<{ name: string; data: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const [items, setItems] = useState<MediaJob[]>([]);
  const polling = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const poll = useCallback((id: string) => {
    if (polling.current.has(id)) return; polling.current.add(id);
    let delay = 6000;
    const tick = async () => {
      if (!alive.current) { polling.current.delete(id); return; }
      try {
        const j = await call.mediaStatus(id);
        setItems(list => list.map(x => x.id === id ? { ...x, ...j } : x));
        if (j.status !== "running") {
          polling.current.delete(id);
          notify(j.status === "done"
            ? { kind: "info", title: `Tu ${t.noun} está listo`, body: j.prompt.slice(0, 90), tab: kind === "video" ? "videos" : "music" }
            : { kind: "info", title: `No se pudo crear tu ${t.noun}`, body: j.error ?? "", tab: kind === "video" ? "videos" : "music" });
          return;
        }
      } catch { /* reintenta */ }
      delay = Math.min(15000, delay + 2000); setTimeout(tick, delay);
    };
    setTimeout(tick, delay);
  }, [kind, t.noun]);

  useEffect(() => {
    call.myMedia().then(r => { const mine = r.items.filter(x => x.kind === kind); setItems(mine); mine.filter(x => x.status === "running").forEach(x => poll(x.id)); }).catch(() => undefined);
  }, [kind, poll]);

  const editing = kind === "video" && mode === "edit";
  const ready = items.filter(x => x.status === "done" && x.url);
  const hasSource = !!upload || !!sourceId;
  const create = async () => {
    const p = prompt.trim(); if (p.length < 4 || busy || (editing && !hasSource)) return;
    setBusy(true); setError(null);
    try {
      const r = await call.mediaStart(kind, p, vertical, editing ? (upload ? { video: upload.data } : { sourceId }) : undefined);
      setItems(list => [{ id: r.id, kind, mode: editing ? "edit" : "create", status: "running", url: null, error: null, prompt: editing ? `Edición: ${p}` : p, createdAtMs: Date.now() }, ...list]);
      setPrompt(""); poll(r.id);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const pickFile = async (f: File | undefined) => {
    if (!f) return; setError(null);
    try { setUpload({ name: f.name, data: await readVideo(f) }); setSourceId(""); } catch (e) { setError(e); }
    if (fileRef.current) fileRef.current.value = "";
  };
  const editThis = (id: string) => { setMode("edit"); setSourceId(id); setUpload(null); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return <section className="content-view studio">
    <header className="studio-head"><div className="studio-hero-mascot"><Mascot kind={kind === "video" ? "video" : "music"} size={64} busy={busy || items.some(x => x.status === "running")} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><div><h1>{t.title}</h1><p className="muted">{t.desc}</p></div></header>
    {kind === "video" && <div className="seg studio-modes" role="tablist">
      <button role="tab" aria-selected={!editing} className={!editing ? "on" : ""} onClick={() => setMode("create")}><Sparkles size={14}/> Crear video</button>
      <button role="tab" aria-selected={editing} className={editing ? "on" : ""} onClick={() => setMode("edit")}><Wand2 size={14}/> Editar video</button>
    </div>}
    <div className="panel studio-form">
      {editing && <div className="studio-source">
        <div className="field">Video a editar (máximo 10 segundos)</div>
        <div className="row">
          <select value={upload ? "__upload" : sourceId} onChange={e => { if (e.target.value !== "__upload") { setSourceId(e.target.value); setUpload(null); } }}>
            <option value="">Elige uno de tus videos…</option>
            {ready.map(x => <option key={x.id} value={x.id}>{x.prompt.slice(0, 60)}</option>)}
            {upload && <option value="__upload">Subido: {upload.name}</option>}
          </select>
          <button className="ghost small" onClick={() => fileRef.current?.click()}><Upload size={14}/> Subir video</button>
          <input ref={fileRef} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={e => void pickFile(e.target.files?.[0])}/>
        </div>
        <p className="tiny muted">Sube un MP4 de hasta 3 MB, o elige uno que hayas creado aquí.</p>
      </div>}
      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder={editing ? "¿Qué quieres cambiar? Ejemplo: hazlo estilo anime, cambia el cielo por un atardecer…" : t.placeholder} rows={3} maxLength={900}
        onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void create(); }}/>
      <div className="row between">
        <div className="row">
          {kind === "video" && !editing && <label className="studio-toggle"><input type="checkbox" checked={vertical} onChange={e => setVertical(e.target.checked)}/> Vertical (para TikTok o Reels)</label>}
          <VoiceButton value={prompt} onChange={setPrompt}/>
        </div>
        <button className="primary" disabled={busy || prompt.trim().length < 4 || (editing && !hasSource)} onClick={() => void create()}>{editing ? <Wand2 size={15}/> : <Sparkles size={15}/>} {busy ? "Enviando…" : editing ? "Editar video" : t.button}</button>
      </div>
      <div className="studio-ideas">{(editing ? EDIT_IDEAS : IDEAS[kind]).map(i => <button key={i} className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
      <p className="tiny muted">Crear un {t.noun} toma de 1 a 5 minutos. Puedes seguir usando Mon IA y te avisamos cuando esté listo.</p>
    </div>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
    {items.length > 0 && <div className={kind === "video" ? "studio-grid" : "studio-list"}>
      {items.map(x => <article key={x.id} className={`studio-item ${x.status}`}>
        {x.status === "done" && x.url
          ? (kind === "video" ? <video src={x.url} controls playsInline preload="metadata"/> : <audio src={x.url} controls preload="none"/>)
          : x.status === "running" ? <div className="studio-wait"><Mascot kind={kind === "video" ? "video" : "music"} size={40} busy/> Creando tu {t.noun}…</div>
          : <div className="studio-wait err">{x.error ?? "No se pudo crear."}</div>}
        <div className="studio-meta"><span>{x.prompt}</span>
          {kind === "video" && x.status === "done" && x.url && <button className="ghost small" onClick={() => editThis(x.id)} aria-label="Editar este video" title="Editar este video"><Wand2 size={14}/></button>}
          {x.status === "done" && x.url && <a className="ghost small" href={x.url} download target="_blank" rel="noreferrer" aria-label="Descargar"><Download size={14}/></a>}</div>
      </article>)}
    </div>}
  </section>;
}
