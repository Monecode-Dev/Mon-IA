// Anuncios: las personas con cuenta los solicitan, el administrador decide, y solo los aceptados se muestran en el plan Gratis.
import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, Megaphone, PauseCircle, RefreshCw, Trash2, X } from "lucide-react";
import type { User } from "firebase/auth";
import { call, explainError, type AdItem } from "../lib/api";

const STATUS: Record<NonNullable<AdItem["status"]>, string> = { pending: "En revisión", approved: "Aceptado", rejected: "Rechazado", suspended: "Suspendido" };
const okUrl = (v: string) => { try { return new URL(v).protocol === "https:"; } catch { return false; } };

/** Tarjeta de un anuncio (vista previa, chat y panel). */
export function AdCard({ ad, onClick, tag = "Patrocinado" }: { ad: AdItem; onClick?: () => void; tag?: string }) {
  const body = <>
    {ad.imageUrl && okUrl(ad.imageUrl) && <img src={ad.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}/>}
    <span className="ad-body"><small className="ad-tag"><Megaphone size={11}/> {tag}</small><b>{ad.title}</b><span>{ad.text}</span>
      {ad.url && okUrl(ad.url) && <span className="ad-cta">{ad.cta || "Visitar"} <ExternalLink size={12}/></span>}</span>
  </>;
  return ad.url && okUrl(ad.url)
    ? <a className="ad-card" href={ad.url} target="_blank" rel="noopener noreferrer nofollow sponsored" onClick={onClick}>{body}</a>
    : <div className="ad-card">{body}</div>;
}

