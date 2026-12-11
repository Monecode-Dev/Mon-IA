// Tablero de Mon Duet: lo que viene hoy, pendientes, lo que Duet recuerda de ti y un saludo proactivo.
import { useState } from "react";
import { Brain, Check, CircleAlert, ListTodo, Plus, Trash2 } from "lucide-react";
import { dayLoad, duetAction, fmtDue, isToday, useDuetState } from "../lib/duetBoard";
import type { DuetTask } from "../lib/types";

const LOAD_TEXT = { libre: "Día libre", ligero: "Día ligero", normal: "Día normal", cargado: "Día cargado" } as const;

function greeting(tasks: DuetTask[]): { text: string; prompt: string } | null {
  const { today, overdue } = dayLoad(tasks);
  if (overdue && today) return { text: `Tienes ${overdue} ${overdue === 1 ? "pendiente vencido" : "pendientes vencidos"} y ${today} para hoy.`, prompt: "Revisa mis pendientes vencidos y los de hoy, y dime en qué orden hacerlos." };
  if (overdue) return { text: `Tienes ${overdue} ${overdue === 1 ? "pendiente vencido" : "pendientes vencidos"}.`, prompt: "Tengo pendientes vencidos. Ayúdame a decidir qué hago con cada uno." };
  if (today) return { text: `Tienes ${today} ${today === 1 ? "pendiente" : "pendientes"} para hoy.`, prompt: "Organiza mi día con mis pendientes de hoy." };
  const soon = tasks.filter(t => !t.done && t.dueMs && t.dueMs > Date.now()).sort((a, b) => a.dueMs! - b.dueMs!)[0];
  if (soon) return { text: `Lo próximo: ${soon.text} (${fmtDue(soon.dueMs!)}).`, prompt: `Ayúdame a prepararme para esto: ${soon.text}.` };
  return null;
}

export default function DuetBoard({ uid, refreshKey, onSend, disabled }: { uid: string | null; refreshKey: unknown; onSend: (t: string) => void; disabled?: boolean }) {
  const st = useDuetState(uid, refreshKey);
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [err, setErr] = useState("");
  const [showDone, setShowDone] = useState(false);
  if (!uid) return null;
  const tasks = st?.tasks ?? [];
  const facts = st?.facts ?? [];
  const open = tasks.filter(t => !t.done).sort((a, b) => (a.dueMs ?? Infinity) - (b.dueMs ?? Infinity));
  const done = tasks.filter(t => t.done);
  const load = dayLoad(tasks);
  const hello = greeting(tasks);
  const run = (p: Promise<void>) => { setErr(""); p.catch(e => setErr((e as Error).message || "No se pudo guardar.")); };
  const add = () => {
    const t = text.trim(); if (!t) return;
    const dueMs = when ? new Date(when).getTime() : undefined;
    run(duetAction({ op: "add", text: t, ...(dueMs && Number.isFinite(dueMs) ? { dueMs } : {}) }).then(() => { setText(""); setWhen(""); }));
  };

  return <div className="duet-board">
    {hello && <div className="duet-hello">
      <CircleAlert size={16}/><span>{hello.text}</span>
      <button className="primary small" disabled={disabled} onClick={() => onSend(hello.prompt)}>Organizar con Duet</button>
    </div>}
    <div className="duet-cols">
      <section className="duet-card">
        <header><ListTodo size={16}/><b>Pendientes</b><span className={`duet-load ${load.level}`}>{LOAD_TEXT[load.level]}</span></header>
        {st === null ? <p className="muted small">Cargando…</p> : !open.length ? <p className="muted small">No tienes pendientes. Cuéntale a Duet lo que tienes que hacer y él lo anota.</p>
          : <ul className="duet-list">{open.slice(0, 8).map(t => {
            const overdue = !!t.dueMs && t.dueMs < Date.now();
            return <li key={t.id} className={overdue ? "overdue" : t.dueMs && isToday(t.dueMs) ? "today" : ""}>
              <button className="duet-check" title="Marcar como hecho" onClick={() => run(duetAction({ op: "toggle", id: t.id }))}><Check size={13}/></button>
              <span className="duet-text">{t.text}{t.dueMs && <small>{overdue ? "Venció " : ""}{fmtDue(t.dueMs)}</small>}</span>
              <button className="ghost small" title="Borrar" onClick={() => run(duetAction({ op: "deleteTask", id: t.id }))}><Trash2 size={13}/></button>
            </li>;
          })}</ul>}
        {open.length > 8 && <p className="muted small">Y {open.length - 8} más.</p>}
        <div className="duet-add">
          <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") add(); }} placeholder="Agregar un pendiente" maxLength={160}/>
          <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} aria-label="Fecha y hora (opcional)"/>
          <button className="ghost small" onClick={add} disabled={!text.trim()}><Plus size={14}/> Agregar</button>
        </div>
        {done.length > 0 && <button className="linkish small" onClick={() => setShowDone(v => !v)}>{showDone ? "Ocultar hechos" : `Ver hechos (${done.length})`}</button>}
        {showDone && <ul className="duet-list done">{done.slice(0, 10).map(t => <li key={t.id}>
          <button className="duet-check on" title="Volver a abrir" onClick={() => run(duetAction({ op: "toggle", id: t.id }))}><Check size={13}/></button>
          <span className="duet-text">{t.text}</span></li>)}
          <li><button className="linkish small" onClick={() => run(duetAction({ op: "clearDone" }))}>Borrar los hechos</button></li></ul>}
      </section>
      <section className="duet-card">
        <header><Brain size={16}/><b>Lo que Duet recuerda de ti</b></header>
        {!facts.length ? <p className="muted small">Nada todavía. Cuando le cuentes algo útil (tu horario, cómo te gusta que te escriba), lo recordará para las próximas conversaciones.</p>
          : <ul className="duet-list">{facts.slice(0, 10).map(f => <li key={f.id}>
            <span className="duet-text">{f.text}</span>
            <button className="ghost small" title="Olvidar" onClick={() => run(duetAction({ op: "deleteFact", id: f.id }))}><Trash2 size={13}/></button></li>)}</ul>}
        {facts.length > 0 && <button className="linkish small" onClick={() => { if (confirm("¿Quieres que Mon Duet olvide todo lo que recuerda de ti?")) run(duetAction({ op: "forgetAll" })); }}>Olvidar todo</button>}
      </section>
    </div>
    {err && <p className="support-err">{err}</p>}
  </div>;
}
