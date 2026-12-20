// Codemon Mirror · Video: editor de línea de tiempo en el navegador. Clips de video, fotos y música, recortes,
// velocidad, filtros, transiciones, textos, subtítulos automáticos, montaje sugerido por la IA y exportación sin límite de duración.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Captions, Copy, Download, Film, Loader2, Music, Pause, Play, Plus, Scissors, SkipBack, Sparkles, Square, Trash2, Type, Upload, Wand2, X } from "lucide-react";
import { call } from "../../lib/api";
import { downloadBlob, sizeLabel } from "../../lib/files";
import { idbAll, idbDel, idbGet, idbPut, storageInfo } from "../../lib/mirrorStore";
import {
  AI_PLAN_GUIDE, ASPECTS, TRANSITIONS, applyAiPlan, audioChunks, cleanText, clipFor, clipLength, describeForAi, fixClip, formatTime, moveClip, newProject, parseAiPlan,
  placeClips, sanitizeProject, splitAt, subtitleLines, totalDuration, uid, type Aspect, type Clip, type MirrorMedia, type MusicTrack, type TextItem, type Transition, type VideoProject
} from "../../lib/mirrorVideo";
import ErrorCard from "../ErrorCard";
import { askMirror, useMirrorModel } from "./mirrorAi";
import { VideoEngine, probeMedia, wavChunk, type DiskWriter, type MediaEntry } from "./videoEngine";

interface StoredMedia { meta: MirrorMedia; blob: Blob }
type Sel = { kind: "clip" | "text" | "music"; id: string } | null;
const LAST_KEY = "mirror-video-last";
const MAX_SUB_CHUNKS = 60;
/** Pedidos listos de un toque: nadie tiene que saber escribir instrucciones para la IA. */
const QUICK = [
  { label: "Tráiler emocionante", text: "Ordénalos como un tráiler emocionante: lo más llamativo primero, cortes rápidos, fundidos entre escenas, un título grande al inicio y una frase final." },
  { label: "Short para redes", text: "Déjalo listo para un Short: escenas cortas de 2 a 4 segundos, lo mejor al principio y un texto que invite a seguir el canal al final." },
  { label: "Resumen tranquilo", text: "Haz un resumen tranquilo en orden, con fundidos suaves, un título al inicio y «Gracias por ver» al final." },
  { label: "Cumpleaños o recuerdo", text: "Arma un video de recuerdos: fotos y videos con fundidos, un título cariñoso al inicio y un mensaje bonito al final." }
];

