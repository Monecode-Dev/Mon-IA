// Mínimons: el equipo de conejitos ayudantes de Mon Duet. Aquí se les hace un encargo (o se divide uno grande entre
// varios), se ve en qué va cada uno, se contestan sus preguntas y se recogen los resultados.
import { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy, MessageSquare, Pencil, Plus, RotateCcw, Send, Split, Trash2, Users, X } from "lucide-react";
import Markdown from "./Markdown";
import MinimonSprite, { type MinimonMood } from "./MinimonSprite";
import { ACCESSORIES, FURS, SKILLS, STATUS_TEXT, ago, kickChatJobs, minimonsCall, minimonsFire, useMinimons, type Minimon, type MinimonAccessory, type MinimonJob, type MinimonSkill, type MinimonsState } from "../lib/minimons";

const OPEN: MinimonJob["status"][] = ["needs", "ready", "working", "queued"];
const level = (m: Minimon) => 1 + Math.floor(m.done / 5);
function moodOf(m: Minimon, st: MinimonsState): MinimonMood {
  const mine = st.jobs.filter(j => j.minimonId === m.id && !j.group);
  if (mine.some(j => j.status === "working" || j.status === "queued")) return "work";
  if (mine.some(j => j.status === "needs")) return "ask";
  if (mine.some(j => j.status === "ready")) return "ready";
  if (mine.some(j => j.status === "failed" && Date.now() - (j.finishedMs ?? 0) < 3_600_000)) return "sad";
  const last = Math.max(0, ...mine.map(j => j.finishedMs ?? j.createdMs));
  return last && Date.now() - last > 6 * 3_600_000 && new Date().getHours() >= 22 ? "sleep" : "idle";
}

