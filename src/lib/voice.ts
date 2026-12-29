// Dictado por voz. Primero graba y transcribe con Whisper en el servidor (como ChatGPT: puntuación y nombres bien
// escritos). Si el servidor no tiene transcripción (sin clave de Groq, modo local o error), usa el reconocimiento de
// voz del navegador (Chrome, Edge, Safari).
import { call } from "./api";
import { VoiceMeter } from "./voiceMeter";

type SR = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SpeechRec = (globalThis as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (globalThis as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

export const MAX_RECORDING_MS = 4 * 60_000;
let serverSttBroken = false; // tras un «no disponible», no se vuelve a intentar en esta sesión
export const canRecord = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
export const canBrowserRecognize = () => !!SpeechRec;
export const voiceSupported = () => canRecord() || canBrowserRecognize();
const lang2 = () => (navigator.language || "es").slice(0, 2).toLowerCase();

/** Texto de error comprensible para los fallos del micrófono. */
export function micError(e: unknown): string {
  const n = (e as { name?: string; error?: string })?.name ?? (e as { error?: string })?.error ?? "";
  if (/NotAllowed|not-allowed|Security|service-not-allowed/i.test(n)) return "Permite el micrófono en el navegador (icono del candado junto a la dirección) para dictar.";
  if (/NotFound|audio-capture/i.test(n)) return "No se encontró ningún micrófono.";
  if (/no-speech/i.test(n)) return "No se oyó nada. Prueba otra vez hablando más cerca.";
  if (/network/i.test(n)) return "El dictado necesita conexión a internet.";
  return (e as Error)?.message || "No se pudo usar el micrófono.";
}

export interface DictationSession { stop(): void; cancel(): void }
/** fast: además de grabar para Whisper, el navegador va escribiendo en vivo; si Whisper tarda, se usa ese texto (respuesta más rápida). */
export interface DictationOptions { fast?: boolean }
/** Cuánto espera el modo rápido a Whisper antes de usar el texto en vivo del navegador. */
export const FAST_WAIT_MS = 1200;
export interface DictationHandlers { onLevel?(v: number): void; onPartial?(text: string): void; onTranscribing?(): void; onText(text: string): void; onError(msg: string): void; onEnd(): void }

const blobToDataUrl = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(b); });

/** Empieza a dictar. stop() termina y transcribe; cancel() descarta. */
export async function startDictation(h: DictationHandlers, opts: DictationOptions = {}): Promise<DictationSession> {
  if (!serverSttBroken && canRecord()) {
    try { return await recordAndTranscribe(h, opts); }
    catch (e) { if (!canBrowserRecognize()) throw e; if (/NotAllowed|NotFound|Security/i.test((e as Error).name)) throw e; }
  }
  if (canBrowserRecognize()) return browserRecognition(h);
  throw new Error("Tu navegador no permite dictar. Prueba con Chrome, Edge o Safari.");
}

