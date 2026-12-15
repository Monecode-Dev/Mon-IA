// Espacios compartidos (Mon Ecosystem): chats con varias personas y Mon IA. Se invita con un código de 8 letras.
// Mon responde cuando alguien escribe @mon o pulsa «Preguntar a Mon» (se cobra 1 mensaje a quien lo pidió).
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, LogOut, Plus, RefreshCw, Send, Sparkles, Trash2, UserMinus, Users } from "lucide-react";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import { modelsForPlan } from "../lib/plans";
import { sys, type Space, type SpaceMessage } from "../lib/systems";

export default function SpacesView({ uid, signedIn, plan, onLogin }: { uid: string | null; signedIn: boolean; plan: string; onLogin: () => void }) {
  const [list, setList] = useState<Space[] | null>(null); const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState(""); const [code, setCode] = useState(""); const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const load = () => void sys.spaces<{ spaces: Space[] }>("list").then(r => setList(r.spaces)).catch(e => { setError(e); setList([]); });
  useEffect(() => { if (signedIn) load(); }, [signedIn]);
  if (!signedIn) return <section className="content-view"><h1><Users size={22}/> Espacios compartidos</h1><div className="panel"><p>Inicia sesión para crear un espacio y trabajar con otras personas y Mon IA al mismo tiempo.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div></section>;
  if (open) return <SpaceRoom id={open} uid={uid ?? ""} plan={plan} onBack={() => { setOpen(null); load(); }}/>;
  async function act(f: () => Promise<{ id: string }>) { setBusy(true); setError(null); try { const r = await f(); setOpen(r.id); } catch (e) { setError(e); } finally { setBusy(false); } }
  return <section className="content-view"><h1><Users size={22}/> Espacios compartidos</h1>
    <p className="muted">Un chat para varias personas y Mon IA. Invita con un código; Mon responde cuando alguien escribe <b>@mon</b>.</p>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    <div className="grid2">
      <div className="panel"><h3>Crear un espacio</h3><div className="row"><input value={name} maxLength={50} placeholder="Ejemplo: Proyecto de ciencias" onChange={e => setName(e.target.value)}/>
        <button className="primary" disabled={busy} onClick={() => void act(() => sys.spaces<{ id: string }>("create", { name }))}><Plus size={15}/> Crear</button></div></div>
      <div className="panel"><h3>Entrar con un código</h3><div className="row"><input value={code} maxLength={9} placeholder="ABCD2345" onChange={e => setCode(e.target.value.toUpperCase())}/>
        <button className="secondary" disabled={busy || code.replace(/[^A-Z0-9]/g, "").length !== 8} onClick={() => void act(() => sys.spaces<{ id: string }>("join", { code }))}>Entrar</button></div></div>
    </div>
    <div className="panel"><h3>Tus espacios</h3>
      {list === null ? <p className="muted">Cargando…</p> : !list.length ? <p className="muted">Todavía no estás en ningún espacio.</p>
        : list.map(s => <button key={s.id} className="space-row" onClick={() => setOpen(s.id)}><b>{s.name}</b><small className="muted">{s.members.length} persona{s.members.length === 1 ? "" : "s"}{s.owner === uid ? " · lo creaste tú" : ""}</small></button>)}</div>
  </section>;
}

