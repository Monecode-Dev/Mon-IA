// Codemon Mirror · Video: línea de tiempo de un editor de video que corre entero en el navegador.
// Lógica pura (sin DOM): duraciones, qué se ve en cada instante, transiciones, textos, recortes y el plan de la IA.
// El dibujo y la exportación están en components/mirror/MirrorVideo.tsx.

export type MirrorMediaKind = "video" | "image" | "audio";
export interface MirrorMedia { id: string; name: string; kind: MirrorMediaKind; duration: number; width: number; height: number; size: number; /** Miniatura pequeña (JPEG en data URL). */ thumb?: string; hasAudio?: boolean }
export type Transition = "corte" | "fundido" | "negro" | "deslizar" | "zoom";
export interface ClipFilter { brillo: number; contraste: number; saturacion: number; bn: boolean }
export interface Clip {
  id: string; media: string;
  /** Recorte en segundos del archivo original (para fotos: 0 y la duración que se muestra). */
  in: number; out: number;
  speed: number; volume: number; muted: boolean;
  /** Cómo entra este clip (respecto al anterior). */
  transition: Transition;
  fit: "cover" | "contain";
  filter: ClipFilter;
  /** Fotos: acercamiento lento (efecto documental). */
  kenBurns: boolean;
}
export type TextPos = "arriba" | "centro" | "abajo";
export type TextAnim = "aparecer" | "subir" | "maquina";
export interface TextItem { id: string; text: string; start: number; end: number; pos: TextPos; size: number; color: string; box: boolean; anim: TextAnim; subtitle?: boolean }
export interface MusicTrack { id: string; media: string; start: number; offset: number; volume: number; fade: boolean; loop: boolean }
export type Aspect = "16:9" | "9:16" | "1:1" | "4:5";
export interface VideoProject {
  id: string; name: string; aspect: Aspect; quality: 720 | 1080; fps: 24 | 30 | 60;
  clips: Clip[]; texts: TextItem[]; music: MusicTrack[]; bg: string; updatedAt: number;
}

export const ASPECTS: Aspect[] = ["16:9", "9:16", "1:1", "4:5"];
export const TRANSITIONS: { id: Transition; label: string }[] = [
  { id: "corte", label: "Corte" }, { id: "fundido", label: "Fundido" }, { id: "negro", label: "Pasar por negro" },
  { id: "deslizar", label: "Deslizar" }, { id: "zoom", label: "Acercar" }
];
export const TRANSITION_SEC = 0.6;
export const IMAGE_SEC = 4;
export const MIN_CLIP = 0.2;
export const MAX_TEXT = 200;
export const DEFAULT_FILTER: ClipFilter = { brillo: 1, contraste: 1, saturacion: 1, bn: false };

export const uid = (p = "m") => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function newProject(name = "Mi video"): VideoProject {
  return { id: uid("v"), name, aspect: "16:9", quality: 1080, fps: 30, clips: [], texts: [], music: [], bg: "#000000", updatedAt: Date.now() };
}

/** Tamaño del lienzo (siempre par, como piden los codificadores). */
export function canvasSize(aspect: Aspect, quality: 720 | 1080): { w: number; h: number } {
  const [a, b] = aspect.split(":").map(Number);
  const short = quality;
  const even = (n: number) => Math.round(n / 2) * 2;
  return a >= b ? { w: even(short * a / b), h: short } : { w: short, h: even(short * b / a) };
}

/** Segundos que dura el clip en el video final. */
export const clipLength = (c: Pick<Clip, "in" | "out" | "speed">) => Math.max(MIN_CLIP, (c.out - c.in) / (c.speed || 1));

/** Lo que se superpone un clip con el anterior (fundido, deslizar o acercar). «Pasar por negro» y «corte» no se superponen. */
function overlapOf(prev: Clip | undefined, c: Clip): number {
  if (!prev || (c.transition !== "fundido" && c.transition !== "deslizar" && c.transition !== "zoom")) return 0;
  return Math.min(TRANSITION_SEC, clipLength(prev) / 2, clipLength(c) / 2);
}

