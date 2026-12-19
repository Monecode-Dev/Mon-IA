// Notas de voz y reuniones: grabas una clase, una reunión o una idea, y Mon IA la escribe, la resume y saca las tareas.
// Mientras grabas, el navegador va escribiendo en vivo (gratis); si no puede, se manda el audio para transcribirlo.
import { useEffect, useRef, useState } from "react";
import { CheckSquare, Copy, LogIn, MessageSquare, Mic, NotebookPen, Square, Trash2, Upload } from "lucide-react";
import { post } from "../lib/api";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";

interface Notes { title: string; summary: string; points: string[]; tasks: { text: string; who: string; when: string }[]; decisions: string[] }
interface Saved { id: string; at: number; notes: Notes; transcript: string }
const KEY = "mon-notes";
const readSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]") as Saved[]; } catch { return []; } };
const writeSaved = (l: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 20))); } catch { /* sin espacio */ } };
const MAX_AUDIO = 3 * 1024 * 1024;

type SR = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SpeechRec = (globalThis as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (globalThis as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
const blobToDataUrl = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(b); });
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function MonNotes({ signedIn, onLogin, onPlans, onAsk }: { signedIn: boolean; onLogin: () => void; onPlans: () => void; onAsk: (text: string) => void }) {
  const [recording, setRecording] = useState(false); const [secs, setSecs] = useState(0);
  const [live, setLive] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<Saved[]>(readSaved); const [cur, setCur] = useState<Saved | null>(() => readSaved()[0] ?? null);
  const [showText, setShowText] = useState(false); const [copied, setCopied] = useState(false);
  const rec = useRef<MediaRecorder | null>(null); const sr = useRef<SR | null>(null); const parts = useRef<Blob[]>([]);
  const finalText = useRef(""); const stream = useRef<MediaStream | null>(null); const timer = useRef(0); const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { clearInterval(timer.current); stream.current?.getTracks().forEach(t => t.stop()); try { sr.current?.abort(); } catch { /* ya cerrado */ } }, []);

  async function start() {
    if (!signedIn) { onLogin(); return; }
    setError(null); setLive(""); finalText.current = ""; parts.current = []; setSecs(0);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); stream.current = s;
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(t => MediaRecorder.isTypeSupported?.(t)) ?? "";
      const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24_000 }); rec.current = r;
      r.ondataavailable = e => { if (e.data.size) parts.current.push(e.data); };
      r.onstop = () => { s.getTracks().forEach(t => t.stop()); void finish(new Blob(parts.current, { type: r.mimeType || mime || "audio/webm" })); };
      r.start(1000);
      if (SpeechRec) {
        const x = new SpeechRec(); x.lang = navigator.language || "es-ES"; x.continuous = true; x.interimResults = true; sr.current = x;
        x.onresult = e => { let interim = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) finalText.current += `${res[0].transcript} `; else interim += res[0].transcript; } setLive(`${finalText.current}${interim}`.trim()); };
        x.onerror = () => undefined;
        x.onend = () => { if (rec.current?.state === "recording") { try { x.start(); } catch { /* el navegador no deja reiniciar */ } } };
        try { x.start(); } catch { sr.current = null; }
      }
      setRecording(true); const t0 = Date.now(); timer.current = window.setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 500);
    } catch (e) { setError(/NotAllowed|Security/i.test((e as Error).name) ? new Error("Permite el micrófono en el navegador para grabar.") : e); }
  }
  function stop() { clearInterval(timer.current); setRecording(false); try { sr.current?.stop(); } catch { /* ya cerrado */ } sr.current = null; if (rec.current?.state === "recording") rec.current.stop(); }

  async function finish(blob: Blob, uploaded = false) {
    const transcript = uploaded ? "" : finalText.current.trim();
    if (!transcript && !blob.size) return;
    setBusy(true); setError(null);
    try {
      // Si el navegador escribió lo suficiente, se manda solo el texto (más rápido); si no, el audio (hasta 3 MB).
      const useAudio = !transcript || transcript.split(" ").length < 8;
      if (useAudio && blob.size > MAX_AUDIO) throw new Error("La grabación es muy larga para transcribirla sin el dictado del navegador. Prueba en Chrome o Edge, o graba partes más cortas.");
      const r = await post<{ notes: Notes; transcript?: string }>("monNotes", useAudio ? { audio: await blobToDataUrl(blob), transcript } : { transcript });
      const item: Saved = { id: Math.random().toString(36).slice(2, 10), at: Date.now(), notes: r.notes, transcript: r.transcript || transcript };
      const next = [item, ...saved]; setSaved(next); writeSaved(next); setCur(item); setLive("");
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function upload(f?: File) {
    if (!f) return; if (!signedIn) { onLogin(); return; }
    if (!f.type.startsWith("audio/") && !f.type.startsWith("video/")) { setError(new Error("Sube un archivo de audio o un video corto.")); return; }
    if (f.size > MAX_AUDIO) { setError(new Error("El archivo pesa más de 3 MB. Usa uno más corto.")); return; }
    await finish(f, true);
  }
  function remove(id: string) { const next = saved.filter(s => s.id !== id); setSaved(next); writeSaved(next); if (cur?.id === id) setCur(next[0] ?? null); }
  function asText(s: Saved) {
    const n = s.notes;
    return [`# ${n.title}`, n.summary, n.points.length ? `## Ideas clave\n${n.points.map(p => `- ${p}`).join("\n")}` : "", n.tasks.length ? `## Tareas\n${n.tasks.map(t => `- [ ] ${t.text}${t.who ? ` (${t.who})` : ""}${t.when ? ` · ${t.when}` : ""}`).join("\n")}` : "", n.decisions.length ? `## Decisiones\n${n.decisions.map(d => `- ${d}`).join("\n")}` : ""].filter(Boolean).join("\n\n");
  }

  return <section className="content-view notes-view">
    <div className="study-hero"><NotebookPen size={30}/><div><h1 className="pixel">Notas de voz</h1>
      <p className="muted">Graba una clase, una reunión o una idea. Mon IA la escribe, la resume y te saca las tareas.</p></div></div>
    <div className="panel notes-rec">
      {recording ? <>
        <button className="notes-btn on" onClick={stop} aria-label="Terminar de grabar"><Square size={26}/></button>
        <b>Grabando · {fmt(secs)}</b>
        <p className="notes-live" aria-live="polite">{live || "Habla con normalidad. Toca el cuadrado para terminar."}</p>
      </> : <>
        <button className="notes-btn" onClick={() => void start()} disabled={busy} aria-label="Empezar a grabar">{signedIn ? <Mic size={28}/> : <LogIn size={26}/>}</button>
        <b>{busy ? "Escribiendo y resumiendo…" : signedIn ? "Toca para grabar" : "Inicia sesión para grabar"}</b>
        <input ref={fileRef} type="file" hidden accept="audio/*,video/*" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }}/>
        <button className="ghost small" onClick={() => fileRef.current?.click()} disabled={busy}><Upload size={14}/> Subir un audio</button>
      </>}
      <small className="muted">Cada nota gasta 1 mensaje de tu plan. Se guardan solo en este dispositivo.</small>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact onPlans={onPlans}/>
    {saved.length > 1 && <div className="study-saved">{saved.map(s => <span key={s.id} className={`chip${cur?.id === s.id ? " on" : ""}`}>
      <button className="linkish" onClick={() => setCur(s)}>{s.notes.title}</button>
      <button className="ghost small" aria-label={`Borrar ${s.notes.title}`} onClick={() => remove(s.id)}><Trash2 size={12}/></button></span>)}</div>}
    {cur && <div className="panel study-out">
      <div className="study-head"><h2>{cur.notes.title}</h2><small className="muted">{new Date(cur.at).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}</small></div>
      <Markdown text={cur.notes.summary}/>
      {cur.notes.points.length > 0 && <><h3>Ideas clave</h3><ul>{cur.notes.points.map((p, i) => <li key={i}>{p}</li>)}</ul></>}
      {cur.notes.tasks.length > 0 && <><h3><CheckSquare size={15}/> Tareas</h3><ul className="notes-tasks">{cur.notes.tasks.map((t, i) => <li key={i}><span>{t.text}</span>{(t.who || t.when) && <small className="muted">{[t.who, t.when].filter(Boolean).join(" · ")}</small>}</li>)}</ul></>}
      {cur.notes.decisions.length > 0 && <><h3>Decisiones</h3><ul>{cur.notes.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
      <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        <button className="secondary small" onClick={() => { void navigator.clipboard?.writeText(asText(cur)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}><Copy size={14}/> {copied ? "Copiado" : "Copiar"}</button>
        <button className="secondary small" onClick={() => onAsk(`Te paso mi nota «${cur.notes.title}». Ayúdame con lo que sigue.\n\n${asText(cur)}`)}><MessageSquare size={14}/> Hablar de esto con Mon</button>
        {cur.transcript && <button className="ghost small" onClick={() => setShowText(s => !s)}>{showText ? "Ocultar lo que se dijo" : "Ver lo que se dijo"}</button>}
        <button className="ghost small" onClick={() => remove(cur.id)}><Trash2 size={14}/> Borrar</button>
      </div>
      {showText && <p className="notes-transcript">{cur.transcript}</p>}
    </div>}
  </section>;
}