function SpaceRoom({ id, uid, plan, onBack }: { id: string; uid: string; plan: string; onBack: () => void }) {
  const [space, setSpace] = useState<Space | null>(null); const [msgs, setMsgs] = useState<SpaceMessage[]>([]); const [working, setWorking] = useState(false);
  const [text, setText] = useState(""); const [live, setLive] = useState(""); const [sending, setSending] = useState(false); const [error, setError] = useState<unknown>(null);
  const [model, setModel] = useState(modelsForPlan(plan)[0] ?? "Mon-5.5"); const endRef = useRef<HTMLDivElement>(null); const last = useRef(0);
  const refresh = async (full = false) => {
    try {
      const r = await sys.spaces<{ space: Space; messages: SpaceMessage[]; working: boolean }>("get", { id, ...(full || !last.current ? {} : { sinceMs: last.current }) });
      setSpace(r.space); setWorking(r.working);
      if (r.messages.length) { last.current = r.messages[r.messages.length - 1].atMs; setMsgs(m => (full || !m.length ? r.messages : [...m, ...r.messages.filter(x => !m.some(y => y.id === x.id))])); }
    } catch (e) { setError(e); }
  };
  // Se actualiza cada 3 segundos mientras el espacio está abierto y visible.
  useEffect(() => { void refresh(true); const t = setInterval(() => { if (!document.hidden) void refresh(); }, 3000); return () => clearInterval(t); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length, live]);
  async function send(askMon: boolean) {
    const t = text.trim(); if (!t || sending) return;
    setSending(true); setError(null); setText(""); setLive("");
    try { await sys.spaceSend(id, t, askMon, d => setLive(s => s + d), model); await refresh(); }
    catch (e) { setError(e); setText(t); } finally { setSending(false); setLive(""); }
  }
  const owner = space?.owner === uid;
  async function manage(op: string, extra: Record<string, unknown> = {}, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    try { const r = await sys.spaces<{ code?: string; ok?: boolean }>(op, { id, ...extra }); if (op === "leave" || op === "delete") onBack(); else { if (r.code && space) setSpace({ ...space, code: r.code }); void refresh(true); } } catch (e) { setError(e); }
  }
  return <section className="content-view space-room">
    <div className="row between wrap"><button className="ghost small" onClick={onBack}><ArrowLeft size={15}/> Espacios</button>
      <h2 className="space-title">{space?.name ?? "Espacio"}</h2>
      <button className="ghost small" onClick={() => void refresh(true)} aria-label="Actualizar"><RefreshCw size={14}/></button></div>
    {space && <details className="panel space-info"><summary><Users size={14}/> {space.members.length} persona{space.members.length === 1 ? "" : "s"}{owner && space.code ? ` · código ${space.code}` : ""}</summary>
      {owner && space.code && <div className="row"><code className="space-code">{space.code}</code><button className="secondary small" onClick={() => void navigator.clipboard.writeText(space.code)}><Copy size={13}/> Copiar código</button><button className="ghost small" onClick={() => void manage("newCode", {}, "¿Crear un código nuevo? El anterior dejará de funcionar.")}>Código nuevo</button></div>}
      <ul className="space-members">{space.members.map(m => <li key={m.uid}>{m.name} <small className="muted">· {m.role}</small>{owner && m.uid !== uid && <button className="ghost small" aria-label={`Sacar a ${m.name}`} onClick={() => void manage("kick", { uid: m.uid }, `¿Sacar a ${m.name} del espacio?`)}><UserMinus size={13}/></button>}</li>)}</ul>
      {owner && <label className="check"><input type="checkbox" checked={space.monOn} onChange={e => void manage("mon", { on: e.target.checked })}/> Mon IA puede responder en este espacio</label>}
      <div className="row"><button className="ghost small" onClick={() => void manage("leave", {}, "¿Salir de este espacio?")}><LogOut size={13}/> Salir</button>
        {owner && <button className="ghost small danger" onClick={() => void manage("delete", {}, "¿Borrar el espacio y todos sus mensajes para todos?")}><Trash2 size={13}/> Borrar espacio</button>}</div>
    </details>}
    <div className="space-log">
      {msgs.map(m => m.role === "system" ? <p key={m.id} className="space-sys muted tiny">{m.content}</p>
        : <div key={m.id} className={`space-msg${m.role === "assistant" ? " mon" : m.uid === uid ? " mine" : ""}`}><small className="space-who">{m.role === "assistant" ? `Mon IA${m.monModel ? ` · ${m.monModel}` : ""}` : m.uid === uid ? "Tú" : m.name}</small>
          {m.role === "assistant" ? <Markdown text={m.content}/> : <p className="plain">{m.content}</p>}</div>)}
      {live && <div className="space-msg mon"><small className="space-who">Mon IA</small><Markdown text={live}/></div>}
      {working && !live && <p className="muted tiny">Mon IA está respondiendo…</p>}
      <div ref={endRef}/>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    <div className="composer space-composer">
      <textarea rows={1} value={text} placeholder="Escribe al grupo (usa @mon para preguntarle a Mon IA)" onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(false); } }}/>
      <div className="composer-bar"><select className="model-btn" value={model} onChange={e => setModel(e.target.value)} aria-label="Modelo de Mon">{modelsForPlan(plan).filter(m => !/picture/i.test(m)).map(m => <option key={m}>{m}</option>)}</select>
        <span className="spacer"/>
        <button className="secondary small" disabled={!text.trim() || sending || space?.monOn === false} onClick={() => void send(true)}><Sparkles size={14}/> Preguntar a Mon</button>
        <button className="send" disabled={!text.trim() || sending} onClick={() => void send(false)} aria-label="Enviar al grupo"><Send size={16}/></button></div>
    </div>
  </section>;
}
