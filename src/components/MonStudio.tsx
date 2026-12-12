import { useCallback, useEffect, useRef, useState } from "react";
import { Clapperboard, Download, LogIn, Music, Sparkles } from "lucide-react";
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
  const t = TEXT[kind]; const Icon = kind === "video" ? Clapperboard : Music;
  if (!uid) return <section className="content-view feature-locked"><div className="studio-hero-ic"><Icon size={44}/></div><h1>{t.title}</h1>
    <p>{t.desc} Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio kind={kind} onPlans={onPlans}/>;
}

function Studio({ kind, onPlans }: { kind: MediaKind; onPlans: () => void }) {
  const t = TEXT[kind]; const Icon = kind === "video" ? Clapperboard : Music;
  const [prompt, setPrompt] = useState(""); const [vertical, setVertical] = useState(false);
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

  const create = async () => {
    const p = prompt.trim(); if (p.length < 4 || busy) return;
    setBusy(true); setError(null);
    try {
      const r = await call.mediaStart(kind, p, vertical);
      setItems(list => [{ id: r.id, kind, status: "running", url: null, error: null, prompt: p, createdAtMs: Date.now() }, ...list]);
      setPrompt(""); poll(r.id);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  return <section className="content-view studio">
    <header className="studio-head"><div className="studio-hero-ic"><Icon size={30}/></div><div><h1>{t.title}</h1><p className="muted">{t.desc}</p></div></header>
    <div className="panel studio-form">
      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder={t.placeholder} rows={3} maxLength={900}
        onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void create(); }}/>
      <div className="row between">
        <div className="row">
          {kind === "video" && <label className="studio-toggle"><input type="checkbox" checked={vertical} onChange={e => setVertical(e.target.checked)}/> Vertical (para TikTok o Reels)</label>}
          <VoiceButton value={prompt} onChange={setPrompt}/>
        </div>
        <button className="primary" disabled={busy || prompt.trim().length < 4} onClick={() => void create()}><Sparkles size={15}/> {busy ? "Enviando…" : t.button}</button>
      </div>
      <div className="studio-ideas">{IDEAS[kind].map(i => <button key={i} className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
      <p className="tiny muted">Crear un {t.noun} toma de 1 a 5 minutos. Puedes seguir usando Mon IA y te avisamos cuando esté listo.</p>
    </div>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
    {items.length > 0 && <div className={kind === "video" ? "studio-grid" : "studio-list"}>
      {items.map(x => <article key={x.id} className={`studio-item ${x.status}`}>
        {x.status === "done" && x.url
          ? (kind === "video" ? <video src={x.url} controls playsInline preload="metadata"/> : <audio src={x.url} controls preload="none"/>)
          : x.status === "running" ? <div className="studio-wait"><span className="typing"><i/><i/><i/></span> Creando tu {t.noun}…</div>
          : <div className="studio-wait err">{x.error ?? "No se pudo crear."}</div>}
        <div className="studio-meta"><span>{x.prompt}</span>
          {x.status === "done" && x.url && <a className="ghost small" href={x.url} download target="_blank" rel="noreferrer" aria-label="Descargar"><Download size={14}/></a>}</div>
      </article>)}
    </div>}
  </section>;
}
