import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { FlaskConical, LogIn, MessageSquare, Plus, Save, Trash2, X } from "lucide-react";
import { db } from "../lib/firebase";
import { call, describeError } from "../lib/api";
import { ALL_MODELS, EFFORTS, MODEL_INFO, PLANS, effortsForPlan, modelsForPlan } from "../lib/plans";
import ErrorCard from "./ErrorCard";
import Mascot from "./Mascot";

export interface AgentDoc { id: string; name: string; emoji: string; color: string; description: string; instructions: string; model: string; effort: string; starters: string[] }
const EMOJIS = ["🤖", "🐰", "🧠", "🎮", "📚", "🎨", "💻", "🧪", "🦊", "🐼", "⚔️", "✨", "🎵", "🌎", "🍕", "👾"];
const COLORS = ["#2a8cff", "#00a9c9", "#7c5cff", "#10a36b", "#e03d8f", "#e8700f"];
const TEMPLATES: { name: string; emoji: string; description: string; instructions: string; starters: string[] }[] = [
  { name: "Profe paciente", emoji: "📚", description: "Explica cualquier tema paso a paso", instructions: "Eres un profesor muy paciente. Explicas paso a paso, con ejemplos sencillos, y al final haces una pregunta corta para comprobar que se entendió. Usas un tono amable.", starters: ["Explícame las fracciones", "¿Cómo funciona la fotosíntesis?"] },
  { name: "Narrador del clan", emoji: "🐰", description: "Cuenta historias con el canon oficial de Clan Peluche", instructions: "Eres un narrador épico de Clan Peluche. Cuentas historias emocionantes usando SOLO lo que dice la enciclopedia oficial; si algo no está confirmado, lo dejas claro o creas personajes nuevos marcándolos como inventados.", starters: ["Cuéntame una historia de Mone", "Narra un entrenamiento de Zorry"] },
  { name: "Coach de código", emoji: "💻", description: "Te ayuda a programar y a entender errores", instructions: "Eres un mentor de programación. Das código claro y comentado, explicas por qué funciona y propones el siguiente paso. Si hay un error, primero explicas la causa.", starters: ["Ayúdame a hacer un juego en JavaScript", "¿Qué es una función?"] },
  { name: "Lluvia de ideas", emoji: "✨", description: "Genera ideas creativas sin parar", instructions: "Eres una máquina de ideas creativas. Das listas de ideas originales y variadas, de las más seguras a las más locas, y preguntas cuál desarrollar.", starters: ["Ideas para un juego nuevo", "Nombres para mi canal"] }
];
const blank = (model: string): Omit<AgentDoc, "id"> => ({ name: "", emoji: "🤖", color: COLORS[0], description: "", instructions: "", model, effort: "medio", starters: [] });

export default function Sandbox({ uid, plan, onLogin, onUse }: { uid: string | null; plan: string; onLogin: () => void; onUse: (a: AgentDoc) => void }) {
  if (!uid) return <section className="content-view feature-locked"><Mascot kind="chat" size={110} title="Conejito de Mon IA"/><h1>Sandbox de IA</h1>
    <p>Crea tus propias IA: ponles nombre, personalidad e instrucciones, y elige uno de los modelos Mon. Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Lab uid={uid} plan={plan} onUse={onUse}/>;
}

