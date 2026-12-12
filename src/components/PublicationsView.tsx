import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, EyeOff, Flag, Gamepad2, Image as ImageIcon, LayoutGrid, Link2, Music2, Play, RefreshCw, Search, Trash2, Video, X } from "lucide-react";
import { call, type PubItem, type PubKind, type Score } from "../lib/api";
import { PUB_TABS, pubFileUrl } from "../lib/pubs";
import ErrorCard from "./ErrorCard";
import Mascot from "./Mascot";

type Lists = Partial<Record<PubKind, PubItem[]>>;
const KIND_INFO: Record<PubKind, { title: string; empty: string; tool: string; toolLabel: string; icon: React.ReactNode }> = {
  app: { title: "Juegos y apps", empty: "Aún no hay juegos ni apps publicados.", tool: "code", toolLabel: "Crear en Mon Code", icon: <Gamepad2 size={16}/> },
  video: { title: "Videos Mon", empty: "Aún no hay videos publicados.", tool: "videos", toolLabel: "Crear en Mon Videos", icon: <Video size={16}/> },
  pic: { title: "Pinturas Mon", empty: "Aún no hay imágenes publicadas.", tool: "pics", toolLabel: "Crear en Mon Pics", icon: <ImageIcon size={16}/> },
  music: { title: "Música Mon", empty: "Aún no hay canciones publicadas.", tool: "music", toolLabel: "Crear en Mon Música", icon: <Music2 size={16}/> }
};
const CAT: Record<string, string> = { juego: "Juego", app: "App", web: "Página web" };
const openTool = (t: string) => window.dispatchEvent(new CustomEvent("mon:open-tab", { detail: t }));
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const ago = (ms: number) => new Date(ms).toLocaleDateString("es-GT", { day: "numeric", month: "short" });