export interface Placed { clip: Clip; index: number; start: number; end: number; overlap: number }
/** Dónde empieza y termina cada clip en el video final. */
export function placeClips(clips: Clip[]): Placed[] {
  const out: Placed[] = []; let t = 0;
  clips.forEach((clip, index) => {
    const overlap = overlapOf(clips[index - 1], clip);
    const start = Math.max(0, t - overlap); const end = start + clipLength(clip);
    out.push({ clip, index, start, end, overlap }); t = end;
  });
  return out;
}

export function totalDuration(p: Pick<VideoProject, "clips" | "texts">): number {
  const placed = placeClips(p.clips);
  const clipsEnd = placed.length ? placed[placed.length - 1].end : 0;
  const textEnd = p.texts.reduce((m, x) => Math.max(m, x.end), 0);
  return Math.max(clipsEnd, textEnd);
}

export interface Layer { clip: Clip; index: number; /** Segundo del archivo original que toca mostrar. */ source: number; alpha: number; /** Desplazamiento horizontal (fracción del ancho). */ dx: number; scale: number; /** 0→1 dentro del clip. */ progress: number }
export interface Frame { layers: Layer[]; black: number }

/** Qué clips se ven en el instante t (como mucho dos durante una transición) y cuánto negro encima. */
export function frameAt(clips: Clip[], t: number): Frame {
  const placed = placeClips(clips); const layers: Layer[] = []; let black = 0;
  for (const p of placed) {
    if (t < p.start || t >= p.end) continue;
    const local = t - p.start; const len = p.end - p.start;
    let alpha = 1, dx = 0, scale = 1;
    const next = placed[p.index + 1];
    // Entrada
    if (p.overlap > 0 && local < p.overlap) {
      const k = local / p.overlap;
      if (p.clip.transition === "fundido") alpha = k;
      else if (p.clip.transition === "deslizar") dx = 1 - easeOut(k);
      else if (p.clip.transition === "zoom") { alpha = k; scale = 1.25 - .25 * easeOut(k); }
    }
    // Pasar por negro: oscurece al final del anterior y aclara al inicio de este.
    const half = Math.min(TRANSITION_SEC / 2, len / 3);
    if (p.clip.transition === "negro" && p.index > 0 && local < half) black = Math.max(black, 1 - local / half);
    if (next && next.clip.transition === "negro" && len - local < half) black = Math.max(black, 1 - (len - local) / half);
    if (p.index === 0 && p.clip.transition === "negro" && local < half) black = Math.max(black, 1 - local / half);
    const source = p.clip.in + local * (p.clip.speed || 1);
    layers.push({ clip: p.clip, index: p.index, source: Math.min(source, p.clip.out - 0.001), alpha: clamp(alpha, 0, 1), dx, scale, progress: len ? local / len : 0 });
  }
  return { layers, black: clamp(black, 0, 1) };
}
const easeOut = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

/** Textos visibles en t con su avance de animación (0→1 en el primer medio segundo) y su salida. */
export function textsAt(texts: TextItem[], t: number): { item: TextItem; enter: number; exit: number; chars: number }[] {
  return texts.filter(x => t >= x.start && t < x.end).map(item => {
    const enter = clamp((t - item.start) / 0.45, 0, 1); const exit = clamp((item.end - t) / 0.35, 0, 1);
    const chars = item.anim === "maquina" ? Math.min(item.text.length, Math.floor((t - item.start) * 28)) : item.text.length;
    return { item, enter, exit, chars };
  });
}

/** Volumen de una pista de música en t (con entrada y salida suaves si fade). */
export function musicGain(m: MusicTrack, t: number, total: number, mediaDuration: number): number {
  if (t < m.start) return 0;
  const local = t - m.start + m.offset;
  if (!m.loop && local > mediaDuration) return 0;
  let g = m.volume;
  if (m.fade) { g *= clamp((t - m.start) / 1.5, 0, 1); g *= clamp((total - t) / 2, 0, 1); }
  return clamp(g, 0, 2);
}
/** Segundo del archivo de música que toca en t. */
export function musicSource(m: MusicTrack, t: number, mediaDuration: number): number {
  const local = Math.max(0, t - m.start + m.offset);
  return m.loop && mediaDuration > 0 ? local % mediaDuration : local;
}

