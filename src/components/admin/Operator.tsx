import { useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, onSnapshot, orderBy, query } from "firebase/firestore";
import { Bot, Headset, UserRound, X } from "lucide-react";
import { auth, db } from "../../lib/firebase";
import Markdown from "../Markdown";
import Attachments from "../Attachments";
import OperatorComposer from "./OperatorComposer";
import { GeneratedPic } from "../ChatView";
import { call, explainError } from "../../lib/api";
import { dayKey, useAdminChats, useProfiles } from "../../lib/adminData";
import { HEARTBEAT_MS, isTakeoverActive, useNow } from "../../lib/operator";
import type { ChatMessage, ChatMeta, UserProfile } from "../../lib/types";

interface Target { uid: string; chatId: string }
const ago = (ms?: number) => {
  if (!ms) return "";
  const s = Math.round((Date.now() - ms) / 1000);
  return s < 60 ? "hace un momento" : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : new Date(ms).toLocaleDateString("es-GT");
};

/** Pestaña «Conversaciones»: ver chats de los usuarios y atenderlos en lugar de la IA (modo operador). */
export default function Operator({ target, setTarget, chatsOf, setChatsOf }: {
  target: Target | null; setTarget: (t: Target | null) => void; chatsOf: string; setChatsOf: (uid: string) => void;
}) {
  const { items, error } = useAdminChats(chatsOf);
  const [filter, setFilter] = useState("");
  const now = useNow(5000);
  const profiles = useProfiles(items.map(c => c.uid));
  const f = filter.trim().toLowerCase();
  const shown = f ? items.filter(c => [c.title, c.model, profiles[c.uid]?.email, profiles[c.uid]?.displayName, c.uid].some(v => v?.toLowerCase().includes(f))) : items;

  return <div>
    <div className="notice"><span>Aquí ves las conversaciones y quién (o qué modelo) responde. Con «Tomar control» contestas tú en lugar de Mon IA; al usuario le aparece que lo atiende <b>una persona del equipo</b>. Al devolver el control, o si cierras el panel, la IA retoma sola (como mucho en 90 s).</span></div>
    <div className={`op-layout${target ? " has-target" : ""}`} style={{ marginTop: 12 }}>
      <div>
        <div className="row" style={{ marginTop: 0 }}><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar por título, correo o modelo"/></div>
        {chatsOf && <div className="row"><span className="badge">de {profiles[chatsOf]?.email || chatsOf}</span><button className="ghost small" onClick={() => setChatsOf("")}>Ver todas</button></div>}
        {error && <div className="error">{error}</div>}
        <div className="op-list" style={{ marginTop: 10 }}>
          {!shown.length && <p className="muted tiny">No hay conversaciones.</p>}
          {shown.map(c => {
            const live = isTakeoverActive(c.takeover, now);
            return <button key={`${c.uid}/${c.id}`} className={`op-item ${target?.chatId === c.id && target.uid === c.uid ? "on" : ""}`} onClick={() => setTarget({ uid: c.uid, chatId: c.id })}>
              <b>{c.title || "Sin título"}</b>{live && <span className="badge">atendido por persona</span>}
              <small><b>{profiles[c.uid]?.displayName || "Sin nombre"}</b> · {profiles[c.uid]?.email || (profiles[c.uid] ? "sin correo (invitado)" : c.uid)} · {c.model ?? "—"} · {ago(c.updatedAt?.toMillis())}</small>
            </button>;
          })}
        </div>
      </div>
      <div>{target ? <ChatOps key={`${target.uid}/${target.chatId}`} target={target} onClose={() => setTarget(null)}/>
        : <p className="muted">Elige una conversación para ver los mensajes y el modelo que está usando.</p>}</div>
    </div>
  </div>;
}

