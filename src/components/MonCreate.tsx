import { usePrefill } from "../lib/usePrefill";
import { useEffect, useRef, useState } from "react";
import { Download, FileText, LogIn, Mic, Paperclip, Send, Sparkles, Trash2, Wand2, X } from "lucide-react";
import PublishMedia from "./PublishMedia";
import { publishVideo } from "../lib/pubs";
import Mascot from "./Mascot";
import ErrorCard from "./ErrorCard";
import VoiceButton from "./VoiceButton";
import { call, type MediaKind, type Score } from "../lib/api";
import { mixWithVoices, placeVoices, renderScore, renderSoundtrack, videoMimeWithAudio, videoRecorderHtml, type Caption, type Soundtrack } from "../lib/studioEngine";
import { voiceIntent } from "../lib/voiceIntent";
import { MAX_PHOTOS, joinTexts, readAttachment, type Attachment } from "../lib/studioFiles";

const BASE_SECONDS = 8;
const IDEAS: Record<MediaKind, string[]> = {
  video: ["Un conejito blanco de peluche saltando en un parque al atardecer", "Un volcán de Guatemala con nubes que pasan y un cielo estrellado", "Una nave espacial redonda volando entre planetas, estilo 3D", "Un zorrito corriendo por un bosque de otoño hasta encontrar un tesoro", "Un pingüino que aprende a volar sobre el mar al amanecer", "Una ciudad de noche que se enciende luz por luz"],
  music: ["Marimba alegre con ritmo de cumbia para la municipalidad", "Lo-fi tranquilo para estudiar", "Música épica para la presentación de un proyecto"]
};
const EDIT_IDEAS: Record<MediaKind, string[]> = {
  video: ["Hazlo de noche con estrellas", "Que llueva suavemente", "Más colores y más movimiento", "Que la cámara se acerque poco a poco", "Un final más impactante", "Tomas más variadas"],
  music: ["Más rápida y con batería fuerte", "Con marimba", "Más tranquila", "Agrega una melodía más alegre"]
};
const TEXT: Record<MediaKind, { title: string; desc: string; placeholder: string; button: string; noun: string; one: string }> = {
  video: { title: "Mon Videos", desc: "Describe una escena y los modelos Mon la convierten en un video animado que puedes descargar.", placeholder: "Describe la escena: qué pasa, dónde, los colores y cómo se mueve la cámara…", button: "Crear video", noun: "video", one: "este video" },
  music: { title: "Mon Música", desc: "Describe el género, el ánimo y los instrumentos, y los modelos Mon componen tu canción para descargarla.", placeholder: "Describe la música: género, ánimo, instrumentos, ritmo…", button: "Crear canción", noun: "canción", one: "esta canción" }
};

/** images: fotos adjuntas que salen en el video (se guardan con él para poder cambiarlo después). */
/** job/remote: videos reales guardados de versiones anteriores (ya no se crean nuevos). */
/** seconds: para cuántos segundos se escribió la escena (8 o 15; los videos de antes son de 8). */
type Item = { id: string; kind: MediaKind; prompt: string; blob: Blob; mime: string; source: string; createdAt: number; vertical?: boolean; images?: string[]; job?: string; remote?: string; seconds?: number };
const ATTACH_HINT: Record<MediaKind, string> = {
  video: "Adjunta hasta 4 fotos (salen en el video) o un guion en texto o Word.",
  music: "Adjunta una foto para inspirar la canción, o la letra en texto o Word."
};
const DEFAULT_ASK: Record<MediaKind, string> = { video: "Un video bonito con mis fotos", music: "Una canción con lo que adjunté" };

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

export default function MonCreate({ kind, uid, onLogin, onPlans }: { kind: MediaKind; uid: string | null; onLogin: () => void; onPlans: () => void }) {
  const t = TEXT[kind];
  if (!uid) return <section className="content-view feature-locked"><div className="studio-hero-mascot"><Mascot kind={kind} size={110} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><h1>{t.title}</h1>
    <p>{t.desc} Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio kind={kind} onPlans={onPlans} onLogin={onLogin}/>;
}

