import { usePrefill } from "../lib/usePrefill";
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, type Timestamp } from "firebase/firestore";
import { Download, ImagePlus, LogIn, Sparkles, Trash2, Wand2, X } from "lucide-react";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import { db } from "../lib/firebase";
import { call, describeError } from "../lib/api";
import { ANIMS, cutout, drawFrame, exportGif, exportStill, loadImage, outline, type AnimId, type Caption } from "../lib/sticker";
import VoiceButton from "./VoiceButton";
import { startJob, clip } from "../lib/activity";

interface Sticker { id: string; prompt: string; image: string; createdAt?: Timestamp }
const STYLES: [string, string][] = [["Kawaii", "cute kawaii style"], ["Pixel art", "pixel art style"], ["Caricatura", "cartoon style"], ["Emoji 3D", "3D emoji style, glossy"], ["Anime", "anime chibi style"], ["Graffiti", "street graffiti style"]];
const COLORS = ["#ffffff", "#ffd23f", "#34d399", "#3b9cff", "#ff6fae", "#101a2e"];
const save = (blob: Blob, name: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); };

export default function MonStickys({ uid, onLogin, onPlans }: { uid: string | null; onLogin: () => void; onPlans: () => void }) {
  if (!uid) return <section className="content-view feature-locked"><Mascot kind="stickys" size={120} title="Conejito de Mon Stickys"/><h1>Mon Stickys</h1>
    <p>Crea stickers y GIFs animados con IA o con tus fotos, listos para WhatsApp, Discord y redes. Inicia sesión para empezar (es gratis).</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio uid={uid} onPlans={onPlans}/>;
}