/** Clip nuevo a partir de un archivo. */
export function clipFor(media: MirrorMedia, transition: Transition = "corte"): Clip {
  const out = media.kind === "image" ? IMAGE_SEC : Math.max(MIN_CLIP, media.duration || IMAGE_SEC);
  return { id: uid("c"), media: media.id, in: 0, out, speed: 1, volume: 1, muted: false, transition, fit: media.kind === "image" ? "contain" : "cover", filter: { ...DEFAULT_FILTER }, kenBurns: media.kind === "image" };
}

/** Corta el clip que suena en t en dos partes. Devuelve los clips nuevos o los mismos si no se puede. */
export function splitAt(clips: Clip[], t: number): Clip[] {
  const p = placeClips(clips).find(x => t > x.start + MIN_CLIP && t < x.end - MIN_CLIP);
  if (!p) return clips;
  const cut = p.clip.in + (t - p.start) * (p.clip.speed || 1);
  const a: Clip = { ...p.clip, out: cut }; const b: Clip = { ...p.clip, id: uid("c"), in: cut, transition: "corte" };
  return [...clips.slice(0, p.index), a, b, ...clips.slice(p.index + 1)];
}

export function moveClip(clips: Clip[], id: string, dir: -1 | 1): Clip[] {
  const i = clips.findIndex(c => c.id === id); const j = i + dir;
  if (i < 0 || j < 0 || j >= clips.length) return clips;
  const next = clips.slice(); [next[i], next[j]] = [next[j], next[i]]; return next;
}

/** Corrige un clip editado a mano: recorte dentro del archivo, velocidad y volumen en rango. */
export function fixClip(c: Clip, media?: MirrorMedia): Clip {
  const max = media && media.kind !== "image" && media.duration > 0 ? media.duration : 3600;
  const inn = clamp(num(c.in, 0), 0, Math.max(0, max - MIN_CLIP));
  const out = clamp(num(c.out, inn + IMAGE_SEC), inn + MIN_CLIP, media?.kind === "image" ? 3600 : max);
  return { ...c, in: inn, out, speed: clamp(num(c.speed, 1), 0.25, 4), volume: clamp(num(c.volume, 1), 0, 2),
    filter: { brillo: clamp(num(c.filter?.brillo, 1), 0.2, 2), contraste: clamp(num(c.filter?.contraste, 1), 0.2, 2), saturacion: clamp(num(c.filter?.saturacion, 1), 0, 3), bn: !!c.filter?.bn } };
}

/** Filtro de canvas para el clip. */
export const filterCss = (f: ClipFilter) =>
  `brightness(${f.brillo}) contrast(${f.contraste}) saturate(${f.saturacion})${f.bn ? " grayscale(1)" : ""}`;