async function recordAndTranscribe(h: DictationHandlers, opts: DictationOptions): Promise<DictationSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(t => MediaRecorder.isTypeSupported?.(t)) ?? "";
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 });
  const parts: Blob[] = []; let cancelled = false; let finished = false;
  // Nivel del micrófono para la animación.
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const ctx = Ctx ? new Ctx() : null; let raf = 0; const meter = new VoiceMeter(); const began = performance.now();
  if (ctx) {
    const an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    const tick = () => { an.getByteTimeDomainData(buf); let peak = 0; let sum = 0; for (const v of buf) { peak = Math.max(peak, Math.abs(v - 128)); sum += (v - 128) ** 2; } meter.add(Math.sqrt(sum / buf.length) / 128, performance.now()); h.onLevel?.(Math.min(1, peak / 64)); raf = requestAnimationFrame(tick); };
    tick();
  }
  // Modo rápido: el navegador escribe en vivo mientras se graba (sirve de texto inmediato y de respaldo).
  let liveText = ""; let live: SR | null = null;
  if (opts.fast && SpeechRec) {
    try {
      live = new SpeechRec(); live.lang = navigator.language || "es-ES"; live.continuous = true; live.interimResults = true;
      let fin = "";
      live.onresult = e => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) fin += `${res[0].transcript} `; else interim += res[0].transcript; }
        liveText = `${fin}${interim}`.trim(); h.onPartial?.(liveText);
      };
      live.onerror = () => undefined; live.onend = () => undefined; live.start();
    } catch { live = null; }
  }
  const cleanup = () => { try { live?.abort(); } catch { /* ya cerrado */ } cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); void ctx?.close().catch(() => undefined); clearTimeout(limit); };
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  rec.onstop = async () => {
    try { live?.stop(); } catch { /* ya cerrado */ }
    cleanup(); if (finished) return; finished = true;
    if (cancelled || !parts.length) { h.onEnd(); return; }
    // Solo hubo silencio: no se transcribe (el modelo inventaría palabras) ni gasta un dictado.
    if (!liveText && meter.spoke(performance.now() - began) === false) { h.onError("No se oyó nada. Prueba otra vez hablando más cerca."); h.onEnd(); return; }
    h.onTranscribing?.();
    try {
      const blob = new Blob(parts, { type: rec.mimeType || mime || "audio/webm" });
      const req = call.transcribe(await blobToDataUrl(blob), lang2());
      let text: string;
      if (live) {
        // Gana el que llegue primero: Whisper (más exacto) o, tras una espera corta, el texto en vivo del navegador.
        const quick = await Promise.race([req.then(r => r.text as string | null), new Promise<null>(ok => setTimeout(() => ok(null), FAST_WAIT_MS))]).catch(() => null);
        if (quick) text = quick;
        else if (liveText) { text = liveText; void req.catch(() => undefined); }
        else text = (await req).text;
      } else text = (await req).text;
      if (text) h.onText(text); else h.onError("No se entendió nada. Prueba otra vez.");
    } catch (e) {
      if (liveText) { h.onText(liveText); return; }
      const code = (e as { code?: string; details?: { kind?: string } });
      if (code.details?.kind === "stt-unavailable" || /local-not-ready|failed-precondition|internal|not-found|unavailable/.test(String(code.code))) {
        serverSttBroken = true;
        h.onError(canBrowserRecognize() ? "La transcripción del servidor no está disponible: pulsa el micrófono otra vez para usar el dictado del navegador." : "La transcripción por voz no está disponible ahora.");
      } else h.onError((e as Error).message || "No se pudo transcribir.");
    } finally { h.onEnd(); }
  };
  const limit = setTimeout(() => { if (rec.state === "recording") rec.stop(); }, MAX_RECORDING_MS);
  rec.start(1000);
  return { stop: () => { if (rec.state === "recording") rec.stop(); }, cancel: () => { cancelled = true; if (rec.state === "recording") rec.stop(); else { cleanup(); h.onEnd(); } } };
}

function browserRecognition(h: DictationHandlers): DictationSession {
  const r = new SpeechRec!();
  r.lang = navigator.language || "es-ES"; r.continuous = true; r.interimResults = true;
  let finalText = ""; let cancelled = false;
  r.onresult = e => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) finalText += `${res[0].transcript} `; else interim += res[0].transcript; }
    h.onPartial?.(`${finalText}${interim}`.trim());
  };
  r.onerror = e => { if (e.error !== "aborted") h.onError(micError(e)); };
  r.onend = () => { if (!cancelled && finalText.trim()) h.onText(finalText.trim()); h.onEnd(); };
  r.start();
  return { stop: () => r.stop(), cancel: () => { cancelled = true; r.abort(); } };
}

/** Une el texto dictado al que ya había escrito (con un espacio o salto si hace falta). */
export function appendDictation(current: string, dictated: string): string {
  const d = dictated.trim(); if (!d) return current;
  if (!current.trim()) return d;
  return /[\s\n]$/.test(current) ? `${current}${d}` : `${current} ${d}`;
}
