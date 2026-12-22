import { useCallback, useEffect, useRef, useState } from "react";
import { collection, doc, getDoc, onSnapshot, orderBy, query, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { call, describeError, streamChat } from "../lib/api";
import { notify } from "../lib/notify";
import { asksSomething, startJob, syncJobs, tagOf } from "../lib/activity";
/** Abre una conversación en el chat (desde el indicador «Trabajando» o un aviso). */
const openChatTab = () => window.dispatchEvent(new CustomEvent("mon:open-tab", { detail: "chat" }));
import type { ChatMessage, ChatMeta, UsageSummary } from "../lib/types";
import { readLocalAlias, type AiMode } from "../lib/monLocal";
import { phoneModelById, readPhoneModel } from "../lib/phoneLocal";
import { sys } from "../lib/systems";
/** ¿Sigue trabajando el servidor en esa conversación? (Vercel corta a los 5 minutos.) */
const fresh = (w?: ChatMeta["working"]) => !!w && Date.now() - Number(w.since || 0) < 330_000 && Date.now() - Number(w.atMs || 0) < 200_000;

type LocalChat = { id: string; title: string; model: string; updatedAtMs: number; messages: ChatMessage[] };
const LOCAL_CHATS_KEY = "mon-ai-local-chats-v1";
function readLocalChats(): LocalChat[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_CHATS_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is LocalChat => c && typeof c.id === "string" && typeof c.title === "string" && Array.isArray(c.messages)).slice(0, 100);
  } catch { return []; }
}
function persistLocalChats(chats: LocalChat[]) {
  try { localStorage.setItem(LOCAL_CHATS_KEY, JSON.stringify(chats.slice(0, 100))); } catch { /* el navegador puede bloquear el almacenamiento */ }
}
function newId() {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return Array.from(a, b => (b % 36).toString(36)).join("").padEnd(12, "0");
}
function toMeta(c: LocalChat): ChatMeta { return { id: c.id, title: c.title, model: c.model }; }

/** Nombre que se muestra en el chat para el modelo local (computadora o teléfono). */
function localAlias(mode: AiMode): string {
  return mode === "phone" ? (phoneModelById(readPhoneModel())?.name ?? "Modelo del teléfono") : (readLocalAlias() || "Modelo local");
}

