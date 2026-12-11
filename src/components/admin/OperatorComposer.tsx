import { useRef, useState, type ReactNode } from "react";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { BarChart3, Code2, Eye, EyeOff, FileUp, Image as ImageIcon, ImagePlus, LayoutTemplate, Link2, Plus, Send, Trash2, WandSparkles, X } from "lucide-react";
import { auth, storage } from "../../lib/firebase";
import { call, explainError } from "../../lib/api";
import { compressImage } from "../../lib/image";
import { storeImageFile } from "../../lib/libraryImage";
import { sizeLabel } from "../../lib/files";
import { usePublicConfig } from "../../lib/publicConfig";
import { useSupportPresets } from "../../lib/supportPresets";
import type { Attachment } from "../../lib/types";
import Markdown from "../Markdown";
import Attachments from "../Attachments";
import { FileCards } from "../FileCards";
import VoiceButton from "../VoiceButton";

type Tool = "poll" | "card" | "image" | "pics" | "code" | null;
/** Igual que el servidor (server/operator.ts). */
const MAX_ATTACHMENTS = 10;
const MAX_INLINE_CHARS = 780_000;
const MAX_STORAGE_BYTES = 50 * 1024 * 1024;
const TEXT_EXT = /\.(html?|css|m?js|jsx|tsx?|json|md|txt|csv|svg|xml|py|java|c|cpp|h|cs|go|rs|rb|php|sh|ya?ml|ino|sql)$/i;
const UNSAFE_INLINE = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|application\/javascript|text\/javascript)$/i;

const kindOf = (type: string): Attachment["kind"] => (/^image\//.test(type) ? "image" : /^audio\//.test(type) ? "audio" : /^video\//.test(type) ? "video" : "file");
const fence = (info: string, body: string) => `\`\`\`${info}\n${body}\n\`\`\``;
const readDataUrl = (f: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error("No se pudo leer el archivo.")); r.readAsDataURL(f); });
const readText = (f: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(new Error("No se pudo leer el archivo.")); r.readAsText(f); });

/** Si Firebase Storage falla una vez (p. ej. no está activado en el proyecto), no se vuelve a intentar en esta sesión. */
let storageBroken = false;
const storageUsable = () => !!storage && !storageBroken;
/** Sube a Firebase Storage (si está activado). Devuelve la URL https. Si no responde en 30 s, falla en vez de colgarse. */
async function uploadToStorage(uid: string, chatId: string, file: File): Promise<string> {
  if (!storage || !auth?.currentUser) throw new Error("Firebase Storage no está configurado.");
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "archivo";
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Firebase Storage no responde (¿está activado en Firebase Console → Storage?).")), 30_000));
  try {
    const snap = await Promise.race([uploadBytes(ref(storage, `chat-attachments/${uid}/${chatId}/${Date.now()}-${safe}`), file, { contentType: file.type || "application/octet-stream" }), timeout]);
    return await getDownloadURL(snap.ref);
  } catch (e) { storageBroken = true; throw e; }
}

/**
 * Caja de respuesta del modo operador: todo lo que puede mostrar Mon IA (Markdown, imágenes, encuestas, tarjetas con
 * audio/video y botones, solicitudes de Mon Pics, archivos de código y artefactos en vivo) más adjuntos reales
 * (fotos, audio, video y cualquier archivo). Lo que envías le aparece a la persona como «Equipo Mon».
 */
