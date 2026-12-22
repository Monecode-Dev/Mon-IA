// Codemon Mirror · motor de video: dibuja la línea de tiempo en un canvas, mezcla el audio con Web Audio y exporta con
// MediaRecorder. Todo pasa en el navegador de la persona (gratis, sin subir los videos a ningún servidor).
import { bitrateFor, canvasSize, filterCss, frameAt, musicGain, musicSource, pickRecorderType, textsAt, totalDuration, type Clip, type MirrorMedia, type TextItem, type VideoProject } from "../../lib/mirrorVideo";

/** Archivo abierto en el disco (showSaveFilePicker de Chrome/Edge). */
export interface DiskWriter { write(data: Blob): Promise<void>; close(): Promise<void> }
export interface MediaEntry { meta: MirrorMedia; url: string }
interface VidSlot { el: HTMLVideoElement; gain: GainNode | null; media: string; lastUse: number }
interface MusicSlot { el: HTMLAudioElement; gain: GainNode | null; media: string }

const PREVIEW_SHORT = 540;

export class VideoEngine {
  private ctx: CanvasRenderingContext2D;
  private ac: AudioContext | null = null; private master: GainNode | null = null; private recDest: MediaStreamAudioDestinationNode | null = null;
  private vids = new Map<string, VidSlot>(); private imgs = new Map<string, HTMLImageElement>(); private musics = new Map<string, MusicSlot>();
  private raf = 0; private timer = 0; private startPerf = 0; private startT = 0; private pendingDraw = false;
  t = 0; playing = false; exporting = false; private full = false;