export default function Minimons({ uid, onSend, disabled }: { uid: string | null; onSend: (t: string) => void; disabled?: boolean }) {
  const { st, blocked, working, why } = useMinimons(uid);
  const [text, setText] = useState(""); const [who, setWho] = useState("auto");
  const [err, setErr] = useState(""); const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false); const [showOld, setShowOld] = useState(false);
  const [sending, setSending] = useState(false);
  // Antes no se mostraba nada y parecía que faltaba el tablero: ahora se explica por qué y cómo tenerlos.
  if (!uid || blocked || !st) return <section className="duet-card minimons mm-locked">
    <header><Users size={16}/><b>Tus Mínimons</b></header>
    <p className="muted small">{!uid ? "Inicia sesión para tener tu equipo de Mínimons: conejitos que hacen encargos por ti aunque cierres Mon IA."
      : why === "off" ? "Los Mínimons están en pausa por ahora. Vuelve a intentarlo más tarde."
      : blocked ? "Tus Mínimons son conejitos que hacen encargos por ti aunque cierres Mon IA. Están en los planes Pro, Coding y Max."
      : "Cargando tu equipo…"}</p>
  </section>;
  const busyN = st.jobs.filter(j => !j.group && (j.status === "working" || j.status === "queued")).length;
  const open = st.jobs.filter(j => !j.parentId && OPEN.includes(j.status)).sort((a, b) => OPEN.indexOf(a.status) - OPEN.indexOf(b.status) || b.createdMs - a.createdMs);
  const old = st.jobs.filter(j => !j.parentId && !OPEN.includes(j.status)).slice(0, 6);
  const nameOf = (id: string) => st.team.find(m => m.id === id)?.name ?? "Mon Duet";
  const fail = (e: unknown) => setErr((e as Error).message || "No se pudo. Inténtalo de nuevo.");
  const go = (split: boolean) => {
    const t = text.trim(); if (t.length < 4) return;
    setErr(""); setNote(split ? "Duet está repartiendo el encargo entre tus Mínimons…" : ""); setSending(true);
    void minimonsFire(split ? "split" : "assign", { text: t, ...(split ? {} : { minimonId: who }) }).then(() => { setNote(""); }).catch(e => { fail(e); setNote(""); }).finally(() => setSending(false));
    setText("");
  };
  const chosen = st.team.find(m => m.id === who);

  return <section className="duet-card minimons">
    <header><Users size={16}/><b>Tus Mínimons</b>
      {busyN > 0 && <span className="mm-badge">{busyN} trabajando</span>}
      <button className="ghost small" onClick={() => setEditing(v => !v)} title="Cambiar nombres, colores y especialidades"><Pencil size={13}/> Equipo</button></header>
    <div className="mm-team" role="radiogroup" aria-label="Elige a qué Mínimon le encargas">
      <button role="radio" aria-checked={who === "auto"} className={`mm-member auto${who === "auto" ? " on" : ""}`} onClick={() => setWho("auto")} title="Duet elige al mejor para cada encargo">
        <span className="mm-auto">✦</span><b>Automático</b><small>Duet elige</small></button>
      {st.team.map((m, i) => <button key={m.id} role="radio" aria-checked={who === m.id} className={`mm-member${who === m.id ? " on" : ""}`} onClick={() => setWho(m.id)} title={`${m.name}: ${SKILLS[m.skill].does}`}>
        <MinimonSprite fur={m.fur} accessory={m.accessory} mood={moodOf(m, st)} size={44} delay={i * 260} title={m.name}/>
        <b>{m.name}</b><small>{SKILLS[m.skill].label} · Nv {level(m)}</small></button>)}
    </div>
    {editing && <TeamEditor st={st} onClose={() => setEditing(false)}/>}
    <div className="mm-ask">
      <textarea value={text} maxLength={1200} rows={2} disabled={disabled}
        placeholder={chosen ? `¿Qué le encargas a ${chosen.name}? (${SKILLS[chosen.skill].does.toLowerCase()})` : "¿Qué encargo les dejas? Por ejemplo: «escribe un correo para pedir permiso el viernes»"}
        onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) go(false); }}/>
      <div className="row">
        <button className="primary small" disabled={disabled || sending || text.trim().length < 4} onClick={() => go(false)}><Send size={13}/> Encargar</button>
        <button className="ghost small" disabled={disabled || sending || text.trim().length < 12 || st.team.length < 2} onClick={() => go(true)} title="Duet lo reparte en 2 o 3 partes que trabajan al mismo tiempo y luego junta todo. Gasta hasta 5 mensajes."><Split size={13}/> Dividir entre varios</button>
        <small className="muted">Trabajan solos aunque cierres Mon IA. Cada encargo gasta 1 mensaje.</small>
      </div>
      {note && <p className="muted small mm-note">{note}</p>}
      {err && <p className="support-err">{err}</p>}
    </div>
    {!open.length && !old.length && <p className="muted small">Todavía no tienen encargos. Pídeles algo aquí o dile a Duet en el chat «pásaselo a {st.team[1]?.name ?? st.team[0].name}».</p>}
    {open.length > 0 && <ul className="mm-jobs">{open.map(j => <JobRow key={j.id} j={j} st={st} nameOf={nameOf} onSend={onSend} disabled={disabled} onError={fail}/>)}</ul>}
    {old.length > 0 && <>
      <button className="linkish small" onClick={() => setShowOld(v => !v)}>{showOld ? "Ocultar terminados" : `Ver terminados (${old.length})`}</button>
      {showOld && <ul className="mm-jobs old">{old.map(j => <JobRow key={j.id} j={j} st={st} nameOf={nameOf} onSend={onSend} disabled={disabled} onError={fail}/>)}
        <li><button className="linkish small" onClick={() => void minimonsCall("clearDone").catch(fail)}>Borrar los terminados</button></li></ul>}
    </>}
    {working && busyN === 0 && <p className="muted tiny">Guardando…</p>}
  </section>;
}

