import { useEffect, useState } from "react";
import { collection, doc, limitToLast, onSnapshot, orderBy, query, setDoc, serverTimestamp } from "firebase/firestore";
import { ArrowDown, ArrowUp, CheckCircle2, Eye, EyeOff, Gift, LifeBuoy, MessageSquare, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { DEFAULT_LAYOUT, DEFAULT_PRESETS, MAX_PRESETS, saveSupportPresets, useSupportPresets, type PresetsLayout, type SupportPreset } from "../../lib/supportPresets";
import { call } from "../../lib/api";
import ErrorCard from "../ErrorCard";

export interface SupportTicket {
  id: string; uid: string; name: string; email: string; guest: boolean; area: string; chatId: string;
  errorCode: string; errorMessage: string; note: string; status: "open" | "resolved";
  createdAtMs: number; lastAtMs: number; repeats: number; resolvedAtMs?: number;
  compensation?: { plan: string; minutes: number; atMs: number; untilMs: number };
}
export const AREA_LABEL: Record<string, string> = { chat: "Chat", duet: "Mon Duet", pics: "Mon Pics", code: "Mon Code", stickys: "Mon Stickys", other: "Otra parte" };
const PLAN_LABEL: Record<string, string> = { pro: "Pro", coding: "Coding", max: "Max" };
const DURATIONS: [number, string][] = [[10, "10 minutos"], [30, "30 minutos"], [60, "1 hora"], [180, "3 horas"], [1440, "1 día"], [10080, "7 días"], [43200, "30 días"]];
const durationLabel = (m: number) => DURATIONS.find(d => d[0] === m)?.[1] ?? `${m} minutos`;
const when = (ms: number) => new Date(ms).toLocaleString("es-GT", { dateStyle: "short", timeStyle: "short" });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lista de solicitudes de ayuda (config/supportQueue). Solo el administrador puede leerla. */
export function useSupportQueue(enabled: boolean) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!enabled || !db) return;
    return onSnapshot(doc(db, "config", "supportQueue"), s => {
      const t = s.data()?.tickets; setTickets(Array.isArray(t) ? t as SupportTicket[] : []); setLoaded(true);
    }, () => setLoaded(true));
  }, [enabled]);
  return { tickets, loaded };
}

/** Últimos mensajes de la conversación de quien pidió ayuda. */
function ChatPeek({ uid, chatId }: { uid: string; chatId: string }) {
  const [msgs, setMsgs] = useState<{ id: string; role: string; content: string; human?: boolean }[] | null>(null);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "users", uid, "chats", chatId, "messages"), orderBy("createdAt", "asc"), limitToLast(8)),
      s => setMsgs(s.docs.map(d => ({ id: d.id, ...(d.data() as { role: string; content: string; human?: boolean }) }))), () => setMsgs([]));
  }, [uid, chatId]);
  if (!msgs) return <p className="muted tiny">Cargando conversación…</p>;
  if (!msgs.length) return <p className="muted tiny">La conversación está vacía o ya se borró.</p>;
  return <div className="support-peek">{msgs.map(m => <div key={m.id} className={`support-peek-msg ${m.role}`}>
    <b>{m.role === "user" ? "Persona" : m.human ? "Equipo Mon" : "Mon IA"}:</b> {(m.content || "(sin texto)").slice(0, 400)}
  </div>)}</div>;
}