  constructor(private canvas: HTMLCanvasElement, private project: () => VideoProject, private media: () => Map<string, MediaEntry>,
    private onTime: (t: number) => void, private onState: (playing: boolean) => void) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.resize();
  }

  /** Tamaño del lienzo: vista previa a 540 p (ligera en teléfonos) y a la calidad elegida al exportar. */
  resize() {
    const p = this.project(); const { w, h } = canvasSize(p.aspect, this.full ? p.quality : (Math.min(p.quality, PREVIEW_SHORT) as 720));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.requestDraw();
  }

  /** Web Audio se crea al primer toque (los navegadores lo exigen). */
  private ensureAudio() {
    if (this.ac) { if (this.ac.state === "suspended") void this.ac.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ac = new AC(); this.master = this.ac.createGain(); this.master.connect(this.ac.destination);
    for (const s of this.vids.values()) this.wire(s);
    for (const s of this.musics.values()) this.wire(s);
  }
  private wire(s: { el: HTMLMediaElement; gain: GainNode | null }) {
    if (!this.ac || !this.master || s.gain) return;
    try { const src = this.ac.createMediaElementSource(s.el); const g = this.ac.createGain(); g.gain.value = 0; src.connect(g).connect(this.master); s.gain = g; } catch { /* sin audio para este elemento */ }
  }

  private video(clip: Clip, url: string): VidSlot {
    let s = this.vids.get(clip.id);
    if (!s || s.media !== clip.media) {
      if (s) { s.el.pause(); s.el.removeAttribute("src"); s.el.load(); }
      const el = document.createElement("video"); el.playsInline = true; el.preload = "auto"; el.crossOrigin = "anonymous"; el.src = url;
      el.addEventListener("seeked", () => { if (!this.playing) this.requestDraw(); });
      el.addEventListener("loadeddata", () => { if (!this.playing) this.requestDraw(); });
      s = { el, gain: s?.gain ?? null, media: clip.media, lastUse: 0 };
      this.vids.set(clip.id, s); this.wire(s);
    } else if (!s.el.getAttribute("src")) { s.el.src = url; }
    s.lastUse = performance.now();
    return s;
  }
  private image(meta: MirrorMedia, url: string): HTMLImageElement {
    let im = this.imgs.get(meta.id);
    if (!im) { im = new Image(); im.decoding = "async"; im.onload = () => this.requestDraw(); im.src = url; this.imgs.set(meta.id, im); }
    return im;
  }
  private music(id: string, mediaId: string, url: string): MusicSlot {
    let s = this.musics.get(id);
    if (!s || s.media !== mediaId) {
      if (s) { s.el.pause(); s.el.removeAttribute("src"); }
      const el = document.createElement("audio"); el.preload = "auto"; el.src = url;
      s = { el, gain: null, media: mediaId }; this.musics.set(id, s); this.wire(s);
    }
    return s;
  }

  play() {
    this.ensureAudio();
    const total = totalDuration(this.project()); if (total <= 0) return;
    if (this.t >= total - 0.05) this.t = 0;
    this.playing = true; this.startPerf = performance.now(); this.startT = this.t; this.onState(true);
    this.loop();
  }
  pause() {
    this.playing = false; cancelAnimationFrame(this.raf); clearTimeout(this.timer);
    for (const s of this.vids.values()) { s.el.pause(); if (s.gain) s.gain.gain.value = 0; }
    for (const s of this.musics.values()) { s.el.pause(); if (s.gain) s.gain.gain.value = 0; }
    this.onState(false); this.requestDraw();
  }
  seek(t: number) {
    const total = totalDuration(this.project());
    this.t = Math.max(0, Math.min(total, t)); this.startT = this.t; this.startPerf = performance.now();
    if (!this.playing) { this.sync(false); this.requestDraw(); }
    this.onTime(this.t);
  }

  private loop = () => {
    if (!this.playing) return;
    const total = totalDuration(this.project());
    this.t = this.startT + (performance.now() - this.startPerf) / 1000;
    if (this.t >= total) { this.t = total; this.sync(true); this.draw(); this.onTime(this.t); this.pause(); this.endResolve?.(); return; }
    this.sync(true); this.draw(); this.onTime(this.t);
    // En una pestaña oculta requestAnimationFrame se detiene: durante la exportación se sigue con temporizador.
    if (this.exporting && document.hidden) this.timer = window.setTimeout(this.loop, 1000 / this.project().fps);
    else this.raf = requestAnimationFrame(this.loop);
  };

  /** Pone cada video y cada música en el segundo que toca y ajusta su volumen. */
  private sync(live: boolean) {
    const p = this.project(); const media = this.media(); const t = this.t; const total = totalDuration(p);
    const frame = frameAt(p.clips, t); const active = new Set<string>();
    for (const l of frame.layers) {
      const m = media.get(l.clip.media); if (!m || m.meta.kind !== "video") continue;
      const s = this.video(l.clip, m.url); active.add(l.clip.id);
      const el = s.el; const rate = l.clip.speed || 1;
      if (live) {
        if (Math.abs(el.playbackRate - rate) > 0.01) el.playbackRate = rate;
        if (el.paused) { try { el.currentTime = l.source; } catch { /* aún sin datos */ } void el.play().catch(() => undefined); }
        else if (Math.abs(el.currentTime - l.source) > 0.3) { try { el.currentTime = l.source; } catch { /* sin datos */ } }
      } else if (Math.abs(el.currentTime - l.source) > 0.04) { try { el.currentTime = l.source; } catch { /* sin datos */ } }
      if (s.gain && this.ac) s.gain.gain.setTargetAtTime(live && !l.clip.muted ? l.clip.volume * l.alpha * (1 - frame.black) : 0, this.ac.currentTime, 0.015);
    }
    // Precarga del siguiente clip y descanso de los que ya no se ven.
    const next = frameAt(p.clips, Math.min(total, t + 1.2)).layers;
    for (const l of next) {
      if (active.has(l.clip.id)) continue;
      const m = media.get(l.clip.media); if (!m || m.meta.kind !== "video") continue;
      const s = this.video(l.clip, m.url); if (s.el.paused && Math.abs(s.el.currentTime - l.clip.in) > 0.2) { try { s.el.currentTime = l.clip.in; } catch { /* sin datos */ } }
      active.add(l.clip.id);
    }
    const now = performance.now();
    for (const [id, s] of this.vids) {
      if (active.has(id)) continue;
      if (!s.el.paused) s.el.pause(); if (s.gain) s.gain.gain.value = 0;
      if (now - s.lastUse > 20000 && s.el.getAttribute("src")) { s.el.removeAttribute("src"); s.el.load(); }
    }
    for (const track of p.music) {
      const m = media.get(track.media); if (!m) continue;
      const s = this.music(track.id, track.media, m.url); const g = musicGain(track, t, total, m.meta.duration);
      const src = musicSource(track, t, m.meta.duration);
      if (live && g > 0) {
        if (s.el.paused) { try { s.el.currentTime = src; } catch { /* sin datos */ } void s.el.play().catch(() => undefined); }
        else if (Math.abs(s.el.currentTime - src) > 0.35) { try { s.el.currentTime = src; } catch { /* sin datos */ } }
      } else if (!s.el.paused) s.el.pause();
      if (s.gain && this.ac) s.gain.gain.setTargetAtTime(live ? g : 0, this.ac.currentTime, 0.02);
    }
    for (const [id, s] of this.musics) if (!p.music.some(m => m.id === id)) { s.el.pause(); if (s.gain) s.gain.gain.value = 0; }
  }

  requestDraw() {
    if (this.pendingDraw || this.playing) return;
    this.pendingDraw = true;
    requestAnimationFrame(() => { this.pendingDraw = false; if (!this.playing) { this.sync(false); this.draw(); } });
  }

  private draw() {
    const p = this.project(); const media = this.media(); const { ctx } = this; const W = this.canvas.width, H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = "none"; ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
    const frame = frameAt(p.clips, this.t);
    for (const l of frame.layers) {
      const m = media.get(l.clip.media); if (!m) continue;
      let src: CanvasImageSource | null = null; let sw = 0, sh = 0;
      if (m.meta.kind === "video") { const s = this.vids.get(l.clip.id) ?? this.video(l.clip, m.url); if (s.el.readyState >= 2) { src = s.el; sw = s.el.videoWidth; sh = s.el.videoHeight; } }
      else if (m.meta.kind === "image") { const im = this.image(m.meta, m.url); if (im.complete && im.naturalWidth) { src = im; sw = im.naturalWidth; sh = im.naturalHeight; } }
      if (!src || !sw || !sh) continue;
      const k = l.clip.fit === "contain" ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
      const kb = l.clip.kenBurns ? 1 + 0.12 * l.progress : 1;
      const dw = sw * k * kb * l.scale, dh = sh * k * kb * l.scale;
      ctx.save(); ctx.globalAlpha = l.alpha; ctx.filter = filterCss(l.clip.filter);
      ctx.drawImage(src, (W - dw) / 2 + l.dx * W, (H - dh) / 2, dw, dh);
      ctx.restore();
    }
    if (frame.black > 0) { ctx.fillStyle = `rgba(0,0,0,${frame.black})`; ctx.fillRect(0, 0, W, H); }
    for (const x of textsAt(p.texts, this.t)) this.drawText(x.item, x.enter, x.exit, x.chars, W, H);
  }

  private drawText(item: TextItem, enter: number, exit: number, chars: number, W: number, H: number) {
    const { ctx } = this; const short = Math.min(W, H);
    const px = Math.round(short * 0.055 * item.size);
    ctx.save();
    ctx.font = `700 ${px}px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const text = item.text.slice(0, chars);
    const lines = wrap(ctx, text, W * 0.86).slice(0, 4);
    const lh = px * 1.25; const blockH = lines.length * lh;
    const y0 = item.pos === "arriba" ? H * 0.09 + lh / 2 : item.pos === "centro" ? H / 2 - blockH / 2 + lh / 2 : H * 0.9 - blockH + lh / 2;
    const rise = item.anim === "subir" ? (1 - easeOut(enter)) * px * 0.9 : 0;
    ctx.globalAlpha = (item.anim === "maquina" ? 1 : enter) * exit;
    lines.forEach((line, i) => {
      const y = y0 + i * lh + rise;
      if (item.box && line) {
        const w = ctx.measureText(line).width + px * 0.7; ctx.fillStyle = "rgba(0,0,0,.55)";
        roundRect(ctx, W / 2 - w / 2, y - lh / 2 + px * 0.04, w, lh - px * 0.08, px * 0.25); ctx.fill();
      } else { ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = px * 0.35; }
      ctx.fillStyle = item.color; ctx.fillText(line, W / 2, y);
      ctx.shadowBlur = 0;
    });
    ctx.restore();
  }

  private endResolve: (() => void) | null = null;

  /**
   * Exporta reproduciendo la línea de tiempo en tiempo real y grabándola. Con `writable` (Chrome/Edge en computadora)
   * cada trozo se escribe directo al disco, así que el largo no tiene límite; si no, se junta en memoria.
   */
  async export(opts: { onProgress: (k: number) => void; signal: AbortSignal; writable?: DiskWriter | null }): Promise<{ blob: Blob | null; ext: string; mime: string }> {
    const type = pickRecorderType(t => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t));
    if (!type || typeof this.canvas.captureStream !== "function") throw new Error("Este navegador no puede exportar video. Usa Chrome, Edge o Safari actualizados.");
    const p = this.project(); const total = totalDuration(p);
    if (total <= 0) throw new Error("Agrega al menos un clip o un texto antes de exportar.");
    this.pause(); this.ensureAudio();
    this.full = true; this.resize(); this.exporting = true;
    const stream = this.canvas.captureStream(p.fps);
    if (this.ac && this.master) { this.recDest = this.ac.createMediaStreamDestination(); this.master.connect(this.recDest); this.recDest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
    const rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: bitrateFor(this.canvas.width, this.canvas.height, p.fps), audioBitsPerSecond: 192_000 });
    const chunks: Blob[] = []; let writing: Promise<void> = Promise.resolve(); let writeError: unknown = null;
    rec.ondataavailable = e => {
      if (!e.data || !e.data.size) return;
      if (opts.writable) { const w = opts.writable; writing = writing.then(() => w.write(e.data)).catch(err => { writeError = err; }); }
      else chunks.push(e.data);
    };
    const stopped = new Promise<void>(r => { rec.onstop = () => r(); });
    const ended = new Promise<void>(r => { this.endResolve = r; });
    const onAbort = () => { this.pause(); this.endResolve?.(); };
    opts.signal.addEventListener("abort", onAbort);
    const progress = window.setInterval(() => opts.onProgress(Math.min(1, this.t / total)), 250);
    let wake: { release: () => Promise<void> } | null = null;
    try { wake = await (navigator as unknown as { wakeLock?: { request: (k: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null; } catch { wake = null; }
    try {
      this.t = 0; this.sync(false); this.draw();
      await waitReady([...this.vids.values()].map(s => s.el), 4000);
      rec.start(1000); this.startT = 0; this.play();
      await ended;
      await new Promise(r => setTimeout(r, 150));
      if (rec.state !== "inactive") rec.stop();
      await stopped; await writing;
      if (writeError) throw new Error("No se pudo escribir el archivo en el disco.");
      if (opts.signal.aborted) return { blob: null, ext: type.ext, mime: type.mime };
      if (opts.writable) { await opts.writable.close(); return { blob: null, ext: type.ext, mime: type.mime }; }
      return { blob: new Blob(chunks, { type: type.mime.split(";")[0] }), ext: type.ext, mime: type.mime };
    } finally {
      clearInterval(progress); opts.signal.removeEventListener("abort", onAbort); this.endResolve = null;
      if (rec.state !== "inactive") { try { rec.stop(); } catch { /* ya parado */ } }
      stream.getTracks().forEach(t => t.stop());
      if (this.recDest && this.master) { try { this.master.disconnect(this.recDest); } catch { /* ya desconectado */ } this.recDest = null; }
      this.exporting = false; this.full = false; this.resize(); void wake?.release().catch(() => undefined);
    }
  }

  /** Captura del cuadro actual (para miniaturas o compartir). */
  snapshot(): string { return this.canvas.toDataURL("image/jpeg", 0.85); }

  destroy() {
    this.pause();
    for (const s of this.vids.values()) { s.el.removeAttribute("src"); s.el.load(); }
    for (const s of this.musics.values()) { s.el.removeAttribute("src"); }
    this.vids.clear(); this.musics.clear(); this.imgs.clear();
    void this.ac?.close().catch(() => undefined); this.ac = null;
  }
}

function waitReady(els: HTMLVideoElement[], ms: number) {
  return Promise.race([
    Promise.all(els.filter(e => e.getAttribute("src")).map(e => e.readyState >= 2 ? null : new Promise(r => { e.addEventListener("loadeddata", r, { once: true }); e.addEventListener("error", r, { once: true }); }))),
    new Promise(r => setTimeout(r, ms))
  ]);
}
const easeOut = (k: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []; let cur = "";
  for (const w of text.split(" ")) { const next = cur ? `${cur} ${w}` : w; if (ctx.measureText(next).width > max && cur) { out.push(cur); cur = w; } else cur = next; }
  if (cur) out.push(cur); return out;
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}

/** Lee duración, tamaño y una miniatura de un archivo de video, foto o audio. */
export async function probeMedia(file: File | Blob, name: string, id: string): Promise<MirrorMedia> {
  const type = file.type || "";
  const kind = type.startsWith("image/") ? "image" : type.startsWith("audio/") ? "audio" : type.startsWith("video/") ? "video" : /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(name) ? "audio" : /\.(png|jpe?g|webp|gif|avif)$/i.test(name) ? "image" : "video";
  const url = URL.createObjectURL(file);
  try {
    if (kind === "image") {
      const im = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`No pude abrir la foto «${name}».`)); i.src = url; });
      return { id, name, kind, duration: 0, width: im.naturalWidth, height: im.naturalHeight, size: file.size, thumb: thumbOf(im, im.naturalWidth, im.naturalHeight) };
    }
    const el = document.createElement(kind === "audio" ? "audio" : "video") as HTMLVideoElement;
    el.preload = "auto"; el.muted = true; (el as HTMLVideoElement).playsInline = true; el.src = url;
    await new Promise<void>((ok, bad) => { el.onloadedmetadata = () => ok(); el.onerror = () => bad(new Error(`El navegador no puede abrir «${name}». Prueba con MP4 (H.264), WebM, MP3 o WAV.`)); });
    let duration = el.duration;
    if (!Number.isFinite(duration)) { // algunos WebM no traen la duración hasta llegar al final
      el.currentTime = 1e9; await new Promise(r => { el.ontimeupdate = () => r(null); setTimeout(r, 3000); }); duration = el.duration; el.currentTime = 0;
    }
    const meta: MirrorMedia = { id, name, kind, duration: Number.isFinite(duration) ? duration : 0, width: el.videoWidth || 0, height: el.videoHeight || 0, size: file.size };
    if (kind === "video") {
      const v = el as HTMLVideoElement & { mozHasAudio?: boolean; webkitAudioDecodedByteCount?: number; audioTracks?: { length: number } };
      el.currentTime = Math.min(1, meta.duration / 3);
      await new Promise(r => { el.onseeked = () => r(null); setTimeout(r, 2500); });
      if (el.readyState >= 2) meta.thumb = thumbOf(el, el.videoWidth, el.videoHeight);
      meta.hasAudio = v.mozHasAudio ?? (v.audioTracks ? v.audioTracks.length > 0 : undefined) ?? true;
    }
    el.removeAttribute("src"); el.load();
    return meta;
  } finally { URL.revokeObjectURL(url); }
}
function thumbOf(src: CanvasImageSource, w: number, h: number): string | undefined {
  if (!w || !h) return undefined;
  const c = document.createElement("canvas"); const k = 160 / Math.max(w, h); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  try { c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.7); } catch { return undefined; }
}

/** Audio de un tramo del archivo, a 16 kHz mono y en WAV (para la transcripción). Devuelve null si es silencio. */
export async function wavChunk(buffer: AudioBuffer, from: number, to: number): Promise<string | null> {
  const rate = 16000; const len = Math.max(1, Math.floor((to - from) * rate));
  const off = new OfflineAudioContext(1, len, rate);
  const src = off.createBufferSource(); src.buffer = buffer; src.connect(off.destination); src.start(0, from, to - from);
  const out = (await off.startRendering()).getChannelData(0);
  let sum = 0; for (let i = 0; i < out.length; i += 4) sum += out[i] * out[i];
  if (Math.sqrt(sum / (out.length / 4)) < 0.008) return null;
  const bytes = new ArrayBuffer(44 + out.length * 2); const v = new DataView(bytes);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + out.length * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, out.length * 2, true);
  for (let i = 0; i < out.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, out[i])) * 0x7fff, true);
  const u8 = new Uint8Array(bytes); let bin = ""; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return `data:audio/wav;base64,${btoa(bin)}`;
}