export default function MirrorVideo({ plan, onPlans }: { plan: string; onPlans: () => void }) {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [project, setProjectState] = useState<VideoProject>(() => newProject());
  const [media, setMedia] = useState<Map<string, MediaEntry>>(new Map());
  const [sel, setSel] = useState<Sel>(null);
  const [t, setT] = useState(0); const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [note, setNote] = useState("");
  const [exp, setExp] = useState<{ k: number; ac: AbortController } | null>(null);
  const [result, setResult] = useState<{ url: string; name: string; size: number } | null>(null);
  const [aiText, setAiText] = useState(""); const [models, model, setModel] = useMirrorModel(plan);
  const [space, setSpace] = useState<{ used: number; quota: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null); const engine = useRef<VideoEngine | null>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const projRef = useRef(project); projRef.current = project;
  const mediaRef = useRef(media); mediaRef.current = media;
  const total = totalDuration(project);
  const placed = useMemo(() => placeClips(project.clips), [project.clips]);

  const setProject = useCallback((fn: (p: VideoProject) => VideoProject) => setProjectState(p => ({ ...fn(p), updatedAt: Date.now() })), []);

  // ── Cargar del navegador ──
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [list, stored] = await Promise.all([idbAll<VideoProject>("videos"), idbAll<StoredMedia>("media")]);
        if (!alive) return;
        const map = new Map<string, MediaEntry>();
        for (const s of stored) if (s?.meta && s.blob) map.set(s.meta.id, { meta: s.meta, url: URL.createObjectURL(s.blob) });
        const metas = [...map.values()].map(m => m.meta);
        const clean = list.map(p => sanitizeProject(p, metas)).sort((a, b) => b.updatedAt - a.updatedAt);
        setMedia(map); setProjects(clean);
        const last = clean.find(p => p.id === localStorage.getItem(LAST_KEY)) ?? clean[0];
        if (last) setProjectState(last);
        const info = await storageInfo(); if (alive) setSpace(info);
      } catch (e) { if (alive) setError(e); }
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => () => { for (const m of mediaRef.current.values()) URL.revokeObjectURL(m.url); }, []);

  // Guardado automático (medio segundo después del último cambio).
  useEffect(() => {
    if (!project.clips.length && !project.texts.length && !projects.some(p => p.id === project.id)) return;
    const id = setTimeout(() => {
      void idbPut("videos", project.id, project).then(() => {
        localStorage.setItem(LAST_KEY, project.id);
        setProjects(list => [project, ...list.filter(p => p.id !== project.id)]);
      }).catch(e => setError(e));
    }, 500);
    return () => clearTimeout(id);
  }, [project]);

  // ── Motor ──
  useEffect(() => {
    if (!canvas.current) return;
    const e = new VideoEngine(canvas.current, () => projRef.current, () => mediaRef.current, setT, setPlaying);
    engine.current = e;
    return () => { e.destroy(); engine.current = null; };
  }, []);
  useEffect(() => { engine.current?.resize(); }, [project.aspect, project.quality]);
  useEffect(() => { if (!engine.current?.playing) engine.current?.requestDraw(); }, [project, media]);

  // Espacio para reproducir/pausar (si no se está escribiendo).
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      if (ev.key !== " " || exp || !el || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.isContentEditable) return;
      if (!el.closest(".mirror-video")) return;
      ev.preventDefault(); togglePlay();
    };
    addEventListener("keydown", onKey); return () => removeEventListener("keydown", onKey);
  });

  const togglePlay = () => { const e = engine.current; if (!e) return; if (e.playing) e.pause(); else e.play(); };
  const seek = (x: number) => engine.current?.seek(x);

  // ── Archivos ──
  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return; setError(null);
    const files = [...list]; let n = 0;
    try {
      for (const f of files) {
        n++; setBusy(`Preparando ${n} de ${files.length}: ${f.name}`);
        const id = uid("f"); const meta = await probeMedia(f, f.name.slice(0, 120), id);
        await idbPut("media", id, { meta, blob: f } satisfies StoredMedia);
        const entry = { meta, url: URL.createObjectURL(f) };
        setMedia(m => new Map(m).set(id, entry));
        setProject(p => meta.kind === "audio"
          ? { ...p, music: [...p.music, { id: uid("a"), media: id, start: 0, offset: 0, volume: 0.6, fade: true, loop: true }] }
          : { ...p, clips: [...p.clips, clipFor(meta, p.clips.length ? "fundido" : "corte")] });
      }
      setSpace(await storageInfo());
    } catch (e) { setError(e); } finally { setBusy(""); if (fileIn.current) fileIn.current.value = ""; }
  };

  // ── Proyectos ──
  const openProject = (id: string) => { engine.current?.pause(); const p = projects.find(x => x.id === id); if (p) { setProjectState(p); setSel(null); seek(0); localStorage.setItem(LAST_KEY, id); } };
  const createNew = () => { engine.current?.pause(); setProjectState(newProject(`Video ${projects.length + 1}`)); setSel(null); setResult(null); };
  const removeProject = async () => {
    if (!confirm(`¿Borrar «${project.name}» y sus archivos que no use otro video? No se puede deshacer.`)) return;
    engine.current?.pause();
    try {
      const others = projects.filter(p => p.id !== project.id);
      const used = new Set(others.flatMap(p => [...p.clips.map(c => c.media), ...p.music.map(m => m.media)]));
      for (const id of new Set([...project.clips.map(c => c.media), ...project.music.map(m => m.media)])) if (!used.has(id)) {
        await idbDel("media", id); const m = media.get(id); if (m) URL.revokeObjectURL(m.url);
        setMedia(mm => { const n = new Map(mm); n.delete(id); return n; });
      }
      await idbDel("videos", project.id);
      setProjects(others); setProjectState(others[0] ?? newProject()); setSel(null); setSpace(await storageInfo());
    } catch (e) { setError(e); }
  };

  // ── Edición ──
  const metaOf = (c: Clip) => media.get(c.media)?.meta;
  const updClip = (id: string, patch: Partial<Clip>) => setProject(p => ({ ...p, clips: p.clips.map(c => c.id === id ? fixClip({ ...c, ...patch }, media.get(c.media)?.meta) : c) }));
  const updText = (id: string, patch: Partial<TextItem>) => setProject(p => ({ ...p, texts: p.texts.map(x => x.id === id ? cleanText({ ...x, ...patch }) ?? x : x) }));
  const updMusic = (id: string, patch: Partial<MusicTrack>) => setProject(p => ({ ...p, music: p.music.map(m => m.id === id ? { ...m, ...patch } : m) }));
  const addText = () => {
    const item = cleanText({ text: "Escribe tu texto", start: t, end: Math.min(t + 3, Math.max(t + 3, total)), pos: "centro", size: 1.3, anim: "subir", box: false })!;
    setProject(p => ({ ...p, texts: [...p.texts, item] })); setSel({ kind: "text", id: item.id });
  };
  const cut = () => setProject(p => ({ ...p, clips: splitAt(p.clips, t) }));
  const duplicate = (id: string) => setProject(p => { const i = p.clips.findIndex(c => c.id === id); if (i < 0) return p; const c = { ...p.clips[i], id: uid("c") }; return { ...p, clips: [...p.clips.slice(0, i + 1), c, ...p.clips.slice(i + 1)] }; });
  const remove = (s: NonNullable<Sel>) => {
    setProject(p => s.kind === "clip" ? { ...p, clips: p.clips.filter(c => c.id !== s.id) } : s.kind === "text" ? { ...p, texts: p.texts.filter(x => x.id !== s.id) } : { ...p, music: p.music.filter(m => m.id !== s.id) });
    setSel(null);
  };
  const setMark = (id: string, which: "in" | "out") => {
    const pl = placed.find(x => x.clip.id === id); if (!pl) return;
    const src = pl.clip.in + Math.max(0, Math.min(pl.end - pl.start, t - pl.start)) * pl.clip.speed;
    updClip(id, which === "in" ? { in: src } : { out: src });
  };

  // ── IA: montaje sugerido ──
  const aiPlan = async () => {
    const req = aiText.trim(); if (!req || !model) return;
    if (!project.clips.length) { setError("Agrega primero tus clips o fotos para que Mon pueda armar el montaje."); return; }
    setBusy("Mon está armando el montaje…"); setError(null); setNote("");
    try {
      const reply = await askMirror({ model, system: AI_PLAN_GUIDE, maxTokens: 1500, messages: [{ role: "user", content: `${describeForAi(project, [...media.values()].map(m => m.meta))}\n\nPedido: ${req}` }] });
      const plan = parseAiPlan(reply, project.clips);
      if (!plan) throw new Error("Mon no devolvió un montaje que se pueda aplicar. Prueba a pedirlo con otras palabras.");
      setProject(p => applyAiPlan(p, plan, [...media.values()].map(m => m.meta)));
      setNote(`Listo: ${plan.order ? "nuevo orden, " : ""}${Object.keys(plan.transitions ?? {}).length} transiciones, ${Object.keys(plan.trims ?? {}).length} recortes y ${plan.texts?.length ?? 0} textos. Puedes deshacerlo editando cada parte.`);
      setAiText("");
    } catch (e) { setError(e); } finally { setBusy(""); }
  };

  // ── Subtítulos automáticos ──
  const autoSubs = async () => {
    const withAudio = placed.filter(x => { const m = metaOf(x.clip); return m?.kind === "video" && !x.clip.muted && m.hasAudio !== false; });
    if (!withAudio.length) { setError("Ningún clip tiene sonido para sacar subtítulos."); return; }
    const plannedChunks = withAudio.reduce((n, x) => n + audioChunks(x.clip.out - x.clip.in).length, 0);
    if (plannedChunks > MAX_SUB_CHUNKS && !confirm(`Este video tiene mucho audio: haré los subtítulos de los primeros ${MAX_SUB_CHUNKS * 20 / 60} minutos (hay un máximo de transcripciones al día). ¿Sigo?`)) return;
    setError(null); setNote(""); let done = 0; const items: TextItem[] = [];
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new AC();
    try {
      const decoded = new Map<string, AudioBuffer>();
      for (const x of withAudio) {
        if (done >= MAX_SUB_CHUNKS) break;
        let buf = decoded.get(x.clip.media);
        if (!buf) {
          const stored = await idbGet<StoredMedia>("media", x.clip.media);
          if (!stored) continue;
          if (stored.blob.size > 400 * 1024 * 1024) throw new Error(`«${stored.meta.name}» pesa más de 400 MB: el navegador no puede leer su audio para los subtítulos. Recórtalo en partes más pequeñas.`);
          setBusy(`Leyendo el audio de «${stored.meta.name}»…`);
          buf = await ac.decodeAudioData(await stored.blob.arrayBuffer()).catch(() => { throw new Error(`No pude leer el sonido de «${stored.meta.name}».`); });
          decoded.set(x.clip.media, buf);
        }
        for (const [a, b] of audioChunks(x.clip.out - x.clip.in)) {
          if (done >= MAX_SUB_CHUNKS) break;
          done++; setBusy(`Escribiendo subtítulos (${done} de ${Math.min(plannedChunks, MAX_SUB_CHUNKS)})…`);
          const from = x.clip.in + a, to = Math.min(buf.duration, x.clip.in + b); if (to - from < 0.3) continue;
          const wav = await wavChunk(buf, from, to); if (!wav) continue;
          const { text } = await call.transcribe(wav, "es");
          if (text.trim()) items.push(...subtitleLines(text, x.start + a / x.clip.speed, x.start + (to - x.clip.in) / x.clip.speed));
        }
      }
      setProject(p => ({ ...p, texts: [...p.texts.filter(x => !x.subtitle), ...items] }));
      setNote(items.length ? `Agregué ${items.length} subtítulos. Toca cualquiera para corregir el texto.` : "No encontré voces claras para subtitular.");
    } catch (e) { setError(e); } finally { setBusy(""); void ac.close().catch(() => undefined); }
  };

  // ── Exportar ──
  const exportVideo = async () => {
    const e = engine.current; if (!e || exp) return;
    setError(null); setResult(null);
    const base = project.name.replace(/[\\/:*?"<>|]+/g, "").trim() || "video";
    let writer: DiskWriter | null = null;
    const picker = (window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<DiskWriter> }> }).showSaveFilePicker;
    // Videos largos en computadora: se graban directo en el disco, sin llenar la memoria.
    if (picker && total > 120 && !/Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try {
        const ext = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/mp4") ? "mp4" : "webm";
        const h = await picker({ suggestedName: `${base}.${ext}`, types: [{ description: "Video", accept: { [`video/${ext}`]: [`.${ext}`] } }] });
        writer = await h.createWritable();
      } catch (err) { if ((err as Error).name === "AbortError") return; writer = null; }
    }
    const ac = new AbortController(); setExp({ k: 0, ac });
    try {
      const r = await e.export({ signal: ac.signal, writable: writer, onProgress: k => setExp(x => x && { ...x, k }) });
      if (ac.signal.aborted) { setNote("Exportación cancelada."); return; }
      if (r.blob) { const url = URL.createObjectURL(r.blob); setResult({ url, name: `${base}.${r.ext}`, size: r.blob.size }); downloadBlob(r.blob, `${base}.${r.ext}`); }
      else setNote("Listo: el video se guardó en el archivo que elegiste.");
    } catch (err) { setError(err); } finally { setExp(null); }
  };
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const selClip = sel?.kind === "clip" ? project.clips.find(c => c.id === sel.id) : undefined;
  const selText = sel?.kind === "text" ? project.texts.find(x => x.id === sel.id) : undefined;
  const selMusic = sel?.kind === "music" ? project.music.find(m => m.id === sel.id) : undefined;
  const ratio = project.aspect.replace(":", " / ");

  return <div className="mirror-video">
    <div className="mirror-bar">
      <select value={project.id} onChange={e => openProject(e.target.value)} aria-label="Elegir video">
        {!projects.some(p => p.id === project.id) && <option value={project.id}>{project.name} (nuevo)</option>}
        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <input className="mirror-name" value={project.name} maxLength={80} onChange={e => setProject(p => ({ ...p, name: e.target.value }))} aria-label="Nombre del video"/>
      <button className="secondary" onClick={createNew}><Plus size={14}/> Nuevo</button>
      <select value={project.aspect} onChange={e => setProject(p => ({ ...p, aspect: e.target.value as Aspect }))} aria-label="Formato">
        {ASPECTS.map(a => <option key={a} value={a}>{a === "16:9" ? "16:9 horizontal" : a === "9:16" ? "9:16 vertical (Shorts)" : a === "1:1" ? "1:1 cuadrado" : "4:5 Instagram"}</option>)}
      </select>
      <select value={project.quality} onChange={e => setProject(p => ({ ...p, quality: Number(e.target.value) as 720 | 1080 }))} aria-label="Calidad">
        <option value={1080}>1080p</option><option value={720}>720p</option>
      </select>
      <select value={project.fps} onChange={e => setProject(p => ({ ...p, fps: Number(e.target.value) as 24 | 30 | 60 }))} aria-label="Cuadros por segundo">
        <option value={24}>24 fps</option><option value={30}>30 fps</option><option value={60}>60 fps</option>
      </select>
      {projects.some(p => p.id === project.id) && <button className="ghost small" onClick={() => void removeProject()}><Trash2 size={13}/> Borrar</button>}
    </div>

    <div className="mirror-video-grid">
      <div className="mirror-stage">
        <div className="mirror-screen" style={{ aspectRatio: ratio }}>
          <canvas ref={canvas} onClick={togglePlay} aria-label="Vista previa del video"/>
          {!project.clips.length && !project.texts.length && <div className="mirror-empty">
            <Film size={34}/><b>Tu video aparecerá aquí</b>
            <ol className="mirror-steps"><li>Agrega videos, fotos y música.</li><li>Toca un clip para recortarlo o cambiarle la transición.</li><li>Pide a Mon el montaje con un toque y exporta.</li></ol>
            <button className="primary" onClick={() => fileIn.current?.click()}><Upload size={15}/> Agregar archivos</button></div>}
        </div>
        <div className="mirror-transport">
          <button className="ghost" onClick={() => seek(0)} aria-label="Ir al inicio"><SkipBack size={17}/></button>
          <button className="primary round" onClick={togglePlay} disabled={!!exp || total <= 0} aria-label={playing ? "Pausar" : "Reproducir"}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>
          <span className="mirror-time">{formatTime(t, true)} / {formatTime(total)}</span>
          <input type="range" min={0} max={Math.max(0.1, total)} step={0.05} value={Math.min(t, total)} onChange={e => seek(Number(e.target.value))} disabled={!!exp} aria-label="Posición"/>
        </div>
        <div className="mirror-tools">
          <button className="secondary" onClick={() => fileIn.current?.click()} disabled={!!busy || !!exp}><Upload size={14}/> Archivos</button>
          <button className="secondary" onClick={cut} disabled={!project.clips.length || !!exp}><Scissors size={14}/> Cortar aquí</button>
          <button className="secondary" onClick={addText} disabled={!!exp}><Type size={14}/> Texto</button>
          <button className="secondary" onClick={() => void autoSubs()} disabled={!project.clips.length || !!busy || !!exp}><Captions size={14}/> Subtítulos automáticos</button>
          <input ref={fileIn} type="file" multiple hidden accept="video/*,image/*,audio/*" onChange={e => void addFiles(e.target.files)}/>
        </div>
        {busy && <p className="tiny muted"><Loader2 size={12} className="spin"/> {busy}</p>}
        {note && <p className="tiny mirror-note">{note} <button className="ghost small" onClick={() => setNote("")} aria-label="Cerrar aviso"><X size={12}/></button></p>}

        <div className="mirror-timeline" role="list" aria-label="Clips del video">
          {placed.map(({ clip, start, end }, i) => { const m = metaOf(clip); const on = sel?.kind === "clip" && sel.id === clip.id;
            return <button key={clip.id} role="listitem" className={`mirror-clip${on ? " on" : ""}${t >= start && t < end ? " now" : ""}`} onClick={() => { setSel({ kind: "clip", id: clip.id }); seek(start + 0.01); }}>
              {m?.thumb ? <img src={m.thumb} alt=""/> : <span className="mirror-clip-ph"><Film size={16}/></span>}
              <span className="mirror-clip-info"><b>{i + 1}. {m?.name ?? "Archivo que falta"}</b><small>{formatTime(clipLength(clip), true)}{clip.speed !== 1 ? ` · ${clip.speed}×` : ""}{i > 0 && clip.transition !== "corte" ? ` · ${TRANSITIONS.find(x => x.id === clip.transition)?.label}` : ""}</small></span>
            </button>; })}
          <button className="mirror-clip add" onClick={() => fileIn.current?.click()} disabled={!!busy || !!exp}><Plus size={18}/><span>Agregar</span></button>
        </div>
        {(project.texts.length > 0 || project.music.length > 0) && <div className="mirror-tracks">
          {project.music.map(m => <button key={m.id} className={`chip${sel?.kind === "music" && sel.id === m.id ? " on" : ""}`} onClick={() => setSel({ kind: "music", id: m.id })}><Music size={12}/> {media.get(m.media)?.meta.name ?? "Música"}</button>)}
          {project.texts.filter(x => !x.subtitle).map(x => <button key={x.id} className={`chip${sel?.kind === "text" && sel.id === x.id ? " on" : ""}`} onClick={() => { setSel({ kind: "text", id: x.id }); seek(x.start + 0.01); }}><Type size={12}/> {x.text.slice(0, 26)}</button>)}
          {project.texts.some(x => x.subtitle) && <span className="tiny muted">{project.texts.filter(x => x.subtitle).length} subtítulos · <button className="link" onClick={() => setProject(p => ({ ...p, texts: p.texts.filter(x => !x.subtitle) }))}>quitarlos</button></span>}
        </div>}
      </div>

      <aside className="mirror-side">
        {selClip && <ClipPanel clip={selClip} meta={metaOf(selClip)} index={project.clips.findIndex(c => c.id === selClip.id)} count={project.clips.length}
          onChange={patch => updClip(selClip.id, patch)} onMove={dir => setProject(p => ({ ...p, clips: moveClip(p.clips, selClip.id, dir) }))}
          onMark={w => setMark(selClip.id, w)} onDuplicate={() => duplicate(selClip.id)} onRemove={() => remove(sel!)} onClose={() => setSel(null)}/>}
        {selText && <TextPanel item={selText} now={t} onChange={patch => updText(selText.id, patch)} onRemove={() => remove(sel!)} onClose={() => setSel(null)}/>}
        {selMusic && <MusicPanel track={selMusic} name={media.get(selMusic.media)?.meta.name ?? "Música"} onChange={patch => updMusic(selMusic.id, patch)} onRemove={() => remove(sel!)} onClose={() => setSel(null)}/>}
        {project.texts.some(x => x.subtitle) && !sel && <SubtitleList texts={project.texts.filter(x => x.subtitle)} onPick={x => { setSel({ kind: "text", id: x.id }); seek(x.start + 0.01); }}/>}

        <div className="panel mirror-card">
          <h3><Wand2 size={15}/> Mon te ayuda a editar</h3>
          <div className="mirror-quick">{QUICK.map(q => <button key={q.label} className="chip" onClick={() => setAiText(q.text)}>{q.label}</button>)}</div>
          <textarea rows={3} maxLength={600} value={aiText} onChange={e => setAiText(e.target.value)} placeholder="Ej.: ordénalos para un tráiler, pon un título al inicio, fundidos entre escenas y un «Suscríbete» al final"/>
          <div className="row between wrap">
            {models.length > 1 && <select value={model} onChange={e => setModel(e.target.value)} aria-label="Modelo">{models.map(m => <option key={m}>{m}</option>)}</select>}
            <button className="primary" disabled={!aiText.trim() || !!busy || !model || !!exp} onClick={() => void aiPlan()}><Sparkles size={14}/> Armar montaje</button>
          </div>
          <p className="tiny muted">Gasta 1 mensaje. Mon cambia el orden, los recortes, las transiciones y los textos; tus videos no salen de tu dispositivo.</p>
        </div>

        <div className="panel mirror-card">
          <h3><Download size={15}/> Exportar</h3>
          {exp ? <>
            <div className="mirror-progress"><i style={{ width: `${Math.round(exp.k * 100)}%` }}/></div>
            <p className="tiny muted">Grabando {Math.round(exp.k * 100)} % · faltan {formatTime(Math.max(0, total * (1 - exp.k)))}. Deja esta página abierta y a la vista hasta que termine.</p>
            <button className="secondary" onClick={() => exp.ac.abort()}><Square size={13}/> Cancelar</button>
          </> : <>
            <p className="tiny muted">Se graba en tiempo real ({formatTime(total)}), a {project.quality}p y {project.fps} fps, con el audio mezclado. En computadora con Chrome o Edge los videos de más de 2 minutos se guardan directo en el disco, sin límite de duración.</p>
            <button className="primary" disabled={total <= 0 || !!busy} onClick={() => void exportVideo()}><Download size={14}/> Exportar video</button>
          </>}
          {result && <p className="tiny">Listo: <a href={result.url} download={result.name}>{result.name}</a> ({sizeLabel(result.size)})</p>}
        </div>
        {space && space.quota > 0 && <p className="tiny muted">Espacio usado en este navegador: {sizeLabel(space.used)} de {sizeLabel(space.quota)}. Tus archivos se quedan en este dispositivo.</p>}
      </aside>
    </div>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
  </div>;
}