/** Galería pública de todo lo que la comunidad publicó con Mon IA. */
export default function PublicationsView({ signedIn, isAdmin, onLogin }: { signedIn: boolean; isAdmin: boolean; onLogin: () => void }) {
  const [lists, setLists] = useState<Lists | null>(null); const [error, setError] = useState<unknown>(null);
  const [tab, setTab] = useState<PubKind | "all">("all"); const [q, setQ] = useState("");
  const [viewPic, setViewPic] = useState<PubItem | null>(null); const [note, setNote] = useState("");
  const load = () => { setError(null); void call.listPublications().then(r => setLists(r.items)).catch(e => { setError(e); setLists(l => l ?? {}); }); };
  useEffect(load, [signedIn]);
  const filtered = useMemo(() => {
    const t = norm(q.trim());
    const out: Lists = {};
    for (const k of Object.keys(KIND_INFO) as PubKind[]) out[k] = (lists?.[k] ?? []).filter(x => !t || norm(`${x.title} ${x.ownerName} ${x.cat ? CAT[x.cat] : ""}`).includes(t));
    return out;
  }, [lists, q]);
  const kinds = (tab === "all" ? Object.keys(KIND_INFO) : [tab]) as PubKind[];
  const total = Object.values(filtered).reduce((n, l) => n + (l?.length ?? 0), 0);

  async function remove(kind: PubKind, x: PubItem) {
    const msg = kind === "app" ? `¿Quitar «${x.title}» de Publicaciones? Su enlace seguirá funcionando.` : `¿Quitar «${x.title}» de Publicaciones? Se borra para todos.`;
    if (!confirm(msg)) return;
    try { await call.removePublication(kind, x.id); setLists(l => ({ ...l, [kind]: (l?.[kind] ?? []).filter(y => y.id !== x.id) })); } catch (e) { setError(e); }
  }
  async function report(kind: PubKind, x: PubItem) {
    const reason = prompt(`¿Por qué reportas «${x.title}»? (opcional)`);
    if (reason === null) return;
    try { await call.reportPublication(kind, x.id, reason); setNote("Gracias. El equipo de Mon IA lo va a revisar."); setTimeout(() => setNote(""), 4000); } catch (e) { setError(e); }
  }
  async function hide(kind: PubKind, x: PubItem) {
    try { await call.adminSetPubHidden(kind, x.id, !x.hidden); setLists(l => ({ ...l, [kind]: (l?.[kind] ?? []).map(y => (y.id === x.id ? { ...y, hidden: !x.hidden, reports: x.hidden ? 0 : y.reports } : y)) })); } catch (e) { setError(e); }
  }
  const actions = (kind: PubKind, x: PubItem) => <span className="pub-actions">
    {isAdmin && <button className="ghost small" onClick={() => void hide(kind, x)} title={x.hidden ? "Volver a mostrar" : "Ocultar"} aria-label={x.hidden ? "Volver a mostrar" : "Ocultar"}><EyeOff size={14}/></button>}
    {(x.mine || isAdmin) ? <button className="ghost small" onClick={() => void remove(kind, x)} title="Quitar de Publicaciones" aria-label={`Quitar ${x.title}`}><Trash2 size={14}/></button>
      : <button className="ghost small" onClick={() => void report(kind, x)} title="Reportar" aria-label={`Reportar ${x.title}`}><Flag size={14}/></button>}
  </span>;
  const badges = (x: PubItem) => <>{x.mine && <span className="badge">Tuya</span>}{isAdmin && x.hidden && <span className="badge bad">Oculta</span>}{isAdmin && (x.reports ?? 0) > 0 && <span className="badge bad">{x.reports} reportes</span>}</>;

  return <section className="content-view pubs-view">
    <header className="pubs-head"><LayoutGrid size={26}/><div><h1>Publicaciones</h1>
      <p className="muted">Juegos, apps, videos, pinturas y música que la comunidad creó con Mon IA. Publica lo tuyo desde Mon Code, Mon Videos, Mon Pics o Mon Música.</p></div></header>
    <div className="pubs-tools">
      <div className="search"><Search size={14}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre o autor" aria-label="Buscar publicaciones"/>{q && <button className="ghost small" onClick={() => setQ("")} aria-label="Borrar búsqueda"><X size={13}/></button>}</div>
      <button className="ghost small" onClick={load} title="Actualizar" aria-label="Actualizar"><RefreshCw size={14}/></button>
    </div>
    <div className="seg pubs-tabs" role="tablist">{PUB_TABS.map(t => <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>{t.label}</button>)}</div>
    <ErrorCard error={error} onClose={() => setError(null)} onRetry={load} compact/>
    {note && <p className="pubs-note" role="status">{note}</p>}
    {!lists ? <p className="muted">Cargando publicaciones…</p> : <>
      {q && total === 0 && <p className="muted">No hay publicaciones con «{q}».</p>}
      {kinds.map(k => {
        const items = filtered[k] ?? []; const shown = tab === "all" ? items.slice(0, 8) : items;
        if (tab === "all" && q && !items.length) return null;
        return <div key={k} className="pubs-section">
          <div className="row between pubs-sec-head"><h2>{KIND_INFO[k].icon} {KIND_INFO[k].title} <small className="muted">{items.length}</small></h2>
            {tab === "all" && items.length > shown.length && <button className="linkish" onClick={() => setTab(k)}>Ver todo</button>}</div>
          {!items.length ? <div className="pubs-empty"><Mascot kind={k === "app" ? "code" : k === "pic" ? "pics" : k} size={44} still/><span>{q ? "Sin resultados." : KIND_INFO[k].empty}</span>
              {!q && <button className="secondary small" onClick={() => (signedIn ? openTool(KIND_INFO[k].tool) : onLogin())}>{KIND_INFO[k].toolLabel}</button>}</div>
            : <div className={`pubs-grid ${k}`}>{shown.map(x => k === "app" ? <AppCard key={x.id} x={x} actions={actions(k, x)} badges={badges(x)}/>
              : k === "video" ? <VideoCard key={x.id} x={x} actions={actions(k, x)} badges={badges(x)}/>
              : k === "pic" ? <PicCard key={x.id} x={x} onOpen={() => setViewPic(x)} actions={actions(k, x)} badges={badges(x)}/>
              : <MusicCard key={x.id} x={x} actions={actions(k, x)} badges={badges(x)}/>)}</div>}
        </div>;
      })}
    </>}
    {viewPic && <div className="modal-wrap" onClick={() => setViewPic(null)}><div className="modal pub-lightbox" onClick={e => e.stopPropagation()} role="dialog" aria-label={viewPic.title}>
      <div className="modal-head"><h2>{viewPic.title}</h2><button className="ghost" onClick={() => setViewPic(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <img src={pubFileUrl(viewPic.id)} alt={viewPic.title}/>
      <div className="row between"><small className="muted">De {viewPic.ownerName} · {ago(viewPic.at)}</small><a className="btn secondary" href={`${pubFileUrl(viewPic.id)}&dl=1`}><Download size={14}/> Descargar</a></div>
    </div></div>}
  </section>;
}

function Meta({ x, actions, badges }: { x: PubItem; actions: React.ReactNode; badges: React.ReactNode }) {
  return <div className="pub-meta"><div className="pub-title"><b title={x.title}>{x.title}</b><small className="muted">De {x.ownerName} · {ago(x.at)} {badges}</small></div>{actions}</div>;
}
function AppCard({ x, actions, badges }: { x: PubItem; actions: React.ReactNode; badges: React.ReactNode }) {
  const [copied, setCopied] = useState(false); const url = `${location.origin}/a/${x.id}`;
  return <article className={`pub-card app${x.hidden ? " is-hidden" : ""}`}>
    <a className="pub-app-top" href={`/a/${x.id}`} target="_blank" rel="noopener"><img src={`/api/appIcon?id=${encodeURIComponent(x.id)}&k=192`} alt="" width={56} height={56} loading="lazy"/>
      <span><b>{x.title}</b>{x.cat && <span className="badge">{CAT[x.cat]}</span>}<small className="muted pub-link">{location.host}/a/{x.id}</small></span></a>
    <Meta x={x} actions={actions} badges={badges}/>
    <div className="row pub-app-btns"><a className="btn primary small" href={`/a/${x.id}`} target="_blank" rel="noopener"><ExternalLink size={13}/> Abrir</a>
      <button className="secondary small" onClick={() => { void navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}><Link2 size={13}/> {copied ? "Copiado" : "Copiar enlace"}</button></div>
  </article>;
}
function VideoCard({ x, actions, badges }: { x: PubItem; actions: React.ReactNode; badges: React.ReactNode }) {
  const [play, setPlay] = useState(false);
  return <article className={`pub-card video${x.v ? " vertical" : ""}${x.hidden ? " is-hidden" : ""}`}>
    <div className="pub-media">{play ? <video src={pubFileUrl(x.id)} controls autoPlay playsInline/>
      : <button className="pub-poster" onClick={() => setPlay(true)} aria-label={`Ver ${x.title}`}><img src={pubFileUrl(x.id, true)} alt="" loading="lazy" onError={e => { (e.target as HTMLImageElement).style.visibility = "hidden"; }}/><span className="pub-play"><Play size={22}/></span></button>}</div>
    <Meta x={x} actions={<>{actions}<a className="ghost small" href={`${pubFileUrl(x.id)}&dl=1`} title="Descargar" aria-label="Descargar"><Download size={14}/></a></>} badges={badges}/>
  </article>;
}
function PicCard({ x, onOpen, actions, badges }: { x: PubItem; onOpen: () => void; actions: React.ReactNode; badges: React.ReactNode }) {
  return <article className={`pub-card pic${x.hidden ? " is-hidden" : ""}`}>
    <button className="pub-poster" onClick={onOpen} aria-label={`Ver ${x.title}`}><img src={pubFileUrl(x.id, true)} alt={x.title} loading="lazy" onError={e => { const i = e.target as HTMLImageElement; if (!i.dataset.full) { i.dataset.full = "1"; i.src = pubFileUrl(x.id); } }}/></button>
    <Meta x={x} actions={actions} badges={badges}/>
  </article>;
}
function MusicCard({ x, actions, badges }: { x: PubItem; actions: React.ReactNode; badges: React.ReactNode }) {
  const [url, setUrl] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  async function prepare() {
    setBusy(true); setErr("");
    try {
      const [{ score }, eng] = await Promise.all([call.getPubScore(x.id), import("../lib/studioEngine")]);
      const a = await eng.renderScore(score as Score); setUrl(URL.createObjectURL(a.blob));
      setTimeout(() => void audio.current?.play().catch(() => undefined), 50);
    } catch { setErr("No se pudo tocar esta canción. Inténtalo de nuevo."); } finally { setBusy(false); }
  }
  const file = `${x.title.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "cancion-mon"}.wav`;
  return <article className={`pub-card music${x.hidden ? " is-hidden" : ""}`}>
    <div className="pub-music-top"><Mascot kind="music" size={40} still busy={busy}/>
      {url ? <audio ref={audio} src={url} controls/> : <button className="primary small" disabled={busy} onClick={() => void prepare()}><Play size={14}/> {busy ? "Preparando…" : "Escuchar"}</button>}</div>
    {err && <p className="tiny bad">{err}</p>}
    <Meta x={x} actions={<>{actions}{url && <a className="ghost small" href={url} download={file} title="Descargar" aria-label="Descargar"><Download size={14}/></a>}</>} badges={badges}/>
  </article>;
}
