import { useEffect, useRef, useState } from "react";
import "./activity.css";
import { AlertTriangle, Bell, BellOff, BellRing, Check, Code2, ExternalLink, Image as ImageIcon, Info, Megaphone, MessageSquare, Sparkles, StickyNote, Trash2, X, LifeBuoy, Briefcase, HandHelping, Moon, Settings2, CircleAlert } from "lucide-react";
import { dismissNotice, dismissedNotices, markNoticesSeen, noticeKey, noticeLive, noticesEverSeen, seenNotices, type Notice } from "../lib/notices";
import { chime, clearNotifs, disableBrowserNotifications, dismissToast, enableBrowserNotifications, markAllRead, markRead, notify, quietNow, setPrefs, useNotifs, type NotifCat, type NotifKind, type NotifPrefs } from "../lib/notify";
import { elapsed, startJob, useJobs, workingText, type Job } from "../lib/activity";

const levelIcon = (l: Notice["level"]) => (l === "urgent" || l === "warn" ? <AlertTriangle size={16}/> : l === "ok" ? <Sparkles size={16}/> : <Megaphone size={16}/>);
const kindIcon = (k: NotifKind) => k === "aviso" ? <Megaphone size={15}/> : k === "reply" ? <MessageSquare size={15}/> : k === "code" ? <Code2 size={15}/> : k === "pics" ? <ImageIcon size={15}/> : k === "stickys" ? <StickyNote size={15}/> : k === "support" ? <LifeBuoy size={15}/> : k === "duet" ? <Briefcase size={15}/> : <Info size={15}/>;
const catIcon = (c: NotifCat | undefined, k: NotifKind) => c === "needs" ? <HandHelping size={15}/> : c === "error" ? <CircleAlert size={15}/> : kindIcon(k);
const ago = (ms: number) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(ms).toLocaleDateString("es-GT", { day: "numeric", month: "short" }); };

/** Un aviso con su título, texto, botón y (si se puede) la X para cerrarlo. */
export function NoticeCard({ n, onClose }: { n: Notice; onClose?: () => void }) {
  return <div className={`notice-card ${n.level}`} role={n.level === "urgent" ? "alert" : "status"}>
    <span className="notice-ic">{levelIcon(n.level)}</span>
    <div className="notice-body">{n.title && <b>{n.title}</b>}{n.text && <span>{n.text}</span>}
      {n.link && <a className="notice-link" href={n.link} target="_blank" rel="noopener noreferrer">{n.linkLabel || "Ver más"} <ExternalLink size={12}/></a>}</div>
    {onClose && n.dismissible && <button className="ghost small" onClick={onClose} aria-label="Cerrar aviso">✕</button>}
  </div>;
}

/** Avisos visibles arriba de la app (los cerrados no vuelven, salvo que el administrador los edite). */
export function NoticeBanners({ notices }: { notices: Notice[] }) {
  const [closed, setClosed] = useState(() => dismissedNotices());
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 60_000); return () => clearInterval(t); }, []); // para avisos programados
  const show = notices.filter(n => noticeLive(n) && !(n.dismissible && closed.includes(noticeKey(n)))).slice(0, 3);
  if (!show.length) return null;
  return <div className="notice-stack">{show.map(n => <NoticeCard key={n.id} n={n} onClose={() => { dismissNotice(n); setClosed(dismissedNotices()); }}/>)}</div>;
}

/** Cuando el administrador publica (o edita) un aviso, llega una notificación. La primera vez en un dispositivo no se avisa de los viejos. */
export function useNoticeAlerts(notices: Notice[], loaded: boolean) {
  useEffect(() => {
    if (!loaded) return;
    const liveNow = notices.filter(n => noticeLive(n));
    const keys = liveNow.map(noticeKey);
    if (!noticesEverSeen()) { markNoticesSeen(keys); return; }
    const seen = seenNotices();
    const fresh = liveNow.filter(n => !seen.includes(noticeKey(n)));
    fresh.slice(0, 3).forEach(n => notify({ kind: "aviso", title: n.title || "Nuevo aviso de Mon IA", body: n.text }));
    if (fresh.length) markNoticesSeen(keys);
  }, [notices, loaded]);
}