export default function OperatorComposer({ uid, chatId, busy, setBusy, onError, onSent }: {
  uid: string; chatId: string; busy: boolean; setBusy: (b: boolean) => void; onError: (m: string) => void; onSent?: () => void;
}) {
  const cfg = usePublicConfig();
  const { presets: allPresets, layout } = useSupportPresets();
  const presets = allPresets.filter(p => !p.hidden);
  /** Respuesta rápida: si la caja está vacía la llena; si no, la agrega al final. */
  const applyPreset = (t: string) => { setText(old => (old.trim() ? `${old.replace(/\s+$/, "")}\n\n${t}` : t)); setTimeout(() => inputRef.current?.focus(), 0); };
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState("");
  const [tool, setTool] = useState<Tool>(null);
  const [preview, setPreview] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null); const photoRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const insert = (block: string) => {
    setText(t => (t.trim() ? `${t.replace(/\s+$/, "")}\n\n${block}\n` : `${block}\n`));
    setTool(null); setTimeout(() => inputRef.current?.focus(), 0);
  };
  const inlineChars = files.reduce((n, a) => n + (a.url.startsWith("data:") ? a.url.length : 0), 0);

  async function addFiles(list: FileList | null, photosOnly = false) {
    const picked = [...(list ?? [])]; if (!picked.length) return;
    onError("");
    let room = MAX_ATTACHMENTS - files.length;
    let inline = inlineChars;
    for (const f of picked) {
      if (room <= 0) { onError(`Máximo ${MAX_ATTACHMENTS} adjuntos por mensaje.`); break; }
      setUploading(f.name);
      try {
        const type = f.type || "application/octet-stream";
        if (photosOnly && !type.startsWith("image/")) throw new Error(`«${f.name}» no es una imagen.`);
        let url = "";
        const isPhoto = type.startsWith("image/") && !UNSAFE_INLINE.test(type);
        if (isPhoto) {
          // Las fotos se guardan en Mon IA (no necesitan Storage); si eso falla, van comprimidas dentro del mensaje.
          try { url = await storeImageFile(f); } catch { url = ""; }
        } else if (storageUsable()) {
          if (f.size > MAX_STORAGE_BYTES) throw new Error(`«${f.name}» pesa más de 50 MB.`);
          try { url = await uploadToStorage(uid, chatId, f); } catch { url = ""; }
        }
        if (url) { /* ya subido */ }
        else if (isPhoto) {
          url = await compressImage(f, Math.min(650_000, MAX_INLINE_CHARS - inline));
        } else if (TEXT_EXT.test(f.name) && f.size <= 100_000) {
          // Sin Storage, los archivos de texto/código van dentro del mensaje como archivo descargable (con vista previa).
          const body = await readText(f);
          if (body.includes("```")) throw new Error(`«${f.name}» contiene \`\`\`; configura Firebase Storage para enviarlo.`);
          insert(fence(`${(f.name.split(".").pop() ?? "txt").toLowerCase()}:${f.name.replace(/[^\w.\-/]/g, "_")}`, body));
          continue;
        } else if (!UNSAFE_INLINE.test(type) && f.size <= (MAX_INLINE_CHARS - inline) * 0.74) {
          url = await readDataUrl(f);
        } else {
          throw new Error(`«${f.name}» es demasiado grande para enviarlo sin Firebase Storage (actívalo en Firebase Console → Storage) o comparte un enlace https.`);
        }
        if (url.startsWith("data:")) inline += url.length;
        const kind = url.startsWith("data:image/jpeg") ? "image" : kindOf(type);
        setFiles(old => [...old, { name: f.name.slice(0, 120), url, type: url.startsWith("data:image/jpeg") ? "image/jpeg" : type, size: f.size, kind }]);
        room--;
      } catch (e) { onError(explainError(e)); }
      finally { setUploading(""); }
    }
  }

  async function send() {
    const t = text.trim(); const atts = files;
    if ((!t && !atts.length) || busy || uploading) return;
    setBusy(true); onError("");
    try {
      await call.adminReply({ uid, chatId, text: t, ...(atts.length ? { attachments: atts } : {}) });
      setText(""); setFiles([]); setPreview(false); onSent?.();
    } catch (e) { onError(explainError(e)); }
    finally { setBusy(false); }
  }

  const toolBtn = (id: Exclude<Tool, null>, icon: ReactNode, label: string) =>
    <button type="button" className={`ghost small${tool === id ? " on" : ""}`} onClick={() => setTool(x => (x === id ? null : id))} title={label} aria-pressed={tool === id}>{icon}<span className="hide-sm"> {label}</span></button>;

  return <div className="op-composer">
    <div className="op-tools" role="toolbar" aria-label="Contenido para enviar">
      <button type="button" className="ghost small" disabled={!!uploading} onClick={() => photoRef.current?.click()} title="Foto"><ImagePlus size={14}/><span className="hide-sm"> Foto</span></button>
      <button type="button" className="ghost small" disabled={!!uploading} onClick={() => fileRef.current?.click()} title="Archivo, audio o video"><FileUp size={14}/><span className="hide-sm"> Archivo</span></button>
      {toolBtn("poll", <BarChart3 size={14}/>, "Encuesta")}
      {toolBtn("card", <LayoutTemplate size={14}/>, "Tarjeta")}
      {toolBtn("image", <ImageIcon size={14}/>, "Imagen web")}
      {toolBtn("pics", <WandSparkles size={14}/>, "Mon Pics")}
      {toolBtn("code", <Code2 size={14}/>, "Código / app")}
      <span className="spacer"/>
      <button type="button" className={`ghost small${preview ? " on" : ""}`} onClick={() => setPreview(p => !p)} title="Ver como lo verá la persona">{preview ? <EyeOff size={14}/> : <Eye size={14}/>}<span className="hide-sm"> Vista previa</span></button>
      <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={e => { void addFiles(e.target.files, true); e.target.value = ""; }}/>
      <input ref={fileRef} type="file" multiple hidden onChange={e => { void addFiles(e.target.files); e.target.value = ""; }}/>
    </div>

    {tool === "poll" && <PollBuilder onInsert={insert}/>}
    {tool === "card" && <CardBuilder onInsert={insert} uid={uid} chatId={chatId} library={cfg.imageLibrary} onError={onError}/>}
    {tool === "image" && <ImageBuilder onInsert={insert} library={cfg.imageLibrary}/>}
    {tool === "pics" && <PicsBuilder onInsert={insert}/>}
    {tool === "code" && <CodeBuilder onInsert={insert}/>}

    {(files.length > 0 || uploading) && <div className="op-pending">
      {files.map((a, i) => <span key={`${a.url.slice(0, 60)}-${i}`} className="badge op-chip" title={a.name}>
        {a.kind === "image" ? "🖼" : a.kind === "audio" ? "🎵" : a.kind === "video" ? "🎬" : "📎"} {a.name.length > 28 ? `${a.name.slice(0, 25)}…` : a.name}{a.size ? ` · ${sizeLabel(a.size)}` : ""}
        <button type="button" className="ghost small" onClick={() => setFiles(old => old.filter((_, j) => j !== i))} aria-label={`Quitar ${a.name}`}><X size={11}/></button></span>)}
      {uploading && <span className="tiny muted">Subiendo «{uploading}»…</span>}
      {!storageUsable() && <small className="tiny muted">Sin Firebase Storage: las fotos se guardan en Mon IA y los archivos pequeños (≤ ~550 KB en total) van dentro del mensaje.</small>}
    </div>}

    {preview && <div className="op-preview">
      <small className="muted tiny">Así lo verá la persona (👤 Equipo Mon):</small>
      <div className="bubble">{!text.trim() && !files.length ? <span className="muted tiny">Nada que mostrar todavía.</span> : <>
        <Attachments items={files}/><Markdown text={text} onAction={() => undefined} onGenerateImage={async () => false}/><FileCards content={text}/></>}</div>
    </div>}

    <div className={presets.length && layout.position === "right" ? "op-wrap right" : "op-wrap"}>
    {presets.length > 0 && <div className={`op-presets ${layout.position} show-${layout.show}`} role="group" aria-label="Respuestas rápidas">
      <small className="muted tiny">Respuestas rápidas</small>
      {presets.map(p => <button key={p.id} type="button" className="chip" title={p.text} onClick={() => applyPreset(p.text)}>
        {layout.show === "text" ? <><b>{p.label}</b><span>{p.text}</span></> : p.label}</button>)}
    </div>}

    <div className="composer" style={{ marginTop: 8 }}>
      <div className="voice-field"><textarea ref={inputRef} value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="Escribe tu respuesta (Markdown: **negrita**, listas, tablas, ![imagen](https://…))… Aparecerá como «Equipo Mon»." autoFocus
        onPaste={e => { const imgs = [...e.clipboardData.files].filter(f => f.type.startsWith("image/")); if (imgs.length) { e.preventDefault(); const dt = new DataTransfer(); imgs.forEach(f => dt.items.add(f)); void addFiles(dt.files, true); } }}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}/><VoiceButton value={text} onChange={setText}/></div>
      <button className="send" disabled={busy || !!uploading || (!text.trim() && !files.length)} onClick={() => void send()} aria-label="Enviar"><Send size={16}/></button>
    </div>
    </div>
    <small className="tiny muted">Enter envía · Shift+Enter nueva línea · puedes pegar fotos</small>
  </div>;
}

