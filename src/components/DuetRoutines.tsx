// Mon Rutinas (dentro de Mon Duet): tareas que Duet hace sola a una hora fija. Se crean pidiéndolo en el chat
// («cada mañana a las 7 hazme un resumen») o aquí mismo.
import { useEffect, useState } from "react";
import { CalendarClock, Pause, Play, Plus, Trash2, Zap } from "lucide-react";
import { REPEAT_LABEL, fmtTime, sys, type Routine } from "../lib/systems";

// Rutinas listas para activar con un toque (como el resumen de la mañana de un buen asistente).
const PRESETS: { label: string; text: string; time: string; repeat: Routine["repeat"] }[] = [
  { label: "Resumen de la mañana (7:30)", time: "07:30", repeat: "daily", text: "Resumen de la mañana: lo vencido y lo de hoy primero, mi plan del día por bloques de hora, lo que dejaron listo mis Mínimons y una sola recomendación de por dónde empezar" },
  { label: "Repaso semanal (17:00)", time: "17:00", repeat: "weekly", text: "Repaso de la semana: qué terminé, qué quedó pendiente y qué conviene dejar listo para el lunes" }
];

export default function DuetRoutines({ refreshKey }: { refreshKey: unknown }) {
  const [items, setItems] = useState<Routine[] | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState("");
  const [text, setText] = useState(""); const [time, setTime] = useState("07:30"); const [repeat, setRepeat] = useState<Routine["repeat"]>("daily"); const [adding, setAdding] = useState(false);
  useEffect(() => { void sys.routines("list").then(r => setItems(r.items)).catch(() => setItems(null)); }, [refreshKey]);
  async function run(id: string, f: () => Promise<{ items: Routine[] }>) { setBusy(id); setErr(""); try { setItems((await f()).items); } catch (e) { setErr((e as Error).message); } finally { setBusy(""); } }
  if (items === null) return null;
  return <section className="duet-card duet-routines">
    <header><CalendarClock size={16}/><b>Rutinas</b><span className="spacer"/><button className="ghost small" onClick={() => setAdding(a => !a)}><Plus size={14}/> Nueva</button></header>
    {!items.length && !adding && <>
      <p className="muted small">Pídele a Duet algo que haga sola cada día, por ejemplo: «cada mañana a las 7 hazme un resumen de mis pendientes».</p>
      <div className="routine-presets">{PRESETS.map(p => <button key={p.text} className="ghost small" disabled={!!busy} onClick={() => void run(p.time, () => sys.routines("add", p))}><Zap size={13}/> {p.label}</button>)}</div>
    </>}
    {adding && <div className="routine-form">
      <input value={text} maxLength={300} placeholder="Qué hará Duet (por ejemplo: resumen de mis pendientes del día)" onChange={e => setText(e.target.value)}/>
      <div className="row"><input type="time" value={time} onChange={e => setTime(e.target.value)} aria-label="Hora"/>
        <select value={repeat} onChange={e => setRepeat(e.target.value as Routine["repeat"])} aria-label="Repetición">{(Object.keys(REPEAT_LABEL) as Routine["repeat"][]).map(r => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}</select>
        <button className="primary small" disabled={!text.trim() || busy === "add"} onClick={() => void run("add", () => sys.routines("add", { text, time, repeat })).then(() => { setText(""); setAdding(false); })}>Crear</button></div></div>}
    <ul className="duet-list">{items.map(r => <li key={r.id} className={r.enabled ? "" : "paused"}>
      <span className="duet-text">{r.text}<small className="muted"> · {REPEAT_LABEL[r.repeat]} a las {r.time}{r.enabled && r.nextMs ? ` · la próxima: ${fmtTime(r.nextMs)}` : r.enabled ? "" : " · en pausa"}</small></span>
      <button className="ghost small" title="Hacerla ahora (gasta 1 mensaje)" disabled={!!busy} onClick={() => void run(r.id, () => sys.routineRun(r.id))}><Zap size={13}/></button>
      <button className="ghost small" title={r.enabled ? "Pausar" : "Reanudar"} disabled={!!busy} onClick={() => void run(r.id, () => sys.routines("toggle", { id: r.id }))}>{r.enabled ? <Pause size={13}/> : <Play size={13}/>}</button>
      <button className="ghost small" title="Borrar" disabled={!!busy} onClick={() => { if (confirm(`¿Borrar la rutina «${r.text}»?`)) void run(r.id, () => sys.routines("delete", { id: r.id })); }}><Trash2 size={13}/></button></li>)}</ul>
    <small className="muted tiny">Cada vez que corre, Duet deja la respuesta en una conversación de la rutina y gasta 1 mensaje de tu plan. Corre mientras Mon IA está abierta y, además, una vez al día aunque esté cerrada.</small>
    {err && <p className="support-err">{err}</p>}
  </section>;
}