/** Un trabajo en curso: qué hace, en qué paso va y cuánto lleva. */
function JobRow({ j, now, onOpen }: { j: Job; now: number; onOpen: (j: Job) => void }) {
  return <button className="job-row" onClick={() => onOpen(j)} title="Ver">
    <span className="spin-dot"/>
    <span className="bell-txt"><b>{j.title}</b>{j.step && j.step !== j.title && <span>{j.step}</span>}<small className="muted">Trabajando · {elapsed(j.startMs, now)}</small></span>
  </button>;
}
const useTick = (on: boolean, ms = 1000) => { const [now, set] = useState(Date.now()); useEffect(() => { if (!on) return; const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [on, ms]); return now; };
const openJob = (j: Job, onOpenTab: (tab: string) => void) => { if (j.open) j.open(); else if (j.tab) onOpenTab(j.tab); };

/** Indicador de arriba (como en Claude Duet): Mon IA está trabajando en N cosas. Al tocarlo se ve cada una con su paso. */
export function ActivityPill({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const jobs = useJobs(); const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  const now = useTick(open && jobs.length > 0);
  useEffect(() => { if (!jobs.length) setOpen(false); }, [jobs.length]);
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", f); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", f); document.removeEventListener("keydown", k); };
  }, [open]);
  if (!jobs.length) return null;
  const one = jobs.length === 1 ? jobs[0] : null;
  return <div className="bell-wrap" ref={ref}>
    <button className="bg-chip act-pill" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`Mon IA está trabajando en ${jobs.length} ${jobs.length === 1 ? "cosa" : "cosas"}`} title={one ? workingText(one) : "Ver lo que Mon IA está haciendo"}>
      <span className="spin-dot"/><span className="bg-chip-long">{one ? `Trabajando: ${one.title}` : `Trabajando en ${jobs.length} cosas`}</span><span className="bg-chip-short" aria-hidden="true">{jobs.length}</span>
    </button>
    {open && <div className="bell-panel act-panel" role="dialog" aria-label="Lo que Mon IA está haciendo">
      <div className="bell-head"><b>Trabajando ahora</b><button className="ghost small" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={14}/></button></div>
      <div className="bell-section">{jobs.map(j => <JobRow key={j.id} j={j} now={now} onOpen={x => { openJob(x, onOpenTab); setOpen(false); }}/>)}
        <p className="tiny muted">Puedes cambiar de apartado o salir de la pestaña: te aviso cuando termine o si te necesito.</p></div>
    </div>}
  </div>;
}

