import { useCallback, useEffect, useRef, useState } from "react";
import { Clapperboard as Clapper, Download, LogIn, Music2, Sparkles, Upload, Wand2, X } from "lucide-react";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import VoiceButton from "./VoiceButton";
import { call, type MediaJob, type MediaKind } from "../lib/api";
import { notify } from "../lib/notify";
import { syncJobs, tagOf, clip } from "../lib/activity";

const IDEAS: Record<MediaKind, string[]> = {
  video: ["Un conejito blanco de peluche caminando por el parque central de Villanueva al atardecer", "Toma aérea de un volcán de Guatemala con nubes, estilo cine", "Un robot pequeño regando plantas en una azotea, animación 3D"],
  music: ["Marimba alegre con ritmo de cumbia para un video de la municipalidad", "Lo-fi tranquilo para estudiar, con lluvia suave", "Música épica orquestal para la presentación de un proyecto"]
};
const TEXT: Record<MediaKind, { title: string; desc: string; placeholder: string; button: string; noun: string }> = {
  video: { title: "Mon Videos", desc: "Crea videos con los modelos Mon a partir de una descripción, de fotos o de un video de referencia.", placeholder: "Describe la escena: qué pasa, dónde, cómo se mueve la cámara y el estilo…", button: "Crear video", noun: "video" },
  music: { title: "Mon Música", desc: "Crea canciones y pistas con los modelos Mon. Describe el género y el ánimo, o sube una canción como referencia.", placeholder: "Describe la música: género, ánimo, instrumentos, ritmo…", button: "Crear música", noun: "canción" }
};

export default function MonStudio({ kind, uid, onLogin, onPlans }: { kind: MediaKind; uid: string | null; onLogin: () => void; onPlans: () => void }) {
  const t = TEXT[kind]; const mk = kind === "video" ? "video" : "music";
  if (!uid) return <section className="content-view feature-locked"><div className="studio-hero-mascot"><Mascot kind={mk} size={110} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><h1>{t.title}</h1>
    <p>{t.desc} Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio kind={kind} onPlans={onPlans}/>;
}

const EDIT_IDEAS: Record<MediaKind, string[]> = {
  video: ["Hazlo estilo anime", "Cambia el día por un atardecer", "Que llueva suavemente", "Hazlo en blanco y negro como película antigua"],
  music: ["Hazla con marimba y ritmo de cumbia", "Versión lo-fi tranquila", "Hazla más rápida y con batería fuerte", "Versión orquestal épica"]
};
const MAX_UPLOAD = 3 * 1024 * 1024;
type Ref = { name: string; data: string; type: "image" | "video" | "audio" };

const asDataUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("No pude leer el archivo.")); r.readAsDataURL(f); });

