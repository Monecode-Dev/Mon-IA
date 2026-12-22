import { usePrefill } from "../lib/usePrefill";
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, type Timestamp } from "firebase/firestore";
import { Copy, Download, ImagePlus, LogIn, Send, Sparkles, Trash2, Wand2, X } from "lucide-react";
import PublishMedia from "./PublishMedia";
import { imageThumb } from "../lib/pubs";
import { compressImage } from "../lib/image";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import PicEditor from "./PicEditor";
import { Pencil, RefreshCw, Shuffle, UserRound } from "lucide-react";
import { db } from "../lib/firebase";
import { call, describeError } from "../lib/api";
import { usePublicConfig } from "../lib/publicConfig";
import VoiceButton from "./VoiceButton";
import { startJob, clip } from "../lib/activity";

interface Pic { id: string; prompt: string; image: string; createdAt?: Timestamp }
const STYLES: [string, string][] = [
  ["Realista", "fotografía realista, alta calidad, luz natural"], ["Pixel art", "estilo pixel art, colores vivos"], ["Anime", "estilo anime, colores brillantes"],
  ["3D", "render 3D, estilo película de animación"], ["Acuarela", "pintura en acuarela, suave"], ["Óleo", "pintura al óleo, pinceladas visibles"],
  ["Cómic", "estilo cómic, tinta y colores planos"], ["Cyberpunk", "estética cyberpunk, luces de neón, noche lluviosa"], ["Fantasía", "arte de fantasía épica, mágico, detallado"],
  ["Arcilla", "figuras de plastilina, estilo claymation"], ["Chibi", "estilo chibi, tierno, cabeza grande"], ["Neón", "luces de neón brillantes sobre fondo oscuro"],
  ["Vintage", "foto vintage de los años 70, grano de película"], ["Isométrico", "ilustración isométrica 3D, colores limpios"], ["Minimalista", "diseño minimalista, pocas formas, colores planos"],
  ["Retrato", "retrato de estudio, iluminación suave, fondo desenfocado"], ["Paisaje épico", "paisaje épico panorámico, cielo dramático"], ["Logo", "logotipo simple, vectorial, fondo liso"],
  ["Miniatura YouTube", "miniatura llamativa para YouTube, colores saturados, expresión exagerada"], ["Póster", "póster de película, composición dramática"]
];
const IDEAS = ["Un conejito astronauta flotando sobre la Tierra", "Un castillo de caramelo en las nubes", "Un dragón pixelado durmiendo sobre monedas", "Una ciudad futurista al atardecer", "Un gatito mago leyendo un libro brillante"];

export default function MonPics({ uid, onLogin, onPlans }: { uid: string | null; onLogin: () => void; onPlans: () => void }) {
  if (!uid) return <section className="content-view feature-locked"><Mascot kind="pics" size={120} title="Conejito artista de Mon Pics"/><h1>Mon Pics</h1>
    <p>Describe una imagen y Mon Pics la pinta para ti. Inicia sesión para empezar (es gratis).</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio uid={uid} onLogin={onLogin} onPlans={onPlans}/>;
}