function Studio({ uid, onPlans }: { uid: string; onPlans: () => void }) {
  const [prompt, setPrompt] = useState(""); const [style, setStyle] = useState("Kawaii");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const [autoRun, setAutoRun] = useState(false);
  usePrefill("stickys", p => { setPrompt(p.text); if (p.run && uid) setAutoRun(true); });
  const [items, setItems] = useState<Sticker[]>([]); const [usage, setUsage] = useState<{ perDay: number; used: number; enabled: boolean } | null>(null);
  const [open, setOpen] = useState<{ src: string; name: string; id?: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadUsage = useCallback(() => { call.getPicsUsage().then(setUsage).catch(() => undefined); }, []);
  useEffect(() => { loadUsage(); }, [loadUsage]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "users", uid, "stickers"), orderBy("createdAt", "desc"), limit(48)),
      s => setItems(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Sticker, "id">) }))), e => setError(e));
  }, [uid]);
  const left = usage ? Math.max(0, usage.perDay - usage.used) : null;
  useEffect(() => { if (autoRun && prompt.trim() && !busy) { setAutoRun(false); void create(); } }, [autoRun, prompt]); // eslint-disable-line react-hooks/exhaustive-deps
  async function create() {
    const p = prompt.trim(); if (p.length < 3 || busy) return;
    setBusy(true); setError(null);
    const job = startJob({ kind: "stickys", tab: "stickys", title: `Sticker: ${clip(p, 50)}`, step: "Dibujando tu sticker" });
    try { const extra = STYLES.find(s => s[0] === style)?.[1]; await call.generatePicture(extra ? `${p}, ${extra}` : p, "sticker"); setPrompt(""); job.done({ title: "Tu sticker está listo", body: p.slice(0, 100) }); }
    catch (e) { setError(e); job.fail({ title: describeError(e).title, body: describeError(e).message }); } finally { job.cancel(); setBusy(false); loadUsage(); }
  }
  async function fromPhoto(f: File) {
    if (!/^image\//.test(f.type)) { setError("Elige una imagen."); return; }
    if (f.size > 15 * 1024 * 1024) { setError("La imagen pesa más de 15 MB."); return; }
    const url = URL.createObjectURL(f); setOpen({ src: url, name: f.name.replace(/\.[^.]+$/, "") || "mi-sticker" });
  }

  return <section className="content-view pics-view stickys-view">
    <div className="pics-hero">
      <Mascot kind="stickys" size={88} busy={busy} title="Conejito de Mon Stickys"/>
      <div><h1 className="pixel">Mon Stickys</h1><p className="muted">Stickers y GIFs animados con fondo transparente, listos para WhatsApp, Discord y redes.</p></div>
    </div>
    {usage && !usage.enabled ? <ErrorCard error={{ code: "functions/failed-precondition", details: { kind: "images_unconfigured" } }}/> : <>
      <div className="composer pics-composer">
        <div className="voice-field"><textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={2} maxLength={600} placeholder="Ej.: un conejito con lentes de sol haciendo pulgar arriba" aria-label="Describe tu sticker"
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void create(); } }}/><VoiceButton value={prompt} onChange={v => setPrompt(v.slice(0, 600))}/></div>
        <div className="composer-bar">
          <div className="chips style-chips">{STYLES.map(([n]) => <button key={n} className={`chip${style === n ? " on" : ""}`} onClick={() => setStyle(s => (s === n ? "" : n))}>{n}</button>)}</div>
          <span className="spacer"/>
          <button className="secondary" onClick={() => fileRef.current?.click()} title="Hacer un sticker con tu foto (mejor con fondo liso)"><ImagePlus size={15}/> Con mi foto</button>
          <button className="primary" disabled={busy || prompt.trim().length < 3 || left === 0} onClick={() => void create()}><Wand2 size={15}/> {busy ? "Creando…" : "Crear sticker"}</button>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void fromPhoto(f); }}/>
      {left !== null && <p className="pics-left">{left > 0 ? <>Te quedan <b>{left}</b> de {usage!.perDay} creaciones con IA hoy (compartidas con Mon Pics). Con tus fotos no hay límite.</>
        : <>Ya usaste tus {usage!.perDay} creaciones con IA de hoy. Con tus fotos puedes seguir. <button className="linkish" onClick={onPlans}><Sparkles size={12}/> Ver planes</button></>}</p>}
      <ErrorCard error={error} onClose={() => setError(null)} onRetry={() => void create()} onPlans={onPlans} support={uid ? { area: "stickys" } : undefined}/>
    </>}
    <div className="sticker-grid">
      {busy && <div className="sticker-card painting"><Mascot kind="stickys" size={64} busy/><span>Creando tu sticker…</span></div>}
      {items.map(s => <button key={s.id} className="sticker-card" onClick={() => setOpen({ src: s.image, name: `sticker-${s.id}`, id: s.id })} title={s.prompt}>
        <Thumb src={s.image}/><span>{s.prompt}</span></button>)}
    </div>
    {!items.length && !busy && <p className="muted pics-empty">Tus stickers aparecerán aquí. También puedes hacer uno con tu foto.</p>}
    {open && <Editor key={open.src} src={open.src} name={open.name} onClose={() => setOpen(null)}
      onDelete={open.id ? () => { if (db && confirm("¿Borrar este sticker?")) { void deleteDoc(doc(db, "users", uid, "stickers", open.id!)).catch(setError); setOpen(null); } } : undefined}/>}
  </section>;
}

/** Miniatura ya recortada (sobre cuadrícula de transparencia). */
function Thumb({ src }: { src: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { let alive = true; void loadImage(src).then(img => { if (!alive || !ref.current) return; const c = cutout(img, 200); const ctx = ref.current.getContext("2d")!; ctx.clearRect(0, 0, 200, 200); ctx.drawImage(c, 0, 0); }).catch(() => undefined); return () => { alive = false; }; }, [src]);
  return <canvas ref={ref} width={200} height={200} className="checker"/>;
}