/** Lee un video subido como data URI y revisa tamaño y duración (máx. 10 s). */
async function readVideo(f: File): Promise<string> {
  if (!/^video\/(mp4|webm|quicktime)$/.test(f.type)) throw new Error("Sube un video MP4, WebM o MOV.");
  if (f.size > MAX_UPLOAD) throw new Error("El video pesa más de 3 MB. Usa uno más corto o de menor calidad.");
  const url = URL.createObjectURL(f);
  try {
    const secs = await new Promise<number>(res => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => res(v.duration); v.onerror = () => res(0); v.src = url; });
    if (secs > 10.5) throw new Error("El video dura más de 10 segundos. Recórtalo y vuelve a subirlo.");
  } finally { URL.revokeObjectURL(url); }
  return asDataUrl(f);
}
/** Foto de referencia: se reduce a 1280 px de lado como máximo y se envía como JPG. */
async function readImage(f: File): Promise<string> {
  if (!/^image\//.test(f.type)) throw new Error("Sube una foto JPG, PNG o WebP.");
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No pude abrir esa foto.")); i.src = url; });
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.88);
  } finally { URL.revokeObjectURL(url); }
}
/** Canción subida (MP3, WAV, M4A u OGG) de hasta 3 MB. */
async function readAudio(f: File): Promise<string> {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const type = f.type || ({ mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", flac: "audio/flac" } as Record<string, string>)[ext] || "";
  if (!/^audio\//.test(type)) throw new Error("Sube una canción MP3, WAV, M4A u OGG.");
  if (f.size > MAX_UPLOAD) throw new Error("La canción pesa más de 3 MB. Usa un fragmento más corto o un MP3 de menor calidad.");
  const data = await asDataUrl(f);
  return data.replace(/^data:[^;]*;/, `data:${type === "audio/mp3" ? "audio/mpeg" : type};`);
}

function Studio({ kind, onPlans }: { kind: MediaKind; onPlans: () => void }) {
  const t = TEXT[kind];
  const [prompt, setPrompt] = useState(""); const [vertical, setVertical] = useState(false);
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [sourceId, setSourceId] = useState(""); const [upload, setUpload] = useState<Ref | null>(null);
  const [ref, setRef] = useState<Ref | null>(null);
  const fileRef = useRef<HTMLInputElement>(null); const refInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const [items, setItems] = useState<MediaJob[]>([]);
  const polling = useRef(new Set<string>());
  // Los videos y canciones en curso salen en el indicador «Trabajando».
  useEffect(() => {
    syncJobs(`studio-${kind}-`, items.filter(x => x.status === "running").map(x => ({
      id: `studio-${kind}-${x.id}`, kind: "info" as const, title: `${kind === "video" ? "Video" : "Canción"}: ${clip(x.prompt, 50)}`, step: `Creando tu ${TEXT[kind].noun} (de 1 a 5 minutos)`,
      tab: kind === "video" ? "videos" : "music", startMs: x.createdAtMs,
    })), false);
  }, [items, kind]);
  useEffect(() => () => syncJobs(`studio-${kind}-`, []), [kind]);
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
          const tab = kind === "video" ? "videos" : "music";
          notify(j.status === "done"
            ? { kind: "info", cat: "done", title: `Tu ${t.noun} está listo`, body: j.prompt.slice(0, 90), tab, tag: tagOf(`studio-${id}`) }
            : { kind: "info", cat: "error", title: `No se pudo crear tu ${t.noun}`, body: j.error ?? "", tab, tag: tagOf(`studio-${id}`) });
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

  const editing = mode === "edit";
  const ready = items.filter(x => x.status === "done" && x.url);
  const hasSource = !!upload || !!sourceId;
  const create = async () => {
    const p = prompt.trim(); if (p.length < 4 || busy || (editing && !hasSource)) return;
    setBusy(true); setError(null);
    try {
      const extra = editing
        ? (kind === "video" ? { mode: "edit" as const, ...(upload ? { video: upload.data } : { sourceId }) } : { mode: "remix" as const, ...(upload ? { audio: upload.data } : { sourceId }) })
        : ref ? (ref.type === "image" ? { mode: "image" as const, image: ref.data } : ref.type === "video" ? { mode: "edit" as const, video: ref.data } : { mode: "remix" as const, audio: ref.data }) : undefined;
      const r = await call.mediaStart(kind, p, vertical, extra);
      const label = editing ? `Edición: ${p}` : ref ? `${p} (con referencia)` : p;
      setItems(list => [{ id: r.id, kind, mode: extra?.mode ?? "create", status: "running", url: null, error: null, prompt: label, createdAtMs: Date.now() }, ...list]);
      setPrompt(""); poll(r.id);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const pickFile = async (f: File | undefined) => {
    if (!f) return; setError(null);
    try { setUpload(kind === "video" ? { name: f.name, data: await readVideo(f), type: "video" } : { name: f.name, data: await readAudio(f), type: "audio" }); setSourceId(""); } catch (e) { setError(e); }
    if (fileRef.current) fileRef.current.value = "";
  };
  const pickRef = async (f: File | undefined) => {
    if (!f) return; setError(null);
    try {
      if (kind === "music") setRef({ name: f.name, data: await readAudio(f), type: "audio" });
      else if (f.type.startsWith("image/")) setRef({ name: f.name, data: await readImage(f), type: "image" });
      else setRef({ name: f.name, data: await readVideo(f), type: "video" });
    } catch (e) { setError(e); }
    if (refInput.current) refInput.current.value = "";
  };
  const editThis = (id: string) => { setMode("edit"); setSourceId(id); setUpload(null); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const noun = kind === "video" ? "video" : "canción";

  return <section className="content-view studio">
    <header className="studio-head"><div className="studio-hero-mascot"><Mascot kind={kind === "video" ? "video" : "music"} size={64} busy={busy || items.some(x => x.status === "running")} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><div><h1>{t.title}</h1><p className="muted">{t.desc}</p></div></header>
    <div className="seg studio-modes" role="tablist">
      <button role="tab" aria-selected={!editing} className={!editing ? "on" : ""} onClick={() => setMode("create")}><Sparkles size={14}/> {kind === "video" ? "Crear video" : "Crear canción"}</button>
      <button role="tab" aria-selected={editing} className={editing ? "on" : ""} onClick={() => setMode("edit")}><Wand2 size={14}/> {kind === "video" ? "Editar video" : "Editar canción"}</button>
    </div>
    <div className="panel studio-form">
      {editing && <div className="studio-source">
        <div className="field">{kind === "video" ? "Video a editar (máximo 10 segundos)" : "Canción a editar"}</div>
        <div className="row">
          <select value={upload ? "__upload" : sourceId} onChange={e => { if (e.target.value !== "__upload") { setSourceId(e.target.value); setUpload(null); } }}>
            <option value="">{kind === "video" ? "Elige uno de tus videos…" : "Elige una de tus canciones…"}</option>
            {ready.map(x => <option key={x.id} value={x.id}>{x.prompt.slice(0, 60)}</option>)}
            {upload && <option value="__upload">Subido: {upload.name}</option>}
          </select>
          <button className="ghost small" onClick={() => fileRef.current?.click()}><Upload size={14}/> {kind === "video" ? "Subir video" : "Subir canción"}</button>
          <input ref={fileRef} type="file" accept={kind === "video" ? "video/mp4,video/webm,video/quicktime" : "audio/*,.mp3,.wav,.m4a,.ogg"} hidden onChange={e => void pickFile(e.target.files?.[0])}/>
        </div>
        <p className="tiny muted">{kind === "video" ? "Sube un MP4 de hasta 3 MB, o elige uno que hayas creado aquí." : "Sube un MP3 de hasta 3 MB, o elige una canción que hayas creado aquí."}</p>
      </div>}
      {!editing && <div className="studio-ref">
        {ref ? <span className="studio-ref-chip">{ref.type === "image" ? <img src={ref.data} alt=""/> : ref.type === "video" ? <Clapper size={14}/> : <Music2 size={14}/>}
          <span>Referencia: {ref.name}</span><button className="ghost small" onClick={() => setRef(null)} aria-label="Quitar referencia"><X size={14}/></button></span>
          : <button className="ghost small" onClick={() => refInput.current?.click()}><Upload size={14}/> {kind === "video" ? "Subir foto o video de referencia" : "Subir canción de referencia (MP3)"}</button>}
        <input ref={refInput} type="file" accept={kind === "video" ? "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" : "audio/*,.mp3,.wav,.m4a,.ogg"} hidden onChange={e => void pickRef(e.target.files?.[0])}/>
        <span className="tiny muted">{kind === "video" ? (ref?.type === "image" ? "El video empezará desde tu foto." : ref?.type === "video" ? "Tu descripción transformará este video (máx. 10 s)." : "Opcional: una foto para que el video parta de ella, o un video corto para transformarlo.") : ref ? "La nueva canción tomará el estilo de tu descripción a partir de esta." : "Opcional: una canción para que la nueva se base en ella."}</span>
      </div>}
      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder={editing ? (kind === "video" ? "¿Qué quieres cambiar? Ejemplo: hazlo estilo anime, cambia el cielo por un atardecer…" : "¿Cómo quieres la canción? Ejemplo: con marimba, más rápida, estilo lo-fi…") : t.placeholder} rows={3} maxLength={900}
        onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void create(); }}/>
      <div className="row between">
        <div className="row">
          {kind === "video" && !editing && <label className="studio-toggle"><input type="checkbox" checked={vertical} onChange={e => setVertical(e.target.checked)}/> Vertical (para TikTok o Reels)</label>}
          <VoiceButton value={prompt} onChange={setPrompt}/>
        </div>
        <button className="primary" disabled={busy || prompt.trim().length < 4 || (editing && !hasSource)} onClick={() => void create()}>{editing ? <Wand2 size={15}/> : <Sparkles size={15}/>} {busy ? "Enviando…" : editing ? `Editar ${noun}` : t.button}</button>
      </div>
      <div className="studio-ideas">{(editing ? EDIT_IDEAS[kind] : IDEAS[kind]).map(i => <button key={i} className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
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
          {x.status === "done" && x.url && <button className="ghost small" onClick={() => editThis(x.id)} aria-label={`Editar ${kind === "video" ? "este video" : "esta canción"}`} title={`Editar ${kind === "video" ? "este video" : "esta canción"}`}><Wand2 size={14}/></button>}
          {x.status === "done" && x.url && <a className="ghost small" href={x.url} download target="_blank" rel="noreferrer" aria-label="Descargar"><Download size={14}/></a>}</div>
      </article>)}
    </div>}
  </section>;
}
