import type { Score } from "./api";
import { VIDEO_KIT } from "./videoKit";

/** Página aislada que dibuja la escena. Corre en un iframe sin acceso a Mon IA.
 *  Con relay=false la graba ella misma (sin sonido). Con relay=true envía cada cuadro a la app, que lo graba junto con el sonido. */
export interface Caption { t: number; d: number; text: string }
/** base: segundos para los que se escribió la escena (8 o 15). Si la voz alarga el video, la animación se estira. */
export function videoRecorderHtml(code: string, W: number, H: number, seconds: number, relay = false, images: string[] = [], captions: Caption[] = [], base = 8) {
  const safe = JSON.stringify(code).replace(/</g, "\\u003c");
  const caps = JSON.stringify(captions.slice(0, 8).map(c => ({ t: +c.t || 0, d: +c.d || 0, text: String(c.text).slice(0, 220) }))).replace(/</g, "\\u003c");
  const imgs = JSON.stringify(images.filter(u => /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u))).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{width:100%;height:100%;object-fit:contain;display:block}</style></head><body><canvas id="c" width="${W}" height="${H}"></canvas><script>
const W=${W},H=${H},SECS=${seconds},BASE=${Math.max(1, Math.round(base))},FPS=30,RELAY=${relay ? "true" : "false"};const c=document.getElementById("c");const ctx=c.getContext("2d");
const rand=n=>{const x=Math.sin((n|0)*12.9898+78.233)*43758.5453;return x-Math.floor(x)};
const send=m=>parent.postMessage(Object.assign({monStudio:1},m),"*");
${VIDEO_KIT}
let draw;try{draw=new Function("ctx","t","W","H","rand","img","K",${safe});}catch(e){send({type:"error",message:String(e&&e.message||e)});}
const img=${imgs}.map(s=>{const i=new Image();i.src=s;return i});
// Subtítulos de las voces: abajo, en una banda semitransparente, con aparición suave.
const CAPS=${caps};
const caption=t=>{const c=CAPS.find(x=>t>=x.t&&t<x.t+x.d+.15);if(!c)return;const a=Math.min(1,(t-c.t)/.15,(c.t+c.d+.15-t)/.15);
 const fs=Math.round(Math.min(W,H)*.045);ctx.save();ctx.globalAlpha=Math.max(0,a);ctx.font="600 "+fs+"px system-ui,-apple-system,Segoe UI,Roboto,sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
 const maxW=W*.86;const words=c.text.split(" ");const lines=[];let cur="";for(const w of words){const n=cur?cur+" "+w:w;if(ctx.measureText(n).width>maxW&&cur){lines.push(cur);cur=w}else cur=n}if(cur)lines.push(cur);
 const lh=fs*1.3;const show=lines.slice(-3);const bw=Math.min(W*.94,Math.max(...show.map(l=>ctx.measureText(l).width))+fs*1.2);const bh=show.length*lh+fs*.6;const y0=H*.9-bh;
 ctx.fillStyle="rgba(0,0,0,.55)";if(ctx.roundRect){ctx.beginPath();ctx.roundRect((W-bw)/2,y0,bw,bh,fs*.4);ctx.fill()}else ctx.fillRect((W-bw)/2,y0,bw,bh);
 ctx.fillStyle="#fff";ctx.shadowColor="rgba(0,0,0,.6)";ctx.shadowBlur=4;show.forEach((l,i)=>ctx.fillText(l,W/2,y0+fs*.3+lh*(i+.5)));ctx.restore()};
// La escena está escrita para BASE segundos: si la voz alarga el video, la animación se estira para cubrirlo todo (sin final en negro).
const SCALE=SECS>BASE?BASE/SECS:1;
let fails=0;const frame=rt=>{const t=rt*SCALE;try{ctx.save();K.begin(ctx,t,W,H);draw(ctx,t,W,H,rand,img,K);ctx.restore();}catch(e){fails++;try{ctx.restore()}catch(_){}if(fails===1)console.warn(e);}try{POST(ctx,t,W,H)}catch(_){}try{caption(rt)}catch(_){}};
// Prueba previa: 5 cuadros antes de grabar. Si la escena da error o se ve de un solo color, se avisa para corregirla.
const check=()=>{let err="",bad=0;for(const t of[.025,.25,.5,.75,.975].map(k=>k*BASE)){try{ctx.save();K.begin(ctx,t,W,H);draw(ctx,t,W,H,rand,img,K);ctx.restore();}catch(e){bad++;if(!err)err=String(e&&e.message||e).slice(0,300);try{ctx.restore()}catch(_){}}}
 let lo=[255,255,255],hi=[0,0,0];try{for(let i=0;i<64;i++){const p=ctx.getImageData((i%8+.5)*W/8|0,((i/8|0)+.5)*H/8|0,1,1).data;for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}}}catch(_){return ""}
 if(bad>=2)return err;return Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])<10?"La escena se ve vacía: toda la pantalla queda de un solo color.":""};
