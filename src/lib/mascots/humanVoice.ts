// La voz humana de las mascotas: una voz de persona hecha con una red neuronal que corre en el propio teléfono. Se baja una sola vez y
// después funciona sin internet. Quien no la elige sigue con las voces originales (mascotVoice.ts).
import { ids, phones, phrases } from "./phones";
import type { MascotId } from "./cast";

/** Voz «claude» de México, del proyecto Piper (licencia Apache 2.0). */
export const VOICE_PACK: { store: string; base: string; what: string; files: [string, number][] } = { store: "mon-voz-humana", base: "https://huggingface.co/rhasspy/piper-voices/resolve/6992629d6fdfcf57cbf19cae34e747a532a390f6/es/es_MX/claude/high/", what: "la voz humana de las mascotas", files: [["es_MX-claude-high.onnx", 63_122_309]] };
/** Huella del archivo: si no es exactamente ese, no se usa. */
export const VOICE_SHA = "3ef40a71ea63852cd8ab7e6fa7d2ecdcfa67a0b47c9c48e3f10e02ee02083ea0";
const HZ = 22050;
/** Cada mascota: `tone` hace la voz más joven (sube) o más grave (baja), `pace` alarga o acorta lo que dice y `life` es cuánto varía al hablar. */
const WHO: Record<MascotId, { tone: number; pace: number; life: number }> = { cody: { tone: 1.05, pace: 0.96, life: 0.7 }, phony: { tone: 1.16, pace: 0.9, life: 0.8 }, calc: { tone: 0.9, pace: 1.02, life: 0.55 }, tabsy: { tone: 1, pace: 1, life: 0.667 }, arduy: { tone: 1.12, pace: 0.94, life: 0.75 } };

const subs = new Set<() => void>(); let saved = false, broken = false, loose: ArrayBuffer | null = null;
const tell = () => subs.forEach(f => f());
/** Avisa cuando la voz humana queda lista o se quita. */
export const onHuman = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Está bajada en este dispositivo. */
export const humanSaved = () => saved && !broken;
/** Está bajada y funciona. Si se usa o no lo deciden los ajustes de voz. */
export const humanReady = () => humanSaved();
export const canHuman = () => typeof caches !== "undefined" && typeof Worker !== "undefined" && typeof AudioContext !== "undefined" && typeof WebAssembly !== "undefined";
/** Mira si ya está guardada en este dispositivo. */
export async function checkHuman(): Promise<boolean> { if (!canHuman()) return false; try { saved = !!loose || !!(await (await caches.open(VOICE_PACK.store)).match(VOICE_PACK.base + VOICE_PACK.files[0][0])); } catch { saved = false; } tell(); return saved; }