function JobRow({ j, st, nameOf, onSend, disabled, onError }: { j: MinimonJob; st: MinimonsState; nameOf: (id: string) => string; onSend: (t: string) => void; disabled?: boolean; onError: (e: unknown) => void }) {
  const [open, setOpen] = useState(j.status === "needs");
  const [reply, setReply] = useState(""); const [copied, setCopied] = useState(false);
  const m = st.team.find(x => x.id === j.minimonId);
  const kids = j.group ? (j.children ?? []).map(id => st.jobs.find(x => x.id === id)).filter((x): x is MinimonJob => !!x) : [];
  const who = j.group ? kids.map(k => nameOf(k.minimonId)).join(", ") || "Tus Mínimons" : nameOf(j.minimonId);
  const mood: MinimonMood = j.status === "working" || j.status === "queued" ? "work" : j.status === "needs" ? "ask" : j.status === "ready" ? "ready" : j.status === "failed" ? "sad" : "idle";
  const act = (op: Parameters<typeof minimonsCall>[0], extra: Parameters<typeof minimonsCall>[1] = {}) => void minimonsCall(op, { id: j.id, ...extra }).catch(onError);
  const fire = (op: Parameters<typeof minimonsCall>[0], extra: Parameters<typeof minimonsCall>[1] = {}) => void minimonsFire(op, { id: j.id, ...extra }).catch(onError);
  const copy = () => { void navigator.clipboard?.writeText(j.result ?? "").then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); };
  return <li className={`mm-job s-${j.status}`}>
    <div className="mm-job-head" onClick={() => setOpen(v => !v)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter") setOpen(v => !v); }} aria-expanded={open}>
      {m && !j.group ? <MinimonSprite fur={m.fur} accessory={m.accessory} mood={mood} size={28}/> : <span className="mm-group-ic"><Split size={15}/></span>}
      <span className="mm-job-text"><b>{who}</b> <span className={`mm-status s-${j.status}`}>{j.group && j.status === "working" ? (j.combining ? "Duet junta las partes" : "Trabajando en equipo") : STATUS_TEXT[j.status]}</span>
        <small>{j.summary && (j.status === "ready" || j.status === "done") ? j.summary : j.text}</small>
        <small className="muted">{j.from === "chat" ? "Se lo pasó Duet desde el chat · " : ""}{ago(j.finishedMs ?? j.startedMs ?? j.createdMs)}</small></span>
      {open ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}
    </div>
    {open && <div className="mm-job-body">
      {(j.summary || j.result) && <p className="muted small">Encargo: {j.text}</p>}
      {j.group && kids.length > 0 && <ul className="mm-kids">{kids.map(k => { const km = st.team.find(x => x.id === k.minimonId);
        return <li key={k.id}>{km && <MinimonSprite fur={km.fur} accessory={km.accessory} mood={k.status === "ready" ? "ready" : k.status === "failed" ? "sad" : k.status === "needs" ? "ask" : "work"} size={22}/>}<span><b>{nameOf(k.minimonId)}</b>: {k.text}</span><span className={`mm-status s-${k.status}`}>{STATUS_TEXT[k.status]}</span></li>; })}</ul>}
      {j.status === "needs" && <div className="mm-q"><p><b>{nameOf(j.minimonId)} pregunta:</b> {j.question}</p>
        <div className="row"><input value={reply} maxLength={800} placeholder="Tu respuesta" onChange={e => setReply(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && reply.trim()) fire("answer", { text: reply.trim() }); }}/>
          <button className="primary small" disabled={disabled || !reply.trim()} onClick={() => fire("answer", { text: reply.trim() })}><Send size={13}/> Responder</button></div></div>}
      {j.status === "failed" && <p className="support-err">{j.error ?? "No salió."} <button className="ghost small" onClick={() => fire("retry")}><RotateCcw size={13}/> Reintentar</button></p>}
      {j.result && (j.status === "ready" || j.status === "done") && <>
        <div className="mm-result"><Markdown text={j.result}/></div>
        <div className="row mm-actions">
          <button className="ghost small" onClick={copy}>{copied ? <Check size={13}/> : <Copy size={13}/>} {copied ? "Copiado" : "Copiar"}</button>
          <button className="ghost small" disabled={disabled} onClick={() => onSend(`Sigamos con el encargo de ${j.group ? "mis Mínimons" : nameOf(j.minimonId)} («${j.text.slice(0, 120)}»). Esto fue lo que entregó:\n\n${(j.result ?? "").slice(0, 3500)}`)}><MessageSquare size={13}/> Seguir en el chat</button>
          {j.status === "ready" && <button className="ghost small" onClick={() => act("archive")}><Check size={13}/> Terminado</button>}
        </div>
        {!j.group && <div className="row"><input value={reply} maxLength={800} placeholder={`Pídele un cambio a ${nameOf(j.minimonId)} (por ejemplo: más corto)`} onChange={e => setReply(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && reply.trim()) fire("answer", { text: reply.trim() }); }}/>
          <button className="ghost small" disabled={disabled || !reply.trim()} onClick={() => fire("answer", { text: reply.trim() })}><Send size={13}/> Pedir cambio</button></div>}
      </>}
      {(j.status === "working" || j.status === "queued") && <p className="muted small mm-working">{j.status === "queued" ? "Está en la cola: empieza en cuanto un compañero termine." : "Está trabajando. Puedes cerrar Mon IA: te aviso en la campana cuando termine."}</p>}
      {j.status !== "working" && <button className="linkish small danger" onClick={() => { if (confirm("¿Borrar este encargo?")) act("delete"); }}><Trash2 size={12}/> Borrar</button>}
    </div>}
  </li>;
}