const go=()=>{
if(draw){const problem=check();if(problem){send({type:"check",message:problem});return;}}
if(draw&&RELAY){frame(0);let started=false;
const push=()=>{createImageBitmap(c).then(b=>parent.postMessage({monStudio:1,type:"frame",bmp:b},"*",[b])).catch(()=>{})};
window.addEventListener("message",e=>{if(e.source!==parent||!e.data||e.data.monStudio!==1||e.data.type!=="go"||started)return;started=true;
const t0=performance.now();let last=-1;const iv=setInterval(()=>{const t=(performance.now()-t0)/1000;
if(t>=SECS){frame(SECS);push();clearInterval(iv);setTimeout(()=>send({type:"end",bad:fails>FPS*SECS*0.5}),150);return;}
frame(t);push();const s=Math.floor(t);if(s!==last){last=s;send({type:"progress",t:s})}},1000/FPS);});
send({type:"ready"});}
else if(draw){frame(0);
const types=["video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];
const mime=types.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||"";
if(!window.MediaRecorder||!c.captureStream){send({type:"error",message:"recorder"});}else{
const stream=c.captureStream(FPS);const rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:6000000}:{videoBitsPerSecond:6000000});const chunks=[];
rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
rec.onstop=()=>{const type=(rec.mimeType||mime||"video/webm").split(";")[0];if(fails>FPS*SECS*0.5){send({type:"error",message:"draw"});return;}send({type:"done",blob:new Blob(chunks,{type}),mime:type});};
rec.start(500);const t0=performance.now();let last=-1;
const tick=()=>{const t=(performance.now()-t0)/1000;if(t>=SECS){frame(SECS);clearInterval(iv);setTimeout(()=>rec.stop(),120);return;}frame(t);const s=Math.floor(t);if(s!==last){last=s;send({type:"progress",t:s})}};
const iv=setInterval(tick,1000/FPS);}}};
// Las fotos adjuntas se cargan antes de grabar el primer cuadro (si una falla, la escena sigue sin ella).
Promise.all(img.map((i,k)=>(i.decode?i.decode():Promise.resolve()).catch(()=>{const cv=document.createElement("canvas");cv.width=cv.height=1;img[k]=cv;}))).then(go);
</script></body></html>`;
}

/** Formato de grabación con sonido que admite este navegador. */
export function videoMimeWithAudio() {
  const types = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return types.find(t => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

const SR = 44100;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Instrumentos con sonido real (muestras grabadas). Los nombres viejos se traducen al más parecido. */
export const SAMPLED = ["piano", "epiano", "guitar", "eguitar", "bass", "strings", "violin", "cello", "pizzicato", "marimba", "vibraphone", "harp", "flute", "trumpet", "sax", "brass", "choir", "pad", "organ", "accordion", "bell", "synth", "timpani"];
const ALIAS: Record<string, string> = { lead: "synth", pluck: "guitar" };
const SUSTAIN = new Set(["strings", "violin", "cello", "flute", "trumpet", "sax", "brass", "choir", "pad", "organ", "accordion", "synth"]);
const DRY = new Set(["bass", "drums", "timpani"]);
const PAN: Record<string, number> = { piano: -0.08, epiano: 0.15, guitar: -0.3, eguitar: 0.3, bass: 0, strings: -0.2, violin: -0.35, cello: 0.3, pizzicato: 0.25, marimba: 0.1, vibraphone: -0.25, harp: 0.35, flute: 0.3, trumpet: -0.2, sax: 0.2, brass: 0.15, choir: 0, pad: 0, organ: -0.15, accordion: 0.2, bell: 0.3, synth: -0.1, timpani: 0, drums: 0 };
const instrumentOf = (name: string) => { const k = ALIAS[name] ?? name; return SAMPLED.includes(k) || k === "drums" ? k : "piano"; };

type Sample = { buf: AudioBuffer; start: number };
const bank = new Map<string, Promise<Map<number, Sample> | null>>();

/** Carga una vez las muestras de un instrumento. Si falla, se usa el sonido sintetizado. */
function loadInstrument(key: string): Promise<Map<number, Sample> | null> {
  let p = bank.get(key);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`/sounds/${key}.json`); if (!res.ok) return null;
        const data = await res.json() as Record<string, string>;
        const dec = new OfflineAudioContext(1, 1, SR); const out = new Map<number, Sample>();
        await Promise.all(Object.entries(data).map(async ([m, b64]) => {
          try {
            const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            const buf = await dec.decodeAudioData(bytes.buffer);
            const d = buf.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.002) i++;
            out.set(Number(m), { buf, start: Math.max(0, i - 40) / buf.sampleRate });
          } catch { /* se salta esa nota */ }
        }));
        return out.size ? out : null;
      } catch { return null; }
    })();
    bank.set(key, p);
    void p.then(x => { if (!x) bank.delete(key); });
  }
  return p;
}

function noiseBuffer(ac: BaseAudioContext, secs: number) {
  const b = ac.createBuffer(1, Math.ceil(SR * secs), SR); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function env(g: GainNode, t: number, peak: number, a: number, d: number, s: number, end: number, r: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(peak * s, t + a, d / 3);
  g.gain.setValueAtTime(peak * s, Math.max(t + a, end));
  g.gain.setTargetAtTime(0.0001, Math.max(t + a, end), r / 3);
}

/** Nota con muestra real: busca la grabación más cercana y la afina. */
function playSample(ac: BaseAudioContext, out: AudioNode, key: string, samples: Map<number, Sample>, t: number, dur: number, midi: number, vel: number) {
  let best = 0; let bestD = 1e9;
  for (const m of samples.keys()) { const d = Math.abs(m - midi); if (d < bestD) { bestD = d; best = m; } }
  const smp = samples.get(best); if (!smp) return;
  const src = ac.createBufferSource(); src.buffer = smp.buf; src.playbackRate.value = Math.pow(2, (midi - best) / 12);
  const g = ac.createGain(); src.connect(g); g.connect(out);
  const sustain = SUSTAIN.has(key);
  const peak = Math.pow(vel, 1.4) * (key === "bass" ? 1.1 : key === "timpani" ? 1 : 0.8);
  const atk = sustain ? (key === "pad" || key === "choir" || key === "strings" ? 0.06 : 0.02) : 0.003;
  const rel = sustain ? (key === "pad" ? 0.7 : 0.25) : (key === "piano" || key === "harp" || key === "vibraphone" || key === "bell" ? 0.5 : 0.18);
  const avail = (smp.buf.duration - smp.start) / src.playbackRate.value;
  if (sustain && dur + rel > avail - 0.1) { src.loop = true; src.loopStart = Math.min(smp.buf.duration - 0.6, smp.start + 0.6); src.loopEnd = Math.min(smp.buf.duration - 0.2, smp.start + 2.2); }
  const end = t + dur;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + atk);
  g.gain.setValueAtTime(peak, Math.max(t + atk, end)); g.gain.setTargetAtTime(0.0001, Math.max(t + atk, end), rel / 3);
  src.start(t, smp.start); src.stop(end + rel * 2 + 0.05);
}

/** Batería sintetizada con cuerpo: bombo, caja, toms, platillos. */
function playDrum(ac: BaseAudioContext, out: AudioNode, t: number, midi: number, vel: number, noise: AudioBuffer) {
  const g = ac.createGain(); g.connect(out);
  const tone = (f0: number, f1: number, len: number, amp: number, type: OscillatorType = "sine") => {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6);
    const og = ac.createGain(); og.gain.setValueAtTime(amp, t); og.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(og); og.connect(g); o.start(t); o.stop(t + len + 0.05);
  };
  const hiss = (type: BiquadFilterType, freq: number, q: number, len: number, amp: number) => {
    const n = ac.createBufferSource(); n.buffer = noise; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const ng = ac.createGain(); ng.gain.setValueAtTime(amp, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + len); n.connect(f); f.connect(ng); ng.connect(g);
    n.start(t, Math.random() * 1.2); n.stop(t + len + 0.05);
  };
  g.gain.value = vel;
  if (midi === 35 || midi === 36) { tone(160, 45, 0.45, 1.1); hiss("lowpass", 3000, 0.7, 0.02, 0.25); }
  else if (midi === 38 || midi === 40) { tone(230, 160, 0.14, 0.45, "triangle"); hiss("bandpass", 2200, 0.6, 0.2, 0.7); hiss("highpass", 6000, 0.7, 0.12, 0.25); }
  else if (midi === 37 || midi === 39) { hiss("bandpass", 1500, 1.2, 0.12, 0.8); }
  else if (midi === 41 || midi === 43 || midi === 45 || midi === 47 || midi === 48 || midi === 50) { const f = 70 + (midi - 41) * 16; tone(f * 1.6, f, 0.4, 0.8); hiss("lowpass", 1500, 0.7, 0.05, 0.15); }
  else if (midi === 49 || midi === 57 || midi === 52 || midi === 55) { hiss("highpass", 4500, 0.5, 1.8, 0.35); hiss("bandpass", 9000, 0.8, 1.2, 0.2); }
  else if (midi === 51 || midi === 59 || midi === 53) { hiss("bandpass", 7500, 2, 0.7, 0.2); tone(4200, 4100, 0.6, 0.05, "square"); }
  else if (midi === 46) { hiss("highpass", 7500, 0.6, 0.35, 0.28); }
  else if (midi === 54 || midi === 70 || midi === 69) { hiss("highpass", 6000, 0.6, 0.08, 0.3); }
  else if (midi === 56) { tone(800, 780, 0.3, 0.2, "square"); }
  else { hiss("highpass", 8000, 0.7, 0.06, 0.2); }
}

/** Respaldo sintetizado por si no cargan las muestras. */
function playSynth(ac: BaseAudioContext, out: AudioNode, key: string, t: number, dur: number, midi: number, vel: number) {
  const f = mtof(midi); const g = ac.createGain(); g.connect(out);
  const osc = (type: OscillatorType, freq: number, detune = 0, dest: AudioNode = g) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; o.connect(dest); o.start(t); o.stop(t + dur + 2); return o; };
  const v = vel * 0.32; const end = t + dur;
  if (key === "bass") { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.connect(g); osc("sawtooth", f, 0, lp); osc("sine", f / 2, 0); env(g, t, v * 1.2, 0.005, 0.2, 0.7, end, 0.08); return; }
  if (SUSTAIN.has(key)) { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2000; lp.connect(g); osc("sawtooth", f, -9, lp); osc("sawtooth", f, 9, lp); env(g, t, v * 0.45, 0.12, 0.4, 0.85, end, 0.4); return; }
  osc("triangle", f); const h = ac.createGain(); h.gain.value = 0.18; h.connect(g); osc("sine", f * 2, 0, h); env(g, t, v, 0.004, Math.min(1.6, 0.4 + 120 / f), 0.18, end, 0.35);
}

function reverbImpulse(ac: BaseAudioContext, secs = 2.4) {
  const b = ac.createBuffer(2, Math.ceil(SR * secs), SR);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2) * (i < SR * 0.012 ? i / (SR * 0.012) : 1); }
  return b;
}

type Mix = { ac: OfflineAudioContext; master: GainNode; rev: ConvolverNode; noise: AudioBuffer };
function makeMix(seconds: number, fadeOut: number): Mix {
  const ac = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const master = ac.createGain(); master.gain.value = 0.85;
  if (fadeOut > 0) { master.gain.setValueAtTime(0.85, Math.max(0, seconds - fadeOut)); master.gain.linearRampToValueAtTime(0.0001, seconds); }
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.2;
  master.connect(comp); comp.connect(ac.destination);
  const rev = ac.createConvolver(); rev.buffer = reverbImpulse(ac); const wet = ac.createGain(); wet.gain.value = 0.2; rev.connect(wet); wet.connect(master);
  return { ac, master, rev, noise: noiseBuffer(ac, 3) };
}

async function scheduleScore(mx: Mix, score: Score, limitSecs: number) {
  const { ac, master, rev, noise } = mx;
  const spb = 60 / score.bpm; const totalBeats = score.bars * 4;
  const keys = [...new Set(score.tracks.map(tr => instrumentOf(tr.instrument)).filter(k => k !== "drums"))];
  // Instrumentos grabados: si alguno no cargó (red lenta), se intenta otra vez antes de usar el sonido sintetizado.
  const once = async (k: string) => (await loadInstrument(k)) ?? (await new Promise(r => setTimeout(r, 600)), await loadInstrument(k));
  const loaded = new Map(await Promise.all(keys.map(async k => [k, await once(k)] as const)));
  let count = 0;
  for (const tr of score.tracks) {
    const key = instrumentOf(tr.instrument); const samples = loaded.get(key) ?? null;
    const bus = ac.createGain(); bus.gain.value = tr.volume;
    let dest: AudioNode = bus;
    if (typeof ac.createStereoPanner === "function") { const pan = ac.createStereoPanner(); pan.pan.value = PAN[key] ?? 0; bus.connect(pan); dest = pan; }
    dest.connect(master); if (!DRY.has(key)) { const send = ac.createGain(); send.gain.value = SUSTAIN.has(key) ? 0.9 : 0.6; dest.connect(send); send.connect(rev); }
    const span = tr.loop > 0 ? tr.loop : totalBeats;
    for (let off = 0; off < totalBeats; off += span) {
      for (const n of tr.notes) {
        const beat = off + n[0]; if (beat >= totalBeats || (tr.loop > 0 && n[0] >= span)) continue;
        const t = beat * spb + 0.05; if (t >= limitSecs) continue;
        if (++count > 6000) break;
        const dur = Math.max(0.05, n[1] * spb);
        if (key === "drums") playDrum(ac, bus, t, n[2], n[3], noise);
        else if (samples) playSample(ac, bus, key, samples, t, dur, n[2], n[3]);
        else playSynth(ac, bus, key, t, dur, n[2], n[3]);
      }
      if (tr.loop <= 0) break;
    }
  }
}

/** Compone la partitura sin conexión, con instrumentos reales, y devuelve un WAV estéreo. */
export async function renderScore(score: Score): Promise<{ blob: Blob; seconds: number }> {
  const seconds = Math.min(90, score.bars * 4 * (60 / score.bpm) + 2.5);
  const mx = makeMix(seconds, 0);
  await scheduleScore(mx, score, seconds);
  const buf = await mx.ac.startRendering();
  return { blob: wavBlob(buf), seconds };
}

export type Sfx = { t: number; d: number; type: string; vol: number };
export type Soundtrack = { music?: Score | null; sfx?: Sfx[] };

/** Efectos de sonido hechos al momento. */
function playSfx(mx: Mix, fx: Sfx) {
  const { ac, master, rev, noise } = mx;
  const t = Math.max(0, fx.t); const d = Math.max(0.05, fx.d); const vol = Math.min(1, Math.max(0.05, fx.vol));
  const g = ac.createGain(); g.gain.value = vol; g.connect(master); const send = ac.createGain(); send.gain.value = 0.35; g.connect(send); send.connect(rev);
  const noiseSrc = (type: BiquadFilterType, freq: number, q = 0.7) => { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const ng = ac.createGain(); n.connect(f); f.connect(ng); ng.connect(g); n.start(t, Math.random() * 2); n.stop(t + d + 1.5); return { f, ng }; };
  const tone = (type: OscillatorType, f0: number, f1: number, start: number, len: number, amp: number) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, start); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + len); const og = ac.createGain(); og.gain.setValueAtTime(0.0001, start); og.gain.linearRampToValueAtTime(amp, start + 0.005); og.gain.exponentialRampToValueAtTime(0.0001, start + len); o.connect(og); og.connect(g); o.start(start); o.stop(start + len + 0.05); };
  const swell = (ng: GainNode, amp: number, a: number, r: number) => { ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(amp, t + a); ng.gain.setValueAtTime(amp, Math.max(t + a, t + d - r)); ng.gain.linearRampToValueAtTime(0.0001, t + d); };
  let rnd = Math.floor(t * 1000) + 7; const r = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
  switch (fx.type) {
    case "whoosh": { const { f, ng } = noiseSrc("bandpass", 400, 1.4); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3200, t + d * 0.6); f.frequency.exponentialRampToValueAtTime(500, t + d); swell(ng, 0.9, d * 0.55, d * 0.4); break; }
    case "boom": case "explosion": { tone("sine", 90, 30, t, Math.max(1.2, d), 1.2); const { f, ng } = noiseSrc("lowpass", 900); f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(120, t + 1.2); ng.gain.setValueAtTime(1, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(1.4, d)); break; }
    case "thunder": { const { f, ng } = noiseSrc("lowpass", 600); f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(90, t + d); ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(1.1, t + 0.03); for (let k = 1; k < 5; k++) ng.gain.setTargetAtTime(0.4 + r() * 0.6, t + k * d / 6, 0.05); ng.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.8); tone("sine", 70, 35, t, d, 0.7); break; }
    case "rumble": case "hum": case "engine": { const { ng } = noiseSrc("lowpass", fx.type === "rumble" ? 140 : 260); swell(ng, 1.2, 0.4, 0.5); const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = fx.type === "rumble" ? 42 : 70; const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 220; const og = ac.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.3, t + 0.4); og.gain.setValueAtTime(0.3, t + Math.max(0.4, d - 0.5)); og.gain.linearRampToValueAtTime(0.0001, t + d); o.connect(lp); lp.connect(og); og.connect(g); o.start(t); o.stop(t + d + 0.1); break; }
    case "wind": { const { f, ng } = noiseSrc("bandpass", 600, 0.9); for (let k = 0; k <= 6; k++) f.frequency.linearRampToValueAtTime(400 + r() * 700, t + (d * k) / 6); swell(ng, 0.8, Math.min(1, d / 3), Math.min(1, d / 3)); break; }
    case "rain": { const { ng } = noiseSrc("highpass", 2500, 0.5); swell(ng, 0.45, 0.5, 0.6); const { ng: n2 } = noiseSrc("bandpass", 900, 0.6); swell(n2, 0.25, 0.5, 0.6); break; }
    case "waves": case "water": { const { f, ng } = noiseSrc("lowpass", 700); ng.gain.setValueAtTime(0.0001, t); const per = 2.6; for (let k = 0; k * per < d; k++) { ng.gain.linearRampToValueAtTime(0.9, t + k * per + per * 0.45); ng.gain.linearRampToValueAtTime(0.15, t + (k + 1) * per); f.frequency.linearRampToValueAtTime(1400, t + k * per + per * 0.45); f.frequency.linearRampToValueAtTime(500, t + (k + 1) * per); } ng.gain.linearRampToValueAtTime(0.0001, t + d); break; }
    case "splash": { const { f, ng } = noiseSrc("bandpass", 1200, 0.8); f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.6); ng.gain.setValueAtTime(1, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.7, d)); break; }
    case "crackle": case "fire": { const { ng } = noiseSrc("lowpass", 500); swell(ng, 0.35, 0.3, 0.4); const n = Math.min(80, Math.round(d * 14)); for (let k = 0; k < n; k++) tone("square", 1500 + r() * 3000, 800, t + r() * d, 0.012, 0.2 + r() * 0.3); break; }
    case "sparkle": case "magic": { const n = Math.min(40, Math.max(4, Math.round(d * 9))); for (let k = 0; k < n; k++) { const f0 = 1800 + r() * 3400; tone("sine", f0, f0 * 1.01, t + (k / n) * d, 0.5, 0.18); } break; }
    case "chirp": case "birds": { const n = Math.min(24, Math.max(2, Math.round(d * 2.5))); for (let k = 0; k < n; k++) { const s = t + r() * d; for (let j = 0; j < 3; j++) tone("sine", 2600 + r() * 1600, 3800 + r() * 1200, s + j * 0.07, 0.06, 0.18); } break; }
    case "laser": { tone("square", 1800, 180, t, Math.min(0.6, d), 0.25); tone("sawtooth", 1200, 120, t, Math.min(0.6, d), 0.15); break; }
    case "pop": { tone("sine", 700, 140, t, 0.15, 0.9); break; }
    case "click": case "step": { const { f, ng } = noiseSrc("bandpass", fx.type === "step" ? 400 : 2500, 1.5); f.Q.value = 1.5; ng.gain.setValueAtTime(0.9, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); break; }
    case "rise": { tone("sawtooth", 120, 1400, t, d, 0.18); const { f, ng } = noiseSrc("bandpass", 500, 1); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(6000, t + d); swell(ng, 0.6, d * 0.9, 0.05); break; }
    case "chime": case "ding": { for (const [m, k] of [[84, 0], [88, 0.12], [91, 0.24]] as const) { const f0 = mtof(m); tone("sine", f0, f0, t + k, 1.6, 0.35); tone("sine", f0 * 2.76, f0 * 2.76, t + k, 0.6, 0.08); } break; }
    default: { const { ng } = noiseSrc("bandpass", 800); ng.gain.setValueAtTime(0.6, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.4); }
  }
}

/** Banda sonora de un video: música y efectos, con salida suave al final. */
export async function renderSoundtrack(st: Soundtrack, seconds: number): Promise<AudioBuffer> {
  const mx = makeMix(seconds, 0.7);
  if (st.music) { const bus = mx.ac.createGain(); bus.gain.value = 0.75; bus.connect(mx.master); await scheduleScore({ ...mx, master: bus }, st.music, seconds); }
  for (const fx of (st.sfx ?? []).slice(0, 24)) if (fx.t < seconds) playSfx(mx, fx);
  return mx.ac.startRendering();
}

/** Coloca las voces una tras otra (sin encimarse) y calcula cuánto dura el video: 8 s, o más si la voz lo necesita (máx. 15). */
export function placeVoices(lines: { t: number; dur: number }[], base = 8, max = 15): { starts: number[]; seconds: number } {
  const starts: number[] = []; let end = 0;
  for (const l of lines) { const st = Math.max(l.t, end ? end + 0.25 : 0.3); starts.push(st); end = st + l.dur; }
  return { starts, seconds: Math.min(max, Math.max(base, Math.ceil((end + 0.8) * 2) / 2)) };
}
/**
 * Mezcla la música y efectos con las voces para que se escuchen claras: la música baja mientras alguien habla,
 * la voz pasa por un filtro de graves y un compresor, y todo termina con un limitador.
 */
export async function mixWithVoices(bed: AudioBuffer | null, voices: { start: number; buf: AudioBuffer; rate?: number }[], seconds: number): Promise<AudioBuffer> {
  const ac = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -3; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.1; limiter.knee.value = 0;
  const out = ac.createGain(); out.gain.value = 0.82; limiter.connect(out); out.connect(ac.destination); // margen: nunca llega a saturar
  if (bed) {
    const g = ac.createGain(); const base = 0.85; const duck = 0.28; g.gain.setValueAtTime(base, 0);
    for (const v of voices) {
      const a = Math.max(0, v.start - 0.2); const b = v.start + v.buf.duration / (v.rate ?? 1) + 0.15;
      g.gain.setValueAtTime(base, a); g.gain.linearRampToValueAtTime(duck, a + 0.2); g.gain.setValueAtTime(duck, b); g.gain.linearRampToValueAtTime(base, b + 0.35);
    }
    const src = ac.createBufferSource(); src.buffer = bed; src.connect(g); g.connect(limiter); src.start(0);
  }
  const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 90;
  const presence = ac.createBiquadFilter(); presence.type = "peaking"; presence.frequency.value = 3000; presence.gain.value = 3; presence.Q.value = 0.8;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.15;
  const vg = ac.createGain(); vg.gain.value = 1.15;
  hp.connect(presence); presence.connect(comp); comp.connect(vg); vg.connect(limiter);
  for (const v of voices) {
    // Normaliza cada frase para que todas suenen al mismo volumen.
    let peak = 0; for (let c = 0; c < v.buf.numberOfChannels; c++) { const d = v.buf.getChannelData(c); for (let i = 0; i < d.length; i += 4) peak = Math.max(peak, Math.abs(d[i])); }
    const norm = ac.createGain(); norm.gain.value = peak > 0.01 ? Math.min(4, 0.8 / peak) : 1;
    const src = ac.createBufferSource(); src.buffer = v.buf; if (v.rate) src.playbackRate.value = v.rate;
    src.connect(norm); norm.connect(hp); src.start(Math.min(v.start, seconds - 0.1));
  }
  return ac.startRendering();
}

function wavBlob(buf: AudioBuffer) {
  const ch = buf.numberOfChannels; const len = buf.length; const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); data.setUint32(4, 36 + len * ch * 2, true); w(8, "WAVE"); w(12, "fmt "); data.setUint32(16, 16, true); data.setUint16(20, 1, true);
  data.setUint16(22, ch, true); data.setUint32(24, buf.sampleRate, true); data.setUint32(28, buf.sampleRate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  w(36, "data"); data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let peak = 0; for (const c of chans) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(c[i]));
  const k = peak > 0.01 ? 0.9 / peak : 1;
  let o = 44; for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, chans[c][i] * k)); data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([data], { type: "audio/wav" });
}