interface Reply { id: number; wave?: Float32Array; took?: number; failed?: string }
let worker: Worker | null = null, nth = 0, idle = 0, rate = 0.4; const waits = new Map<number, (r: Reply) => void>();
const close = () => { worker?.terminate(); worker = null; for (const [id, f] of waits) f({ id, failed: "cerrada" }); waits.clear(); };
function ask(msg: { ids?: number[]; scales?: [number, number, number]; model?: ArrayBuffer }): Promise<Reply> {
  // Ocupa memoria: si nadie habla en tres minutos, se suelta.
  clearTimeout(idle); idle = window.setTimeout(close, 180_000);
  if (!worker) { worker = new Worker(new URL("./voiceWorker.ts", import.meta.url), { type: "module" }); worker.onmessage = (e: MessageEvent<Reply>) => { waits.get(e.data.id)?.(e.data); waits.delete(e.data.id); }; worker.onerror = close; if (loose && !msg.model) msg = { ...msg, model: loose }; }
  const id = ++nth; return new Promise(ok => { waits.set(id, ok); worker!.postMessage({ id, ...msg }); });
}
/** Baja la voz, la revisa y la deja lista. */
export async function fetchHuman(tick: (share: number) => void): Promise<void> {
  const [file, size] = VOICE_PACK.files[0], url = VOICE_PACK.base + file, r = await fetch(url); if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`); void navigator.storage?.persist?.().catch(() => false);
  const reader = r.body.getReader(), all = new Uint8Array(size); let got = 0; for (;;) { const { done, value } = await reader.read(); if (done) break; if (got + value.length > size) throw new Error("tamaño inesperado"); all.set(value, got); got += value.length; tick((got / size) * 0.97); } if (got !== size) throw new Error("llegó cortada");
  loose = null; try { await (await caches.open(VOICE_PACK.store)).put(url, new Response(new Blob([all]), { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(size) } })); } catch { loose = all.buffer; }
  close(); const a = await ask({ model: all.buffer }); if (a.failed) { loose = null; await checkHuman(); throw new Error(a.failed); } broken = false; saved = true; tick(1); tell();
}
export async function dropHuman(): Promise<void> { close(); loose = null; kept.clear(); try { await caches.delete(VOICE_PACK.store); } catch { /* ya no estaba */ } saved = false; tell(); }
/** La va cargando, para que conteste sin espera. */
export const warmHuman = () => { if (humanReady()) void ask({}).then(r => { if (r.failed && r.failed !== "cerrada") { broken = true; tell(); } }); };

let ctx: AudioContext | null = null;
const audio = () => { ctx ??= new AudioContext(); if (ctx.state !== "running") void ctx.resume(); return ctx; };
// El navegador solo deja sonar después de un toque.
if (typeof document !== "undefined") document.addEventListener("pointerup", () => { if (humanReady()) audio(); });

/** Lo último que se dijo queda hecho: repetirlo no espera. */
const kept = new Map<string, { wave: Float32Array; took: number }>();
/** Quita el silencio de las puntas y suaviza los bordes para que no haga clic. */
export function trim(w: Float32Array): Float32Array {
  let a = 0, b = w.length - 1; while (a < b && Math.abs(w[a]) < 0.012) a++; while (b > a && Math.abs(w[b]) < 0.012) b--;
  const pad = Math.round(HZ * 0.03), out = w.slice(Math.max(0, a - pad), Math.min(w.length, b + pad * 2)), edge = Math.min(Math.round(HZ * 0.008), out.length >> 1);
  let top = 0; for (const x of out) top = Math.max(top, Math.abs(x)); const k = top > 0.05 ? Math.min(3, 0.89 / top) : 1;
  for (let i = 0; i < out.length; i++) out[i] *= k * Math.min(1, i / edge, (out.length - 1 - i) / edge); return out;
}
/** Dice un texto (ya pasado por `spoken`). `lost` avisa que no pudo empezar, para usar la voz del sistema. Devuelve cómo callarla. */
export function humanSay(text: string, who: MascotId, speed: number, on: { start: () => void; end: () => void; lost: () => void }): () => void {
  const list = phrases(text), w = WHO[who], c = audio(), out = c.createGain(), nodes: AudioBufferSourceNode[] = []; out.connect(c.destination);
  let over = false, begun = false, at = 0, t = 0; const finish = (f?: () => void) => { if (over) return; over = true; clearTimeout(slow); clearTimeout(t); f?.(); };
  const slow = window.setTimeout(() => { if (!begun) finish(on.lost); }, 9000);
  const left = list.map((_, i) => list.slice(i).reduce((n, p) => n + p.text.length / 14, 0) / speed);
  void (async () => {
    const queue: { wave: Float32Array; rest: number }[] = []; let ahead = 0;
    const play = (q: { wave: Float32Array; rest: number }) => {
      const b = c.createBuffer(1, q.wave.length, HZ); b.copyToChannel(q.wave as Float32Array<ArrayBuffer>, 0); const n = c.createBufferSource(); n.buffer = b; n.playbackRate.value = w.tone; n.connect(out); nodes.push(n);
      at = Math.max(at, c.currentTime + 0.04); n.start(at); if (!begun) { begun = true; on.start(); } at += q.wave.length / HZ / w.tone + q.rest / speed;
    };
    for (let i = 0; i < list.length; i++) {
      const key = `${who}|${speed}|${list[i].text}`; let got = kept.get(key);
      if (!got) { const r = await ask({ ids: ids(phones(list[i].text)), scales: [w.life, (w.pace * w.tone) / speed, 0.8] }); if (over) return; if (!r.wave) { if (!begun) finish(() => { broken = r.failed !== "cerrada"; tell(); on.lost(); }); else break; return; } got = { wave: trim(r.wave), took: r.took ?? 0 }; rate = rate * 0.6 + (got.took / 1000 / (r.wave.length / HZ)) * 0.4; kept.set(key, got); if (kept.size > 24) kept.delete(kept.keys().next().value!); }
      if (over) return; const q = { wave: got.wave, rest: list[i].rest }; ahead += q.wave.length / HZ;
      // En un teléfono lento se junta un poco antes de empezar: mejor esperar un momento que hablar a tirones.
      if (begun) play(q); else { queue.push(q); if (i === list.length - 1 || ahead >= (rate - 0.85) * (left[i + 1] ?? 0) * 1.2) queue.splice(0).forEach(play); }
    }
    if (over) return; t = window.setTimeout(() => finish(on.end), Math.max(0, (at - c.currentTime) * 1000) + 40);
  })();
  return () => finish(() => { out.gain.setTargetAtTime(0, c.currentTime, 0.02); setTimeout(() => { nodes.forEach(n => { try { n.stop(); } catch { /* no empezó */ } }); out.disconnect(); }, 120); });
}