function Editor({ src, name, onClose, onDelete }: { src: string; name: string; onClose: () => void; onDelete?: () => void }) {
  const [base, setBase] = useState<HTMLCanvasElement | null>(null); const [err, setErr] = useState("");
  const [anim, setAnim] = useState<AnimId>("bounce"); const [border, setBorder] = useState(true); const [cut, setCut] = useState(true);
  const [cap, setCap] = useState<Caption>({ text: "", position: "bottom", color: "#ffffff" }); const [busy, setBusy] = useState("");
  const view = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    void loadImage(src).then(img => {
      if (!alive) return;
      const c = cut ? cutout(img, 512) : (() => { const x = document.createElement("canvas"); x.width = x.height = 512; const k = Math.min(512 / img.width, 512 / img.height); x.getContext("2d")!.drawImage(img, (512 - img.width * k) / 2, (512 - img.height * k) / 2, img.width * k, img.height * k); return x; })();
      setBase(border ? outline(c, 10) : c);
    }).catch(e => setErr((e as Error).message));
    return () => { alive = false; };
  }, [src, border, cut]);
  useEffect(() => {
    if (!base || !view.current) return;
    const ctx = view.current.getContext("2d")!; let raf = 0; const t0 = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const loop = (now: number) => { drawFrame(ctx, base, reduce ? "none" : anim, ((now - t0) / 1200) % 1, cap.text ? cap : null, 360); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [base, anim, cap]);
  async function dl(kind: "png" | "webp" | "gif") {
    if (!base) return; setBusy(kind);
    try {
      const c = cap.text ? cap : null;
      const blob = kind === "gif" ? await new Promise<Blob>(r => setTimeout(() => r(exportGif(base, anim, c)), 30)) : await exportStill(base, c, kind === "png" ? "image/png" : "image/webp");
      save(blob, `${name}.${kind}`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  }
  return <div className="modal-wrap" onClick={onClose}><div className="modal sticker-editor" onClick={e => e.stopPropagation()} role="dialog" aria-label="Editar sticker">
    <div className="modal-head"><h2>Editar sticker</h2><button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body sticker-body">
      <canvas ref={view} width={360} height={360} className="checker sticker-preview"/>
      <div className="sticker-tools">
        {err && <div className="error"><span>{err}</span></div>}
        <div className="field">Animación (para GIF)</div>
        <div className="chips">{ANIMS.map(a => <button key={a.id} className={`chip${anim === a.id ? " on" : ""}`} onClick={() => setAnim(a.id)}>{a.name}</button>)}</div>
        <label className="field">Texto<input value={cap.text} maxLength={40} onChange={e => setCap({ ...cap, text: e.target.value })} placeholder="Ej.: ¡JAJAJA!"/></label>
        <div className="row"><div className="seg">{(["top", "bottom"] as const).map(p => <button key={p} className={cap.position === p ? "on" : ""} onClick={() => setCap({ ...cap, position: p })}>{p === "top" ? "Arriba" : "Abajo"}</button>)}</div>
          <div className="swatches small">{COLORS.map(c => <button key={c} className={`swatch${cap.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => setCap({ ...cap, color: c })} aria-label={`Color ${c}`}/>)}</div></div>
        <label className="check"><input type="checkbox" checked={cut} onChange={e => setCut(e.target.checked)}/> Quitar el fondo (funciona con fondos lisos)</label>
        <label className="check"><input type="checkbox" checked={border} onChange={e => setBorder(e.target.checked)}/> Contorno blanco de sticker</label>
        <div className="row">
          <button className="primary" disabled={!base || !!busy} onClick={() => void dl("gif")}><Download size={14}/> {busy === "gif" ? "Creando GIF…" : "GIF animado"}</button>
          <button className="secondary" disabled={!base || !!busy} onClick={() => void dl("webp")}><Download size={14}/> WebP (WhatsApp)</button>
          <button className="secondary" disabled={!base || !!busy} onClick={() => void dl("png")}><Download size={14}/> PNG</button>
          {onDelete && <button className="ghost" onClick={onDelete}><Trash2 size={14}/> Borrar</button>}
        </div>
      </div>
    </div>
  </div></div>;
}