// ───────────── constructores de contenido ─────────────

function PollBuilder({ onInsert }: { onInsert: (b: string) => void }) {
  const [question, setQuestion] = useState(""); const [options, setOptions] = useState(["", ""]); const [multiple, setMultiple] = useState(false);
  const clean = options.map(o => o.trim()).filter(Boolean);
  const ok = question.trim() && clean.length >= 2;
  return <div className="op-builder">
    <b className="tiny">Encuesta</b>
    <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Pregunta" maxLength={240}/>
    {options.map((o, i) => <div className="row" key={i} style={{ marginTop: 4 }}>
      <input value={o} onChange={e => setOptions(x => x.map((v, j) => (j === i ? e.target.value : v)))} placeholder={`Opción ${String.fromCharCode(65 + i)}`} maxLength={120}/>
      {options.length > 2 && <button type="button" className="ghost small" onClick={() => setOptions(x => x.filter((_, j) => j !== i))} aria-label="Quitar opción"><Trash2 size={13}/></button>}
    </div>)}
    <div className="row">
      {options.length < 8 && <button type="button" className="ghost small" onClick={() => setOptions(x => [...x, ""])}><Plus size={13}/> Opción</button>}
      <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={multiple} onChange={e => setMultiple(e.target.checked)}/> Varias respuestas</label>
      <span className="spacer"/>
      <button type="button" className="primary small" disabled={!ok} onClick={() => onInsert(fence("mon-poll", JSON.stringify({ question: question.trim(), options: clean, ...(multiple ? { multiple: true } : {}) })))}>Insertar encuesta</button>
    </div>
  </div>;
}