function Studio({ uid, onLogin, onPlans }: { uid: string; onLogin: () => void; onPlans: () => void }) {
  const [prompt, setPrompt] = useState(""); const [style, setStyle] = useState("");
  const publicConfig = usePublicConfig();
  const [model, setModel] = useState<"Mon-2.4-Picture" | "Mon-2.4-Picture-Edit">("Mon-2.4-Picture");
  useEffect(() => setModel(publicConfig.images.defaultModel), [publicConfig.images.defaultModel]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  // Pedido por voz («crea una imagen de…»): llena la descripción y la crea.
  const [autoRun, setAutoRun] = useState(false);
  usePrefill("pics", p => { setPrompt(p.text); if (p.run && uid) setAutoRun(true); });
  const [pics, setPics] = useState<Pic[]>([]); const [usage, setUsage] = useState<{ perDay: number; used: number; enabled: boolean } | null>(null);
  const [copied, setCopied] = useState(""); const [editing, setEditing] = useState<Pic | null>(null); const [pub, setPub] = useState<Pic | null>(null);
  const [photo, setPhoto] = useState(""); const [strength, setStrength] = useState(0.45);
  // Fotos de referencia: la imagen nueva sale con el mismo personaje u objeto (hasta 3). Formato de la imagen nueva.
  const [refs, setRefs] = useState<string[]>([]); const [aspect, setAspect] = useState<"square" | "vertical" | "horizontal">("square");
  const fileRef = useRef<HTMLInputElement>(null); const refRef = useRef<HTMLInputElement>(null);
  const loadUsage = useCallback(() => { call.getPicsUsage().then(setUsage).catch(() => undefined); }, []);
  useEffect(() => { loadUsage(); }, [loadUsage]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "users", uid, "pics"), orderBy("createdAt", "desc"), limit(40)),
      s => setPics(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Pic, "id">) }))), e => setError(e));
  }, [uid]);
  const left = usage ? Math.max(0, usage.perDay - usage.used) : null;

  useEffect(() => { if (autoRun && prompt.trim() && !busy) { setAutoRun(false); void create(); } }, [autoRun, prompt]); // eslint-disable-line react-hooks/exhaustive-deps
  async function create(again?: string) {
    const p = (again ?? prompt).trim(); if (p.length < 3 || busy) return;
    const extra = again ? undefined : STYLES.find(s => s[0] === style)?.[1];
    const editPhoto = !again && photo ? photo : "";
    setBusy(true); setError(null);
    const job = startJob({ kind: "pics", tab: "pics", title: `Mon Pics: ${clip(p, 50)}`, step: editPhoto ? "Editando tu foto" : "Creando tu imagen" });
    try {
      await call.generatePicture(extra ? `${p}, ${extra}` : p, undefined, editPhoto ? { image: editPhoto, strength } : undefined, editPhoto ? "Mon-2.4-Picture-Edit" : "Mon-2.4-Picture", undefined, false, editPhoto ? undefined : { aspect, refs: again ? [] : refs });
      if (!again) { setPhoto(""); if (model === "Mon-2.4-Picture-Edit") setModel("Mon-2.4-Picture"); }
      loadUsage(); job.done({ title: "Tu imagen de Mon Pics está lista", body: p.slice(0, 100) });
    }
    catch (e) { setError(e); loadUsage(); job.fail({ title: describeError(e).title, body: describeError(e).message }); } finally { job.cancel(); setBusy(false); }
  }
  const pickPhoto = (f: File) => void compressImage(f, 400_000, [[512, 0.9], [512, 0.8], [448, 0.7]]).then(x => { setPhoto(x); setRefs([]); setModel("Mon-2.4-Picture-Edit"); }).catch(x => setError((x as Error).message));
  const pickRef = (f: File) => void compressImage(f, 400_000, [[512, 0.9], [512, 0.8], [448, 0.7]]).then(x => { setRefs(r => [...r, x].slice(-3)); setPhoto(""); setModel("Mon-2.4-Picture"); }).catch(x => setError((x as Error).message));

  return <section className="content-view pics-view">
    <div className="pics-hero">
      <Mascot kind="pics" size={84} busy={busy} title="Conejito artista de Mon Pics"/>
      <div><h1 className="pixel">Mon Pics</h1><p className="muted">Describe lo que imaginas y el conejito lo pinta.</p></div>
    </div>
    {usage && !usage.enabled ? <ErrorCard error={{ code: "functions/failed-precondition", details: { kind: "images_unconfigured" } }}/> : <>
      <div className="composer pics-composer">
        <label className="field">Modelo de imagen
          <select value={model} onChange={e => setModel(e.target.value as typeof model)}>
            <option value="Mon-2.4-Picture">Mon-2.4-Picture · crear imágenes</option>
            <option value="Mon-2.4-Picture-Edit">Mon-2.4-Picture-Edit · editar tu foto</option>
          </select>
        </label>
        {model === "Mon-2.4-Picture-Edit" && !photo && <p className="tiny muted">Este modelo necesita que adjuntes una foto para transformarla.</p>}
        {photo && <div className="attach-preview photo-attach"><img src={photo} alt="Foto que se va a transformar"/><button className="ghost small" onClick={() => { setPhoto(""); setModel("Mon-2.4-Picture"); }} aria-label="Quitar foto"><X size={14}/></button>
          <label className="strength">Cuánto cambiarla: <b>{strength < 0.4 ? "poco" : strength <= 0.7 ? "medio" : "mucho"}</b>
            <input type="range" min={0.2} max={0.9} step={0.05} value={strength} onChange={e => setStrength(Number(e.target.value))}/></label></div>}
        {!photo && refs.length > 0 && <div className="pics-refs">{refs.map((r, i) => <div key={i} className="attach-preview photo-attach"><img src={r} alt={`Referencia ${i + 1}`}/>
          <button className="ghost small" onClick={() => setRefs(xs => xs.filter((_, j) => j !== i))} aria-label="Quitar referencia"><X size={14}/></button></div>)}
          <p className="tiny muted">La imagen nueva sale con el mismo personaje u objeto de {refs.length > 1 ? "estas fotos" : "esta foto"}. Describe la escena nueva.</p></div>}
        {!photo && model === "Mon-2.4-Picture" && <div className="chips pics-aspect" role="radiogroup" aria-label="Formato">
          {([["square", "Cuadrada"], ["vertical", "Vertical 9:16"], ["horizontal", "Horizontal 16:9"]] as const).map(([id, label]) =>
            <button key={id} role="radio" aria-checked={aspect === id} className={`chip${aspect === id ? " on" : ""}`} onClick={() => setAspect(id)}>{label}</button>)}</div>}
        <div className="voice-field"><textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} maxLength={1000} placeholder={photo ? "¿Cómo quieres transformar tu foto? Ej.: estilo pintura al óleo" : refs.length ? "Ej.: el personaje de la foto jugando fútbol en la playa" : "Ej.: un conejito astronauta en la luna, con estrellas brillantes"} aria-label="Describe la imagen"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void create(); } }}/><VoiceButton value={prompt} onChange={v => setPrompt(v.slice(0, 1000))}/></div>
        <div className="composer-bar">
          <div className="chips style-chips">{STYLES.map(([name]) => <button key={name} className={`chip${style === name ? " on" : ""}`} onClick={() => setStyle(s => (s === name ? "" : name))}>{name}</button>)}</div>
          <span className="spacer"/>
          <button className="ghost small" title="Idea al azar" aria-label="Idea al azar" onClick={() => setPrompt(IDEAS[Math.floor(Math.random() * IDEAS.length)])}><Shuffle size={15}/></button>
          <button className="secondary" onClick={() => fileRef.current?.click()} title="Adjunta una foto para que la IA la transforme"><ImagePlus size={15}/> {photo ? "Cambiar foto" : "Editar una foto"}</button>
          <button className="secondary" disabled={refs.length >= 3} onClick={() => refRef.current?.click()} title="Adjunta hasta 3 fotos de un personaje u objeto para crear imágenes nuevas con el mismo"><UserRound size={15}/> {refs.length ? `Referencia (${refs.length}/3)` : "Personaje de referencia"}</button>
          <button className="primary" disabled={busy || prompt.trim().length < 3 || left === 0 || (model === "Mon-2.4-Picture-Edit" && !photo)} onClick={() => void create()}><Wand2 size={15}/> {busy ? "Pintando…" : photo ? "Transformar" : "Crear"}</button>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickPhoto(f); }}/>
      <input ref={refRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pickRef(f); }}/>
      {left !== null && <p className="pics-left">{left > 0 ? <>Te quedan <b>{left}</b> de {usage!.perDay} imágenes hoy.</> : <>Ya usaste tus {usage!.perDay} imágenes de hoy. <button className="linkish" onClick={onPlans}><Sparkles size={12}/> Ver planes</button></>}</p>}
      <ErrorCard error={error} onClose={() => setError(null)} onRetry={() => void create()} onLogin={onLogin} onPlans={onPlans} support={uid ? { area: "pics" } : undefined}/>
    </>}
    <div className="pics-grid">
      {busy && <div className="pic-card painting"><Mascot kind="pics" size={70} busy/><span>Pintando tu imagen…</span></div>}
      {pics.map(p => <figure className="pic-card" key={p.id}>
        <button className="pic-open" onClick={() => setEditing(p)} title="Editar imagen" aria-label={`Editar ${p.prompt}`}><img src={p.image} alt={p.prompt} loading="lazy"/><span className="pic-edit-hint"><Pencil size={13}/> Editar</span></button>
        <figcaption><span title={p.prompt}>{p.prompt}</span>
          <div className="pic-actions">
            <button className="ghost small" title="Editar" aria-label="Editar" onClick={() => setEditing(p)}><Pencil size={14}/></button>
            <button className="ghost small" title="Otra versión con la misma descripción" aria-label="Otra versión" disabled={busy || left === 0} onClick={() => void create(p.prompt)}><RefreshCw size={14}/></button>
            <a className="ghost small" href={p.image} download={`mon-pics-${p.id}.jpg`} title="Descargar" aria-label="Descargar"><Download size={14}/></a>
            <button className="ghost small" title="Publicar en Publicaciones" aria-label="Publicar" onClick={() => setPub(p)}><Send size={14}/></button>
            <button className="ghost small" title="Copiar descripción" aria-label="Copiar descripción" onClick={() => { void navigator.clipboard.writeText(p.prompt); setCopied(p.id); setTimeout(() => setCopied(""), 1200); }}>{copied === p.id ? "✓" : <Copy size={14}/>}</button>
            <button className="ghost small" title="Borrar" aria-label="Borrar" onClick={() => { if (db && confirm("¿Borrar esta imagen?")) void deleteDoc(doc(db, "users", uid, "pics", p.id)).catch(e => setError(e)); }}><Trash2 size={14}/></button>
          </div></figcaption>
      </figure>)}
    </div>
    {!pics.length && !busy && <p className="muted pics-empty">Tus imágenes aparecerán aquí.</p>}
    {pub && <PublishMedia what="imagen" defaultTitle={pub.prompt} onClose={() => setPub(null)} onLogin={onLogin}
      onPublish={async title => { const thumb = await imageThumb(pub.image); return call.publishMedia({ kind: "pic", title, picId: pub.id, ...(thumb ? { thumb } : {}) }); }}/>}
    {editing && <PicEditor src={editing.image} prompt={editing.prompt} aiLeft={left} onClose={() => setEditing(null)} onSaved={loadUsage} onPlans={onPlans}/>}
  </section>;
}
