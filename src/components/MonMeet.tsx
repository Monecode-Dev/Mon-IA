// Mon en reuniones: Mon IA escucha tu reunión de Meet, Zoom o Teams desde la pestaña del navegador (o el micrófono),
// la va escribiendo, responde lo que le preguntes en ese momento y al final hace las notas con tareas y decisiones.
// Mon no entra como participante: escucha en tu dispositivo, y antes de empezar pide avisar a los demás que una IA toma notas.
import { useEffect, useRef, useState } from "react";
import { CheckSquare, Copy, MessageSquare, Mic, MonitorUp, Send, Sparkles, Square, Trash2, Users } from "lucide-react";
import { call, post } from "../lib/api";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import "./monExtra.css";

interface Notes { title: string; summary: string; points: string[]; tasks: { text: string; who: string; when: string }[]; decisions: string[] }
interface Seg { at: number; text: string }
interface Saved { id: string; at: number; notes: Notes; transcript: string }
const KEY = "mon-meetings";
const readSaved = (): Saved[] => { try { const l = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(l) ? l.slice(0, 20) : []; } catch { return []; } };
const writeSaved = (l: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 20))); } catch { /* sin espacio */ } };
const CHUNK_MS = 40_000;
const DISCLOSURE = "Hola a todos: estoy usando Mon IA, una inteligencia artificial, para escribir y resumir esta reunión. Si alguien prefiere que no, díganme y la apago.";
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const blobToDataUrl = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(b); });
const canShareTab = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export default function MonMeet({ uid, onLogin, onPlans, onAsk }: { uid: string | null; onLogin: () => void; onPlans: () => void; onAsk: (text: string) => void }) {
  const [told, setTold] = useState(false); const [copied, setCopied] = useState("");
  const [live, setLive] = useState<null | "tab" | "mic">(null); const [secs, setSecs] = useState(0);
  const [segs, setSegs] = useState<Seg[]>([]); const [pending, setPending] = useState(0);
  const [question, setQuestion] = useState(""); const [answer, setAnswer] = useState(""); const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<Saved[]>(readSaved); const [cur, setCur] = useState<Saved | null>(null);
  const streams = useRef<MediaStream[]>([]); const ctx = useRef<AudioContext | null>(null); const mixed = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null); const t0 = useRef(0); const timer = useRef(0); const chunkTimer = useRef(0);
  const segsRef = useRef<Seg[]>([]); segsRef.current = segs; const pendingRef = useRef(0); const stopping = useRef(false);
  const transcriptEnd = useRef<HTMLDivElement>(null);

  useEffect(() => () => cleanup(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { transcriptEnd.current?.scrollIntoView({ block: "nearest" }); }, [segs.length]);
  // Avisa si cierras la pestaña mientras Mon escucha.
  useEffect(() => { if (!live) return; const f = (e: BeforeUnloadEvent) => { e.preventDefault(); }; window.addEventListener("beforeunload", f); return () => window.removeEventListener("beforeunload", f); }, [live]);

  function cleanup() {
    clearInterval(timer.current); clearTimeout(chunkTimer.current);
    try { if (rec.current?.state === "recording") rec.current.stop(); } catch { /* ya cerrado */ }
    streams.current.forEach(s => s.getTracks().forEach(t => t.stop())); streams.current = [];
    void ctx.current?.close().catch(() => undefined); ctx.current = null; mixed.current = null;
  }

  async function transcribeChunk(blob: Blob, atSec: number) {
    if (blob.size < 2000) return;
    pendingRef.current++; setPending(pendingRef.current);
    try {
      const r = await call.transcribe(await blobToDataUrl(blob), "es");
      const text = (r.text || "").trim();
      if (text && !/^(gracias\.?|subtítulos.*|\.+)$/i.test(text)) setSegs(s => [...s, { at: atSec, text }].sort((a, b) => a.at - b.at));
    } catch (e) { setError(e); } finally { pendingRef.current--; setPending(pendingRef.current); }
  }
  /** Graba en pedazos de 40 s; cada pedazo es un archivo completo que se escribe mientras sigue la reunión. */
  function recordChunk() {
    const s = mixed.current; if (!s) return;
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(t => MediaRecorder.isTypeSupported?.(t)) ?? "";
    const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24_000 }); rec.current = r;
    const parts: Blob[] = []; const start = (Date.now() - t0.current) / 1000;
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    r.onstop = () => { void transcribeChunk(new Blob(parts, { type: r.mimeType || mime || "audio/webm" }), start); if (!stopping.current && mixed.current) recordChunk(); };
    r.start(); chunkTimer.current = window.setTimeout(() => { if (r.state === "recording") r.stop(); }, CHUNK_MS);
  }

  async function start(kind: "tab" | "mic") {
    if (!uid) { onLogin(); return; }
    setError(null); setAnswer(""); setCur(null); setSegs([]); stopping.current = false;
    try {
      const list: MediaStream[] = [];
      if (kind === "tab") {
        const d = await navigator.mediaDevices.getDisplayMedia({ video: { width: 320, height: 180, frameRate: 1 }, audio: { echoCancellation: false, noiseSuppression: false } as MediaTrackConstraints,
          ...({ preferCurrentTab: false, selfBrowserSurface: "exclude", systemAudio: "include" } as object) } as DisplayMediaStreamOptions);
        if (!d.getAudioTracks().length) { d.getTracks().forEach(t => t.stop()); throw new Error("No llegó el sonido de la reunión. Vuelve a intentarlo, elige la pestaña de la reunión y marca «Compartir también el audio de la pestaña»."); }
        list.push(d);
        d.getVideoTracks().forEach(t => { t.onended = () => { if (!stopping.current) void stop(); }; });
        d.getAudioTracks().forEach(t => { t.onended = () => { if (!stopping.current) void stop(); }; });
        // Tu voz no viene en el audio de la pestaña: se suma el micrófono si lo permites.
        try { list.push(await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })); } catch { /* sigue solo con la pestaña */ }
      } else list.push(await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }));
      streams.current = list;
      const ac = new AudioContext(); ctx.current = ac; const dest = ac.createMediaStreamDestination();
      for (const s of list) if (s.getAudioTracks().length) ac.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(dest);
      mixed.current = dest.stream; t0.current = Date.now(); setSecs(0); setLive(kind);
      timer.current = window.setInterval(() => setSecs(Math.round((Date.now() - t0.current) / 1000)), 1000);
      recordChunk();
    } catch (e) {
      cleanup(); const n = (e as Error).name;
      setError(/NotAllowed|Security|Abort/i.test(n) ? new Error(kind === "tab" ? "No se compartió la pestaña. Cuando el navegador pregunte, elige la pestaña de la reunión y marca compartir audio." : "Permite el micrófono en el navegador para que Mon escuche.") : e);
    }
  }

  async function stop() {
    if (stopping.current) return; stopping.current = true;
    clearInterval(timer.current); clearTimeout(chunkTimer.current);
    try { if (rec.current?.state === "recording") rec.current.stop(); } catch { /* ya cerrado */ }
    setLive(null); setBusy("Escribiendo lo último que se dijo…");
    await new Promise(r => setTimeout(r, 300));
    streams.current.forEach(s => s.getTracks().forEach(t => t.stop())); streams.current = [];
    for (let i = 0; i < 120 && pendingRef.current > 0; i++) await new Promise(r => setTimeout(r, 500));
    void ctx.current?.close().catch(() => undefined); ctx.current = null; mixed.current = null;
    setBusy("");
    if (segsRef.current.length) await makeNotes(segsRef.current);
  }

  const transcriptText = (list: Seg[]) => list.map(s => `[${fmt(s.at)}] ${s.text}`).join("\n");
  async function makeNotes(list: Seg[]) {
    const transcript = transcriptText(list); if (transcript.length < 20) return;
    setBusy("Mon está haciendo las notas de la reunión…"); setError(null);
    try {
      const r = await post<{ result: Notes }>("monCanvas", { kind: "meetingNotes", transcript });
      const item: Saved = { id: Math.random().toString(36).slice(2, 10), at: Date.now(), notes: r.result, transcript };
      const next = [item, ...saved]; setSaved(next); writeSaved(next); setCur(item);
    } catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function ask() {
    if (!question.trim()) return; setAsking(true); setAnswer(""); setError(null);
    try { const r = await post<{ text: string }>("monCanvas", { kind: "meetingAsk", question: question.trim(), transcript: transcriptText(segsRef.current) }); setAnswer(r.text); setQuestion(""); }
    catch (e) { setError(e); } finally { setAsking(false); }
  }
  const copy = (text: string, what: string) => void navigator.clipboard?.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(""), 1600); });
  const asText = (s: Saved) => { const n = s.notes; return [`# ${n.title}`, n.summary, n.points.length ? `## Ideas clave\n${n.points.map(p => `- ${p}`).join("\n")}` : "", n.tasks.length ? `## Tareas\n${n.tasks.map(t => `- [ ] ${t.text}${t.who ? ` (${t.who})` : ""}${t.when ? ` · ${t.when}` : ""}`).join("\n")}` : "", n.decisions.length ? `## Decisiones\n${n.decisions.map(d => `- ${d}`).join("\n")}` : ""].filter(Boolean).join("\n\n"); };
  function remove(id: string) { const next = saved.filter(s => s.id !== id); setSaved(next); writeSaved(next); if (cur?.id === id) setCur(null); }

  return <section className="content-view meet-view">
    <div className="meet-hero"><Users size={30}/><div><h1 className="pixel">Mon en reuniones</h1>
      <p className="muted">Mon escucha tu reunión, la va escribiendo, te ayuda en el momento y al final te deja las notas con tareas y decisiones.</p></div></div>

    {!live && !busy && <>
      <div className="meet-options">
        <div className="meet-option"><b><MonitorUp size={15}/> Meet, Zoom o Teams en la compu</b>Abre la reunión en una pestaña de Chrome o Edge. Mon escucha esa pestaña y tu micrófono. {canShareTab ? "" : <i>En este dispositivo no se puede compartir una pestaña; usa el micrófono.</i>}</div>
        <div className="meet-option"><b><Mic size={15}/> En persona o en el teléfono</b>Mon escucha con el micrófono de este dispositivo. Ponlo cerca de quienes hablan.</div>
        <div className="meet-option"><b>¿Y que Mon entre sola a la llamada?</b>Para eso hace falta un servicio de pago o permisos especiales de Zoom, Google o Microsoft. Por ahora Mon escucha desde tu dispositivo, gratis.</div>
      </div>
      <div className="meet-disclosure" role="note">
        <b>Antes de empezar, avisa a los demás.</b> Es lo correcto y en muchos lugares es obligatorio: todos deben saber que una IA escribe la reunión. Puedes decirlo o pegar esto en el chat de la llamada:
        <code>{DISCLOSURE}</code>
        <div className="row" style={{ marginTop: 4 }}>
          <button className="secondary small" onClick={() => copy(DISCLOSURE, "aviso")}><Copy size={14}/> {copied === "aviso" ? "Copiado" : "Copiar el aviso"}</button>
          <button className={`secondary small${told ? " on" : ""}`} onClick={() => setTold(t => !t)} aria-pressed={told}><CheckSquare size={14}/> Ya les avisé</button>
        </div>
      </div>
      <div className="row">
        {canShareTab && <button className="primary" disabled={!told} onClick={() => void start("tab")}><MonitorUp size={16}/> Escuchar la pestaña de la reunión</button>}
        <button className={canShareTab ? "secondary" : "primary"} disabled={!told} onClick={() => void start("mic")}><Mic size={16}/> Escuchar con el micrófono</button>
      </div>
      {!uid && <p className="muted tiny">Inicia sesión para usarlo. Escribir la reunión usa dictados de tu cuenta (uno cada 40 segundos, hasta 150 al día) y las notas gastan 1 mensaje.</p>}
      {uid && <p className="muted tiny">Escribir la reunión usa dictados de tu cuenta (uno cada 40 segundos, hasta 150 al día, unas 1 h 40 min). Las notas y cada pregunta gastan 1 mensaje. Todo se guarda solo en este dispositivo.</p>}
    </>}

    {live && <div className="panel">
      <div className="meet-live"><span className="meet-rec" aria-hidden/><b>Mon está escuchando · {fmt(secs)}</b>
        <span className="muted tiny">{live === "tab" ? "Pestaña de la reunión + tu micrófono" : "Micrófono"}{pending ? " · escribiendo…" : ""}</span>
        <span className="spacer" style={{ flex: 1 }}/>
        <button className="primary small" onClick={() => void stop()}><Square size={14}/> Terminar y hacer notas</button></div>
      <p className="muted tiny">Lo que se dice aparece aquí cada 40 segundos, más o menos. No cierres esta pestaña mientras dura la reunión.</p>
    </div>}

    {(live || (segs.length > 0 && !cur)) && <div className="meet-transcript" aria-live="polite">
      {segs.length ? segs.map((s, i) => <p key={i}><time>{fmt(s.at)}</time>{s.text}</p>) : <p className="muted">Todavía no hay nada escrito. Lo primero aparece en unos 40 segundos.</p>}
      <div ref={transcriptEnd}/></div>}

    {live && <div className="panel meet-ask">
      <h3><Sparkles size={15}/> Pregúntale a Mon en este momento</h3>
      <textarea rows={2} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Por ejemplo: ¿qué decidieron sobre la fecha? o ¿qué podría responder?" maxLength={800}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(); } }}/>
      <div className="row"><button className="primary small" onClick={() => void ask()} disabled={asking || !question.trim()}><Send size={14}/> {asking ? "Pensando…" : "Preguntar"}</button>
        <small className="muted">Solo tú ves la respuesta. Gasta 1 mensaje.</small></div>
      {answer && <div className="meet-answer"><Markdown text={answer}/></div>}
    </div>}

    {busy && <p className="muted"><span className="spin-dot"/> {busy}</p>}
    {!live && !busy && !cur && segs.length > 0 && <button className="secondary" onClick={() => void makeNotes(segs)}><Sparkles size={15}/> Hacer las notas otra vez</button>}
    <ErrorCard error={error} onClose={() => setError(null)} compact onLogin={onLogin} onPlans={onPlans}/>

    {saved.length > 0 && !live && <div className="study-saved dash-saved">{saved.map(s => <span key={s.id} className={`chip${cur?.id === s.id ? " on" : ""}`}>
      <button className="linkish" onClick={() => setCur(s)}>{s.notes.title}</button>
      <button className="ghost small" aria-label={`Borrar ${s.notes.title}`} onClick={() => remove(s.id)}><Trash2 size={12}/></button></span>)}</div>}
    {cur && !live && <div className="panel">
      <div className="row between" style={{ marginTop: 0 }}><h2 style={{ margin: 0 }}>{cur.notes.title}</h2><small className="muted">{new Date(cur.at).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}</small></div>
      <Markdown text={cur.notes.summary}/>
      {cur.notes.points.length > 0 && <><h3>Ideas clave</h3><ul>{cur.notes.points.map((p, i) => <li key={i}>{p}</li>)}</ul></>}
      {cur.notes.tasks.length > 0 && <><h3><CheckSquare size={15}/> Tareas</h3><ul>{cur.notes.tasks.map((t, i) => <li key={i}>{t.text}{(t.who || t.when) && <small className="muted"> · {[t.who, t.when].filter(Boolean).join(" · ")}</small>}</li>)}</ul></>}
      {cur.notes.decisions.length > 0 && <><h3>Decisiones</h3><ul>{cur.notes.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
      <div className="row">
        <button className="secondary small" onClick={() => copy(asText(cur), "notas")}><Copy size={14}/> {copied === "notas" ? "Copiado" : "Copiar"}</button>
        <button className="secondary small" onClick={() => onAsk(`Te paso las notas de mi reunión «${cur.notes.title}». Ayúdame con lo que sigue.\n\n${asText(cur)}`)}><MessageSquare size={14}/> Hablar de esto con Mon</button>
        <button className="ghost small" onClick={() => copy(cur.transcript, "texto")}><Copy size={14}/> {copied === "texto" ? "Copiado" : "Copiar todo lo que se dijo"}</button>
        <button className="ghost small" onClick={() => remove(cur.id)}><Trash2 size={14}/> Borrar</button>
      </div>
    </div>}
  </section>;
}
