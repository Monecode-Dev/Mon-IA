// Tablero de Mon Duet: canales, lo que viene hoy, pendientes, lo que Duet recuerda de ti y un saludo proactivo.
import { useState } from "react";
import { AlarmClock, Brain, Check, CircleAlert, Hash, ListTodo, Pencil, Plus, Repeat, Star, Trash2 } from "lucide-react";
import { REPEAT_TEXT, dayLoad, duetAction, fmtDue, isToday, setDuetChannel, tomorrowNine, useDuetChannel, useDuetState } from "../lib/duetBoard";
import type { DuetChannel, DuetRepeat, DuetTask } from "../lib/types";
import DuetRoutines from "./DuetRoutines";
import Minimons from "./Minimons";

const LOAD_TEXT = { libre: "Día libre", ligero: "Día ligero", normal: "Día normal", cargado: "Día cargado" } as const;
const CHANNEL_EMOJIS = ["💬", "📁", "🎯", "📚", "💼", "🏠", "✈️", "🎨", "💡", "🏛️"];

function greeting(tasks: DuetTask[], ch?: DuetChannel): { text: string; prompt: string } | null {
  const { today, overdue } = dayLoad(tasks);
  const where = ch ? ` en ${ch.name}` : "";
  const stars = tasks.filter(t => !t.done && t.important).length;
  if (overdue && today) return { text: `Tienes ${overdue} ${overdue === 1 ? "pendiente vencido" : "pendientes vencidos"} y ${today} para hoy${where}.`, prompt: "Revisa mis pendientes vencidos y los de hoy, y arma mi plan del día por bloques de hora." };
  if (overdue) return { text: `Tienes ${overdue} ${overdue === 1 ? "pendiente vencido" : "pendientes vencidos"}${where}.`, prompt: "Tengo pendientes vencidos. Ayúdame a decidir qué hago con cada uno." };
  if (today) return { text: `Tienes ${today} ${today === 1 ? "pendiente" : "pendientes"} para hoy${where}.`, prompt: "Organiza mi día por bloques de hora con mis pendientes de hoy." };
  const soon = tasks.filter(t => !t.done && t.dueMs && t.dueMs > Date.now()).sort((a, b) => a.dueMs! - b.dueMs!)[0];
  if (soon) return { text: `Lo próximo${where}: ${soon.text} (${fmtDue(soon.dueMs!)}).`, prompt: `Ayúdame a prepararme para esto: ${soon.text}.` };
  if (stars) return { text: `Tienes ${stars} ${stars === 1 ? "pendiente importante" : "pendientes importantes"} sin fecha${where}.`, prompt: "Ayúdame a ponerle fecha a mis pendientes importantes." };
  if (ch) return { text: `Estás en el canal ${ch.emoji} ${ch.name}. Lo que hablen aquí queda en este canal.`, prompt: `Hagamos un plan para ${ch.name}: qué hay que hacer y en qué orden.` };
  return null;
}