function TicketCard({ t, onOpenChat }: { t: SupportTicket; onOpenChat: (uid: string, chatId: string) => void }) {
  const [peek, setPeek] = useState(false);
  const [plan, setPlan] = useState("pro"); const [minutes, setMinutes] = useState(10);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  const setStatus = async (status: "open" | "resolved") => {
    setBusy(true); setError(null);
    try { await call.supportUpdate({ id: t.id, status }); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const compensate = async () => {
    if (!confirm(`¿Dar ${durationLabel(minutes)} del plan ${PLAN_LABEL[plan]} a ${t.name}?`)) return;
    setBusy(true); setError(null); setMsg("");
    try {
      const r = await call.supportCompensate({ ticketId: t.id, plan, minutes });
      setMsg(`Listo: tiene el plan ${PLAN_LABEL[plan]} hasta ${when(r.untilMs)}.`);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return <div className={`panel support-ticket ${t.status}`}>
    <div className="row" style={{ justifyContent: "space-between", margin: 0, alignItems: "flex-start" }}>
      <div>
        <b>{t.name}</b>{t.guest ? <span className="badge">sin cuenta</span> : null}<span className="badge">{AREA_LABEL[t.area] ?? t.area}</span>
        {t.status === "resolved" ? <span className="badge">resuelta</span> : <span className="badge bad">abierta</span>}
        <div className="muted tiny">{t.email || "sin correo"} · {when(t.lastAtMs)}{t.repeats > 1 ? ` · pidió ayuda ${t.repeats} veces` : ""}</div>
      </div>
    </div>
    {t.errorMessage && <p className="support-err">{t.errorMessage}</p>}
    {t.note && <p className="muted">Nota: {t.note}</p>}
    {t.errorCode && <div className="muted tiny">Código: {t.errorCode.replace(/^functions\//, "")}</div>}
    {t.compensation && <p className="support-comp"><Gift size={13}/> Compensación: {durationLabel(t.compensation.minutes)} de {PLAN_LABEL[t.compensation.plan] ?? t.compensation.plan} (hasta {when(t.compensation.untilMs)})</p>}
    <div className="row">
      {t.chatId && <button className="secondary small" onClick={() => setPeek(p => !p)}><MessageSquare size={13}/> {peek ? "Ocultar chat" : "Ver chat"}</button>}
      {t.chatId && <button className="secondary small" onClick={() => onOpenChat(t.uid, t.chatId)}>Atender en Conversaciones</button>}
      {t.status === "open"
        ? <button className="primary small" disabled={busy} onClick={() => void setStatus("resolved")}><CheckCircle2 size={13}/> Marcar resuelta</button>
        : <button className="ghost small" disabled={busy} onClick={() => void setStatus("open")}><RotateCcw size={13}/> Reabrir</button>}
    </div>
    {peek && t.chatId && <ChatPeek uid={t.uid} chatId={t.chatId}/>}
    <div className="row support-comp-row">
      <span className="muted tiny">Compensación:</span>
      <select value={plan} onChange={e => setPlan(e.target.value)} aria-label="Plan de la compensación">
        {Object.entries(PLAN_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <select value={minutes} onChange={e => setMinutes(Number(e.target.value))} aria-label="Duración de la compensación">
        {DURATIONS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
      </select>
      <button className="secondary small" disabled={busy} onClick={() => void compensate()}><Gift size={13}/> Dar compensación</button>
    </div>
    {msg && <p className="muted tiny">{msg}</p>}
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
  </div>;
}

/** Correos que reciben el aviso cuando alguien pide ayuda (config/support). */
function SupportEmails() {
  const [emails, setEmails] = useState<string[]>([]); const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState(""); const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "config", "support"), s => {
      const e = s.data()?.emails; if (!dirty) setEmails(Array.isArray(e) ? e.filter((x): x is string => typeof x === "string") : []); setLoaded(true);
    }, () => setLoaded(true));
  }, [dirty]);
  const add = () => {
    const e = draft.trim().toLowerCase();
    if (!EMAIL_RE.test(e)) { setError(new Error("Escribe un correo válido, por ejemplo nombre@gmail.com.")); return; }
    if (emails.includes(e)) { setDraft(""); return; }
    if (emails.length >= 20) { setError(new Error("Puedes poner hasta 20 cuentas.")); return; }
    setEmails([...emails, e]); setDraft(""); setDirty(true); setError(null);
  };
  const save = async () => {
    if (!db) return;
    setBusy(true); setError(null); setMsg("");
    try { await setDoc(doc(db, "config", "support"), { emails, updatedAt: serverTimestamp() }, { merge: true }); setDirty(false); setMsg("Guardado."); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  return <div className="panel">
    <h3>Cuentas que reciben los avisos</h3>
    <p className="muted tiny">Cuando alguien pide ayuda, estas cuentas ven una notificación en la campana de Mon IA (y en el navegador, si la activaron). Deben iniciar sesión en Mon IA con ese mismo Gmail. Tú, como administrador, siempre recibes los avisos.</p>
    {!loaded ? <p className="muted tiny">Cargando…</p> : <>
      {emails.length === 0 && <p className="muted tiny">Todavía no hay cuentas en la lista.</p>}
      {emails.map(e => <div key={e} className="row" style={{ margin: "4px 0" }}><span>{e}</span>
        <button className="ghost small" aria-label={`Quitar ${e}`} onClick={() => { setEmails(emails.filter(x => x !== e)); setDirty(true); }}><Trash2 size={13}/></button></div>)}
      <div className="row">
        <input type="email" value={draft} onChange={e => setDraft(e.target.value)} placeholder="correo@gmail.com" aria-label="Correo de soporte" onKeyDown={e => { if (e.key === "Enter") add(); }}/>
        <button className="secondary small" onClick={add}><Plus size={13}/> Agregar</button>
        <button className="primary small" disabled={!dirty || busy} onClick={() => void save()}><Save size={13}/> Guardar</button>
      </div>
    </>}
    {msg && <p className="muted tiny">{msg}</p>}
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
  </div>;
}

/** Respuestas rápidas que el administrador inserta con un toque al atender con «Tomar control». */
function SupportPresets() {
  const { presets, layout: savedLayout, loaded } = useSupportPresets();
  const [list, setList] = useState<SupportPreset[]>([]); const [dirty, setDirty] = useState(false);
  const [layout, setLayout] = useState<PresetsLayout>(DEFAULT_LAYOUT);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  useEffect(() => { if (!dirty) { setList(presets); setLayout(savedLayout); } }, [presets, savedLayout, dirty]);
  const move = (i: number, d: -1 | 1) => { setList(l => { const j = i + d; if (j < 0 || j >= l.length) return l; const n = l.slice(); [n[i], n[j]] = [n[j], n[i]]; return n; }); setDirty(true); setMsg(""); };
  const look = (patch: Partial<PresetsLayout>) => { setLayout(x => ({ ...x, ...patch })); setDirty(true); setMsg(""); };
  const edit = (id: string, patch: Partial<SupportPreset>) => { setList(l => l.map(p => (p.id === id ? { ...p, ...patch } : p))); setDirty(true); setMsg(""); };
  const add = () => {
    if (list.length >= MAX_PRESETS) { setError(new Error(`Puedes tener hasta ${MAX_PRESETS} respuestas rápidas.`)); return; }
    setList(l => [...l, { id: `p${Date.now().toString(36)}`, label: "", text: "" }]); setDirty(true); setMsg("");
  };
  const save = async () => {
    if (list.some(p => !p.label.trim() || !p.text.trim())) { setError(new Error("Cada respuesta necesita un nombre corto y un texto.")); return; }
    setBusy(true); setError(null); setMsg("");
    try { await saveSupportPresets(list, layout); setDirty(false); setMsg("Guardado. Ya aparecen al responder con «Tomar control»."); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  return <div className="panel">
    <h3><MessageSquare size={16}/> Respuestas rápidas</h3>
    <p className="muted tiny">Cuando atiendes a alguien con «Tomar control», estas respuestas salen como botones junto a la caja de texto. Con un toque se escriben y luego puedes cambiarlas antes de enviar. Aquí eliges dónde y cómo se ven, su orden y cuáles se muestran.</p>
    {!loaded ? <p className="muted tiny">Cargando…</p> : <>
      <div className="row preset-look">
        <span className="tiny muted">Dónde:</span>
        <button className={layout.position === "right" ? "tab active" : "tab"} onClick={() => look({ position: "right" })}>Barra a la derecha</button>
        <button className={layout.position === "top" ? "tab active" : "tab"} onClick={() => look({ position: "top" })}>Arriba de la caja</button>
        <span className="tiny muted">Muestra:</span>
        <button className={layout.show === "label" ? "tab active" : "tab"} onClick={() => look({ show: "label" })}>Solo el nombre</button>
        <button className={layout.show === "text" ? "tab active" : "tab"} onClick={() => look({ show: "text" })}>Nombre y texto</button>
      </div>
      {list.length === 0 && <p className="muted tiny">No hay respuestas rápidas. Agrega una o restaura las de siempre.</p>}
      {list.map((p, i) => <div key={p.id} className={p.hidden ? "preset-row off" : "preset-row"}>
        <div className="row">
          <button className="ghost small" disabled={i === 0} aria-label="Subir" title="Subir" onClick={() => move(i, -1)}><ArrowUp size={13}/></button>
          <button className="ghost small" disabled={i === list.length - 1} aria-label="Bajar" title="Bajar" onClick={() => move(i, 1)}><ArrowDown size={13}/></button>
          <input value={p.label} maxLength={40} onChange={e => edit(p.id, { label: e.target.value })} placeholder="Nombre corto, por ejemplo Saludo" aria-label="Nombre de la respuesta"/>
          <button className="ghost small" title={p.hidden ? "Oculta: tócala para mostrarla" : "Visible: tócala para ocultarla"} aria-label={p.hidden ? "Mostrar" : "Ocultar"} onClick={() => edit(p.id, { hidden: !p.hidden })}>{p.hidden ? <EyeOff size={13}/> : <Eye size={13}/>}</button>
          <button className="ghost small" aria-label={`Borrar ${p.label || "respuesta"}`} onClick={() => { setList(l => l.filter(x => x.id !== p.id)); setDirty(true); setMsg(""); }}><Trash2 size={13}/></button>
        </div>
        <textarea value={p.text} maxLength={1500} rows={2} onChange={e => edit(p.id, { text: e.target.value })} placeholder="Texto que se escribe al tocarla" aria-label="Texto de la respuesta"/>
      </div>)}
      <div className="row">
        <button className="secondary small" onClick={add}><Plus size={13}/> Agregar</button>
        <button className="ghost small" onClick={() => { setList(DEFAULT_PRESETS); setLayout(DEFAULT_LAYOUT); setDirty(true); setMsg(""); }}><RotateCcw size={13}/> Restaurar las de siempre</button>
        <button className="primary small" disabled={!dirty || busy} onClick={() => void save()}><Save size={13}/> Guardar</button>
      </div>
    </>}
    {msg && <p className="muted tiny">{msg}</p>}
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
  </div>;
}

/** Pestaña «Ayuda y soporte»: quién pidió ayuda, su conversación, compensaciones y a quién se avisa. */
export default function SupportAdmin({ onOpenChat }: { onOpenChat: (uid: string, chatId: string) => void }) {
  const { tickets, loaded } = useSupportQueue(true);
  const [filter, setFilter] = useState<"open" | "resolved" | "all">("open");
  const shown = tickets.filter(t => filter === "all" || t.status === filter);
  const open = tickets.filter(t => t.status === "open").length;
  return <div>
    <div className="panel">
      <h3><LifeBuoy size={16}/> Ayuda y soporte</h3>
      <p className="muted tiny">Aquí llegan las personas que tocaron «Llamar al Soporte» en un error. Puedes ver su conversación, atenderla en Conversaciones (con «Tomar control»), darles tiempo de un plan como compensación y marcarla resuelta.</p>
      <div className="row">
        {(["open", "resolved", "all"] as const).map(f => <button key={f} className={filter === f ? "tab active" : "tab"} onClick={() => setFilter(f)}>
          {f === "open" ? `Abiertas (${open})` : f === "resolved" ? "Resueltas" : "Todas"}</button>)}
      </div>
    </div>
    {!loaded ? <p className="muted">Cargando…</p> : shown.length === 0 ? <p className="muted">{filter === "open" ? "Nadie está esperando ayuda ahora mismo." : "No hay solicitudes aquí."}</p>
      : shown.map(t => <TicketCard key={t.id} t={t} onOpenChat={onOpenChat}/>)}
    <SupportPresets/>
    <SupportEmails/>
  </div>;
}