let cache: { atMs: number; ads: AdItem[] } | null = null;
/** Un anuncio aceptado, rotando, para quien usa el plan Gratis. */
export function AdSlot({ seed }: { seed: number }) {
  const [ads, setAds] = useState<AdItem[]>(cache?.ads ?? []);
  useEffect(() => {
    if (cache && Date.now() - cache.atMs < 120_000) return;
    call.publicAds().then(r => { cache = { atMs: Date.now(), ads: r.ads }; setAds(r.ads); }).catch(() => undefined);
  }, []);
  const ad = ads.length ? ads[Math.abs(seed) % ads.length] : null;
  useEffect(() => { if (ad) void call.adEvent(ad.id, "view").catch(() => undefined); }, [ad?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ad) return null;
  return <div className="ad-slot"><AdCard ad={ad} onClick={() => void call.adEvent(ad.id, "click").catch(() => undefined)}/></div>;
}

/** Página «Anuncios»: solicitar uno y ver el estado de los tuyos. */
export function AdsView({ user, onLogin, guest }: { user: User | null; onLogin: () => void; guest: boolean }) {
  const [f, setF] = useState({ title: "", text: "", imageUrl: "", url: "", cta: "" });
  const [mine, setMine] = useState<AdItem[]>([]); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(() => { if (user && !guest) call.myAds().then(r => setMine(r.ads)).catch(() => undefined); }, [user, guest]);
  useEffect(() => { load(); }, [load]);
  async function send() {
    setBusy(true); setMsg("");
    try { await call.requestAd(f); setMsg("¡Listo! Tu anuncio quedó en revisión. Te avisaremos aquí cuando lo acepten."); setF({ title: "", text: "", imageUrl: "", url: "", cta: "" }); load(); }
    catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  const preview: AdItem = { id: "preview", ...f, title: f.title || "Título de tu anuncio", text: f.text || "Aquí va la descripción de lo que ofreces." };
  return <section className="content-view ads-view">
    <h1><Megaphone size={22}/> Anuncios</h1>
    <p className="muted">Promociona tu negocio, proyecto o evento dentro de Mon IA. Los anuncios aceptados aparecen a quienes usan el plan Gratis. Cada anuncio lo revisa el equipo de Mon IA antes de mostrarse.</p>
    {!user || guest ? <div className="panel"><p>Inicia sesión con Google para solicitar un anuncio.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div> : <>
      <div className="ads-form-grid">
        <div className="panel ads-form">
          <h3>Solicitar un anuncio</h3>
          <label className="field">Título<input value={f.title} maxLength={60} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Panadería La Espiga"/></label>
          <label className="field">Descripción<textarea value={f.text} maxLength={220} rows={3} onChange={e => setF({ ...f, text: e.target.value })} placeholder="Pan recién horneado todos los días en Villanueva."/></label>
          <label className="field">Imagen (enlace https, opcional)<input value={f.imageUrl} inputMode="url" autoCapitalize="none" onChange={e => setF({ ...f, imageUrl: e.target.value })} placeholder="https://…/foto.jpg"/></label>
          <label className="field">Página web (opcional)<input value={f.url} inputMode="url" autoCapitalize="none" onChange={e => setF({ ...f, url: e.target.value })} placeholder="https://tu-pagina.com"/></label>
          <label className="field">Texto del botón (opcional)<input value={f.cta} maxLength={24} onChange={e => setF({ ...f, cta: e.target.value })} placeholder="Visitar"/></label>
          <button className="primary" disabled={busy || f.title.trim().length < 3 || f.text.trim().length < 10} onClick={() => void send()}>{busy ? "Enviando…" : "Enviar para revisión"}</button>
          {msg && <div className="notice">{msg}</div>}
        </div>
        <div className="ads-preview"><small className="muted">Así se verá</small><AdCard ad={preview}/></div>
      </div>
      <div className="panel"><div className="row between"><h3>Mis anuncios</h3><button className="ghost small" onClick={load} aria-label="Actualizar"><RefreshCw size={14}/></button></div>
        {!mine.length ? <p className="muted tiny">Todavía no has solicitado anuncios.</p> : mine.map(a => <div className="ad-row" key={a.id}>
          <span className={`badge ad-st ${a.status}`}>{STATUS[a.status ?? "pending"]}</span><b>{a.title}</b>{a.reviewNote && <span className="muted tiny"> · {a.reviewNote}</span>}
          <button className="ghost small" aria-label="Borrar anuncio" onClick={() => { if (confirm(`¿Borrar el anuncio «${a.title}»?`)) void call.deleteMyAd(a.id).then(load).catch(e => setMsg(explainError(e))); }}><Trash2 size={13}/></button></div>)}
      </div>
    </>}
  </section>;
}

/** Panel de administración: aceptar, rechazar o suspender anuncios. */
export function AdsAdmin() {
  const [ads, setAds] = useState<AdItem[]>([]); const [msg, setMsg] = useState(""); const [filter, setFilter] = useState<"all" | NonNullable<AdItem["status"]>>("pending");
  const load = useCallback(() => { call.adminAds().then(r => setAds(r.ads)).catch(e => setMsg(explainError(e))); }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (a: AdItem, status: NonNullable<AdItem["status"]>) => {
    const note = status === "rejected" ? (prompt("Motivo del rechazo (lo verá la persona, opcional):") ?? "") : "";
    try { await call.reviewAd(a.id, status, note); setMsg(status === "approved" ? "Anuncio aceptado: aparecerá en el plan Gratis en un minuto." : "Listo."); load(); } catch (e) { setMsg(explainError(e)); }
  };
  const shown = ads.filter(a => filter === "all" || a.status === filter);
  const count = (s: NonNullable<AdItem["status"]>) => ads.filter(a => a.status === s).length;
  return <div>
    <div className="notice">Solo los anuncios <b>aceptados</b> se muestran, y solo a quienes usan el plan Gratis. Puedes suspender uno en cualquier momento.</div>
    <div className="row wrap">{(["pending", "approved", "suspended", "rejected", "all"] as const).map(s => <button key={s} className={filter === s ? "secondary small active" : "ghost small"} onClick={() => setFilter(s)}>{s === "all" ? `Todos (${ads.length})` : `${STATUS[s]} (${count(s)})`}</button>)}
      <button className="ghost small" onClick={load} aria-label="Actualizar"><RefreshCw size={14}/></button></div>
    {!shown.length && <p className="muted">No hay anuncios aquí.</p>}
    {shown.map(a => <div className="panel ad-admin" key={a.id}>
      <AdCard ad={a} tag={STATUS[a.status ?? "pending"]}/>
      <div className="muted tiny">De {a.ownerName || "—"} {a.ownerEmail ? `(${a.ownerEmail})` : ""} · {a.createdAtMs ? new Date(a.createdAtMs).toLocaleString("es-GT") : ""} · {a.views ?? 0} vistas · {a.clicks ?? 0} clics</div>
      <div className="row wrap">
        {a.status !== "approved" && <button className="primary small" onClick={() => void act(a, "approved")}><Check size={14}/> Aceptar</button>}
        {a.status === "approved" && <button className="secondary small" onClick={() => void act(a, "suspended")}><PauseCircle size={14}/> Suspender</button>}
        {a.status !== "rejected" && <button className="secondary small" onClick={() => void act(a, "rejected")}><X size={14}/> Rechazar</button>}
      </div></div>)}
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