export default function DuetBoard({ uid, refreshKey, onSend, disabled }: { uid: string | null; refreshKey: unknown; onSend: (t: string) => void; disabled?: boolean }) {
  const st = useDuetState(uid, refreshKey);
  const chId = useDuetChannel();
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [repeat, setRepeat] = useState<DuetRepeat | "">("");
  const [important, setImportant] = useState(false);
  const [err, setErr] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [newCh, setNewCh] = useState<{ name: string; emoji: string } | null>(null);
  if (!uid) return null;
  const channels = st?.channels ?? [];
  const ch = channels.find(c => c.id === chId);
  const inCh = <T extends { channelId?: string }>(x: T) => !ch || x.channelId === ch.id;
  const allTasks = st?.tasks ?? [];
  const tasks = allTasks.filter(inCh);
  const facts = (st?.facts ?? []).filter(inCh);
  const open = tasks.filter(t => !t.done).sort((a, b) => Number(!!b.important) - Number(!!a.important) || (a.dueMs ?? Infinity) - (b.dueMs ?? Infinity));
  const done = tasks.filter(t => t.done);
  const load = dayLoad(allTasks);
  const hello = greeting(tasks, ch);
  const chName = (id?: string) => { const c = id ? channels.find(x => x.id === id) : undefined; return c ? `${c.emoji} ${c.name}` : ""; };
  const run = (p: Promise<unknown>) => { setErr(""); p.catch(e => setErr((e as Error).message || "No se pudo guardar.")); };
  const add = () => {
    const t = text.trim(); if (!t) return;
    const dueMs = when ? new Date(when).getTime() : undefined;
    const okDue = dueMs && Number.isFinite(dueMs) ? dueMs : undefined;
    run(duetAction({ op: "add", text: t, ...(okDue ? { dueMs: okDue } : {}), ...(ch ? { channelId: ch.id } : {}), ...(important ? { important: true } : {}), ...(okDue && repeat ? { repeat } : {}) })
      .then(() => { setText(""); setWhen(""); setRepeat(""); setImportant(false); }));
  };
  const createChannel = () => {
    if (!newCh?.name.trim()) return;
    run(duetAction({ op: "addChannel", text: newCh.name.trim(), emoji: newCh.emoji }).then(id => { if (id) setDuetChannel(id); setNewCh(null); }));
  };
  const rename = () => {
    if (!ch) return;
    const name = prompt("Nuevo nombre del canal", ch.name)?.trim();
    if (name && name !== ch.name) run(duetAction({ op: "renameChannel", id: ch.id, text: name }));
  };
  const remove = () => {
    if (!ch || !confirm(`¿Borrar el canal «${ch.name}»? Sus pendientes y lo que Duet recuerda pasan a la parte general; no se pierden.`)) return;
    run(duetAction({ op: "deleteChannel", id: ch.id }).then(() => setDuetChannel("")));
  };

  return <div className="duet-board">
    <div className="duet-channels" role="tablist" aria-label="Canales de Mon Duet">
      <button role="tab" aria-selected={!ch} className={`duet-pill${!ch ? " on" : ""}`} onClick={() => setDuetChannel("")}>🏠 General</button>
      {channels.map(c => { const n = allTasks.filter(t => !t.done && t.channelId === c.id).length;
        return <button key={c.id} role="tab" aria-selected={ch?.id === c.id} className={`duet-pill${ch?.id === c.id ? " on" : ""}`} onClick={() => setDuetChannel(c.id)}>
          {c.emoji} {c.name}{n ? <small>{n}</small> : null}</button>; })}
      {newCh ? <span className="duet-newch">
        <select value={newCh.emoji} onChange={e => setNewCh({ ...newCh, emoji: e.target.value })} aria-label="Ícono del canal">{CHANNEL_EMOJIS.map(e => <option key={e}>{e}</option>)}</select>
        <input autoFocus value={newCh.name} maxLength={40} placeholder="Nombre del canal" onChange={e => setNewCh({ ...newCh, name: e.target.value })}
          onKeyDown={e => { if (e.key === "Enter") createChannel(); if (e.key === "Escape") setNewCh(null); }}/>
        <button className="primary small" onClick={createChannel} disabled={!newCh.name.trim()}>Crear</button>
        <button className="ghost small" onClick={() => setNewCh(null)}>Cancelar</button>
      </span> : <button className="duet-pill add" onClick={() => setNewCh({ name: "", emoji: "📁" })} disabled={channels.length >= 20}><Plus size={13}/> Canal</button>}
    </div>
    {ch && <div className="duet-chbar"><Hash size={14}/><span>Las conversaciones nuevas, pendientes y recuerdos de aquí quedan en <b>{ch.emoji} {ch.name}</b>.</span>
      <button className="ghost small" onClick={rename} title="Cambiar nombre"><Pencil size={13}/></button>
      <button className="ghost small" onClick={remove} title="Borrar canal"><Trash2 size={13}/></button></div>}
    {hello && <div className="duet-hello">
      <CircleAlert size={16}/><span>{hello.text}</span>
      <button className="primary small" disabled={disabled} onClick={() => onSend(hello.prompt)}>Organizar con Duet</button>
    </div>}
    <Minimons uid={uid} onSend={onSend} disabled={disabled}/>
    <div className="duet-cols">
      <section className="duet-card">
        <header><ListTodo size={16}/><b>Pendientes{ch ? ` de ${ch.name}` : ""}</b><span className={`duet-load ${load.level}`} title="Según tus pendientes de hoy y los vencidos">{LOAD_TEXT[load.level]}</span></header>
        {st === null ? <p className="muted small">Cargando…</p> : !open.length ? <p className="muted small">No tienes pendientes{ch ? " en este canal" : ""}. Cuéntale a Duet lo que tienes que hacer y él lo anota.</p>
          : <ul className="duet-list">{open.slice(0, 10).map(t => {
            const overdue = !!t.dueMs && t.dueMs < Date.now();
            return <li key={t.id} className={overdue ? "overdue" : t.dueMs && isToday(t.dueMs) ? "today" : ""}>
              <button className="duet-check" title="Marcar como hecho" onClick={() => run(duetAction({ op: "toggle", id: t.id }))}><Check size={13}/></button>
              <span className="duet-text">{t.text}
                {(t.dueMs || t.repeat || (!ch && t.channelId)) ? <small>
                  {t.dueMs ? `${overdue ? "Venció " : ""}${fmtDue(t.dueMs)}` : ""}
                  {t.repeat && <span className="duet-tag"><Repeat size={11}/> {REPEAT_TEXT[t.repeat]}</span>}
                  {!ch && t.channelId && <span className="duet-tag">{chName(t.channelId)}</span>}
                </small> : null}</span>
              <button className={`ghost small duet-star${t.important ? " on" : ""}`} title={t.important ? "Quitar importante" : "Marcar importante"} onClick={() => run(duetAction({ op: "star", id: t.id }))}><Star size={13}/></button>
              {t.dueMs && t.dueMs < tomorrowNine() - 3_600_000 ? <button className="ghost small" title="Posponer a mañana a las 9" onClick={() => run(duetAction({ op: "snooze", id: t.id, dueMs: tomorrowNine() }))}><AlarmClock size={13}/></button> : null}
              <button className="ghost small" title="Borrar" onClick={() => run(duetAction({ op: "deleteTask", id: t.id }))}><Trash2 size={13}/></button>
            </li>;
          })}</ul>}
        {open.length > 10 && <p className="muted small">Y {open.length - 10} más.</p>}
        <div className="duet-add">
          <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter") add(); }} placeholder={ch ? `Agregar un pendiente a ${ch.name}` : "Agregar un pendiente"} maxLength={160}/>
          <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} aria-label="Fecha y hora (opcional)"/>
          <select value={repeat} onChange={e => setRepeat(e.target.value as DuetRepeat | "")} disabled={!when} aria-label="Repetir" title={when ? "Repetir" : "Pon una fecha para poder repetirlo"}>
            <option value="">No se repite</option>{(Object.keys(REPEAT_TEXT) as DuetRepeat[]).map(r => <option key={r} value={r}>{REPEAT_TEXT[r]}</option>)}</select>
          <button className={`ghost small duet-star${important ? " on" : ""}`} onClick={() => setImportant(v => !v)} title="Importante" aria-pressed={important}><Star size={14}/></button>
          <button className="ghost small" onClick={add} disabled={!text.trim()}><Plus size={14}/> Agregar</button>
        </div>
        {done.length > 0 && <button className="linkish small" onClick={() => setShowDone(v => !v)}>{showDone ? "Ocultar hechos" : `Ver hechos (${done.length})`}</button>}
        {showDone && <ul className="duet-list done">{done.slice(0, 10).map(t => <li key={t.id}>
          <button className="duet-check on" title="Volver a abrir" onClick={() => run(duetAction({ op: "toggle", id: t.id }))}><Check size={13}/></button>
          <span className="duet-text">{t.text}</span></li>)}
          <li><button className="linkish small" onClick={() => run(duetAction({ op: "clearDone" }))}>Borrar los hechos</button></li></ul>}
      </section>
      <section className="duet-card">
        <header><Brain size={16}/><b>Lo que Duet recuerda{ch ? ` en ${ch.name}` : " de ti"}</b></header>
        {!facts.length ? <p className="muted small">Nada todavía. Cuando le cuentes algo útil (tu horario, cómo te gusta que te escriba), lo recordará para las próximas conversaciones.</p>
          : <ul className="duet-list">{facts.slice(0, 10).map(f => <li key={f.id}>
            <span className="duet-text">{f.text}{!ch && f.channelId ? <small><span className="duet-tag">{chName(f.channelId)}</span></small> : null}</span>
            <button className="ghost small" title="Olvidar" onClick={() => run(duetAction({ op: "deleteFact", id: f.id }))}><Trash2 size={13}/></button></li>)}</ul>}
        {!ch && facts.length > 0 && <button className="linkish small" onClick={() => { if (confirm("¿Quieres que Mon Duet olvide todo lo que recuerda de ti?")) run(duetAction({ op: "forgetAll" })); }}>Olvidar todo</button>}
      </section>
      {!ch && <DuetRoutines refreshKey={refreshKey}/>}
    </div>
    {err && <p className="support-err">{err}</p>}
  </div>;
}
