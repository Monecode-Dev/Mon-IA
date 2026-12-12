import type { Score } from "./api";

/** Página aislada que dibuja la escena y la graba como video. Corre en un iframe sin acceso a Mon IA. */
export function videoRecorderHtml(code: string, W: number, H: number, seconds: number) {
  const safe = JSON.stringify(code).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{width:100%;height:100%;object-fit:contain;display:block}</style></head><body><canvas id="c" width="${W}" height="${H}"></canvas><script>
const W=${W},H=${H},SECS=${seconds},FPS=30;const c=document.getElementById("c");const ctx=c.getContext("2d");
const rand=n=>{const x=Math.sin((n|0)*12.9898+78.233)*43758.5453;return x-Math.floor(x)};
const send=m=>parent.postMessage(Object.assign({monStudio:1},m),"*");
let draw;try{draw=new Function("ctx","t","W","H","rand",${safe});}catch(e){send({type:"error",message:String(e&&e.message||e)});}
let fails=0;const frame=t=>{try{ctx.save();draw(ctx,t,W,H,rand);ctx.restore();}catch(e){fails++;try{ctx.restore()}catch(_){}if(fails===1)console.warn(e);}};
if(draw){frame(0);
const types=["video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];
const mime=types.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||"";
if(!window.MediaRecorder||!c.captureStream){send({type:"error",message:"recorder"});}else{
const stream=c.captureStream(FPS);const rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:6000000}:{videoBitsPerSecond:6000000});const chunks=[];
rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
rec.onstop=()=>{const type=(rec.mimeType||mime||"video/webm").split(";")[0];if(fails>FPS*SECS*0.5){send({type:"error",message:"draw"});return;}send({type:"done",blob:new Blob(chunks,{type}),mime:type});};
rec.start(500);const t0=performance.now();let last=-1;
const tick=()=>{const t=(performance.now()-t0)/1000;if(t>=SECS){frame(SECS);clearInterval(iv);setTimeout(()=>rec.stop(),120);return;}frame(t);const s=Math.floor(t);if(s!==last){last=s;send({type:"progress",t:s})}};
const iv=setInterval(tick,1000/FPS);}}
</script></body></html>`;
}

const SR = 44100;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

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

function playNote(ac: BaseAudioContext, out: AudioNode, instr: string, t: number, dur: number, midi: number, vel: number, noise: AudioBuffer) {
  const f = mtof(midi); const g = ac.createGain(); g.connect(out);
  const osc = (type: OscillatorType, freq: number, detune = 0, dest: AudioNode = g) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune; o.connect(dest); o.start(t); o.stop(t + dur + 2); return o; };
  const v = vel * 0.32;
  if (instr === "drums") {
    if (midi === 35 || midi === 36) { const o = ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); o.connect(g); o.start(t); o.stop(t + 0.5); env(g, t, vel * 0.9, 0.002, 0.25, 0.0001, t + 0.05, 0.2); return; }
    const n = ac.createBufferSource(); n.buffer = noise; const flt = ac.createBiquadFilter();
    if (midi === 38 || midi === 40 || midi === 39) { flt.type = "bandpass"; flt.frequency.value = 1800; flt.Q.value = 0.7; osc("triangle", 190, 0); env(g, t, vel * 0.55, 0.001, 0.12, 0.0001, t + 0.03, 0.12); }
    else if (midi === 49 || midi === 57) { flt.type = "highpass"; flt.frequency.value = 5000; env(g, t, vel * 0.3, 0.001, 1.2, 0.0001, t + 0.1, 1); }
    else { flt.type = "highpass"; flt.frequency.value = 7000; const open = midi === 46; env(g, t, vel * (open ? 0.22 : 0.16), 0.001, open ? 0.3 : 0.05, 0.0001, t + 0.01, open ? 0.25 : 0.04); }
    n.connect(flt); flt.connect(g); n.start(t, Math.random() * 0.5); n.stop(t + 1.4); return;
  }
  const end = t + dur;
  switch (instr) {
    case "bass": { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 2; lp.connect(g); osc("sawtooth", f, 0, lp); osc("sine", f / 2, 0); env(g, t, v * 1.2, 0.005, 0.2, 0.7, end, 0.08); break; }
    case "lead": { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(g); osc("square", f, -6, lp); osc("sawtooth", f, 6, lp); env(g, t, v * 0.6, 0.01, 0.2, 0.75, end, 0.15); break; }
    case "pad": case "strings": { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = instr === "pad" ? 1400 : 2400; lp.connect(g); osc("sawtooth", f, -9, lp); osc("sawtooth", f, 9, lp); if (instr === "pad") osc("triangle", f / 2, 0, lp); env(g, t, v * 0.45, instr === "pad" ? 0.35 : 0.12, 0.4, 0.85, end, instr === "pad" ? 0.8 : 0.35); break; }
    case "marimba": { osc("sine", f); const h = ac.createGain(); h.gain.value = 0.25; h.connect(g); osc("sine", f * 4, 0, h); env(g, t, v * 1.1, 0.002, Math.min(0.9, 0.25 + 60 / f), 0.0001, t + 0.02, 0.3); break; }
    case "bell": { osc("sine", f); const h = ac.createGain(); h.gain.value = 0.4; h.connect(g); osc("sine", f * 2.76, 0, h); osc("sine", f * 5.4, 0, h); env(g, t, v * 0.7, 0.002, 1.6, 0.0001, t + 0.02, 1.4); break; }
    case "pluck": { const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.4); lp.connect(g); osc("sawtooth", f, 0, lp); env(g, t, v * 0.8, 0.002, 0.35, 0.0001, t + 0.02, 0.25); break; }
    default: { osc("triangle", f); const h = ac.createGain(); h.gain.value = 0.18; h.connect(g); osc("sine", f * 2, 0, h); env(g, t, v, 0.004, Math.min(1.6, 0.4 + 120 / f), 0.18, end, 0.35); }
  }
}

function reverbImpulse(ac: BaseAudioContext, secs = 2.2) {
  const b = ac.createBuffer(2, Math.ceil(SR * secs), SR);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
  return b;
}

/** Sintetiza la partitura sin conexión y devuelve un WAV estéreo. */
export async function renderScore(score: Score): Promise<{ blob: Blob; seconds: number }> {
  const spb = 60 / score.bpm; const totalBeats = score.bars * 4;
  const seconds = Math.min(90, totalBeats * spb + 2.5);
  const ac = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const master = ac.createGain(); master.gain.value = 0.9;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ac.destination);
  const rev = ac.createConvolver(); rev.buffer = reverbImpulse(ac); const wet = ac.createGain(); wet.gain.value = 0.22; rev.connect(wet); wet.connect(master);
  const noise = noiseBuffer(ac, 2);
  let count = 0;
  for (const tr of score.tracks) {
    const bus = ac.createGain(); bus.gain.value = tr.volume; bus.connect(master); if (tr.instrument !== "bass" && tr.instrument !== "drums") bus.connect(rev);
    const span = tr.loop > 0 ? tr.loop : totalBeats;
    for (let off = 0; off < totalBeats; off += span) {
      for (const n of tr.notes) {
        const beat = off + n[0]; if (beat >= totalBeats || (tr.loop > 0 && n[0] >= span)) continue;
        if (++count > 6000) break;
        playNote(ac, bus, tr.instrument, beat * spb + 0.05, Math.max(0.05, n[1] * spb), n[2], n[3], noise);
      }
      if (tr.loop <= 0) break;
    }
  }
  const buf = await ac.startRendering();
  return { blob: wavBlob(buf), seconds };
}

function wavBlob(buf: AudioBuffer) {
  const ch = buf.numberOfChannels; const len = buf.length; const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); data.setUint32(4, 36 + len * ch * 2, true); w(8, "WAVE"); w(12, "fmt "); data.setUint32(16, 16, true); data.setUint16(20, 1, true);
  data.setUint16(22, ch, true); data.setUint32(24, buf.sampleRate, true); data.setUint32(28, buf.sampleRate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  w(36, "data"); data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let peak = 0; for (const c of chans) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(c[i]));
  const k = peak > 0.98 ? 0.98 / peak : 1;
  let o = 44; for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, chans[c][i] * k)); data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([data], { type: "audio/wav" });
}