function TeamEditor({ st, onClose }: { st: MinimonsState; onClose: () => void }) {
  const [sel, setSel] = useState(st.team[0]?.id ?? "");
  const m = st.team.find(x => x.id === sel) ?? st.team[0];
  const [draft, setDraft] = useState<Minimon>(m);
  const [err, setErr] = useState(""); const [saved, setSaved] = useState(false);
  if (draft.id !== m.id) setDraft(m);
  const save = () => { setErr(""); void minimonsCall("member", { id: draft.id, member: { name: draft.name, skill: draft.skill, fur: draft.fur, accessory: draft.accessory, note: draft.note } }).then(() => { setSaved(true); setTimeout(() => setSaved(false), 1500); }).catch(e => setErr((e as Error).message)); };
  return <div className="mm-editor">
    <div className="mm-editor-tabs">{st.team.map(x => <button key={x.id} className={`duet-pill${x.id === m.id ? " on" : ""}`} onClick={() => setSel(x.id)}>{x.name}</button>)}
      {st.team.length < st.limits.team && <button className="duet-pill add" onClick={() => void minimonsCall("addMember", { member: { name: "Bolita", skill: "codigo", fur: "#cfe3f7", accessory: "audifonos" } }).then(r => setSel(r.team[r.team.length - 1].id)).catch(e => setErr((e as Error).message))}><Plus size={13}/> Nuevo</button>}
      <span className="spacer"/><button className="ghost small" onClick={onClose} title="Cerrar"><X size={14}/></button></div>
    <div className="mm-editor-body">
      <div className="mm-preview"><MinimonSprite fur={draft.fur} accessory={draft.accessory} mood="idle" size={84} title={draft.name}/><small className="muted">{draft.done} encargos · Nivel {level(draft)}</small></div>
      <div className="mm-fields">
        <label>Nombre<input value={draft.name} maxLength={20} onChange={e => setDraft({ ...draft, name: e.target.value })}/></label>
        <label>Especialidad<select value={draft.skill} onChange={e => setDraft({ ...draft, skill: e.target.value as MinimonSkill })}>{(Object.keys(SKILLS) as MinimonSkill[]).map(k => <option key={k} value={k}>{SKILLS[k].label}: {SKILLS[k].does}</option>)}</select></label>
        <div className="mm-furs" role="radiogroup" aria-label="Pelaje">{FURS.map(f => <button key={f.color} role="radio" aria-checked={draft.fur === f.color} title={f.name} className={draft.fur === f.color ? "on" : ""} style={{ background: f.color }} onClick={() => setDraft({ ...draft, fur: f.color })}/>)}</div>
        <label>Accesorio<select value={draft.accessory} onChange={e => setDraft({ ...draft, accessory: e.target.value as MinimonAccessory })}>{(Object.keys(ACCESSORIES) as MinimonAccessory[]).map(k => <option key={k} value={k}>{ACCESSORIES[k]}</option>)}</select></label>
        <label>Cómo quieres que trabaje (opcional)<textarea rows={2} maxLength={300} value={draft.note} placeholder="Por ejemplo: escribe en tono formal y corto" onChange={e => setDraft({ ...draft, note: e.target.value })}/></label>
        <div className="row"><button className="primary small" onClick={save} disabled={!draft.name.trim()}>{saved ? "Guardado" : "Guardar"}</button>
          {st.team.length > 1 && <button className="ghost small danger" onClick={() => { if (confirm(`¿Quitar a ${m.name} de tu equipo?`)) void minimonsCall("removeMember", { id: m.id }).then(r => setSel(r.team[0].id)).catch(e => setErr((e as Error).message)); }}><Trash2 size={13}/> Quitar</button>}
          <span className="spacer"/>
          <button className="linkish small" onClick={() => { if (confirm("¿Volver al equipo de siempre (Copito, Canela, Trébol y Chispa)?")) void minimonsCall("resetTeam").then(r => setSel(r.team[0].id)).catch(e => setErr((e as Error).message)); }}>Equipo de siempre</button></div>
        {err && <p className="support-err">{err}</p>}
      </div>
    </div>
  </div>;
}

/** Debajo de una respuesta de Mon Duet: los encargos que les pasó a los Mínimons, con su estado en vivo. */
export function MinimonJobsChip({ uid, items }: { uid: string | null; items: { id: string; minimonId: string; name: string; text: string }[] }) {
  const { st } = useMinimons(uid);
  useEffect(() => { if (uid) kickChatJobs(items.map(i => i.id)); }, [uid, items]);
  return <div className="mm-chip" role="status">
    {items.map(i => { const j = st?.jobs.find(x => x.id === i.id); const m = st?.team.find(x => x.id === i.minimonId);
      const status = j?.status ?? "queued";
      return <div key={i.id} className="mm-chip-row">
        {m && <MinimonSprite fur={m.fur} accessory={m.accessory} mood={status === "ready" || status === "done" ? "ready" : status === "failed" ? "sad" : status === "needs" ? "ask" : "work"} size={26}/>}
        <span><b>{m?.name ?? i.name}</b> · {i.text}</span>
        <span className={`mm-status s-${status}`}>{j ? STATUS_TEXT[status] : "Encargado"}</span></div>; })}
    <small className="muted">El resultado queda en Tus Mínimons, en la pantalla de inicio de Mon Duet.</small>
  </div>;
}