function CardBuilder({ onInsert, uid, chatId, library, onError }: { onInsert: (b: string) => void; uid: string; chatId: string; library: { id: string; name: string; url: string }[]; onError: (m: string) => void }) {
  const [c, setC] = useState({ title: "", note: "", appearance: "card", imagePosition: "top", imageUrl: "", audioUrl: "", videoUrl: "" });
  const [buttons, setButtons] = useState<{ label: string; prompt: string }[]>([]);
  const [up, setUp] = useState("");
  const set = (k: keyof typeof c, v: string) => setC(x => ({ ...x, [k]: v }));
  const https = (v: string) => { try { return new URL(v).protocol === "https:"; } catch { return false; } };
  const bad = (["imageUrl", "audioUrl", "videoUrl"] as const).some(k => c[k].trim() && !https(c[k].trim()));
  const ok = (c.title.trim() || c.note.trim() || c.imageUrl.trim()) && !bad;
  async function upload(k: "imageUrl" | "audioUrl" | "videoUrl", f?: File) {
    if (!f) return; setUp(k); onError("");
    try { set(k, k === "imageUrl" ? await storeImageFile(f) : await uploadToStorage(uid, chatId, f)); } catch (e) { onError(explainError(e)); } finally { setUp(""); }
  }
  function build() {
    const card: Record<string, unknown> = { title: c.title.trim(), note: c.note.trim(), appearance: c.appearance, imagePosition: c.imagePosition };
    (["imageUrl", "audioUrl", "videoUrl"] as const).forEach(k => { if (c[k].trim()) card[k] = c[k].trim(); });
    const b = buttons.filter(x => x.label.trim() && x.prompt.trim()).slice(0, 4);
    if (b.length) card.buttons = b;
    onInsert(fence("mon-card", JSON.stringify(card)));
  }
  return <div className="op-builder">
    <b className="tiny">Tarjeta (nota, imagen, audio, video y botones)</b>
    <input value={c.title} onChange={e => set("title", e.target.value)} placeholder="Título" maxLength={100}/>
    <textarea value={c.note} onChange={e => set("note", e.target.value)} placeholder="Texto de la tarjeta" rows={2} maxLength={1000}/>
    <div className="row">
      <select value={c.appearance} onChange={e => set("appearance", e.target.value)} aria-label="Estilo"><option value="card">Moderna</option><option value="sticky">Post-it</option><option value="paper">Hoja</option></select>
      <select value={c.imagePosition} onChange={e => set("imagePosition", e.target.value)} aria-label="Posición de la imagen"><option value="top">Imagen arriba</option><option value="side">Imagen al lado</option></select>
    </div>
    {([["imageUrl", "Imagen", "image/*"], ["audioUrl", "Audio", "audio/*"], ["videoUrl", "Video", "video/*"]] as const).map(([k, label, accept]) => <div className="row" key={k} style={{ marginTop: 4 }}>
      <input value={c[k]} onChange={e => set(k, e.target.value)} placeholder={`${label}: URL https (opcional)`}/>
      {(k === "imageUrl" || storageUsable()) && <label className="secondary small file-upload">{up === k ? "Subiendo…" : "Subir"}<input type="file" accept={accept} hidden disabled={!!up} onChange={e => { void upload(k, e.target.files?.[0]); e.target.value = ""; }}/></label>}
      {k === "imageUrl" && library.length > 0 && <select value="" onChange={e => e.target.value && set("imageUrl", e.target.value)} aria-label="Biblioteca"><option value="">Biblioteca…</option>{library.map(l => <option key={l.id} value={l.url}>{l.name}</option>)}</select>}
    </div>)}
    {bad && <small className="warn">Las direcciones deben empezar con https://</small>}
    {buttons.map((b, i) => <div className="row" key={i} style={{ marginTop: 4 }}>
      <input value={b.label} onChange={e => setButtons(x => x.map((v, j) => (j === i ? { ...v, label: e.target.value } : v)))} placeholder="Texto del botón" maxLength={40}/>
      <input value={b.prompt} onChange={e => setButtons(x => x.map((v, j) => (j === i ? { ...v, prompt: e.target.value } : v)))} placeholder="Mensaje que envía la persona al pulsarlo" maxLength={500}/>
      <button type="button" className="ghost small" onClick={() => setButtons(x => x.filter((_, j) => j !== i))} aria-label="Quitar botón"><Trash2 size={13}/></button>
    </div>)}
    <div className="row">
      {buttons.length < 4 && <button type="button" className="ghost small" onClick={() => setButtons(x => [...x, { label: "", prompt: "" }])}><Plus size={13}/> Botón</button>}
      <span className="spacer"/>
      <button type="button" className="primary small" disabled={!ok || !!up} onClick={build}>Insertar tarjeta</button>
    </div>
  </div>;
}

function ImageBuilder({ onInsert, library }: { onInsert: (b: string) => void; library: { id: string; name: string; url: string }[] }) {
  const [url, setUrl] = useState(""); const [alt, setAlt] = useState("");
  const ok = (() => { try { return new URL(url.trim()).protocol === "https:"; } catch { return false; } })();
  const md = (u: string, a: string) => `![${a.replace(/[[\]]/g, "") || "Imagen"}](${u.replace(/[()\s<>]/g, ch => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)})`;
  return <div className="op-builder">
    <b className="tiny">Imagen desde una dirección web o la biblioteca</b>
    <div className="row" style={{ marginTop: 4 }}><Link2 size={14}/><input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…/imagen.png"/></div>
    <input value={alt} onChange={e => setAlt(e.target.value)} placeholder="Descripción (opcional)" maxLength={120}/>
    {library.length > 0 && <div className="op-library">{library.map(l => <button type="button" key={l.id} className="op-lib-item" onClick={() => onInsert(md(l.url, l.name))} title={l.name}><img src={l.url} alt={l.name} loading="lazy"/><small>{l.name}</small></button>)}</div>}
    <div className="row"><span className="spacer"/><button type="button" className="primary small" disabled={!ok} onClick={() => onInsert(md(url.trim(), alt))}>Insertar imagen</button></div>
  </div>;
}

function PicsBuilder({ onInsert }: { onInsert: (b: string) => void }) {
  const [prompt, setPrompt] = useState("");
  return <div className="op-builder">
    <b className="tiny">Propuesta de Mon Pics</b>
    <small className="muted tiny">La persona verá un botón para crear la imagen (usa su propio cupo de Mon Pics).</small>
    <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Describe la imagen" rows={2} maxLength={1000}/>
    <div className="row"><span className="spacer"/><button type="button" className="primary small" disabled={prompt.trim().length < 3} onClick={() => onInsert(fence("mon-image", JSON.stringify({ prompt: prompt.trim() })))}>Insertar</button></div>
  </div>;
}

function CodeBuilder({ onInsert }: { onInsert: (b: string) => void }) {
  const [path, setPath] = useState("index.html"); const [code, setCode] = useState("");
  const safe = path.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  const validPath = /^[\w.\-/]+\.[a-z0-9]{1,8}$/i.test(safe) && !safe.split("/").includes("..");
  const hasFence = code.includes("```");
  const ext = (safe.split(".").pop() ?? "txt").toLowerCase();
  return <div className="op-builder">
    <b className="tiny">Archivo de código o app (index.html se puede ver en vivo como artefacto)</b>
    <input value={path} onChange={e => setPath(e.target.value)} placeholder="ruta/archivo.ext" maxLength={120}/>
    <textarea className="mono" value={code} onChange={e => setCode(e.target.value)} placeholder="Contenido del archivo" rows={6}/>
    {!validPath && <small className="warn">Escribe un nombre de archivo con extensión, sin «..» (por ejemplo juego/index.html).</small>}
    {hasFence && <small className="warn">El contenido no puede incluir ``` (rompería el bloque). Envíalo como adjunto.</small>}
    <div className="row"><span className="spacer"/><button type="button" className="primary small" disabled={!validPath || !code.trim() || hasFence} onClick={() => onInsert(fence(`${ext}:${safe}`, code.replace(/\n+$/, "")))}>Insertar archivo</button></div>
  </div>;
}
