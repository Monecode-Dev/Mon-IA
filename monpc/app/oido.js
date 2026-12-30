// El oído: todo pasa dentro de la compu con Vosk. Va en su propia página porque el reconocedor necesita permisos que la app no debe tener.
import { DECOYS, PHRASES, called } from './orders.js'
const say = o => parent.postMessage({ ear: true, ...o }, location.origin)
let model, ctx, wake, free, keys; let mode = 'espera'; let past = []; let until = 0; let still = 0; let loud = 0; let floor = .004; let mute = false; let hits = 0; let since = 0
const clean = (t, g) => (t || '').replace(/\[unk\]/g, g === wakeWords ? 'zzz' : ' ').replace(/ +/g, ' ').trim(); const wakeWords = [...PHRASES, ...DECOYS]; let deaf = 0
const rec = (grammar, on) => { const r = grammar ? new model.KaldiRecognizer(16000, JSON.stringify([...new Set([...grammar, '[unk]'])])) : new model.KaldiRecognizer(16000); r.on('partialresult', m => on(clean(m.result.partial, grammar), true)); r.on('result', m => on(clean(m.result.text, grammar), false)); return r }
const go = m => { mode = m; say({ mode }) }
const listen = before => { until = Date.now() + 9000; still = 0; since = Date.now(); if (before) for (const b of past) free.acceptWaveformFloat(b.slice(), 16000); past = []; go('orden') }
const heardFree = (t, partial) => { if (mode === 'poderes') { if (!partial && t) say({ power: t, partial: false }); return } if (mode !== 'orden' && mode !== 'activo') return; if (partial) { if (t) { say({ partial: t }); still = 0; until = Math.max(until, Date.now() + 5000) } return } if (!t) return; if (mode === 'orden') { hits = 0; go('espera') } say({ text: t }) }
const heardWake = (t, partial) => { if (deaf) { if (!partial || Date.now() - deaf > 1500) deaf = 0; return } if (mode !== 'espera' || !t) return; if (!called(t)) { hits = 0; return } hits++; if (!partial || hits >= 2) { hits = 0; deaf = partial ? Date.now() : 0; if (partial) wake.retrieveFinalResult(); say({ wake: true }); listen(true) } }
const feed = b => {
  let e = 0; for (let i = 0; i < b.length; i++) e += b[i] * b[i]; e = Math.sqrt(e / b.length); floor = e < floor ? floor * .8 + e * .2 : Math.min(.03, floor * 1.004); const voice = e > Math.max(.006, floor * 2.6); say({ level: Math.min(1, e * 9) }); if (mute) { past = []; return }
  if (mode === 'espera') { past.push(b); if (past.length > 14) past.shift(); if (voice) { if (!loud) for (const x of past.slice(-4, -1)) wake.acceptWaveformFloat(x.slice(), 16000); loud = 12 } if (loud > 0) { loud--; wake.acceptWaveformFloat(b.slice(), 16000) } return } // en silencio no gasta nada
  if (mode === 'poderes') keys?.acceptWaveformFloat(b.slice(), 16000); free.acceptWaveformFloat(b, 16000)
  if (mode === 'orden') { still = voice ? 0 : still + 1; if (still === 7 && Date.now() - since > 900) free.retrieveFinalResult(); if (Date.now() > until) { free.retrieveFinalResult(); setTimeout(() => { if (mode === 'orden' && Date.now() > until) { go('espera'); say({ nothing: true }) } }, 400) } }
}
addEventListener('message', ({ source, data }) => {
  if (source !== parent || !data?.to) return; if (data.to === 'mute') { mute = data.on; if (!mute) until = Math.max(until, Date.now() + 7000) } if (!model) return
  if (data.to === 'talk') listen(false); if (data.to === 'mode') go(data.mode); if (data.to === 'words') { keys?.remove(); keys = rec([...data.words, ...data.words.map(w => `mon ${w}`), ...DECOYS], (t, partial) => { if (mode === 'poderes' && t) say({ power: t, partial: true }) }) } if (data.to === 'audio') feed(data.b)
})
try {
  const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); model = await Vosk.createModel(new URL('es.tar.gz', location.href).href); model.setLogLevel?.(-1); wake = rec(wakeWords, heardWake); free = rec(null, heardFree)
  ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('mic.js'); const n = new AudioWorkletNode(ctx, 'mic'); n.port.onmessage = e => feed(e.data); ctx.createMediaStreamSource(media).connect(n); await ctx.resume(); say({ ready: true })
} catch (e) { say({ fail: e.name === 'NotAllowedError' ? 'Sin permiso de micrófono. Actívalo en Configuración de Windows → Privacidad → Micrófono.' : e.name === 'NotFoundError' ? 'No encontré un micrófono. Puedes escribirme.' : 'No pude encender el oído: ' + (e.message || e) }) }