function ChatOps({ target, onClose }: { target: Target; onClose: () => void }) {
  const { uid, chatId } = target;
  const [chat, setChat] = useState<ChatMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [today, setToday] = useState<number | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [answerOnReturn, setAnswerOnReturn] = useState(true);
  const now = useNow(5000);
  const me = auth?.currentUser?.uid;
  const mine = !!chat?.takeover && chat.takeover.by === me && isTakeoverActive(chat.takeover, now);
  const other = !!chat?.takeover && chat.takeover.by !== me && isTakeoverActive(chat.takeover, now);
  const mineRef = useRef(false); mineRef.current = mine;
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!db) return;
    const a = onSnapshot(doc(db, "users", uid, "chats", chatId), s => setChat(s.exists() ? ({ id: s.id, ...(s.data() as Omit<ChatMeta, "id">) }) : null), () => setMsg("No se pudo abrir la conversación."));
    const b = onSnapshot(query(collection(db, "users", uid, "chats", chatId, "messages"), orderBy("createdAt", "asc")),
      s => setMessages(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ChatMessage, "id">) }))), () => undefined);
    void getDoc(doc(db, "users", uid)).then(s => setProfile((s.data() as UserProfile) ?? null)).catch(() => undefined);
    void getDoc(doc(db, "userUsage", `${uid}_d${dayKey()}`)).then(s => setToday(Number(s.data()?.messages ?? 0))).catch(() => undefined);
    return () => { a(); b(); };
  }, [uid, chatId]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  // Mientras tengas el control, el panel avisa al servidor que sigues ahí.
  useEffect(() => {
    if (!mine) return;
    const t = setInterval(() => { void call.takeover({ uid, chatId, action: "heartbeat" }).catch(() => undefined); }, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [mine, uid, chatId]);
  // Al salir de esta conversación (o cerrar el panel/pestaña), se devuelve a la IA automáticamente.
  useEffect(() => {
    const release = () => { if (mineRef.current) void call.takeover({ uid, chatId, action: "end" }).catch(() => undefined); };
    window.addEventListener("pagehide", release);
    return () => { window.removeEventListener("pagehide", release); release(); };
  }, [uid, chatId]);

  async function act(fn: () => Promise<unknown>, ok = "") {
    setBusy(true); setMsg("");
    try { await fn(); if (ok) setMsg(ok); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  const take = () => act(() => call.takeover({ uid, chatId, action: "start" }), "Tienes el control. Lo que escribas le llega a la persona.");
  const release = () => act(async () => {
    const r = await call.takeover({ uid, chatId, action: "end", answerPending: answerOnReturn });
    setMsg(r.answered ? "Devuelto a Mon IA, que ya contestó el último mensaje." : r.error ? `Devuelto a Mon IA. No pudo contestar todavía: ${r.error}` : "Devuelto a Mon IA.");
  });

  if (!chat) return <div className="panel"><p className="muted">Cargando…{msg && ` ${msg}`}</p></div>;
  const lastAi = [...messages].reverse().find(m => m.role === "assistant" && !m.human && m.provider);
  const waiting = messages[messages.length - 1]?.role === "user";

  return <div className={`panel ${mine ? "op-live" : ""}`} style={{ marginTop: 0 }}>
    <div className="row between" style={{ marginTop: 0 }}><h3 style={{ margin: 0 }}>{chat.title}</h3><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={14}/></button></div>
    <div className="muted tiny">
      <b>{profile?.displayName || "Sin nombre"}</b> · {profile?.email || "sin correo (invitado)"} · <code>{uid}</code> · plan {profile?.plan ?? "free"}{profile?.unlimited ? " · sin límite" : ""}{today !== null ? ` · ${today} mensaje(s) hoy` : ""}<br/>
      Modelo elegido: <b>{chat.model ?? "—"}</b>{lastAi ? <> · última respuesta de IA vía <b>{lastAi.provider}</b> · <code>{lastAi.model}</code></> : " · todavía sin respuestas de IA"}
    </div>
    <div className="op-msgs" style={{ marginTop: 10 }}>
      {messages.map(m => <div key={m.id} className={`op-msg ${m.role}`}>
        <span className="who">{m.role === "user" ? <><UserRound size={11}/> Usuario</> : m.human ? <><Headset size={11}/> Equipo Mon (persona)</> : <><Bot size={11}/> Mon IA · {m.monModel ?? chat.model} · vía {m.provider ?? "?"} · {m.model ?? "?"}{m.partial ? " · cortada" : ""}</>}
          {m.createdAt ? ` · ${m.createdAt.toDate().toLocaleTimeString("es-GT", { timeStyle: "short" })}` : ""}</span>
        {m.role === "assistant" ? <>
          {m.images?.map((src, i) => <img key={`${m.id}-img-${i}`} className="msg-img" src={src} alt={`Imagen de la enciclopedia ${i + 1}`} loading="lazy"/>)}
          {m.generatedPicId && <GeneratedPic uid={uid} picId={m.generatedPicId}/>}
          <Attachments items={m.attachments}/>
          <Markdown text={m.content}/>
        </> : <>
          {m.image && <img className="msg-img" src={m.image} alt="Imagen enviada por el usuario" loading="lazy"/>}
          {m.content && <div style={{ whiteSpace: "pre-wrap" }}>{m.content}</div>}
        </>}
      </div>)}
      <div ref={endRef}/>
    </div>
    {other && <div className="notice">Otro administrador está atendiendo esta conversación.</div>}
    {!mine && !other && <div className="row">
      <button className="primary" disabled={busy} onClick={() => void take()}><Headset size={14}/> Tomar control</button>
      {waiting && <small className="muted">El usuario está esperando respuesta.</small>}</div>}
    {mine && <>
      <OperatorComposer uid={uid} chatId={chatId} busy={busy} setBusy={setBusy} onError={setMsg}/>
      <div className="row">
        <button className="secondary" disabled={busy} onClick={() => void release()}><Bot size={14}/> Devolver a Mon IA</button>
        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={answerOnReturn} onChange={e => setAnswerOnReturn(e.target.checked)}/> Que la IA conteste el último mensaje pendiente</label>
      </div></>}
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
