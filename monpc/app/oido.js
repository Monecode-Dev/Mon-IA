// El oído: todo pasa dentro de la compu con Vosk. Va en su propia página porque el reconocedor necesita permisos que la app no debe tener.
import { DECOYS, called, decoys, lone, phrases, setName } from './orders.js'
const say = o => parent.postMessage({ ear: true, ...o }, location.origin)
let model, ctx, wake, free, keys; let mode = 'espera'; let past = []; let said = []; let on = false; let whole = true; let cut = false; let quiet = 0; let until = 0; let still = 0; let floor = .004; let mute = false; let since = 0
const clean = (t, g) => (t || '').replace(/\[unk\]/g, g === wakeWords ? 'zzz' : ' ').replace(/ +/g, ' ').trim(); let wakeWords = [...phrases(), ...decoys()];
const rec = (grammar, on) => { const r = grammar ? new model.KaldiRecognizer(16000, JSON.stringify([...new Set([...grammar, '[unk]'])])) : new model.KaldiRecognizer(16000); r.on('partialresult', m => on(clean(m.result.partial, grammar), true)); r.on('result', m => on(clean(m.result.text, grammar), false)); return r }
const go = m => { mode = m; on = false; past = []; say({ mode }) }
const listen = () => { until = Date.now() + 9000; still = 0; since = Date.now(); past = []; said = []; go('orden') }
const heardFree = (t, partial) => { if (mode === 'poderes') { if (!partial && t) say({ power: t, partial: false }); return } if (mode !== 'orden' && mode !== 'activo') return; if (partial) { if (t) { say({ partial: t }); still = 0; until = Math.max(until, Date.now() + 5000) } return } if (!t) return; if (mode === 'orden') go('espera'); say({ text: t }) }
/** Decide al terminar la frase, no a mitad: así «el salmón abre» o «monte» no despiertan. Vosk puede partirla en pedazos; cada trozo enviado da una respuesta, y así se sabe cuál es la última. */
let sent = 0; let got = []; let turns = []; const send = b => { sent++; wake.acceptWaveformFloat(b.slice(), 16000) }
const heardWake = (t, partial) => { sent--; for (const x of turns) x.left--; if (!partial && t) got.push(t); if (!turns.length || turns[0].left > 0) return; const { all, ok } = turns.shift(); const parts = got; got = []; say({ checked: parts.join(' / ') }); if (mode !== 'espera' || !ok) return; const k = parts.findIndex(called); if (k < 0) return; const c = parts.slice(k).join(' '); say({ wake: true }); if (lone(c)) { listen(); return } go('orden'); since = until = Date.now(); until += 9000; still = 8; for (const b of all) free.acceptWaveformFloat(b.slice(), 16000); free.retrieveFinalResult() }
const feed = b => {
  let e = 0; for (let i = 0; i < b.length; i++) e += b[i] * b[i]; e = Math.sqrt(e / b.length); floor = e < floor ? floor * .8 + e * .2 : Math.min(.03, floor * 1.004); const voice = e > Math.max(.006, floor * 2.6); say({ level: Math.min(1, e * 9) }); if (mute) { past = []; said = []; on = false; return }
  if (mode === 'espera') { // en silencio no gasta nada
    if (!on) { past.push(b); if (past.length > 4) past.shift(); if (!voice) return; on = true; whole = !cut; cut = false; said = past; past = []; for (const x of said) send(x) } else { said.push(b); send(b) }
    quiet = voice ? 0 : quiet + 1; if (quiet < 5 && said.length < 60) return; cut = quiet < 5; on = false; quiet = 0; sent++; turns.push({ left: sent, all: said, ok: whole }); said = []; wake.retrieveFinalResult(); return
  }
  if (mode === 'poderes') keys?.acceptWaveformFloat(b.slice(), 16000); free.acceptWaveformFloat(b, 16000)
  if (mode === 'orden') { still = voice ? 0 : still + 1; if (still === 7 && Date.now() - since > 900) free.retrieveFinalResult(); if (Date.now() > until) { free.retrieveFinalResult(); setTimeout(() => { if (mode === 'orden' && Date.now() > until) { go('espera'); say({ nothing: true }) } }, 400) } }
}
addEventListener('message', ({ source, data }) => {
  if (source !== parent || !data?.to) return; if (data.to === 'mute') { mute = data.on; if (!mute) until = Math.max(until, Date.now() + 7000) } if (!model) return
  if (data.to === 'name') { setName(data.name, data.forms, data.near); wake.remove(); sent = 0; got = []; turns = []; said = []; on = false; wakeWords = [...phrases(), ...decoys()]; wake = rec(wakeWords, heardWake) }
  if (data.to === 'talk') listen(); if (data.to === 'mode') go(data.mode); if (data.to === 'words') { keys?.remove(); keys = rec([...data.words, ...data.words.map(w => `mon ${w}`), ...DECOYS], (t, partial) => { if (mode === 'poderes' && t) say({ power: t, partial: true }) }) } if (data.to === 'audio') { ctx.suspend(); feed(data.b) } // solo en pruebas
})
try {
  const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); model = await Vosk.createModel(new URL('es.tar.gz', location.href).href); model.setLogLevel?.(-1); wake = rec(wakeWords, heardWake); free = rec(null, heardFree)
  ctx = new AudioContext({ sampleRate: 16000 }); await ctx.audioWorklet.addModule('mic.js'); const n = new AudioWorkletNode(ctx, 'mic'); n.port.onmessage = e => feed(e.data); ctx.createMediaStreamSource(media).connect(n); await ctx.resume(); say({ ready: true })
} catch (e) { say({ fail: e.name === 'NotAllowedError' ? 'Sin permiso de micrófono. Actívalo en Configuración de Windows → Privacidad → Micrófono.' : e.name === 'NotFoundError' ? 'No encontré un micrófono. Puedes escribirme.' : 'No pude encender el oído: ' + (e.message || e) }) }
