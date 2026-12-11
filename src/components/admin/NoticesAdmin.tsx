import { useEffect, useState } from "react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Plus, Save, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { safeLink } from "../../lib/presentation";
import { MAX_NOTICES, NOTICE_LEVELS, cleanNotices, noticeLive, useNotices, type Notice } from "../../lib/notices";
import { NoticeCard } from "../Notices";
import ErrorCard from "../ErrorCard";

const newId = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const blank = (): Notice => ({ id: newId(), active: true, level: "info", title: "", text: "", link: "", linkLabel: "", startsAtMs: 0, endsAtMs: 0, dismissible: true, createdAtMs: Date.now(), updatedAtMs: Date.now() });
/** «2026-12-12T09:00» en la hora de este dispositivo ↔ milisegundos. */
const toLocal = (ms: number) => { if (!ms) return ""; const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocal = (v: string) => (v ? new Date(v).getTime() || 0 : 0);

/** Pestaña «Avisos»: crear, editar, ordenar, programar y quitar avisos para todos. */
export default function NoticesAdmin() {
  const live = useNotices();
  const [list, setList] = useState<Notice[]>([]); const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  useEffect(() => { if (!dirty) setList(live.notices); }, [live.notices, dirty]);
  const up = (i: number, patch: Partial<Notice>) => { setList(l => l.map((n, j) => (j === i ? { ...n, ...patch, updatedAtMs: Date.now() } : n))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => { setList(l => { const c = [...l]; const j = i + d; if (j < 0 || j >= c.length) return l; [c[i], c[j]] = [c[j], c[i]]; return c; }); setDirty(true); };
  const add = () => { if (list.length >= MAX_NOTICES) { setError(new Error(`Puedes tener hasta ${MAX_NOTICES} avisos. Borra alguno viejo.`)); return; } setList(l => [blank(), ...l]); setDirty(true); };

  async function save() {
    if (!db) return;
    const bad = list.find(n => n.link.trim() && !safeLink(n.link));
    if (bad) { setError(new Error(`El enlace del aviso «${bad.title || bad.text.slice(0, 30)}» debe empezar con https://`)); return; }
    if (list.some(n => !n.title.trim() && !n.text.trim())) { setError(new Error("Hay un aviso vacío: escribe un título o un texto, o bórralo.")); return; }
    setBusy(true); setError(null);
    try {
      // Solo se escribe el campo «notices»: el resto de config/public no cambia.
      await setDoc(doc(db, "config", "public"), { notices: cleanNotices(list), noticesUpdatedAt: serverTimestamp() }, { merge: true });
      setDirty(false); setMsg("Avisos guardados. Se ven en Mon IA en unos segundos, y quien tenga las notificaciones activas recibe uno nuevo.");
    } catch (e) { setError(e); } finally { setBusy(false); }
  }

  return <div className="cfg">
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {msg && <div className="cmd-toast" onClick={() => setMsg("")}>{msg}</div>}
    <div className="notice">Avisos para todas las personas que usan Mon IA. Se ven arriba de la app, quedan en la campana 🔔 y, si la persona activó las notificaciones, le llega una notificación cuando publicas uno nuevo o lo editas. Puedes programar desde y hasta cuándo se muestran.</div>
    <div className="row wrap"><button className="secondary" onClick={add}><Plus size={14}/> Nuevo aviso</button>
      <span className="tiny muted">{list.filter(n => noticeLive(n)).length} visibles ahora · {list.length} en total</span></div>
    {list.length === 0 && <p className="muted">Todavía no hay avisos. Pulsa «Nuevo aviso».</p>}
    {list.map((n, i) => <div key={n.id} className={`panel notice-edit${noticeLive(n) ? "" : " off"}`}>
      <div className="row wrap" style={{ justifyContent: "space-between" }}>
        <b>{n.title || "Aviso sin título"} <small className="muted">{noticeLive(n) ? "· visible" : n.active ? "· programado o vencido" : "· oculto"}</small></b>
        <div className="row">
          <button className="ghost small" onClick={() => up(i, { active: !n.active })} title={n.active ? "Ocultar" : "Mostrar"}>{n.active ? <><EyeOff size={13}/> Ocultar</> : <><Eye size={13}/> Mostrar</>}</button>
          <button className="ghost small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Subir"><ArrowUp size={13}/></button>
          <button className="ghost small" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Bajar"><ArrowDown size={13}/></button>
          <button className="ghost small" onClick={() => { if (list.length >= MAX_NOTICES) return; setList(l => [...l.slice(0, i + 1), { ...n, id: newId(), title: `${n.title} (copia)`.trim(), createdAtMs: Date.now(), updatedAtMs: Date.now() }, ...l.slice(i + 1)]); setDirty(true); }} aria-label="Duplicar"><Copy size={13}/></button>
          <button className="ghost small" onClick={() => { if (confirm("¿Borrar este aviso?")) { setList(l => l.filter((_, j) => j !== i)); setDirty(true); } }} aria-label="Borrar"><Trash2 size={13}/></button>
        </div>
      </div>
      <div className="grid2">
        <label className="field">Título<input value={n.title} maxLength={80} onChange={e => up(i, { title: e.target.value })} placeholder="Ej.: ¡Bienvenidos a la presentación!"/></label>
        <label className="field">Tipo<select value={n.level} onChange={e => up(i, { level: e.target.value as Notice["level"] })}>{NOTICE_LEVELS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      </div>
      <label className="field">Texto<textarea rows={3} maxLength={600} value={n.text} onChange={e => up(i, { text: e.target.value })} placeholder="Lo que quieres que todos lean."/></label>
      <div className="grid2">
        <label className="field">Enlace del botón (opcional)<input value={n.link} onChange={e => up(i, { link: e.target.value })} placeholder="https://…"/></label>
        <label className="field">Texto del botón<input value={n.linkLabel} maxLength={40} onChange={e => up(i, { linkLabel: e.target.value })} placeholder="Ver más"/></label>
        <label className="field">Mostrar desde (opcional)<input type="datetime-local" value={toLocal(n.startsAtMs)} onChange={e => up(i, { startsAtMs: fromLocal(e.target.value) })}/></label>
        <label className="field">Mostrar hasta (opcional)<input type="datetime-local" value={toLocal(n.endsAtMs)} onChange={e => up(i, { endsAtMs: fromLocal(e.target.value) })}/></label>
      </div>
      {n.link.trim() && !safeLink(n.link) && <small className="warn tiny">El enlace debe empezar con https://</small>}
      <label className="toggle-row"><input type="checkbox" role="switch" checked={n.dismissible} onChange={e => up(i, { dismissible: e.target.checked })}/><span className="toggle-ui" aria-hidden/><span><b>Se puede cerrar</b><small className="muted">Si lo apagas, el aviso queda fijo mientras esté visible.</small></span></label>
      <p className="tiny muted">Vista previa:</p>
      <NoticeCard n={n} onClose={undefined}/>
    </div>)}
    <div className="cfg-save"><button className="primary" disabled={!dirty || busy} onClick={() => void save()}><Save size={15}/> {busy ? "Guardando…" : dirty ? "Guardar avisos" : "Sin cambios"}</button>
      {dirty && <button className="ghost" onClick={() => setDirty(false)}>Descartar</button>}</div>
    <p className="tiny muted">El «Aviso para todos» de la pestaña Configuración sigue funcionando igual. Aquí puedes tener varios a la vez.</p>
  </div>;
}