const PREF_ROWS: Array<[keyof NotifPrefs, string, string]> = [
  ["working", "Cuando estoy trabajando", "Un aviso silencioso si tardo y no estás mirando Mon IA."],
  ["done", "Cuando termino", "Respuestas, código, imágenes, videos y encargos listos."],
  ["needs", "Cuando te necesito", "Una pregunta, algo para revisar o aprobar."],
  ["error", "Si algo falla", "Para que no te quedes esperando."],
  ["news", "Avisos y novedades", "Anuncios de Mon IA y recordatorios."],
  ["sound", "Sonido", "Un sonido corto al terminar o cuando te necesito."],
  ["vibrate", "Vibración", "En teléfonos que la permiten."],
];
/** Qué quieres que te avise, con sonido o no, y «No molestar». */
function NotifPrefsPanel({ onOpenTab, close }: { onOpenTab: (tab: string) => void; close: () => void }) {
  const s = useNotifs(); const p = s.prefs; const quiet = quietNow();
  const until = quiet ? new Date(p.quietUntil).toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" }) : "";
  function test() {
    const job = startJob({ kind: "info", title: "Aviso de prueba", step: "Así se ve cuando estoy trabajando", tab: "" });
    setTimeout(() => job.step("Casi termino"), 1800);
    setTimeout(() => job.done({ title: "Aviso de prueba listo", body: "Así te aviso cuando termino algo.", tab: "" }), 3600);
    chime("done", true);
  }
  return <div className="bell-section notif-prefs"><small className="muted">Qué te aviso</small>
    {PREF_ROWS.filter(([k]) => k !== "vibrate" || (typeof navigator !== "undefined" && "vibrate" in navigator)).map(([k, label, sub]) =>
      <label key={k} className="pref-row"><input type="checkbox" checked={!!p[k]} onChange={e => setPrefs({ [k]: e.target.checked })}/><span><b>{label}</b><small className="muted">{sub}</small></span></label>)}
    <div className="row wrap" style={{ gap: 6 }}>
      {quiet ? <button className="secondary small" onClick={() => setPrefs({ quietUntil: 0 })}><Moon size={13}/> No molestar hasta las {until} · Quitar</button>
        : <button className="secondary small" onClick={() => setPrefs({ quietUntil: Date.now() + 3_600_000 })}><Moon size={13}/> No molestar 1 hora</button>}
      <button className="ghost small" onClick={test}>Probar aviso</button>
    </div>
    <p className="tiny muted">Para que te lleguen con Mon IA cerrada, activa los avisos al teléfono en <button className="linkish" onClick={() => { onOpenTab("settings"); close(); }}>Configuración</button>.</p>
  </div>;
}