/** 75.4 → «1:15.4»; 3725 → «1:02:05». */
export function formatTime(sec: number, tenths = false): string {
  const s = Math.max(0, sec); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60;
  const ss = tenths ? r.toFixed(1).padStart(4, "0") : String(Math.floor(r)).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Repara un proyecto guardado (o importado) para que nunca rompa el editor. */
export function sanitizeProject(raw: unknown, media: MirrorMedia[]): VideoProject {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<VideoProject>;
  const base = newProject(typeof o.name === "string" ? o.name.slice(0, 80) : "Mi video");
  const byId = new Map(media.map(m => [m.id, m]));
  const tr = (x: unknown): Transition => (TRANSITIONS.some(t => t.id === x) ? x as Transition : "corte");
  const clips = (Array.isArray(o.clips) ? o.clips : []).filter(c => c && byId.has(c.media) && byId.get(c.media)!.kind !== "audio")
    .map(c => fixClip({ ...clipFor(byId.get(c.media)!), ...c, id: typeof c.id === "string" ? c.id : uid("c"), transition: tr(c.transition), fit: c.fit === "contain" ? "contain" : "cover", kenBurns: !!c.kenBurns, muted: !!c.muted }, byId.get(c.media)));
  const texts = (Array.isArray(o.texts) ? o.texts : []).map(x => cleanText(x)).filter((x): x is TextItem => !!x);
  const music = (Array.isArray(o.music) ? o.music : []).filter(m => m && byId.get(m.media)?.kind === "audio" || (m && byId.get(m.media)?.kind === "video"))
    .map(m => ({ id: typeof m.id === "string" ? m.id : uid("a"), media: m.media, start: Math.max(0, num(m.start, 0)), offset: Math.max(0, num(m.offset, 0)), volume: clamp(num(m.volume, 0.6), 0, 2), fade: m.fade !== false, loop: !!m.loop }));
  return {
    ...base, id: typeof o.id === "string" ? o.id : base.id,
    aspect: ASPECTS.includes(o.aspect as Aspect) ? o.aspect as Aspect : "16:9", quality: o.quality === 720 ? 720 : 1080,
    fps: o.fps === 24 || o.fps === 60 ? o.fps : 30, clips, texts, music,
    bg: typeof o.bg === "string" && /^#[0-9a-f]{6}$/i.test(o.bg) ? o.bg : "#000000", updatedAt: num(o.updatedAt, Date.now())
  };
}

export function cleanText(x: unknown): TextItem | null {
  const t = (x && typeof x === "object" ? x : {}) as Partial<TextItem>;
  const text = typeof t.text === "string" ? t.text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "";
  if (!text) return null;
  const start = Math.max(0, num(t.start, 0)); const end = Math.max(start + 0.3, num(t.end, start + 3));
  return {
    id: typeof t.id === "string" ? t.id : uid("t"), text, start, end,
    pos: t.pos === "arriba" || t.pos === "centro" ? t.pos : "abajo", size: clamp(num(t.size, 1), 0.5, 3),
    color: typeof t.color === "string" && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : "#ffffff",
    box: t.box !== false, anim: t.anim === "subir" || t.anim === "maquina" ? t.anim : "aparecer", subtitle: !!t.subtitle
  };
}

// ── Plan de la IA ──
export interface AiPlan { order?: string[]; transitions?: Record<string, Transition>; texts?: TextItem[]; trims?: Record<string, { in?: number; out?: number }> }

/** Lo que se le manda a la IA para que proponga el montaje: una línea por clip con su número, nombre y duración. */
export function describeForAi(p: VideoProject, media: MirrorMedia[]): string {
  const byId = new Map(media.map(m => [m.id, m]));
  const placed = placeClips(p.clips);
  const lines = placed.map((x, i) => {
    const m = byId.get(x.clip.media);
    return `${i + 1}. «${(m?.name ?? "clip").slice(0, 60)}» (${m?.kind === "image" ? "foto" : "video"}, recorte ${x.clip.in.toFixed(1)}–${x.clip.out.toFixed(1)} s de ${m?.duration ? m.duration.toFixed(1) : "?"} s; en el video: ${x.start.toFixed(1)}–${x.end.toFixed(1)} s)`;
  });
  return `Formato ${p.aspect}. Duración actual ${totalDuration(p).toFixed(1)} s.\nClips:\n${lines.join("\n") || "(sin clips)"}\nTextos actuales: ${p.texts.length}.`;
}

export const AI_PLAN_GUIDE = `Eres el editor de video de Codemon Mirror. Devuelve SOLO un objeto JSON (sin texto alrededor) con esta forma, usando los números de clip de la lista:
{"order":[2,1,3],"transitions":{"2":"fundido"},"trims":{"1":{"in":0,"out":5.5}},"texts":[{"text":"Título","start":0,"end":3,"pos":"centro","size":1.6,"anim":"subir"}]}
- order: todos los clips en el orden que propones (puedes dejarlo igual).
- transitions: corte, fundido, negro, deslizar o zoom.
- trims: recortes en segundos dentro del archivo original (opcional).
- texts: títulos, rótulos o llamadas a la acción; pos arriba, centro o abajo; size entre 0.8 y 2.4; anim aparecer, subir o maquina. Tiempos en segundos del video final.
Textos cortos, en español, sin emojis salvo que se pidan.`;

/** Lee la respuesta de la IA (JSON, con o sin bloque de código) y la convierte a ids reales. */
export function parseAiPlan(reply: string, clips: Clip[]): AiPlan | null {
  const m = reply.match(/\{[\s\S]*\}/); if (!m) return null;
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(m[0]); } catch { return null; }
  const idOf = (n: unknown) => { const k = Math.round(Number(n)) - 1; return clips[k]?.id; };
  const plan: AiPlan = {};
  if (Array.isArray(raw.order)) {
    const ids = raw.order.map(idOf).filter((x): x is string => !!x);
    const unique = [...new Set(ids)];
    if (unique.length) plan.order = [...unique, ...clips.map(c => c.id).filter(id => !unique.includes(id))];
  }
  if (raw.transitions && typeof raw.transitions === "object") {
    plan.transitions = {};
    for (const [k, v] of Object.entries(raw.transitions as Record<string, unknown>)) {
      const id = idOf(k); if (id && TRANSITIONS.some(t => t.id === v)) plan.transitions[id] = v as Transition;
    }
  }
  if (raw.trims && typeof raw.trims === "object") {
    plan.trims = {};
    for (const [k, v] of Object.entries(raw.trims as Record<string, unknown>)) {
      const id = idOf(k); const o = (v && typeof v === "object" ? v : {}) as { in?: unknown; out?: unknown };
      if (id) plan.trims[id] = { ...(typeof o.in === "number" ? { in: o.in } : {}), ...(typeof o.out === "number" ? { out: o.out } : {}) };
    }
  }
  if (Array.isArray(raw.texts)) plan.texts = raw.texts.slice(0, 40).map(t => cleanText(t)).filter((x): x is TextItem => !!x);
  return plan.order || plan.transitions || plan.trims || plan.texts?.length ? plan : null;
}

