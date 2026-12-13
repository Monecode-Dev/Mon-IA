import { useEffect, useRef, useState } from "react";
import { Clapperboard, Download, FileCode2, LogIn, Send, Sparkles, Trash2, Wand2, X } from "lucide-react";
import PublishMedia from "./PublishMedia";
import { publishVideo } from "../lib/pubs";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import VoiceButton from "./VoiceButton";
import { call, type MediaKind, type Score, type VideoPlan } from "../lib/api";
import { renderScore, renderSoundtrack, videoMimeWithAudio, type Soundtrack } from "../lib/studioEngine";
import { DURATIONS, bitrateFor, movieDuration, movieFromSource, movieToSource, type Movie, type MovieScene } from "../lib/videoMovie";
import { movieHtml } from "../lib/videoHtml";

const IDEAS: Record<MediaKind, string[]> = {
  video: ["Un conejito blanco de peluche saltando en un parque al atardecer", "Un volcán de Guatemala con nubes que pasan y un cielo estrellado", "Una nave espacial redonda volando entre planetas, estilo 3D", "La aventura de un zorrito de peluche que busca una estrella perdida"],
  music: ["Marimba alegre con ritmo de cumbia para la municipalidad", "Lo-fi tranquilo para estudiar", "Música épica para la presentación de un proyecto"]
};
const EDIT_IDEAS: Record<MediaKind, string[]> = {
  video: ["Hazlo de noche con estrellas", "Que llueva suavemente", "Más colores y más movimiento", "Que la cámara se acerque poco a poco"],
  music: ["Más rápida y con batería fuerte", "Con marimba", "Más tranquila", "Agrega una melodía más alegre"]
};
const TEXT: Record<MediaKind, { title: string; desc: string; placeholder: string; button: string; noun: string; one: string }> = {
  video: { title: "Mon Videos", desc: "Describe una historia o una escena y los modelos Mon escriben el guion, dibujan cada escena y graban un video de hasta 3 minutos con música.", placeholder: "Describe el video: qué pasa, dónde, los personajes, los colores y cómo se mueve la cámara…", button: "Crear video", noun: "video", one: "este video" },
  music: { title: "Mon Música", desc: "Describe el género, el ánimo y los instrumentos, y los modelos Mon componen tu canción para descargarla.", placeholder: "Describe la música: género, ánimo, instrumentos, ritmo…", button: "Crear canción", noun: "canción", one: "esta canción" }
};
const PUBLISH_MAX = 8 * 1024 * 1024;
const fmt = (s: number) => { const x = Math.max(0, Math.round(s)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`; };
const durLabel = (s: number) => s < 60 ? `${s} s` : `${s / 60} min`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Item = { id: string; kind: MediaKind; prompt: string; blob: Blob; mime: string; source: string; createdAt: number; vertical?: boolean; seconds?: number };
type SceneStatus = "wait" | "draw" | "test" | "fix" | "ok" | "reused" | "fail";
type BoardScene = { desc: string; d: number; status: SceneStatus; thumb?: string };
type Stage = "plan" | "scenes" | "sound" | "record";
type Board = { title: string; scenes: BoardScene[]; stage: Stage; preview?: string; vertical: boolean };
type TestResult = { i: number; error: string; blank: boolean; still: boolean; slow: boolean; ms: number; thumb: string };

// Guarda lo creado en este dispositivo para que no se pierda al recargar.
const DB = "mon-studio"; const STORE = "items";
function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function loadItems(kind: MediaKind): Promise<Item[]> {
  try { const db = await openDb(); return await new Promise(res => { const q = db.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess = () => res((q.result as Item[]).filter(x => x.kind === kind).sort((a, b) => b.createdAt - a.createdAt)); q.onerror = () => res([]); }); } catch { return []; }
}
async function saveItem(x: Item) { try { const db = await openDb(); db.transaction(STORE, "readwrite").objectStore(STORE).put(x); } catch { /* sin espacio: queda solo en esta sesión */ } }
async function removeItem(id: string) { try { const db = await openDb(); db.transaction(STORE, "readwrite").objectStore(STORE).delete(id); } catch { /* nada */ } }

/** Prueba una escena en una página aislada y escondida: errores, si sale vacía o quieta, qué tan rápido dibuja y una miniatura. */
function testScene(scene: MovieScene, W: number, H: number): Promise<TestResult> {
  return new Promise(resolve => {
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts"); f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
    f.style.cssText = "position:fixed;left:-10000px;top:0;width:320px;height:180px;border:0;opacity:0;pointer-events:none";
    let done = false;
    const end = (r: TestResult) => { if (done) return; done = true; clearTimeout(timer); window.removeEventListener("message", onMsg); f.remove(); resolve(r); };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== f.contentWindow || !e.data || e.data.monStudio !== 1 || e.data.type !== "test") return;
      const r = (e.data.results as TestResult[])[0];
      end(r ?? { i: 0, error: "no se pudo probar", blank: true, still: false, slow: false, ms: 0, thumb: "" });
    };
    // Si la escena se cuelga (por ejemplo, un bucle sin fin), se da por mala.
    const timer = setTimeout(() => end({ i: 0, error: "tardó demasiado en dibujar (quizá un bucle sin fin)", blank: false, still: false, slow: true, ms: 999, thumb: "" }), 15000);
    window.addEventListener("message", onMsg);
    f.srcdoc = movieHtml({ v: 2, scenes: [{ ...scene, tr: "cut" }] }, W, H, "test");
    document.body.appendChild(f);
  });
}
const problemOf = (r: TestResult) => r.error ? `da este error al dibujar: ${r.error}` : r.blank ? "sale vacía o de un solo color" : r.still ? "casi nada se mueve; necesita movimiento y acción" : r.ms > 80 ? "es demasiado lenta para dibujarse en tiempo real; simplifícala" : "";
const score = (r: TestResult) => r.error ? 3 : r.blank ? 2 : r.still || r.ms > 80 ? 1 : 0;

export default function MonCreate({ kind, uid, onLogin, onPlans }: { kind: MediaKind; uid: string | null; onLogin: () => void; onPlans: () => void }) {
  const t = TEXT[kind];
  if (!uid) return <section className="content-view feature-locked"><div className="studio-hero-mascot"><Mascot kind={kind} size={110} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><h1>{t.title}</h1>
    <p>{t.desc} Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio kind={kind} onPlans={onPlans} onLogin={onLogin}/>;
}

const STAGES: [Stage, string][] = [["plan", "Guion"], ["scenes", "Escenas"], ["sound", "Sonido"], ["record", "Grabación"]];
const STATUS: Record<SceneStatus, string> = { wait: "En espera", draw: "Dibujando", test: "Probando", fix: "Mejorando", ok: "Lista", reused: "Sin cambios", fail: "Se reemplazó" };

function Studio({ kind, onPlans, onLogin }: { kind: MediaKind; onPlans: () => void; onLogin: () => void }) {
  const t = TEXT[kind];
  const [prompt, setPrompt] = useState(""); const [vertical, setVertical] = useState(false); const [seconds, setSeconds] = useState<number>(30);
  const [busy, setBusy] = useState<string | null>(null); const [pct, setPct] = useState(0); const [error, setError] = useState<unknown>(null);
  const [items, setItems] = useState<Item[]>([]); const [editing, setEditing] = useState<Item | null>(null);
  const [rec, setRec] = useState<{ html: string; vertical: boolean } | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const urls = useRef(new Map<string, string>());
  const urlOf = (x: Item) => { let u = urls.current.get(x.id); if (!u) { u = URL.createObjectURL(x.blob); urls.current.set(x.id, u); } return u; };
  useEffect(() => { void loadItems(kind).then(setItems); const map = urls.current; return () => { map.forEach(u => URL.revokeObjectURL(u)); map.clear(); }; }, [kind]);

  /** Graba el video en la página aislada. Con sonido, la app recibe cada cuadro y lo graba junto con el audio. */
  const record = (movie: Movie, vert: boolean, snd: { ac: AudioContext; buf: AudioBuffer } | null) => new Promise<{ blob: Blob; mime: string }>((resolve, reject) => {
    const W = vert ? 720 : 1280; const H = vert ? 1280 : 720;
    const total = movieDuration(movie); const bitrate = bitrateFor(total); const n = movie.scenes.length;
    let relay = !!snd && typeof createImageBitmap === "function" && typeof MediaRecorder !== "undefined";
    let canvas: HTMLCanvasElement | null = null; let c2: CanvasRenderingContext2D | null = null;
    let recorder: MediaRecorder | null = null; let src: AudioBufferSourceNode | null = null; let tracks: MediaStreamTrack[] = [];
    let finished = false; let started = false;
    const finish = (fn: () => void) => { if (finished) return; finished = true; cleanup(); fn(); };
    const fail = (message: string) => finish(() => reject(new Error(message)));
    const startRelay = () => {
      if (!snd) return false;
      try {
        canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
        canvas.style.cssText = "position:fixed;left:-9999px;top:0;width:4px;height:4px;opacity:0;pointer-events:none";
        document.body.appendChild(canvas);
        c2 = canvas.getContext("2d"); if (!c2 || typeof canvas.captureStream !== "function") return false;
        c2.fillStyle = "#000"; c2.fillRect(0, 0, W, H);
        const vs = canvas.captureStream(30);
        const dest = snd.ac.createMediaStreamDestination();
        src = snd.ac.createBufferSource(); src.buffer = snd.buf; src.connect(dest);
        tracks = [...vs.getVideoTracks(), ...dest.stream.getAudioTracks()];
        const mime = videoMimeWithAudio();
        const opts: MediaRecorderOptions = { videoBitsPerSecond: bitrate, audioBitsPerSecond: total > 60 ? 96000 : 160000 }; if (mime) opts.mimeType = mime;
        const r = new MediaRecorder(new MediaStream(tracks), opts); const chunks: Blob[] = [];
        r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
        r.onstop = () => { const type = (r.mimeType || mime || "video/webm").split(";")[0]; finish(() => resolve({ blob: new Blob(chunks, { type }), mime: type })); };
        r.onerror = () => fail("No se pudo crear el video. Inténtalo de nuevo.");
        recorder = r; // empieza a grabar cuando llega el primer cuadro, para que el video no abra en negro
        return true;
      } catch { teardownRelay(); return false; }
    };
    const teardownRelay = () => {
      try { src?.stop(); } catch { /* ya terminó */ }
      try { src?.disconnect(); } catch { /* nada */ }
      tracks.forEach(t => { try { t.stop(); } catch { /* nada */ } });
      canvas?.remove(); canvas = null; c2 = null; src = null; tracks = [];
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow || !e.data || e.data.monStudio !== 1) return;
      const d = e.data as { type: string; t?: number; scene?: number; blob?: Blob; mime?: string; message?: string; bmp?: ImageBitmap; bad?: boolean; self?: boolean };
      if (d.type === "frame") {
        if (d.bmp) { try { c2?.drawImage(d.bmp, 0, 0, W, H); } catch { /* cuadro perdido */ } d.bmp.close(); }
        if (recorder && recorder.state === "inactive" && !started) { started = true; try { recorder.start(1000); src?.start(); } catch { fail("No se pudo crear el video. Inténtalo de nuevo."); } }
      }
      else if (d.type === "ready") {
        if (d.self) return; // la página graba sola, sin sonido
        if (relay && startRelay()) frameRef.current?.contentWindow?.postMessage({ monStudio: 1, type: "go" }, "*");
        else { relay = false; teardownRelay(); setRec({ html: movieHtml(movie, W, H, "record", { bitrate }), vertical: vert }); }
      }
      else if (d.type === "progress") {
        const at = Math.min(total, Number(d.t) || 0);
        setPct(60 + at / total * 39);
        setBusy(`Grabando tu video… ${fmt(at)} de ${fmt(total)}${n > 1 ? ` · escena ${Math.min(n, (Number(d.scene) || 0) + 1)} de ${n}` : ""}`);
      }
      else if (d.type === "end") { if (d.bad) fail("No se pudo crear el video. Prueba con otra descripción."); else if (relay && (!recorder || recorder.state === "inactive")) fail("No se pudo crear el video. Inténtalo de nuevo."); else setTimeout(() => { try { recorder?.stop(); } catch { fail("No se pudo crear el video. Inténtalo de nuevo."); } }, 150); }
      else if (d.type === "done") finish(() => resolve({ blob: d.blob as Blob, mime: String(d.mime) }));
      else if (d.type === "error") fail(d.message === "recorder" ? "Este navegador no puede crear videos. Prueba con Chrome, Edge o Safari actualizado." : "No se pudo crear el video. Prueba con otra descripción.");
    };
    const timer = setTimeout(() => fail("El video tardó demasiado. Inténtalo de nuevo y quédate en esta pantalla mientras se graba."), (total + 60) * 1000);
    const cleanup = () => { clearTimeout(timer); window.removeEventListener("message", onMsg); teardownRelay(); setRec(null); };
    window.addEventListener("message", onMsg);
    setRec({ html: movieHtml(movie, W, H, relay ? "relay" : "record", { bitrate }), vertical: vert });
  });

  /** Video por escenas: guion, escenas (cada una se prueba y se corrige), sonido y grabación. */
  const makeVideo = async (p: string, ac: AudioContext | null): Promise<Item> => {
    const old = editing ? movieFromSource(editing.source) : null;
    const vert = editing ? editing.vertical === true : vertical;
    const secs = old ? movieDuration(old) : seconds;
    const W = vert ? 720 : 1280; const H = vert ? 1280 : 720;
    const multiOld = !!old && old.scenes.length > 1;
    // Al cambiar un video de varias escenas se manda su guion; las escenas que no cambian se reutilizan tal cual.
    const previous = multiOld ? JSON.stringify({ title: old!.title ?? "", scenes: old!.scenes.map(s => ({ d: s.d, desc: s.desc ?? "", tr: s.tr ?? "fade" })) }) : undefined;
    const request = old && !multiOld ? `${editing!.prompt}. Cambio: ${p}` : p;
    setBoard({ title: "", scenes: [], stage: "plan", vertical: vert }); setPct(3); setBusy("Escribiendo el guion…");
    const planRes = await call.studioVideoPlan(request, secs, vert, previous);
    const plan: VideoPlan = planRes.plan; const n = plan.scenes.length; const jobId = planRes.jobId;
    const totalDur = plan.scenes.reduce((a, s) => a + s.d, 0);
    const codes: (string | null)[] = plan.scenes.map(() => null);
    const thumbs: string[] = plan.scenes.map(() => "");
    const status: SceneStatus[] = plan.scenes.map(() => "wait");
    let shown = 0; let preview: string | undefined;
    const show = () => {
      // La vista previa muestra las escenas seguidas que ya están listas desde el inicio.
      const ready: MovieScene[] = [];
      for (let i = 0; i < n && codes[i] && (status[i] === "ok" || status[i] === "reused"); i++) ready.push({ d: plan.scenes[i].d, code: codes[i]!, tr: plan.scenes[i].tr });
      if (ready.length && ready.length !== shown) { shown = ready.length; preview = movieHtml({ v: 2, scenes: ready }, W, H, "play"); }
      const done = status.filter(s => s === "ok" || s === "reused" || s === "fail").length;
      setPct(5 + done / n * 50);
      setBoard({ title: plan.title, stage: "scenes", vertical: vert, preview, scenes: plan.scenes.map((s, i) => ({ desc: s.desc, d: s.d, status: status[i], thumb: thumbs[i] })) });
      setBusy(n > 1 ? `Dibujando las escenas… ${done} de ${n} listas` : "Dibujando la escena…");
    };
    show();
    // La música y los efectos se escriben al mismo tiempo que las escenas.
    const soundP: Promise<Soundtrack | null> = ac ? call.studioVideoSound(jobId).then(r => (r.sound as Soundtrack | null) ?? null).catch(() => null) : Promise.resolve(null);
    let callsLeft = n * 2 + 2;
    const ask = async (i: number, extra: { fixCode?: string; problem?: string; previous?: string } = {}) => {
      for (let attempt = 0; attempt < 2 && callsLeft > 0; attempt++) {
        callsLeft--;
        try { return (await call.studioVideoScene(jobId, i, extra)).code; }
        catch (e) {
          const c = String((e as { code?: string }).code ?? "");
          if (/not-found|failed-precondition|unauthenticated|permission-denied|resource-exhausted/.test(c)) throw e;
          if (!attempt) await sleep(3000);
        }
      }
      return null;
    };
    // Las pruebas van de una en una para no trabar el navegador.
    let testing: Promise<unknown> = Promise.resolve();
    const test = (i: number, code: string) => { const run = testing.then(() => testScene({ d: plan.scenes[i].d, code }, W, H)); testing = run.catch(() => undefined); return run; };
    const reuse = (i: number) => {
      const s = plan.scenes[i]; const o = old?.scenes[i];
      return multiOld && o && o.desc && o.desc === s.desc && Math.abs(o.d - s.d) < 0.6 ? o.code : null;
    };
    const work = async (i: number) => {
      const kept = reuse(i);
      if (kept) { codes[i] = kept; status[i] = "reused"; show(); thumbs[i] = (await test(i, kept)).thumb; show(); return; }
      status[i] = "draw"; show();
      const prevCode = !old ? undefined : multiOld ? old.scenes[i]?.code : old.scenes[0]?.code;
      let code = await ask(i, prevCode ? { previous: prevCode } : {});
      if (!code) { status[i] = "fail"; show(); return; }
      status[i] = "test"; show();
      let r = await test(i, code); thumbs[i] = r.thumb;
      const problem = problemOf(r);
      if (problem && callsLeft > 0) {
        status[i] = "fix"; show();
        const fixed = await ask(i, { fixCode: code, problem });
        if (fixed) { const r2 = await test(i, fixed); if (score(r2) <= score(r)) { code = fixed; r = r2; thumbs[i] = r2.thumb; } }
      }
      if (r.error || r.blank) { status[i] = "fail"; show(); return; }
      codes[i] = code; status[i] = "ok"; show();
    };
    const queue = plan.scenes.map((_, i) => i);
    await Promise.all([0, 1, 2].map(async () => { for (let i = queue.shift(); i !== undefined; i = queue.shift()) await work(i); }));
    // Una escena que no salió se cubre con la más cercana que sí salió, para que el video no se corte.
    const okIdx = codes.map((c, i) => c ? i : -1).filter(i => i >= 0);
    if (!okIdx.length) throw new Error("No se pudo dibujar el video. Prueba con otra descripción.");
    const scenes: MovieScene[] = plan.scenes.map((s, i) => {
      const near = codes[i] ?? codes[okIdx.reduce((a, b) => Math.abs(b - i) < Math.abs(a - i) ? b : a)]!;
      return { d: s.d, code: near, desc: s.desc, tr: s.tr };
    });
    const movie: Movie = { v: 2, ...(plan.title ? { title: plan.title } : {}), scenes };
    let snd: { ac: AudioContext; buf: AudioBuffer } | null = null;
    if (ac) {
      setBoard(b => b && { ...b, stage: "sound" }); setBusy("Preparando la música y los efectos…"); setPct(57);
      const sound = await Promise.race([soundP, sleep(30000).then(() => null)]);
      if (sound) { try { if (ac.state !== "running") await ac.resume(); const buf = await renderSoundtrack(sound, totalDur); if (ac.state === "running") snd = { ac, buf }; } catch { snd = null; } }
    }
    setBoard(b => b && { ...b, stage: "record" }); setPct(60); setBusy(`Grabando tu video… 0:00 de ${fmt(totalDur)}`);
    const v = await record(movie, vert, snd);
    return { id: newId(), kind, prompt: editing ? `${editing.prompt} · ${p}` : p, createdAt: Date.now(), blob: v.blob, mime: v.mime, source: movieToSource(movie), vertical: vert, seconds: Math.round(totalDur) };
  };

  const create = async () => {
    const p = prompt.trim(); if (p.length < 4 || busy) return;
    setError(null); setPct(0); setBusy(kind === "video" ? "Preparando…" : "Componiendo tu canción…");
    // El sonido del video se prepara aquí, dentro del toque, para que el teléfono lo permita.
    let ac: AudioContext | null = null;
    let lock: { release: () => Promise<void> } | null = null;
    if (kind === "video") {
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) { ac = audioRef.current ?? new AC(); audioRef.current = ac; void ac.resume().catch(() => undefined); }
      } catch { ac = null; }
      // Que la pantalla no se apague mientras se crea y se graba.
      try { const wl = (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock; if (wl) lock = await wl.request("screen"); } catch { lock = null; }
    }
    try {
      let item: Item;
      if (kind === "video") item = await makeVideo(p, ac);
      else {
        const res = await call.studioCompose(kind, p, { previous: editing?.source });
        if (!res.score) throw new Error("No se pudo crear la canción. Prueba con otra descripción.");
        setBusy("Tocando tu canción con los instrumentos…");
        const a = await renderScore(res.score as Score);
        item = { id: newId(), kind, prompt: editing ? `${editing.prompt} · ${p}` : p, createdAt: Date.now(), blob: a.blob, mime: "audio/wav", source: JSON.stringify(res.score) };
      }
      setItems(xs => [item, ...xs]); void saveItem(item); setPrompt(""); setEditing(null);
    } catch (e) { setError(e instanceof Error && !(e as { code?: string }).code ? e.message : e); }
    finally { setBusy(null); setBoard(null); setPct(0); void lock?.release().catch(() => undefined); }
  };

  const [pub, setPub] = useState<Item | null>(null);
  const publish = async (x: Item, title: string, progress: (p: number) => void) => {
    if (x.kind === "video") return publishVideo(x.blob, x.mime, title, !!x.vertical, progress);
    return call.publishMedia({ kind: "music", title, score: JSON.parse(x.source) as Score });
  };
  const slugOf = (x: Item) => x.prompt.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "mon";
  const fileName = (x: Item) => `${slugOf(x)}.${x.kind === "video" ? (x.mime.includes("mp4") ? "mp4" : "webm") : "wav"}`;
  /** El video como página web animada (sin sonido), que se abre en cualquier navegador. */
  const downloadHtml = (x: Item) => {
    const movie = movieFromSource(x.source); const W = x.vertical ? 720 : 1280; const H = x.vertical ? 1280 : 720;
    const blob = new Blob([movieHtml(movie, W, H, "play", { title: movie.title || x.prompt.slice(0, 80) })], { type: "text/html" });
    const u = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = u; a.download = `${slugOf(x)}.html`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
  };
  const del = (x: Item) => { setItems(xs => xs.filter(y => y.id !== x.id)); void removeItem(x.id); if (editing?.id === x.id) setEditing(null); };
  const lengthOf = (x: Item) => x.seconds ?? Math.round(movieDuration(movieFromSource(x.source)));
  const tooBig = (x: Item) => x.kind === "video" && x.blob.size > PUBLISH_MAX;
  const stageIdx = board ? STAGES.findIndex(s => s[0] === board.stage) : -1;

  return <section className="content-view studio">
    <header className="studio-head"><div className="studio-hero-mascot"><Mascot kind={kind} size={64} busy={!!busy} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><div><h1>{t.title}</h1><p className="muted">{t.desc}</p></div></header>
    <div className="panel studio-form">
      {editing && <div className="studio-ref"><span className="studio-ref-chip"><Wand2 size={14}/><span>Cambiando: {editing.prompt.slice(0, 60)}</span>
        <button className="ghost small" onClick={() => setEditing(null)} aria-label="Dejar de editar"><X size={14}/></button></span></div>}
      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder={editing ? `¿Qué quieres cambiar de ${t.one}?` : t.placeholder} rows={3} maxLength={900}
        onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void create(); }}/>
      {kind === "video" && !editing && <div className="studio-durations" role="radiogroup" aria-label="Duración del video">
        <span className="tiny muted">Duración</span>
        {DURATIONS.map(d => <button key={d} type="button" role="radio" aria-checked={seconds === d} className={`chip${seconds === d ? " on" : ""}`} disabled={!!busy} onClick={() => setSeconds(d)}>{durLabel(d)}</button>)}
      </div>}
      <div className="row between">
        <div className="row">
          {kind === "video" && !editing && <label className="studio-toggle"><input type="checkbox" checked={vertical} onChange={e => setVertical(e.target.checked)}/> Vertical (para TikTok o Reels)</label>}
          <VoiceButton value={prompt} onChange={setPrompt}/>
        </div>
        <button className="primary" disabled={!!busy || prompt.trim().length < 4} onClick={() => void create()}>{editing ? <Wand2 size={15}/> : <Sparkles size={15}/>} {busy ? "Creando…" : editing ? "Aplicar cambios" : t.button}</button>
      </div>
      <div className="studio-ideas">{(editing ? EDIT_IDEAS[kind] : IDEAS[kind]).map(i => <button key={i} className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
      <p className="tiny muted">{kind === "video"
        ? "Un video de hasta 1 minuto usa 1 mensaje; uno de 2 minutos usa 2 y uno de 3 minutos usa 3. La grabación dura lo mismo que el video, así que quédate en esta pantalla mientras se crea."
        : "Cada canción tarda menos de un minuto."} Lo que creas se guarda en este dispositivo.{kind === "music" && <> Instrumentos grabados del banco FluidR3 GM de Frank Wen (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>).</>}</p>
    </div>
    {busy && <div className={`panel studio-busy${rec ? " recording" : ""}`}>
      <div className="studio-wait"><Mascot kind={kind} size={40} busy/> <span>{busy}</span></div>
      {kind === "video" && <div className="studio-progress" role="progressbar" aria-label="Avance del video" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><div style={{ width: `${pct}%` }}/></div>}
      {board && <ol className="studio-stages">{STAGES.map(([id, label], i) => <li key={id} className={i < stageIdx ? "done" : i === stageIdx ? "now" : ""}>{label}</li>)}</ol>}
      {board?.title && <h3 className="studio-board-title"><Clapperboard size={16}/> {board.title}</h3>}
      {board && board.scenes.length > 0 && !rec && <div className="studio-board">
        {board.scenes.map((s, i) => <div key={i} className={`studio-scene ${s.status}`}>
          <div className={`studio-scene-img${board.vertical ? " vertical" : ""}`}>{s.thumb ? <img src={s.thumb} alt={`Escena ${i + 1}`}/> : <span className="studio-shimmer"/>}<b>{i + 1}</b><em>{fmt(s.d)}</em></div>
          <div className="studio-scene-text"><span className={`studio-tag ${s.status}`}>{STATUS[s.status]}</span><p>{s.desc}</p></div>
        </div>)}
      </div>}
      {board?.preview && !rec && <div className={`studio-live preview${board.vertical ? " vertical" : ""}`}><span className="studio-live-label">Vista previa de lo que ya está listo</span><iframe title="Vista previa del video" sandbox="allow-scripts" srcDoc={board.preview}/></div>}
      {rec && <div className={`studio-live${rec.vertical ? " vertical" : ""}`}><iframe ref={frameRef} title="Grabando video" sandbox="allow-scripts" srcDoc={rec.html}/></div>}
    </div>}
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
    {items.length > 0 && <div className={kind === "video" ? "studio-grid" : "studio-list"}>
      {items.map(x => <article key={x.id} className="studio-item done">
        {kind === "video" ? <div className="studio-video"><video src={urlOf(x)} controls playsInline preload="metadata"/><span className="studio-len">{fmt(lengthOf(x))}</span></div> : <audio src={urlOf(x)} controls preload="metadata"/>}
        <div className="studio-meta"><span>{x.prompt}</span>
          <button className="ghost small" disabled={!!busy} onClick={() => { setEditing(x); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label={`Cambiar ${t.one}`} title={`Cambiar ${t.one}`}><Wand2 size={14}/></button>
          <a className="ghost small" href={urlOf(x)} download={fileName(x)} aria-label="Descargar" title="Descargar"><Download size={14}/></a>
          {kind === "video" && <button className="ghost small" onClick={() => downloadHtml(x)} aria-label="Descargar como página web" title="Descargar como página web animada (sin sonido)"><FileCode2 size={14}/></button>}
          <button className="ghost small" disabled={!!busy || tooBig(x)} onClick={() => setPub(x)} aria-label="Publicar" title={tooBig(x) ? "Este video pesa más de 8 MB y todavía no se puede publicar, pero sí descargar" : "Publicar en Publicaciones"}><Send size={14}/></button>
          <button className="ghost small" onClick={() => del(x)} aria-label="Borrar" title="Borrar"><Trash2 size={14}/></button></div>
      </article>)}
    </div>}
    {pub && <PublishMedia what={kind === "video" ? "video" : "canción"} defaultTitle={pub.prompt} onClose={() => setPub(null)} onLogin={onLogin} onPublish={(title, progress) => publish(pub, title, progress)}/>}
  </section>;
}
