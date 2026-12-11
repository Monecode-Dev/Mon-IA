import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bell, BellOff, BellRing, Check, Code2, ExternalLink, Image as ImageIcon, Info, Megaphone, MessageSquare, Sparkles, StickyNote, Trash2, X, LifeBuoy, Briefcase } from "lucide-react";
import { dismissNotice, dismissedNotices, markNoticesSeen, noticeKey, noticeLive, noticesEverSeen, seenNotices, type Notice } from "../lib/notices";
import { clearNotifs, disableBrowserNotifications, dismissToast, enableBrowserNotifications, markAllRead, notify, useNotifs, type NotifKind } from "../lib/notify";

const levelIcon = (l: Notice["level"]) => (l === "urgent" || l === "warn" ? <AlertTriangle size={16}/> : l === "ok" ? <Sparkles size={16}/> : <Megaphone size={16}/>);
const kindIcon = (k: NotifKind) => k === "aviso" ? <Megaphone size={15}/> : k === "reply" ? <MessageSquare size={15}/> : k === "code" ? <Code2 size={15}/> : k === "pics" ? <ImageIcon size={15}/> : k === "stickys" ? <StickyNote size={15}/> : k === "support" ? <LifeBuoy size={15}/> : k === "duet" ? <Briefcase size={15}/> : <Info size={15}/>;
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

/** Campana: avisos activos, historial de notificaciones y el botón para activar las del navegador. */
export function NotificationBell({ notices, onOpenTab }: { notices: Notice[]; onOpenTab: (tab: string) => void }) {
  const s = useNotifs(); const [open, setOpen] = useState(false); const [err, setErr] = useState("");
  const ref = useRef<HTMLDivElement>(null);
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
    else notify({ kind: "info", title: "Notificaciones activadas", body: "Te avisaré cuando la IA responda, termine tu código o tu imagen, y cuando haya un aviso nuevo.", toast: true });
  }
  return <div className="bell-wrap" ref={ref}>
    <button className="ghost small bell-btn" onClick={() => { setOpen(o => !o); }} aria-label={`Notificaciones${s.unread ? ` (${s.unread} sin leer)` : ""}`} title="Notificaciones" aria-expanded={open}>
      <Bell size={16}/>{s.unread > 0 && <span className="bell-badge">{s.unread > 9 ? "9+" : s.unread}</span>}
    </button>
    {open && <div className="bell-panel" role="dialog" aria-label="Notificaciones">
      <div className="bell-head"><b>Notificaciones</b>
        <div className="row">{s.unread > 0 && <button className="ghost small" onClick={markAllRead} title="Marcar todo como leído"><Check size={14}/></button>}
          {s.list.length > 0 && <button className="ghost small" onClick={clearNotifs} title="Borrar historial"><Trash2 size={14}/></button>}
          <button className="ghost small" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={14}/></button></div></div>
      {s.supported && <div className="bell-browser">
        {s.browser
          ? <><BellRing size={14}/><span>Notificaciones del navegador activadas.</span><button className="linkish" onClick={disableBrowserNotifications}>Desactivar</button></>
          : <><BellOff size={14}/><span>Recibe un aviso aunque no estés mirando Mon IA.</span><button className="secondary small" onClick={() => void turnOn()}>Activar</button></>}
      </div>}
      {err && <p className="tiny warn" style={{ margin: "4px 12px" }}>{err}</p>}
      {liveNotices.length > 0 && <div className="bell-section"><small className="muted">Avisos</small>{liveNotices.map(n => <NoticeCard key={n.id} n={n}/>)}</div>}
      <div className="bell-section"><small className="muted">Recientes</small>
        {s.list.length === 0 ? <p className="tiny muted">Aquí verás cuando la IA responda, Mon Code termine tu código o Mon Pics termine tu imagen.</p>
          : s.list.map(x => <button key={x.id} className={`bell-item${x.read ? "" : " unread"}`} onClick={() => { if (x.tab) onOpenTab(x.tab); setOpen(false); markAllRead(); }}>
            <span className="bell-ic">{kindIcon(x.kind)}</span><span className="bell-txt"><b>{x.title}</b>{x.body && <span>{x.body}</span>}<small className="muted">{ago(x.atMs)}</small></span></button>)}
      </div>
    </div>}
  </div>;
}

/** Avisos flotantes dentro de la app (desaparecen solos). */
export function Toasts({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const s = useNotifs();
  if (!s.toasts.length) return null;
  return <div className="toast-stack" aria-live="polite">{s.toasts.map(t => <div key={t.id} className={`toast ${t.kind}`}>
    <span className="bell-ic">{kindIcon(t.kind)}</span>
    <button className="toast-main" onClick={() => { if (t.tab) onOpenTab(t.tab); dismissToast(t.id); }}><b>{t.title}</b>{t.body && <span>{t.body}</span>}</button>
    <button className="ghost small" onClick={() => dismissToast(t.id)} aria-label="Cerrar">✕</button>
  </div>)}</div>;
}