/** Aplica el plan (sin tocar los subtítulos que ya hay). */
export function applyAiPlan(p: VideoProject, plan: AiPlan, media: MirrorMedia[]): VideoProject {
  const byId = new Map(media.map(m => [m.id, m]));
  let clips = p.clips;
  if (plan.order) clips = plan.order.map(id => clips.find(c => c.id === id)).filter((c): c is Clip => !!c);
  clips = clips.map(c => {
    const tr = plan.transitions?.[c.id]; const tm = plan.trims?.[c.id];
    return fixClip({ ...c, ...(tr ? { transition: tr } : {}), ...(tm?.in != null ? { in: tm.in } : {}), ...(tm?.out != null ? { out: tm.out } : {}) }, byId.get(c.media));
  });
  const texts = plan.texts ? [...p.texts.filter(t => t.subtitle), ...plan.texts] : p.texts;
  return { ...p, clips, texts, updatedAt: Date.now() };
}

// ── Subtítulos ──
/** Reparte el texto de un tramo de audio en subtítulos de ~7 palabras, proporcional al largo de cada uno. */
export function subtitleLines(text: string, start: number, end: number, maxWords = 7): TextItem[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length || end <= start) return [];
  const groups: string[] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= maxWords || (/[.!?…]$/.test(w) && cur.length >= 3)) { groups.push(cur.join(" ")); cur = []; }
  }
  if (cur.length) groups.push(cur.join(" "));
  const total = groups.reduce((n, g) => n + g.length, 0) || 1;
  let t = start;
  return groups.map(g => {
    const d = (end - start) * g.length / total; const item = cleanText({ text: g, start: t, end: t + d, pos: "abajo", size: 0.9, box: true, anim: "aparecer", subtitle: true })!;
    t += d; return item;
  });
}

/** Tramos de audio en los que se corta la pista para transcribirla (20 s, sin pasar del final). */
export function audioChunks(duration: number, chunk = 20): [number, number][] {
  const out: [number, number][] = [];
  for (let s = 0; s < duration - 0.25; s += chunk) out.push([s, Math.min(duration, s + chunk)]);
  return out;
}

/** Elige el formato de grabación que el navegador sepa hacer (MP4 si puede; si no, WebM). */
export function pickRecorderType(isSupported: (t: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null {
  const list: [string, "mp4" | "webm"][] = [
    ["video/mp4;codecs=avc1.640028,mp4a.40.2", "mp4"], ["video/mp4;codecs=avc1,mp4a", "mp4"], ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9,opus", "webm"], ["video/webm;codecs=vp8,opus", "webm"], ["video/webm", "webm"]
  ];
  for (const [mime, ext] of list) { try { if (isSupported(mime)) return { mime, ext }; } catch { /* sigue */ } }
  return null;
}

/** Bits por segundo para la exportación según la calidad. */
export const bitrateFor = (w: number, h: number, fps: number) => Math.round(Math.min(16_000_000, Math.max(2_500_000, w * h * fps * 0.11)));
