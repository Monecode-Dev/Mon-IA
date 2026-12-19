// Mon Estudio: de tus apuntes, un PDF, una foto o un video de YouTube saca un resumen, tarjetas, un quiz
// y un resumen en audio tipo podcast con dos voces (se escucha con las voces del dispositivo: gratis).
import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, GraduationCap, Headphones, Layers, ListChecks, LogIn, Paperclip, Pause, Play, RotateCcw, Sparkles, Trash2, X } from "lucide-react";
import { post } from "../lib/api";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import { spanishVoices } from "../lib/voiceMode";
import { usePrefill } from "../lib/usePrefill";
import { shrinkImageFile } from "../lib/cameraShare";

interface StudySet { title: string; summary: string; cards: { q: string; a: string }[]; quiz: { q: string; options: string[]; answer: number; why: string }[]; podcast: { who: "A" | "B"; text: string }[] }
interface Saved { id: string; at: number; set: StudySet }
const KEY = "mon-study";
const readSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]") as Saved[]; } catch { return []; } };
const writeSaved = (l: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 12))); } catch { /* sin espacio */ } };
const MAX_FILE = 3 * 1024 * 1024;
type View = "summary" | "cards" | "quiz" | "podcast";

export default function MonStudy({ signedIn, onLogin, onPlans }: { signedIn: boolean; onLogin: () => void; onPlans: () => void }) {
  const [text, setText] = useState(""); const [goal, setGoal] = useState("");
  const [file, setFile] = useState<{ name: string; data: string } | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<Saved[]>(readSaved); const [cur, setCur] = useState<Saved | null>(() => readSaved()[0] ?? null);
  const [view, setView] = useState<View>("summary");
  const fileRef = useRef<HTMLInputElement>(null);
  usePrefill("study", p => setText(p.text));

  async function pickFile(f?: File) {
    if (!f) return; setError(null);
    try {
      if (f.type.startsWith("image/")) { setFile({ name: f.name, data: await shrinkImageFile(f) }); return; }
      if (/^text\/|\.md$|\.txt$|\.csv$/i.test(f.type || f.name)) { const t = await f.text(); setText(x => (x ? `${x}\n\n` : "") + t.slice(0, 40_000)); return; }
      if (f.size > MAX_FILE) throw new Error("El archivo pesa más de 3 MB. Usa uno más pequeño o pega el texto.");
      if (!/^(application\/pdf|audio\/|video\/)/.test(f.type)) throw new Error("Sube un PDF, una foto, un audio, un video corto o un archivo de texto.");
      const data = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error("No pude leer el archivo.")); r.readAsDataURL(f); });
      setFile({ name: f.name, data });
    } catch (e) { setError(e); }
  }
  async function make() {
    if (!signedIn) { onLogin(); return; }
    if (!text.trim() && !file) { setError(new Error("Pega tus apuntes, sube un archivo o pega el enlace de un video de YouTube.")); return; }
    setBusy(true); setError(null);
    try {
      const r = await post<{ set: StudySet }>("monStudy", { text, goal, file: file?.data });
      const item: Saved = { id: Math.random().toString(36).slice(2, 10), at: Date.now(), set: r.set };
      const next = [item, ...saved]; setSaved(next); writeSaved(next); setCur(item); setView("summary"); setText(""); setFile(null);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  function remove(id: string) { const next = saved.filter(s => s.id !== id); setSaved(next); writeSaved(next); if (cur?.id === id) setCur(next[0] ?? null); }

  return <section className="content-view study-view">
    <div className="study-hero"><GraduationCap size={30}/><div><h1 className="pixel">Mon Estudio</h1>
      <p className="muted">Pega apuntes, sube un PDF o una foto, o pega el enlace de un video. Te preparo resumen, tarjetas, quiz y un podcast para escuchar.</p></div></div>
    <div className="panel study-input">
      <textarea value={text} onChange={e => setText(e.target.value)} rows={5} placeholder="Pega aquí tus apuntes o el enlace de un video de YouTube…" aria-label="Material para estudiar"/>
      <div className="study-row">
        <input value={goal} onChange={e => setGoal(e.target.value)} maxLength={300} placeholder="¿Para qué? (opcional): examen del viernes, exposición…" aria-label="Objetivo"/>
        <input ref={fileRef} type="file" hidden accept="application/pdf,image/*,audio/*,video/*,text/*,.md,.txt,.csv" onChange={e => { void pickFile(e.target.files?.[0]); e.target.value = ""; }}/>
        <button className="secondary small" onClick={() => fileRef.current?.click()}><Paperclip size={15}/> Archivo</button>
        <button className="primary small" onClick={() => void make()} disabled={busy}>{signedIn ? <><Sparkles size={15}/> {busy ? "Preparando…" : "Preparar"}</> : <><LogIn size={15}/> Inicia sesión</>}</button>
      </div>
      {file && <div className="study-file"><Paperclip size={13}/> {file.name}<button className="ghost small" onClick={() => setFile(null)} aria-label="Quitar archivo"><X size={13}/></button></div>}
      <small className="muted">Gasta 1 mensaje de tu plan. Se guarda solo en este dispositivo.</small>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact onPlans={onPlans}/>
    {saved.length > 1 && <div className="study-saved">{saved.map(s => <span key={s.id} className={`chip${cur?.id === s.id ? " on" : ""}`}>
      <button className="linkish" onClick={() => { setCur(s); setView("summary"); }}>{s.set.title}</button>
      <button className="ghost small" aria-label={`Borrar ${s.set.title}`} onClick={() => remove(s.id)}><Trash2 size={12}/></button></span>)}</div>}
    {cur && <div className="panel study-out">
      <div className="study-head"><h2>{cur.set.title}</h2>{saved.length === 1 && <button className="ghost small" onClick={() => remove(cur.id)} aria-label="Borrar"><Trash2 size={14}/></button>}</div>
      <div className="seg study-tabs" role="tablist">
        <button role="tab" aria-selected={view === "summary"} className={view === "summary" ? "on" : ""} onClick={() => setView("summary")}><BookOpen size={14}/> Resumen</button>
        <button role="tab" aria-selected={view === "cards"} className={view === "cards" ? "on" : ""} onClick={() => setView("cards")} disabled={!cur.set.cards.length}><Layers size={14}/> Tarjetas</button>
        <button role="tab" aria-selected={view === "quiz"} className={view === "quiz" ? "on" : ""} onClick={() => setView("quiz")} disabled={!cur.set.quiz.length}><ListChecks size={14}/> Quiz</button>
        <button role="tab" aria-selected={view === "podcast"} className={view === "podcast" ? "on" : ""} onClick={() => setView("podcast")} disabled={!cur.set.podcast.length}><Headphones size={14}/> Podcast</button>
      </div>
      {view === "summary" && <div className="study-summary"><Markdown text={cur.set.summary}/></div>}
      {view === "cards" && <Cards key={cur.id} cards={cur.set.cards}/>}
      {view === "quiz" && <Quiz key={cur.id} quiz={cur.set.quiz}/>}
      {view === "podcast" && <Podcast key={cur.id} lines={cur.set.podcast}/>}
    </div>}
  </section>;
}

function Cards({ cards }: { cards: StudySet["cards"] }) {
  const [i, setI] = useState(0); const [flip, setFlip] = useState(false); const [known, setKnown] = useState<number[]>([]);
  const c = cards[i]; if (!c) return null;
  const go = (d: number) => { setFlip(false); setI(x => (x + d + cards.length) % cards.length); };
  return <div className="study-cards">
    <button className={`study-card${flip ? " flip" : ""}`} onClick={() => setFlip(f => !f)} aria-label={flip ? "Ver la pregunta" : "Ver la respuesta"}>
      <small className="muted">{flip ? "Respuesta" : "Pregunta"} · {i + 1} de {cards.length}</small><span>{flip ? c.a : c.q}</span><small className="muted">Toca para {flip ? "ver la pregunta" : "voltear"}</small>
    </button>
    <div className="row" style={{ justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
      <button className="ghost small" onClick={() => go(-1)}>Anterior</button>
      <button className="secondary small" onClick={() => { setKnown(k => k.includes(i) ? k : [...k, i]); go(1); }}><Check size={14}/> Me la sé</button>
      <button className="ghost small" onClick={() => go(1)}>Siguiente</button>
    </div>
    <small className="muted">Te sabes {known.length} de {cards.length}.</small>
  </div>;
}

function Quiz({ quiz }: { quiz: StudySet["quiz"] }) {
  const [picks, setPicks] = useState<Record<number, number>>({});
  const done = Object.keys(picks).length; const right = quiz.filter((q, i) => picks[i] === q.answer).length;
  return <div className="study-quiz">
    {quiz.map((q, i) => <div key={i} className="quiz-q"><b>{i + 1}. {q.q}</b>
      <div className="quiz-opts">{q.options.map((o, j) => { const chosen = picks[i] === j; const show = picks[i] !== undefined;
        return <button key={j} disabled={show} className={`quiz-opt${show && j === q.answer ? " ok" : ""}${chosen && j !== q.answer ? " bad" : ""}`} onClick={() => setPicks(p => ({ ...p, [i]: j }))}>{o}</button>; })}</div>
      {picks[i] !== undefined && q.why && <small className="muted">{picks[i] === q.answer ? "¡Bien! " : "Casi. "}{q.why}</small>}
    </div>)}
    <div className="row" style={{ justifyContent: "center", gap: 10 }}><b>{done ? `Llevas ${right} de ${done} bien` : "Elige una respuesta en cada pregunta"}</b>
      {done > 0 && <button className="ghost small" onClick={() => setPicks({})}><RotateCcw size={14}/> Repetir</button>}</div>
  </div>;
}

/** Podcast con dos voces del dispositivo. Si solo hay una voz en español, la segunda suena más aguda. */
function Podcast({ lines }: { lines: StudySet["podcast"] }) {
  const [at, setAt] = useState(-1); const [playing, setPlaying] = useState(false);
  const playRef = useRef(false);
  const can = typeof speechSynthesis !== "undefined";
  useEffect(() => () => { playRef.current = false; if (can) speechSynthesis.cancel(); }, [can]);
  function speak(i: number) {
    if (!playRef.current || i >= lines.length) { setPlaying(false); playRef.current = false; setAt(-1); return; }
    setAt(i);
    const vs = spanishVoices(); const a = vs[0]; const b = vs.find(v => v !== a && v.lang.slice(0, 2) === "es") ?? a;
    const u = new SpeechSynthesisUtterance(lines[i].text); const v = lines[i].who === "A" ? a : b;
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "es-ES";
    u.rate = 1.05; u.pitch = lines[i].who === "B" && b === a ? 1.3 : 1;
    u.onend = () => speak(i + 1); u.onerror = () => speak(i + 1);
    speechSynthesis.speak(u);
  }
  function toggle() {
    if (!can) return;
    if (playing) { playRef.current = false; speechSynthesis.cancel(); setPlaying(false); return; }
    playRef.current = true; setPlaying(true); speechSynthesis.cancel(); speak(at >= 0 ? at : 0);
  }
  return <div className="study-podcast">
    {can ? <button className="primary" onClick={toggle}>{playing ? <><Pause size={16}/> Pausar</> : <><Play size={16}/> {at > 0 ? "Seguir escuchando" : "Escuchar el podcast"}</>}</button>
      : <p className="muted">Este navegador no puede leer en voz alta. Puedes leer la charla abajo.</p>}
    <ol className="podcast-lines">{lines.map((l, i) => <li key={i} className={`${l.who === "A" ? "pa" : "pb"}${i === at ? " now" : ""}`}><b>{l.who === "A" ? "Mon" : "Pelusa"}</b> {l.text}</li>)}</ol>
  </div>;
}