export function useChats(uid: string | undefined, model: string, ensureUser?: () => Promise<void>, effort = "medio", agentId?: string, aiMode: AiMode = "cloud", extra: { lite?: boolean; sources?: boolean; emojis?: boolean; workMode?: "app" | "tools" | "auto"; projectId?: string; temporary?: boolean } = {}) {
  /** Computadora (Ollama) y teléfono (en el navegador) guardan las conversaciones solo en este dispositivo. */
  const isLocal = aiMode === "computer" || aiMode === "phone";
  const [chats, setChats] = useState<ChatMeta[]>([]);
  const [localChats, setLocalChats] = useState<LocalChat[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // El aviso de error es de la conversación donde pasó: al abrir otra (o una nueva) ya no se muestra.
  const keepError = useRef(false); // un envío nuevo que falló cierra su conversación vacía, pero su aviso se queda
  useEffect(() => { if (keepError.current) keepError.current = false; else setError(null); }, [activeId]);
  const [guestLeft, setGuestLeft] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const abort = useRef<AbortController | null>(null);
  const extraRef = useRef(extra); extraRef.current = extra;
  const chatsRef = useRef<ChatMeta[]>([]); chatsRef.current = chats;
  /** Conversación que este navegador está escribiendo en vivo (para no avisar dos veces). */
  const liveId = useRef<string | null>(null);
  // Mon Background: cuando una conversación termina de trabajar en el servidor (sin que este navegador la siguiera en vivo), se avisa.
  const prevWorking = useRef<Set<string>>(new Set());
  useEffect(() => {
    const now = new Set(chats.filter(c => fresh(c.working)).map(c => c.id));
    for (const id of prevWorking.current) if (!now.has(id) && id !== liveId.current) {
      const c = chats.find(x => x.id === id);
      if (c) notify({ kind: "reply", cat: "done", title: "Mon terminó en segundo plano", body: c.title, tab: "chat", tag: tagOf(`bg-${id}`) });
    }
    prevWorking.current = now;
    // El indicador «Trabajando» también muestra las respuestas que siguen en el servidor (Mon Background).
    syncJobs("bg-", chats.filter(c => now.has(c.id) && c.id !== liveId.current).map(c => ({
      id: `bg-${c.id}`, kind: "reply" as const, title: c.title || "Una conversación", step: "Respondiendo en segundo plano", tab: "chat",
      startMs: Number(c.working?.since) || undefined, open: () => { setActiveId(c.id); openChatTab(); },
    })), false);
  }, [chats]);
  // Al cambiar de cuenta o de modo se cierra la conversación abierta. No cuando alguien sin cuenta
  // envía su primer mensaje y se crea su sesión de invitado: ahí la conversación nueva debe seguir a la vista.
  const lastScope = useRef<{ uid: string | undefined; aiMode: AiMode } | null>(null);
  useEffect(() => {
    const prev = lastScope.current;
    lastScope.current = { uid, aiMode };
    if (prev && (prev.aiMode !== aiMode || (prev.uid !== undefined && prev.uid !== uid))) setActiveId(null);
    if (isLocal) {
      setUsage(null); setGuestLeft(null);
      const stored = readLocalChats(); setLocalChats(stored); setChats(stored.sort((a, b) => b.updatedAtMs - a.updatedAtMs).map(toMeta));
      return;
    }
    if (!uid || !db) { setChats([]); return; }
    const q = query(collection(db, "users", uid, "chats"), orderBy("updatedAt", "desc"));
    return onSnapshot(q, s => setChats(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ChatMeta, "id">) }))), () => setError("No se pudo cargar el historial."));
  }, [uid, aiMode]);

  // Chat temporal: al salir de él (otra conversación, chat nuevo o cerrar Mon IA) se borra. Los que quedaron de antes se borran al abrir.
  const tempSeen = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (isLocal || !uid) return;
    for (const c of chats) if (c.temporary && c.id !== activeId && !tempSeen.current.has(c.id) && c.id !== liveId.current) {
      tempSeen.current.add(c.id); void call.deleteChat(c.id).catch(() => tempSeen.current.delete(c.id));
    }
  }, [chats, activeId, uid, isLocal]);

  useEffect(() => {
    if (isLocal) {
      setMessages(activeId ? localChats.find(c => c.id === activeId)?.messages ?? [] : []);
      return;
    }
    if (!uid || !db || !activeId) { setMessages([]); return; }
    const q = query(collection(db, "users", uid, "chats", activeId, "messages"), orderBy("createdAt", "asc"));
    return onSnapshot(q, s => setMessages(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ChatMessage, "id">) }))), () => undefined);
  }, [uid, activeId, aiMode, localChats]);

  const run = useCallback(async (req: Parameters<typeof streamChat>[0]) => {
    setError(null); setSending(true); setStreaming(""); setStatus("Analizando solicitud");
    abort.current = new AbortController();
    let raf = 0;
    // Trabajo visible en el indicador «Trabajando» y en los avisos (como en Claude Duet).
    const chatTitle = chatsRef.current.find(c => c.id === req.chatId)?.title;
    const asked = ("text" in req && typeof req.text === "string" ? req.text : "").replace(/\s+/g, " ").trim();
    const job = startJob({
      id: `chat-${req.chatId}`, kind: "reply", tab: "chat", step: "Analizando solicitud",
      title: req.action === "continue" ? "Continuando la respuesta" : req.action === "regenerate" ? "Otra respuesta" : chatTitle || (asked ? `«${asked.slice(0, 48)}${asked.length > 48 ? "…" : ""}»` : "Tu mensaje"),
      open: () => { setActiveId(req.chatId); openChatTab(); },
    });
    let wrote = false;
    const onStatus = (st: string) => { setStatus(st); if (st) job.step(st); };
    let finished = false;
    try {
      let text = "";
      liveId.current = req.chatId;
      const noEmoji = extraRef.current.emojis === false ? { emojis: false } : {};
      const cloudExtra = aiMode === "cloud" ? { ...(req.action === "send" || req.action === "edit" ? (extraRef.current.sources ? { sources: true } : {}) : {}), ...(extraRef.current.lite ? { lite: true } : {}), ...noEmoji, workMode: extraRef.current.workMode ?? "app", ...(extraRef.current.projectId ? { projectId: extraRef.current.projectId } : {}) } : {};
      // Velocidad en celular: se pintan los trozos del streaming una vez por cuadro (no una vez por trozo).
      let buf = "";
      const flush = () => { raf = 0; const b = buf; buf = ""; if (b) setStreaming(s => s + b); };
      const r = await streamChat({ ...req, ...cloudExtra }, d => { text += d; buf += d; setStatus(""); if (!wrote) { wrote = true; job.step("Escribiendo la respuesta"); } if (!raf) raf = requestAnimationFrame(flush); }, abort.current.signal, onStatus);
      // Aviso si la persona cambió de pestaña, de apartado o minimizó mientras la IA respondía.
      if (r && !("pending" in r && r.pending)) {
        const full = text || ("localAnswer" in r ? String(r.localAnswer || "") : "");
        const body = full.replace(/[#*_`>\[\]]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
        if (asksSomething(full)) job.needs({ title: "Mon IA te pregunta algo", body, tab: "chat", onlyWhenAway: true });
        else job.done({ title: "Mon IA ya respondió", body, tab: "chat", onlyWhenAway: true });
        finished = true;
      }
      if ("guestLeft" in r && typeof r.guestLeft === "number") setGuestLeft(r.guestLeft);
      if ("usage" in r && r.usage) setUsage(r.usage);
      return r;
    } catch (e) {
      // Si se cortó la conexión pero el servidor sigue trabajando (Mon Background), no es un error: la respuesta llega sola.
      const kind = (e as { details?: { kind?: string } }).details?.kind;
      const stillWorking = (kind === "partial" || kind === "network" || kind === "offline") && fresh(chatsRef.current.find(c => c.id === req.chatId)?.working);
      if ((e as Error).name !== "AbortError" && !stillWorking) {
        setError(e); const u = (e as { details?: { usage?: UsageSummary } }).details?.usage; if (u) setUsage(u);
        const info = describeError(e); job.fail({ title: info.title, body: info.message, tab: "chat", onlyWhenAway: true }); finished = true;
      }
      if (stillWorking) return { chatId: req.chatId, messageId: "", provider: "", model: "", pending: true };
      // Si la respuesta se cortó, el mensaje ya quedó guardado: no se vuelve a mandar (la caja de texto se limpia) y se puede «Continuar».
      if ((e as { details?: { kind?: string } }).details?.kind === "partial" && req.action !== "continue" && !req.messages) return { chatId: req.chatId, messageId: "", provider: "", model: "", cut: true };
      return null;
    } finally { if (!finished) job.cancel(); if (raf) cancelAnimationFrame(raf); setSending(false); setStreaming(""); setStatus(""); liveId.current = null; }
  }, [aiMode]);

  const saveLocal = useCallback((next: LocalChat[]) => {
    const sorted = [...next].sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, 100);
    setLocalChats(sorted); setChats(sorted.map(toMeta)); persistLocalChats(sorted);
  }, []);

  /** Devuelve true si el mensaje se envió y respondió; false si falló (para no perder el texto escrito). */
  const send = useCallback(async (text: string, forceNew = false, image?: string): Promise<boolean> => {
    if (sending) return false;
    if (isLocal) {
      if (image) { setError(new Error("Los adjuntos de imagen no están habilitados para este modelo local.")); return false; }
      const id = activeId && !forceNew ? activeId : newId();
      const existing = localChats.find(c => c.id === id);
      const userMessage: ChatMessage = { id: newId(), role: "user", content: text };
      const history = [...(existing?.messages ?? []), userMessage];
      const alias = localAlias(aiMode);
      const title = existing?.title || text.replace(/\s+/g, " ").trim().slice(0, 64) || "Chat local";
      const others = localChats.filter(c => c.id !== id);
      // Tu mensaje se ve al instante y la respuesta se va escribiendo debajo (un modelo local puede tardar).
      saveLocal([{ id, title, model: alias, updatedAtMs: Date.now(), messages: history }, ...others]); setActiveId(id);
      const result = await run({ action: "send", chatId: id, text, model, effort, messages: history.map(m => ({ role: m.role, content: m.content })) });
      // Si falló o se detuvo, todo queda como estaba y el texto vuelve a la caja.
      if (!result) { saveLocal(localChats); if (!existing) { keepError.current = true; setActiveId(null); } return false; }
      const assistant: ChatMessage = { id: result.messageId, role: "assistant", content: "localAnswer" in result ? result.localAnswer || "" : "", provider: result.provider, model: result.model, monModel: alias };
      const nextChat: LocalChat = { id, title, model: alias, updatedAtMs: Date.now(), messages: [...history, assistant] };
      saveLocal([nextChat, ...others]); setMessages(nextChat.messages);
      return true;
    }
    if (aiMode !== "cloud") { setError(new Error("Arduino Local no es un modo de conversación.")); return false; }
    if (!uid) {
      try { await ensureUser?.(); } catch (e) { setError(e); return false; }
      if (!ensureUser) return false;
    }
    if (activeId && !forceNew) return Boolean(await run({ action: "send", chatId: activeId, text, image, model, effort }));
    const id = newId(); setActiveId(id);
    const ok = await run({ action: "send", chatId: id, newChat: true, text, image, model, effort, agentId, ...(extraRef.current.temporary && !agentId ? { temporary: true } : {}) });
    // Si falló pero el servidor ya guardó la conversación con tu mensaje (p. ej. «muy ocupada»), se queda abierta:
    // así «Reintentar» pide la respuesta otra vez en vez de crear otra conversación con el mismo mensaje.
    if (!ok) {
      const kept = uid && db ? await getDoc(doc(db, "users", uid, "chats", id)).then(d => d.exists()).catch(() => false) : false;
      if (!kept) { keepError.current = true; setActiveId(null); }
    }
    return Boolean(ok);
  }, [uid, sending, activeId, model, effort, agentId, run, ensureUser, aiMode, localChats, saveLocal]);

  const startNew = useCallback((text: string) => send(text, true), [send]);

  const regenerate = useCallback(async () => {
    if (!activeId || sending) return;
    if (isLocal) {
      const chat = localChats.find(c => c.id === activeId); if (!chat) return;
      const lastUser = [...chat.messages].reverse().findIndex(m => m.role === "user"); if (lastUser < 0) return;
      const end = chat.messages.length - 1 - lastUser; const history = chat.messages.slice(0, end + 1);
      const result = await run({ action: "regenerate", chatId: activeId, model, effort, messages: history.map(m => ({ role: m.role, content: m.content })) });
      if (!result) return;
      const assistant: ChatMessage = { id: result.messageId, role: "assistant", content: "localAnswer" in result ? result.localAnswer || "" : "", provider: result.provider, model: result.model, monModel: localAlias(aiMode) };
      const next = { ...chat, model: localAlias(aiMode), updatedAtMs: Date.now(), messages: [...history, assistant] }; saveLocal([next, ...localChats.filter(c => c.id !== activeId)]); setMessages(next.messages); return;
    }
    if (aiMode === "cloud") await run({ action: "regenerate", chatId: activeId, model, effort });
  }, [activeId, sending, aiMode, localChats, model, effort, run, saveLocal]);

  const edit = useCallback(async (messageId: string, text: string) => {
    if (!activeId || sending) return;
    if (isLocal) {
      const chat = localChats.find(c => c.id === activeId); if (!chat) return;
      const idx = chat.messages.findIndex(m => m.id === messageId && m.role === "user"); if (idx < 0) return;
      const history = [...chat.messages.slice(0, idx), { ...chat.messages[idx], content: text }];
      const result = await run({ action: "edit", chatId: activeId, messageId, text, model, effort, messages: history.map(m => ({ role: m.role, content: m.content })) });
      if (!result) return;
      const assistant: ChatMessage = { id: result.messageId, role: "assistant", content: "localAnswer" in result ? result.localAnswer || "" : "", provider: result.provider, model: result.model, monModel: localAlias(aiMode) };
      const next = { ...chat, model: localAlias(aiMode), updatedAtMs: Date.now(), messages: [...history, assistant] }; saveLocal([next, ...localChats.filter(c => c.id !== activeId)]); setMessages(next.messages); return;
    }
    if (aiMode === "cloud") await run({ action: "edit", chatId: activeId, messageId, text, model, effort });
  }, [activeId, sending, aiMode, localChats, model, effort, run, saveLocal]);

  /** La respuesta se cortó: Mon IA sigue desde donde se quedó en ese mismo mensaje. */
  const cont = useCallback(async () => {
    if (!activeId || sending || aiMode !== "cloud") return;
    await run({ action: "continue", chatId: activeId, model, effort });
  }, [activeId, sending, aiMode, model, effort, run]);
  /** Corregir un mensaje sin volver a enviarlo (tuyo o de Mon IA). */
  const fix = useCallback(async (messageId: string, text: string) => {
    if (!activeId || isLocal) return;
    try { await call.chatEdit(activeId, "fix", { messageId, text }); } catch (e) { setError(e); }
  }, [activeId, isLocal]);
  /** Detener: corta la respuesta en el servidor también (si no, seguiría en segundo plano). */
  const stop = useCallback(() => { const id = liveId.current ?? activeId; abort.current?.abort(); if (id && aiMode === "cloud" && uid) void sys.chatStop(id).catch(() => undefined); }, [activeId, aiMode, uid]);
  const stopBackground = useCallback((id?: string) => { const c = id ?? activeId; if (c && uid) void sys.chatStop(c).catch(() => undefined); }, [activeId, uid]);
  const working = chats.filter(c => fresh(c.working));
  const rename = useCallback(async (id: string, title: string) => {
    const t = title.trim().slice(0, 80); if (!t) return;
    if (isLocal) { saveLocal(localChats.map(c => c.id === id ? { ...c, title: t, updatedAtMs: Date.now() } : c)); return; }
    if (!uid || !db) return;
    await updateDoc(doc(db, "users", uid, "chats", id), { title: t }).catch(() => setError("No se pudo renombrar la conversación."));
  }, [uid, aiMode, localChats, saveLocal]);
  const remove = useCallback(async (id: string) => {
    if (isLocal) { saveLocal(localChats.filter(c => c.id !== id)); if (activeId === id) { setActiveId(null); setMessages([]); } return; }
    try { await call.deleteChat(id); if (activeId === id) setActiveId(null); } catch (e) { setError(e); }
  }, [activeId, aiMode, localChats, saveLocal]);

  return { chats, activeId, setActiveId, messages, streaming, sending, status, error, setError, send, guestLeft, setGuestLeft, usage, setUsage, startNew, regenerate, edit, cont, fix, stop, stopBackground, working, rename, remove };
}