function Lab({ uid, plan, onUse }: { uid: string; plan: string; onUse: (a: AgentDoc) => void }) {
  const models = useMemo(() => modelsForPlan(plan), [plan, ALL_MODELS.length]);
  const efforts = useMemo(() => effortsForPlan(plan), [plan]);
  const [agents, setAgents] = useState<AgentDoc[]>([]); const [edit, setEdit] = useState<(Omit<AgentDoc, "id"> & { id?: string }) | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "users", uid, "agents"), orderBy("createdAt", "desc")), s => setAgents(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<AgentDoc, "id">) }))), e => setError(e));
  }, [uid]);
  async function save(use = false) {
    if (!edit) return;
    setBusy(true); setError(null); setMsg("");
    try {
      const { id, ...agent } = edit;
      const r = await call.saveAgent({ id, agent: { ...agent, starters: agent.starters.filter(s => s.trim()) } });
      setMsg(`«${edit.name}» guardada.`);
      if (use) onUse({ id: r.id, ...agent }); else setEdit({ ...edit, id: r.id });
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <section className="content-view sandbox-view">
    <div className="pics-hero"><Mascot kind="chat" size={84} busy={busy} title="Conejito de Mon IA"/>
      <div><h1 className="pixel">Sandbox de IA</h1><p className="muted">Crea tu propia IA: nombre, personalidad e instrucciones, sobre los modelos Mon. Sigue las reglas de Mon IA y conoce la enciclopedia del clan.</p></div></div>
    <ErrorCard error={error} onClose={() => setError(null)}/>
    {msg && <div className="cmd-toast" onClick={() => setMsg("")}>{msg}</div>}
    {edit ? <div className="panel agent-editor" style={{ borderColor: edit.color }}>
      <div className="row between" style={{ marginTop: 0 }}><h3 style={{ margin: 0 }}>{edit.id ? "Editar IA" : "Nueva IA"}</h3><button className="ghost" onClick={() => setEdit(null)}><X size={16}/> Cerrar</button></div>
      {!edit.id && <><div className="field">Empieza con una plantilla (opcional)</div>
        <div className="chips">{TEMPLATES.map(t => <button key={t.name} className="chip" onClick={() => setEdit({ ...edit, ...t })}>{t.emoji} {t.name}</button>)}</div></>}
      <div className="grid2">
        <label className="field">Nombre<input value={edit.name} maxLength={40} onChange={e => setEdit({ ...edit, name: e.target.value })} placeholder="Ej.: Profe Mone"/></label>
        <label className="field">Descripción corta<input value={edit.description} maxLength={200} onChange={e => setEdit({ ...edit, description: e.target.value })} placeholder="¿Para qué sirve?"/></label>
      </div>
      <div className="field">Ícono y color</div>
      <div className="row emoji-pick">{EMOJIS.map(em => <button key={em} className={edit.emoji === em ? "on" : ""} onClick={() => setEdit({ ...edit, emoji: em })} aria-label={`Ícono ${em}`}>{em}</button>)}</div>
      <div className="swatches">{COLORS.map(c => <button key={c} className={`swatch${edit.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => setEdit({ ...edit, color: c })} aria-label={`Color ${c}`}/>)}</div>
      <label className="field">Instrucciones (personalidad, tono, qué hace y qué no)<textarea rows={6} maxLength={4000} value={edit.instructions} onChange={e => setEdit({ ...edit, instructions: e.target.value })}
        placeholder="Ej.: Eres un entrenador de videojuegos. Respondes con consejos cortos y motivadores…"/><small className="muted">{edit.instructions.length}/4000</small></label>
      <div className="grid2">
        <label className="field">Modelo Mon<select value={edit.model} onChange={e => setEdit({ ...edit, model: e.target.value })}>
          {PLANS.map(p => <optgroup key={p.id} label={p.id === "free" ? "Gratis" : `Plan ${p.name}`}>{p.models.map(m => <option key={m} value={m} disabled={!models.includes(m)}>{m}{models.includes(m) ? ` — ${MODEL_INFO[m] ?? ""}` : " 🔒"}</option>)}</optgroup>)}</select></label>
        <label className="field">Esfuerzo<select value={edit.effort} onChange={e => setEdit({ ...edit, effort: e.target.value })}>{EFFORTS.map(x => <option key={x.id} value={x.id} disabled={!efforts.includes(x.id)}>{x.name}{efforts.includes(x.id) ? "" : " 🔒"}</option>)}</select></label>
      </div>
      <div className="field">Sugerencias para empezar (hasta 4)</div>
      <div className="grid2">{[0, 1, 2, 3].map(i => <input key={i} value={edit.starters[i] ?? ""} maxLength={120} placeholder={`Sugerencia ${i + 1}`}
        onChange={e => { const s = [...edit.starters]; s[i] = e.target.value; setEdit({ ...edit, starters: s }); }}/>)}</div>
      <div className="row">
        <button className="primary" disabled={busy} onClick={() => void save(true)}><MessageSquare size={14}/> Guardar y chatear</button>
        <button className="secondary" disabled={busy} onClick={() => void save()}><Save size={14}/> Guardar</button>
      </div>
    </div> : <>
      <div className="row"><button className="primary" onClick={() => setEdit(blank(models[0]))}><Plus size={15}/> Crear una IA</button></div>
      {!agents.length ? <div className="empty-state"><FlaskConical size={34}/><h2>Todavía no tienes IA propias</h2><p>Pulsa «Crear una IA» o empieza con una plantilla.</p></div>
        : <div className="agent-grid">{agents.map(a => <div key={a.id} className="agent-card" style={{ ["--agent" as string]: a.color }}>
          <div className="agent-emoji">{a.emoji}</div><b>{a.name}</b><small className="muted">{a.description || "Sin descripción"}</small>
          <small className="agent-model">{a.model}</small>
          <div className="row">
            <button className="primary small" onClick={() => onUse(a)}><MessageSquare size={13}/> Chatear</button>
            <button className="secondary small" onClick={() => setEdit({ ...a })}>Editar</button>
            <button className="ghost small" aria-label={`Borrar ${a.name}`} onClick={() => { if (confirm(`¿Borrar «${a.name}»? Sus conversaciones se quedan en tu historial.`)) call.deleteAgent(a.id).catch(e => setMsg(describeError(e).message)); }}><Trash2 size={13}/></button>
          </div></div>)}</div>}
    </>}
  </section>;
}