function Num({ label, value, onChange, step = 0.1, min, max, suffix }: { label: string; value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  return <label className="mirror-field"><span>{label}</span><span className="row"><input type="number" inputMode="decimal" step={step} min={min} max={max} value={Number(value.toFixed(2))} onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(n); }}/>{suffix && <small className="muted">{suffix}</small>}</span></label>;
}
function Slider({ label, value, onChange, min, max, step = 0.05, show }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number; show?: string }) {
  return <label className="mirror-field"><span>{label} <small className="muted">{show ?? value.toFixed(2)}</small></span><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}/></label>;
}

function ClipPanel({ clip, meta, index, count, onChange, onMove, onMark, onDuplicate, onRemove, onClose }: {
  clip: Clip; meta?: MirrorMedia; index: number; count: number; onChange: (p: Partial<Clip>) => void; onMove: (d: -1 | 1) => void; onMark: (w: "in" | "out") => void; onDuplicate: () => void; onRemove: () => void; onClose: () => void;
}) {
  const image = meta?.kind === "image";
  return <div className="panel mirror-card">
    <div className="row between"><h3>Clip {index + 1}</h3><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={14}/></button></div>
    <p className="tiny muted mirror-ellipsis">{meta?.name ?? "Archivo que falta"}{meta && !image ? ` · ${formatTime(meta.duration, true)}` : ""}</p>
    <div className="mirror-fields">
      {image ? <Num label="Duración" value={clip.out - clip.in} min={0.2} step={0.5} suffix="s" onChange={n => onChange({ in: 0, out: n })}/> : <>
        <Num label="Empieza en" value={clip.in} min={0} suffix="s" onChange={n => onChange({ in: n })}/>
        <Num label="Termina en" value={clip.out} min={0} suffix="s" onChange={n => onChange({ out: n })}/>
      </>}
    </div>
    {!image && <div className="row wrap"><button className="ghost small" onClick={() => onMark("in")}>Inicio aquí</button><button className="ghost small" onClick={() => onMark("out")}>Final aquí</button></div>}
    <label className="mirror-field"><span>Entrada</span><select value={clip.transition} onChange={e => onChange({ transition: e.target.value as Transition })} disabled={index === 0 && clip.transition !== "negro"}>
      {TRANSITIONS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    {!image && <Slider label="Velocidad" value={clip.speed} min={0.25} max={4} step={0.25} show={`${clip.speed}×`} onChange={n => onChange({ speed: n })}/>}
    {!image && <><Slider label="Volumen" value={clip.volume} min={0} max={2} show={`${Math.round(clip.volume * 100)} %`} onChange={n => onChange({ volume: n })}/>
      <label className="mirror-check"><input type="checkbox" checked={clip.muted} onChange={e => onChange({ muted: e.target.checked })}/> Sin sonido</label></>}
    <label className="mirror-field"><span>Encuadre</span><select value={clip.fit} onChange={e => onChange({ fit: e.target.value as Clip["fit"] })}><option value="cover">Llenar la pantalla</option><option value="contain">Mostrar completo</option></select></label>
    {image && <label className="mirror-check"><input type="checkbox" checked={clip.kenBurns} onChange={e => onChange({ kenBurns: e.target.checked })}/> Acercamiento lento</label>}
    <details><summary className="tiny">Color</summary>
      <Slider label="Brillo" value={clip.filter.brillo} min={0.2} max={2} onChange={n => onChange({ filter: { ...clip.filter, brillo: n } })}/>
      <Slider label="Contraste" value={clip.filter.contraste} min={0.2} max={2} onChange={n => onChange({ filter: { ...clip.filter, contraste: n } })}/>
      <Slider label="Saturación" value={clip.filter.saturacion} min={0} max={3} onChange={n => onChange({ filter: { ...clip.filter, saturacion: n } })}/>
      <label className="mirror-check"><input type="checkbox" checked={clip.filter.bn} onChange={e => onChange({ filter: { ...clip.filter, bn: e.target.checked } })}/> Blanco y negro</label>
    </details>
    <div className="row wrap mirror-actions">
      <button className="ghost small" onClick={() => onMove(-1)} disabled={index <= 0} aria-label="Mover antes"><ArrowLeft size={13}/> Antes</button>
      <button className="ghost small" onClick={() => onMove(1)} disabled={index >= count - 1} aria-label="Mover después">Después <ArrowRight size={13}/></button>
      <button className="ghost small" onClick={onDuplicate}><Copy size={13}/> Duplicar</button>
      <button className="ghost small danger" onClick={onRemove}><Trash2 size={13}/> Quitar</button>
    </div>
  </div>;
}

function TextPanel({ item, now, onChange, onRemove, onClose }: { item: TextItem; now: number; onChange: (p: Partial<TextItem>) => void; onRemove: () => void; onClose: () => void }) {
  return <div className="panel mirror-card">
    <div className="row between"><h3>{item.subtitle ? "Subtítulo" : "Texto"}</h3><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={14}/></button></div>
    <textarea rows={2} maxLength={200} value={item.text} onChange={e => onChange({ text: e.target.value })} aria-label="Texto"/>
    <div className="mirror-fields">
      <Num label="Aparece" value={item.start} min={0} suffix="s" onChange={n => onChange({ start: n })}/>
      <Num label="Se va" value={item.end} min={0} suffix="s" onChange={n => onChange({ end: n })}/>
    </div>
    <div className="row wrap"><button className="ghost small" onClick={() => onChange({ start: now, end: Math.max(now + 0.5, item.end) })}>Aparece aquí</button><button className="ghost small" onClick={() => onChange({ end: Math.max(item.start + 0.3, now) })}>Se va aquí</button></div>
    <div className="mirror-fields">
      <label className="mirror-field"><span>Lugar</span><select value={item.pos} onChange={e => onChange({ pos: e.target.value as TextItem["pos"] })}><option value="arriba">Arriba</option><option value="centro">Centro</option><option value="abajo">Abajo</option></select></label>
      <label className="mirror-field"><span>Animación</span><select value={item.anim} onChange={e => onChange({ anim: e.target.value as TextItem["anim"] })}><option value="aparecer">Aparecer</option><option value="subir">Subir</option><option value="maquina">Máquina de escribir</option></select></label>
    </div>
    <Slider label="Tamaño" value={item.size} min={0.5} max={3} onChange={n => onChange({ size: n })}/>
    <div className="row wrap"><label className="mirror-check"><input type="color" value={item.color} onChange={e => onChange({ color: e.target.value })} aria-label="Color del texto"/> Color</label>
      <label className="mirror-check"><input type="checkbox" checked={item.box} onChange={e => onChange({ box: e.target.checked })}/> Fondo oscuro</label></div>
    <div className="row mirror-actions"><button className="ghost small danger" onClick={onRemove}><Trash2 size={13}/> Quitar</button></div>
  </div>;
}

function MusicPanel({ track, name, onChange, onRemove, onClose }: { track: MusicTrack; name: string; onChange: (p: Partial<MusicTrack>) => void; onRemove: () => void; onClose: () => void }) {
  return <div className="panel mirror-card">
    <div className="row between"><h3><Music size={15}/> Música</h3><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={14}/></button></div>
    <p className="tiny muted mirror-ellipsis">{name}</p>
    <div className="mirror-fields">
      <Num label="Empieza en el video" value={track.start} min={0} suffix="s" onChange={n => onChange({ start: Math.max(0, n) })}/>
      <Num label="Desde el segundo" value={track.offset} min={0} suffix="s" onChange={n => onChange({ offset: Math.max(0, n) })}/>
    </div>
    <Slider label="Volumen" value={track.volume} min={0} max={2} show={`${Math.round(track.volume * 100)} %`} onChange={n => onChange({ volume: n })}/>
    <label className="mirror-check"><input type="checkbox" checked={track.fade} onChange={e => onChange({ fade: e.target.checked })}/> Entrada y salida suaves</label>
    <label className="mirror-check"><input type="checkbox" checked={track.loop} onChange={e => onChange({ loop: e.target.checked })}/> Repetir hasta el final</label>
    <div className="row mirror-actions"><button className="ghost small danger" onClick={onRemove}><Trash2 size={13}/> Quitar</button></div>
  </div>;
}

function SubtitleList({ texts, onPick }: { texts: TextItem[]; onPick: (t: TextItem) => void }) {
  return <div className="panel mirror-card">
    <h3><Captions size={15}/> Subtítulos</h3>
    <div className="mirror-sublist">{texts.slice(0, 300).map(x => <button key={x.id} className="mirror-sub" onClick={() => onPick(x)}><small>{formatTime(x.start)}</small> {x.text}</button>)}</div>
  </div>;
}