function Studio({ kind, onPlans, onLogin }: { kind: MediaKind; onPlans: () => void; onLogin: () => void }) {
  const t = TEXT[kind];
  const [prompt, setPrompt] = useState(""); const [vertical, setVertical] = useState(false);
  // Duración: 8 s (rápido) o 15 s (más tomas). Se graba en tiempo real, así que tarda lo mismo que dura.
  const [length, setLength] = useState<8 | 15>(8);
  const [busy, setBusy] = useState<string | null>(null); const [error, setError] = useState<unknown>(null);
  usePrefill(kind === "video" ? "videos" : "music", p => setPrompt(p.text));
  const [items, setItems] = useState<Item[]>([]); const [editing, setEditing] = useState<Item | null>(null);
  const [rec, setRec] = useState<{ html: string; vertical: boolean } | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [atts, setAtts] = useState<Attachment[]>([]); const [drag, setDrag] = useState(false);
  const attsNow = useRef(atts); attsNow.current = atts;
  const fileInput = useRef<HTMLInputElement>(null);
  const photosOf = (list: Attachment[]) => list.flatMap(a => (a.type === "photo" ? [a.data] : []));
  /** Agrega los archivos elegidos (o soltados). Lo que no se puede usar se explica sin perder lo demás. */
  const addFiles = async (files: FileList | File[] | null | undefined) => {
    const list = [...(files ?? [])]; if (!list.length) return;
    setError(null); const problems: string[] = []; const added: Attachment[] = [];
    for (const f of list) {
      try { added.push(await readAttachment(f, kind)); } catch (e) { problems.push(`${f.name}: ${(e as Error).message}`); }
    }
    const next = [...attsNow.current];
    for (const a of added) {
      if (a.type === "photo" && photosOf(next).length >= (kind === "video" ? MAX_PHOTOS : 2)) { problems.push(`${a.name}: ya adjuntaste el máximo de fotos (${kind === "video" ? MAX_PHOTOS : 2}).`); continue; }
      next.push(a);
    }
    attsNow.current = next; setAtts(next);
    if (problems.length) setError(problems.join("\n"));
    if (fileInput.current) fileInput.current.value = "";
  };
  const audioRef = useRef<AudioContext | null>(null);
  const urls = useRef(new Map<string, string>());
  const urlOf = (x: Item) => { if (x.remote && !x.blob.size) return x.remote; let u = urls.current.get(x.id); if (!u) { u = URL.createObjectURL(x.blob); urls.current.set(x.id, u); } return u; };
  const [note, setNote] = useState<string | null>(null);
  // «Con voz»: se enciende solo si la descripción pide que alguien hable; la persona puede cambiarlo a mano.
  const [voice, setVoice] = useState(false); const voiceTouched = useRef(false);
  useEffect(() => { if (kind === "video" && !voiceTouched.current) setVoice(voiceIntent(prompt) ?? false); }, [prompt, kind]);
  useEffect(() => { void loadItems(kind).then(setItems); const map = urls.current; return () => { map.forEach(u => URL.revokeObjectURL(u)); map.clear(); }; }, [kind]);

  /** Graba la escena en el iframe aislado y devuelve el video. Con sonido, la app recibe cada cuadro y lo graba junto con el audio. */
  const record = (code: string, vert: boolean, snd: { ac: AudioContext; buf: AudioBuffer } | null, imgs: string[] = [], SECONDS = BASE_SECONDS, caps: Caption[] = [], base = BASE_SECONDS) => new Promise<{ blob: Blob; mime: string }>((resolve, reject) => {
    const W = vert ? 720 : 1280; const H = vert ? 1280 : 720;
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
        const opts: MediaRecorderOptions = { videoBitsPerSecond: 6000000, audioBitsPerSecond: 160000 }; if (mime) opts.mimeType = mime;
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
      const d = e.data as { type: string; t?: number; blob?: Blob; mime?: string; message?: string; bmp?: ImageBitmap; bad?: boolean };
      if (d.type === "frame") {
        if (d.bmp) { try { c2?.drawImage(d.bmp, 0, 0, W, H); } catch { /* cuadro perdido */ } d.bmp.close(); }
        if (recorder && recorder.state === "inactive" && !started) { started = true; try { recorder.start(500); src?.start(); } catch { fail("No se pudo crear el video. Inténtalo de nuevo."); } }
      }
      else if (d.type === "ready") {
        if (relay && startRelay()) frameRef.current?.contentWindow?.postMessage({ monStudio: 1, type: "go" }, "*");
        else { relay = false; teardownRelay(); setRec({ html: videoRecorderHtml(code, W, H, SECONDS, false, imgs, caps, base), vertical: vert }); }
      }
      else if (d.type === "progress") setBusy(`Creando tu video… ${Math.min(99, Math.round((Number(d.t) + 1) / SECONDS * 100))}%`);
      else if (d.type === "end") { if (d.bad) fail("No se pudo crear el video. Prueba con otra descripción."); else if (relay && (!recorder || recorder.state === "inactive")) fail("No se pudo crear el video. Inténtalo de nuevo."); else setTimeout(() => { try { recorder?.stop(); } catch { fail("No se pudo crear el video. Inténtalo de nuevo."); } }, 150); }
      else if (d.type === "done") finish(() => resolve({ blob: d.blob as Blob, mime: String(d.mime) }));
      else if (d.type === "check") finish(() => reject(Object.assign(new Error("La escena tiene un error."), { repair: String(d.message ?? "") })));
      else if (d.type === "error") fail(d.message === "recorder" ? "Este navegador no puede crear videos. Prueba con Chrome, Edge o Safari actualizado." : "No se pudo crear el video. Prueba con otra descripción.");
    };
    const timer = setTimeout(() => fail("El video tardó demasiado. Inténtalo de nuevo."), (SECONDS + 30) * 1000);
    const cleanup = () => { clearTimeout(timer); window.removeEventListener("message", onMsg); teardownRelay(); setRec(null); };
    window.addEventListener("message", onMsg);
    setRec({ html: videoRecorderHtml(code, W, H, SECONDS, relay, imgs, caps, base), vertical: vert });
  });

  // Video real (modelo de video del panel, de pago): solo si el administrador lo encendió.
  const [realOk, setRealOk] = useState(false); const [real, setReal] = useState(false);
  useEffect(() => { if (kind === "video") call.mediaOptions().then(r => setRealOk(r.realVideo)).catch(() => setRealOk(false)); }, [kind]);
  const createReal = async (p: string) => {
    setError(null); setNote(null); setBusy("Enviando tu video al modelo de video…");
    try {
      const r = await call.mediaStart("video", p, vertical);
      const started = Date.now();
      for (;;) {
        await new Promise(res => setTimeout(res, 7000));
        const j = await call.mediaStatus(r.id);
        if (j.status === "failed") throw new Error(j.error ?? "No se pudo crear el video.");
        if (j.status === "done" && j.url) {
          setBusy("Descargando tu video…");
          const f = await fetch(j.url).catch(() => null);
          const blob = f?.ok ? await f.blob() : new Blob();
          const item: Item = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind, prompt: p, createdAt: Date.now(), blob, mime: blob.type || "video/mp4", source: "", vertical, job: r.id, remote: j.url };
          setItems(xs => [item, ...xs]); void saveItem(item); setPrompt(""); setAtts([]);
          return;
        }
        const secs = Math.round((Date.now() - started) / 1000);
        setBusy(`El modelo de video está creando tu video… ${secs} s (suele tardar de 1 a 3 minutos)`);
        if (secs > 600) throw new Error("El video está tardando demasiado. Revisa más tarde en esta pantalla.");
      }
    } catch (e) { setError(e instanceof Error && !(e as { code?: string }).code ? e.message : e); }
    finally { setBusy(null); }
  };
  const create = async () => {
    const p = prompt.trim() || (atts.length && !editing ? DEFAULT_ASK[kind] : ""); if (p.length < 4 || busy) return;
    if (kind === "video" && real && realOk && !editing) return createReal(p);
    setError(null); setNote(null); setBusy(kind === "video" ? "Preparando la escena…" : "Componiendo tu canción…");
    // El sonido del video se prepara aquí, dentro del toque, para que el teléfono lo permita.
    let ac: AudioContext | null = null;
    if (kind === "video") {
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) { ac = audioRef.current ?? new AC(); audioRef.current = ac; void ac.resume().catch(() => undefined); }
      } catch { ac = null; }
    }
    try {
      const vert = editing ? editing.vertical === true : vertical;
      const scene = editing ? `${editing.prompt}. Cambio: ${p}` : p;
      // Fotos nuevas: la IA las mira. Al cambiar un video sin fotos nuevas, se reusan las que ya tenía.
      const fresh = photosOf(atts); const imgs = fresh.length ? fresh : editing?.images ?? [];
      const base = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind, prompt: editing ? `${editing.prompt} · ${p}` : p, createdAt: Date.now() };
      // Videos reales guardados de antes no tienen escena que cambiar: se pide crear uno nuevo.
      if (kind === "video" && editing?.job && !editing.source) throw new Error("Este video no se puede cambiar. Crea uno nuevo describiendo cómo lo quieres.");
      const sceneSecs: 8 | 15 = kind === "video" ? (editing ? (editing.seconds === 15 ? 15 : 8) : length) : 8;
      const res = await call.studioCompose(kind, p, { previous: editing?.source, vertical: vert, scene, ...(fresh.length ? { images: fresh } : imgs.length ? { imageCount: imgs.length } : {}), ...joinTexts(atts), ...(kind === "video" && voice ? { voice: true } : {}), ...(kind === "video" ? { seconds: sceneSecs } : {}) });
      let item: Item;
      if (kind === "video") {
        if (!res.code) throw new Error("No se pudo crear el video. Prueba con otra descripción.");
        let snd: { ac: AudioContext; buf: AudioBuffer } | null = null;
        let secs: number = sceneSecs; let caps: Caption[] = [];
        if (res.voiceError) setNote(res.voiceError);
        if ((res.sound || res.voice?.length) && ac) {
          setBusy(res.voice?.length ? "Grabando las voces y mezclando el sonido…" : "Preparando el sonido…");
          try {
            if (ac.state !== "running") await ac.resume();
            // Voces: se decodifican, se ordenan sin encimarse y el video dura lo que necesiten (máx. 15 s).
            const voices: { start: number; buf: AudioBuffer; rate?: number; text: string }[] = [];
            if (res.voice?.length) {
              const dec = await Promise.all(res.voice.map(async v => {
                try { const bin = Uint8Array.from(atob(v.audio), ch => ch.charCodeAt(0)); return { v, buf: await ac.decodeAudioData(bin.buffer) }; } catch { return null; }
              }));
              const ok = dec.filter((x): x is NonNullable<typeof x> => !!x);
              const rate = (who: string) => (who === "niño" || who === "niña" ? 1.1 : 1);
              const placed = placeVoices(ok.map(x => ({ t: x.v.t, dur: x.buf.duration / rate(x.v.voice) })), sceneSecs, sceneSecs >= 15 ? 20 : 15);
              secs = placed.seconds;
              ok.forEach((x, i) => voices.push({ start: placed.starts[i], buf: x.buf, rate: rate(x.v.voice), text: x.v.text }));
              caps = voices.map(v => ({ t: v.start, d: v.buf.duration / (v.rate ?? 1), text: v.text }));
              if (!ok.length) setNote("No se pudo reproducir la voz en este navegador; el video salió sin voz.");
            }
            const bed = res.sound ? await renderSoundtrack(res.sound as Soundtrack, secs) : null;
            const buf = voices.length ? await mixWithVoices(bed, voices, secs) : bed;
            if (buf && ac.state === "running") snd = { ac, buf };
          } catch { snd = null; }
        }
        setBusy("Creando tu video… 0%");
        let code = res.code; let v: { blob: Blob; mime: string };
        try { v = await record(code, vert, snd, imgs, secs, caps, sceneSecs); }
        catch (e) {
          // La prueba previa encontró un error o la pantalla vacía: la IA la corrige una vez (sin gastar mensaje).
          const why = (e as { repair?: string }).repair; if (!why) throw e;
          setBusy("La prueba encontró un problema en la escena. Corrigiéndolo…");
          const fix = await call.studioCompose(kind, p, { previous: code, vertical: vert, scene, repairError: why, seconds: sceneSecs, ...(imgs.length ? { imageCount: imgs.length } : {}) });
          if (!fix.code) throw new Error("No se pudo crear el video. Prueba con otra descripción.");
          code = fix.code; setBusy("Creando tu video… 0%");
          try { v = await record(code, vert, snd, imgs, secs, caps, sceneSecs); }
          catch (e2) { if ((e2 as { repair?: string }).repair) throw new Error("No se pudo crear el video. Prueba con otra descripción."); throw e2; }
        }
        item = { ...base, blob: v.blob, mime: v.mime, source: code, vertical: vert, seconds: sceneSecs, ...(imgs.length ? { images: imgs } : {}) };
      } else {
        if (!res.score) throw new Error("No se pudo crear la canción. Prueba con otra descripción.");
        setBusy("Tocando tu canción con los instrumentos…");
        const a = await renderScore(res.score as Score);
        item = { ...base, blob: a.blob, mime: "audio/wav", source: JSON.stringify(res.score) };
      }
      setItems(xs => [item, ...xs]); void saveItem(item); setPrompt(""); setEditing(null); setAtts([]);
    } catch (e) { setError(e instanceof Error && !(e as { code?: string }).code ? e.message : e); }
    finally { setBusy(null); }
  };

  const [pub, setPub] = useState<Item | null>(null);
  const publish = async (x: Item, title: string, progress: (p: number) => void) => {
    if (x.kind === "video") {
      let blob = x.blob;
      if (!blob.size && x.remote) { const r = await fetch(x.remote).catch(() => null); if (!r?.ok) throw new Error("No se pudo leer este video para publicarlo. Descárgalo y vuelve a subirlo."); blob = await r.blob(); }
      return publishVideo(blob, blob.type || x.mime, title, !!x.vertical, progress);
    }
    return call.publishMedia({ kind: "music", title, score: JSON.parse(x.source) as Score });
  };
  const fileName = (x: Item) => {
    const slug = x.prompt.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "mon";
    return `${slug}.${x.kind === "video" ? (x.mime.includes("mp4") ? "mp4" : "webm") : "wav"}`;
  };
  const del = (x: Item) => { setItems(xs => xs.filter(y => y.id !== x.id)); void removeItem(x.id); if (editing?.id === x.id) setEditing(null); };

  return <section className="content-view studio">
    <header className="studio-head"><div className="studio-hero-mascot"><Mascot kind={kind} size={64} busy={!!busy} title={kind === "video" ? "Conejito productor de Mon Videos" : "Conejito músico de Mon Música"}/></div><div><h1>{t.title}</h1><p className="muted">{t.desc}</p></div></header>
    <div className={`panel studio-form${drag ? " dragging" : ""}`} onDragOver={e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); void addFiles(e.dataTransfer.files); }}>
      {editing && <div className="studio-ref"><span className="studio-ref-chip"><Wand2 size={14}/><span>Cambiando: {editing.prompt.slice(0, 60)}</span>
        <button className="ghost small" onClick={() => setEditing(null)} aria-label="Dejar de editar"><X size={14}/></button></span></div>}
      {atts.length > 0 && <div className="studio-atts">{atts.map(a => <span key={a.id} className="studio-ref-chip">
        {a.type === "photo" ? <img src={a.data} alt=""/> : <FileText size={14}/>}<span title={a.name}>{a.name}</span>
        <button className="ghost small" onClick={() => setAtts(xs => xs.filter(x => x.id !== a.id))} aria-label={`Quitar ${a.name}`}><X size={14}/></button></span>)}</div>}
      {editing?.images?.length && !photosOf(atts).length ? <p className="tiny muted">Se usan las mismas {editing.images.length === 1 ? "foto" : `${editing.images.length} fotos`} de este video. Adjunta otras para cambiarlas.</p> : null}
      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} onPaste={e => { const fs = [...e.clipboardData.files]; if (fs.length) { e.preventDefault(); void addFiles(fs); } }}
        placeholder={editing ? `¿Qué quieres cambiar de ${t.one}?` : atts.length ? `Opcional: cómo quieres ${kind === "video" ? "el video" : "la canción"} (estilo, ánimo, ritmo…)` : t.placeholder} rows={3} maxLength={900}
        onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void create(); }}/>
      <div className="row between">
        <div className="row">
          {kind === "video" && !editing && realOk && <label className="studio-toggle" title="Animación: gratis, la hace Mon IA con dibujos, música y voz. Video real: lo crea el modelo de video (como una filmación)."><select value={real ? "real" : "anim"} onChange={e => setReal(e.target.value === "real")} aria-label="Tipo de video"><option value="anim">Animación</option><option value="real">Video real</option></select></label>}
          {kind === "video" && !editing && <label className="studio-toggle"><input type="checkbox" checked={vertical} onChange={e => setVertical(e.target.checked)}/> Vertical (para TikTok o Reels)</label>}
          {kind === "video" && !editing && <label className="studio-toggle" title="15 segundos: más tomas y más historia. Se graba en tiempo real, así que tarda un poco más."><select value={length} onChange={e => setLength(e.target.value === "15" ? 15 : 8)} aria-label="Duración del video"><option value="8">8 segundos</option><option value="15">15 segundos</option></select></label>}
          {kind === "video" && <label className="studio-toggle" title="La voz se agrega solo si la enciendes (o si tu descripción pide que alguien hable). Puedes escribir las palabras exactas entre comillas."><input type="checkbox" checked={voice} onChange={e => { voiceTouched.current = true; setVoice(e.target.checked); }}/> <Mic size={13}/> Con voz</label>}
          <VoiceButton value={prompt} onChange={setPrompt}/>
          <button className="ghost small" disabled={!!busy} onClick={() => fileInput.current?.click()} title={ATTACH_HINT[kind]} aria-label="Adjuntar fotos o archivos"><Paperclip size={15}/> Adjuntar</button>
          <input ref={fileInput} type="file" multiple hidden accept="image/*,.txt,.md,.csv,.tsv,.json,.srt,.vtt,.lrc,.docx,.html,.htm,.rtf,text/*" onChange={e => void addFiles(e.target.files)}/>
        </div>
        <button className="primary" disabled={!!busy || (prompt.trim().length < 4 && !(atts.length && !editing))} onClick={() => void create()}>{editing ? <Wand2 size={15}/> : <Sparkles size={15}/>} {busy ? "Creando…" : editing ? "Aplicar cambios" : t.button}</button>
      </div>
      <div className="studio-ideas">{(editing ? EDIT_IDEAS[kind] : IDEAS[kind]).map(i => <button key={i} className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>
      <p className="tiny muted">{ATTACH_HINT[kind]} También puedes arrastrarlas aquí o pegarlas.</p>
      <p className="tiny muted">{kind === "video" ? `Cada video dura ${length} segundos (un poco más si tiene voz), con varias tomas distintas, y tarda alrededor de un minuto. Quédate en esta pantalla mientras se crea.` : "Cada canción tarda menos de un minuto."} Lo que creas se guarda en este dispositivo.{kind === "music" && <> Instrumentos grabados del banco FluidR3 GM de Frank Wen (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>).</>}</p>
    </div>
    {busy && <div className={`panel studio-busy${rec ? " recording" : ""}`}>
      <div className="studio-wait"><Mascot kind={kind} size={40} busy/> {busy}</div>
      {rec && <div className={`studio-live${rec.vertical ? " vertical" : ""}`}><iframe ref={frameRef} title="Creando video" sandbox="allow-scripts" srcDoc={rec.html}/></div>}
    </div>}
    {note && <p className="panel tiny muted studio-note">{note}</p>}
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
    {items.length > 0 && <div className={kind === "video" ? "studio-grid" : "studio-list"}>
      {items.map(x => <article key={x.id} className="studio-item done">
        {kind === "video" ? <video src={urlOf(x)} controls playsInline preload="metadata"/> : <audio src={urlOf(x)} controls preload="metadata"/>}
        <div className="studio-meta"><span>{x.prompt}</span>
          <button className="ghost small" disabled={!!busy} onClick={() => { setEditing(x); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label={`Cambiar ${t.one}`} title={`Cambiar ${t.one}`}><Wand2 size={14}/></button>
          <a className="ghost small" href={urlOf(x)} download={fileName(x)} aria-label="Descargar" title="Descargar"><Download size={14}/></a>
          <button className="ghost small" disabled={!!busy} onClick={() => setPub(x)} aria-label="Publicar" title="Publicar en Publicaciones"><Send size={14}/></button>
          <button className="ghost small" onClick={() => del(x)} aria-label="Borrar" title="Borrar"><Trash2 size={14}/></button></div>
      </article>)}
    </div>}
    {pub && <PublishMedia what={kind === "video" ? "video" : "canción"} defaultTitle={pub.prompt} onClose={() => setPub(null)} onLogin={onLogin} onPublish={(title, progress) => publish(pub, title, progress)}/>}
  </section>;
}