/** Campana: lo que te necesita, lo que está en curso, avisos activos, historial y preferencias. */
export function NotificationBell({ notices, onOpenTab }: { notices: Notice[]; onOpenTab: (tab: string) => void }) {
  const s = useNotifs(); const jobs = useJobs(); const [open, setOpen] = useState(false); const [err, setErr] = useState(""); const [prefsOpen, setPrefsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const now = useTick(open && jobs.length > 0);
  const liveNotices = notices.filter(n => noticeLive(n));
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", f); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", f); document.removeEventListener("keydown", k); };
  }, [open]);
  async function turnOn() {
    setErr("");
    const ok = await enableBrowserNotifications();
    if (!ok) setErr(s.supported ? "El navegador no dio permiso. Puedes activarlo en el candado junto a la dirección de la página." : "Este navegador no permite notificaciones.");
    else notify({ kind: "info", title: "Notificaciones activadas", body: "Te aviso cuando esté trabajando, cuando termine y cuando te necesite.", toast: true });
  }
  const rest = s.list.filter(x => !(x.cat === "needs" && !x.read));
  const goTo = (id: string, tab?: string) => { if (tab) onOpenTab(tab); markRead(id); setOpen(false); };
  const label = `Notificaciones${s.needs.length ? ` (${s.needs.length} te ${s.needs.length === 1 ? "necesita" : "necesitan"})` : s.unread ? ` (${s.unread} sin leer)` : ""}`;
  return <div className="bell-wrap" ref={ref}>
    <button className="ghost small bell-btn" onClick={() => { setOpen(o => !o); }} aria-label={label} title={label} aria-expanded={open}>
      <Bell size={16}/>{s.unread > 0 && <span className={`bell-badge${s.needs.length ? " needs" : ""}`}>{s.unread > 9 ? "9+" : s.unread}</span>}
    </button>
    {open && <div className="bell-panel" role="dialog" aria-label="Notificaciones">
      <div className="bell-head"><b>Notificaciones</b>
        <div className="row">{s.unread > 0 && <button className="ghost small" onClick={markAllRead} title="Marcar todo como leído" aria-label="Marcar todo como leído"><Check size={14}/></button>}
          {s.list.length > 0 && <button className="ghost small" onClick={clearNotifs} title="Borrar historial" aria-label="Borrar historial"><Trash2 size={14}/></button>}
          <button className={`ghost small${prefsOpen ? " on" : ""}`} onClick={() => setPrefsOpen(o => !o)} title="Qué te aviso" aria-label="Qué te aviso" aria-expanded={prefsOpen}><Settings2 size={14}/></button>
          <button className="ghost small" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={14}/></button></div></div>
      {s.supported && <div className="bell-browser">
        {s.browser
          ? <><BellRing size={14}/><span>Notificaciones del navegador activadas.</span><button className="linkish" onClick={disableBrowserNotifications}>Desactivar</button></>
          : <><BellOff size={14}/><span>Recibe un aviso aunque no estés mirando Mon IA.</span><button className="secondary small" onClick={() => void turnOn()}>Activar</button></>}
      </div>}
      {err && <p className="tiny warn" style={{ margin: "4px 12px" }}>{err}</p>}
      {quietNow() && !prefsOpen && <p className="tiny muted quiet-note"><Moon size={12}/> No molestar activado: los avisos se guardan aquí sin sonar.</p>}
      {prefsOpen && <NotifPrefsPanel onOpenTab={onOpenTab} close={() => setOpen(false)}/>}
      {s.needs.length > 0 && <div className="bell-section needs-section"><small className="muted">Te necesita</small>
        {s.needs.map(x => <button key={x.id} className="bell-item unread needs" onClick={() => goTo(x.id, x.tab)}>
          <span className="bell-ic">{catIcon(x.cat, x.kind)}</span><span className="bell-txt"><b>{x.title}</b>{x.body && <span>{x.body}</span>}<small className="muted">{ago(x.atMs)}</small></span></button>)}</div>}
      {jobs.length > 0 && <div className="bell-section"><small className="muted">Trabajando ahora</small>
        {jobs.map(j => <JobRow key={j.id} j={j} now={now} onOpen={x => { openJob(x, onOpenTab); setOpen(false); }}/>)}</div>}
      {liveNotices.length > 0 && <div className="bell-section"><small className="muted">Avisos</small>{liveNotices.map(n => <NoticeCard key={n.id} n={n}/>)}</div>}
      <div className="bell-section"><small className="muted">Recientes</small>
        {rest.length === 0 ? <p className="tiny muted">Aquí verás cuando esté trabajando, cuando termine tu respuesta, código o imagen, y cuando te necesite.</p>
          : rest.map(x => <button key={x.id} className={`bell-item${x.read ? "" : " unread"}${x.cat === "error" ? " err" : ""}`} onClick={() => goTo(x.id, x.tab)}>
            <span className="bell-ic">{catIcon(x.cat, x.kind)}</span><span className="bell-txt"><b>{x.title}</b>{x.body && <span>{x.body}</span>}<small className="muted">{ago(x.atMs)}</small></span></button>)}
      </div>
    </div>}
  </div>;
}

/** Avisos flotantes dentro de la app (desaparecen solos; los de «te necesito» duran más). */
export function Toasts({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const s = useNotifs();
  if (!s.toasts.length) return null;
  return <div className="toast-stack" aria-live="polite">{s.toasts.map(t => <div key={t.id} className={`toast ${t.kind} cat-${t.cat}`} role={t.cat === "needs" || t.cat === "error" ? "alert" : "status"}>
    <span className="bell-ic">{catIcon(t.cat, t.kind)}</span>
    <button className="toast-main" onClick={() => { if (t.tab) onOpenTab(t.tab); markRead(t.id); dismissToast(t.id); }}><b>{t.title}</b>{t.body && <span>{t.body}</span>}{t.cat === "needs" && t.tab && <small className="toast-cta">Toca para responder</small>}</button>
    <button className="ghost small" onClick={() => dismissToast(t.id)} aria-label="Cerrar">✕</button>
  </div>)}</div>;
}

