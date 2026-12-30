// La cara de Mon en la compu: escucha, entiende, hace y muestra hologramas.
import { HoloView } from './holo.js'
import { SAFE, SITES, best, calc, rename, searchUrl, setName, strip, tail, understand } from './orders.js'
import { plain } from './powers.js'
import { Voices, nameProblem } from './sonido.js'
import { NAMES, SYSTEM, city, parse, photos, ready } from './shapes.js'
const $ = id => document.getElementById(id); const pc = window.pc || { do: async () => { throw new Error('Esto solo funciona en la app de Windows.') }, on () {} }
const mem = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('pc.' + k)) ?? d } catch { return d } }, set: (k, v) => localStorage.setItem('pc.' + k, JSON.stringify(v)) }
const btn = (t, f, main) => Object.assign(document.createElement('button'), { type: 'button', textContent: t, onclick: f, className: main ? 'main' : '' }); const el = (t, x) => Object.assign(document.createElement(t), { textContent: x })
let view; try { view = new HoloView($('holo')) } catch (e) { $('reply').textContent = e.message }
let scene = null; let apps = []; let linked = false; let past = []; let confirm = null; let live = mem.get('activo', false); let busy = 0; const ear = { ready: false, mode: 'espera', fail: '' }

// ───── Lo que dice ─────
let voice; const voices = () => { const all = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang)); return all.sort((a, b) => /natural|online/i.test(b.name) - /natural|online/i.test(a.name)) }; const chosen = () => voices().find(v => v.name === mem.get('voz', '')) || voices()[0]
const post = o => $('ear').contentWindow?.postMessage(o, location.origin)
const hush = () => { speechSynthesis.cancel(); post({ to: 'mute', on: false }) }
const speak = text => { if (!mem.get('hablar', true) || !text) return; voice = chosen(); if (!voice) return; hush(); const u = new SpeechSynthesisUtterance(text.replace(/[*_#`]/g, '').slice(0, 900)); u.voice = voice; u.lang = voice.lang; u.rate = 1.05; const end = () => post({ to: 'mute', on: false }); u.onend = u.onerror = end; post({ to: 'mute', on: true }); speechSynthesis.speak(u) }
const reply = (text, loud = true) => { $('reply').textContent = text || ''; if (loud) speak(text) }
let sound; const ding = f => { try { sound ??= new AudioContext(); const o = sound.createOscillator(); const g = sound.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.09, sound.currentTime); g.gain.exponentialRampToValueAtTime(.0001, sound.currentTime + .22); o.connect(g).connect(sound.destination); o.start(); o.stop(sound.currentTime + .24) } catch {} }

// ───── Hologramas ─────
const idle = () => { scene = null; stopCam(); if (view) { view.show(ready('reactor')); view.pitch = .15 } head('Mon IA', '', []) }
const head = (t, info, facts) => { $('title').textContent = t; $('info').textContent = info; $('facts').replaceChildren(...facts.map(f => el('li', f))); tools() }
const show = h => { scene = h; stopCam(); if (view) { view.show(h); view.pitch = h.flat ? .8 : .32 } head(h.title, h.credit || '', h.facts || []); pc.do('show').catch(() => {}) }
if (view) view.onPick = p => { if (scene) $('info').textContent = p ? `${p.name}, pieza ${p.index} de ${p.total}` : scene.credit || '' }
const tools = () => $('tools').replaceChildren(...(cam ? [btn('Tomar foto', snap, true), btn(`Listo (${shots.length})`, doneShots), btn('Cancelar', idle)] : scene ? [btn(view?.explode ? 'Juntar' : 'Separar', () => { view.explode = !view.explode; tools() }, true), btn('Color', () => { view.gold = !view.gold }), btn('Con la mano', () => powers({ model: scene })), scene.go ? btn('Navegar', () => pc.do('web', scene.go)) : null, btn('Cerrar', idle)] : [btn('Poderes', () => powers({}), true), btn('Ajustes', settings)]).filter(Boolean))
const place = async t => {
  const q = plain(t); if (/^(?:mi )?casa$/.test(q)) { const h = mem.get('casa'); if (!h) throw new Error('Todavía no sé dónde está tu casa. Dime «mi casa es» y la dirección.'); return h }
  if (/^(?:aqui|donde estoy|mi (?:ubicacion|zona|barrio)|mi ubicacion actual|ubicacion actual)$/.test(q)) { const w = await pc.do('where').catch(() => null); if (!w) throw new Error('No pude saber dónde estás. Activa la ubicación en Windows, o dime «ruta desde mi casa».'); return { name: 'Mi ubicación', ...w } }
  const p = await pc.do('find', t); if (!p) throw new Error(`No encontré ${t} en el mapa.`); return p
}
// Fotos con la cámara web → holograma con relieve.
let cam = null; let shots = []; let what = ''
const stopCam = () => { cam?.getTracks().forEach(t => t.stop()); cam = null; $('cam').hidden = true }
const startShots = async name => { idle(); what = name; shots = []; try { if (localStorage.getItem('mon.camara') === 'no') throw 0; cam = await navigator.mediaDevices.getUserMedia({ video: { width: 1280 } }) } catch { cam = null; head(name, 'Elige de 1 a 6 fotos tuyas, desde distintos lados y con fondo liso.', []); $('tools').replaceChildren(btn('Elegir fotos', pickShots, true), btn('Cancelar', idle)); return 'Sin cámara, elige las fotos de tu compu.' } $('cam').srcObject = cam; $('cam').hidden = false; await $('cam').play(); head(name, 'Ponlo en el centro, con fondo liso. Toma de 1 a 6 fotos girándolo.', []); return '' }
const pickShots = () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, onchange: async () => { for (const f of [...i.files].slice(0, 6)) { try { const m = await createImageBitmap(f); gray(m, m.width, m.height) } catch {} } if (shots.length) doneShots(); else reply('No pude abrir esas fotos.') } }); i.click() }
const snap = () => { const v = $('cam'); gray(v, v.videoWidth, v.videoHeight); ding(980); if (shots.length >= 6) doneShots(); else tools() }
const gray = (v, W, H) => { const k = 150 / Math.max(W, H); const w = Math.max(1, Math.round(W * k)); const h = Math.max(1, Math.round(H * k)); const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); const x = c.getContext('2d'); x.drawImage(v, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; shots.push({ w, h, g: Array.from({ length: w * h }, (_, i) => Math.round(d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11)) }) }
const doneShots = () => { if (!shots.length) return; const name = what; try { mem.set('foto.' + plain(name), shots) } catch { reply('Ya no cabe otro objeto guardado, pero aquí lo tienes.', false) } const all = shots; const up = name[0].toUpperCase() + name.slice(1); show(photos(up, all)) }

// ───── Poderes ─────
let frame = null; let asks = null
const closePowers = () => { if (!frame) return; frame.remove(); frame = null; asks = null; post({ to: 'mode', mode: live ? 'activo' : 'espera' }); if (view) window.monHidden = false }
window.monApp = null
const powers = ({ model, idea }) => {
  closePowers(); window.monHidden = true; asks = { model, idea }
  window.monApp = { phone: false, words: json => { post({ to: 'words', words: JSON.parse(json) }); post({ to: 'mode', mode: 'poderes' }) }, close: () => closePowers(), model: () => asks?.model || null, idea: () => { const i = asks?.idea; if (asks) asks.idea = null; return i }, ask: (system, wish) => { const f = frame; pc.do('ask', { system, messages: [{ role: 'user', content: wish }], tokens: 2000 }).then(t => f?.contentWindow?.monAnswer(t, null), e => f?.contentWindow?.monAnswer(null, e.message)) } }
  frame = Object.assign(document.createElement('iframe'), { id: 'powers', src: 'mano.html', allow: 'camera; clipboard-write', title: 'Mon Poderes' }); document.body.append(frame); frame.focus(); pc.do('show', true).catch(() => {}); return ''
}
const hear = (t, partial) => frame?.contentWindow?.monHear?.(t, partial)

// ───── Hacer ─────
const RUN = {
  poderes: o => powers(o), cerrarHolo: () => { idle(); return '' }, separar: o => { if (!scene) return 'No hay ningún holograma abierto.'; view.explode = o.on; tools(); return '' }, fotos: o => startShots(o.name),
  async holo ({ what: w }) { const up = w[0].toUpperCase() + w.slice(1); const mine = mem.get('foto.' + plain(w)); if (mine) { show(photos(up, mine)); return '' } const h = ready(w); if (h) { show(h); return '' } if (!linked) return `Para diseñar eso necesito tu cuenta. Sin ella puedo armar: ${NAMES.join(', ')}.`; $('info').textContent = `Armando ${w}…`; const made = parse(await pc.do('ask', { system: SYSTEM, messages: [{ role: 'user', content: `Holograma de: ${w.slice(0, 100)}` }], tokens: 2000 }), up); if (!made) return 'No me salió ese holograma. Pídemelo con otras palabras.'; show(made); return '' },
  async mapa ({ where }) { $('info').textContent = `Leyendo el mapa de ${where}…`; const p = await place(where); const h = city(p.name, p.lat, p.lon, 260, await pc.do('around', { ...p, r: 260 }), [], ['Radio: 260 metros']); if (!h) return 'No pude bajar ese mapa ahora. Prueba en un momento.'; show({ ...h, go: `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}` }); return '' },
  async ruta ({ to, from }) {
    $('info').textContent = `Trazando la ruta a ${to}…`; const a = await place(from || 'aqui').catch(e => { const h = mem.get('casa'); if (from || !h) throw e; return h }); const b = await place(to); const r = await pc.do('route', { a, b }); if (!r) return `No encontré un camino en carro hasta ${b.name}.`
    const la = r.points.map(p => p[0]); const lo = r.points.map(p => p[1]); const [x, X, y, Y] = [Math.min(...la), Math.max(...la), Math.min(...lo), Math.max(...lo)]; const lat = (x + X) / 2; const lon = (y + Y) / 2; const rad = Math.max(250, Math.max(X - lat, (Y - lon) * Math.cos(lat * Math.PI / 180)) * 111320 * 1.12); const m = Math.round(r.min); const time = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; const km = r.km.toFixed(1).replace('.', ',')
    const h = city(`${a.name} → ${b.name}`, lat, lon, rad, await pc.do('around', { lat, lon, r: rad }), r.points, [`${km} km`, `${time} en carro, sin contar el tráfico`]); if (!h) return 'No pude armar la ruta.'; show({ ...h, go: `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lon}&destination=${b.lat},${b.lon}` }); return `La ruta a ${b.name} es de ${km} kilómetros, unos ${time}.`
  },
  async casa ({ where }) { const p = await pc.do('find', where); if (!p) return 'No encontré esa dirección. Prueba con la calle y la ciudad.'; mem.set('casa', { ...p, name: 'Mi casa' }); return `Listo, tu casa queda en ${p.full || p.name}. Solo se guarda en esta compu. Si no es ahí, dímela con calle y ciudad.` },
  modo: o => { setLive(o.on); return o.on ? 'Modo activo. Háblame directo.' : 'Modo pasivo. Dime «Hey Mon» cuando me necesites.' }, callar: () => { hush(); return '' }, ocultar: async () => { await pc.do('hide'); return '' },
  hora: () => `Son las ${new Date().toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit', hour12: true })}.`, fecha: () => `Hoy es ${new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}.`, cuenta: o => `Es ${o.value.toLocaleString('es')}.`, ayuda: () => { settings(); return 'Aquí tienes lo que puedes decirme.' },
  timer: o => { const at = Date.now() + o.s * 1000; mem.set('avisos', [...mem.get('avisos', []), { at, what: o.what || '' }]); arm(); const n = o.s % 3600 === 0 ? [o.s / 3600, 'hora'] : o.s % 60 === 0 ? [o.s / 60, 'minuto'] : [o.s, 'segundo']; return `Te aviso en ${n[0]} ${n[1]}${n[0] === 1 ? '' : 's'}.` },
  volumen: async o => { await pc.do('volume', o); return '' }, tecla: async o => { await pc.do('key', o.key); return '' }, bloquear: async () => { await pc.do('lock'); return '' }, captura: async () => { await pc.do('shot'); return '' }, minimizar: async () => { await pc.do('minimize'); return '' },
  suspender: () => sure('¿Suspendo la compu?', () => pc.do('sleep')), energia: o => sure(`¿Seguro que quieres ${o.what} la compu? Guarda tu trabajo antes.`, () => pc.do('power', o.what)),
  buscar: async o => { await pc.do('web', searchUrl(o.q, o.where)); return '' },
  async abrir ({ what: w }) { if (!apps.length) apps = await pc.do('apps').catch(() => []); const a = best(w, apps); if (a) { await pc.do('open', a); return `Abriendo ${a}.` } const s = Object.keys(SITES).find(k => best(w, [k])); if (s) { await pc.do('web', SITES[s]); return `Abriendo ${s}.` } if (/^[a-z0-9-]+ punto (?:com|net|org|es|cr|mx)$/.test(w)) { await pc.do('web', `https://${w.replace(' punto ', '.')}`); return '' } return `No encontré ${w} en tu compu.` },
  async cerrar ({ what: w }) { return await pc.do('close', w) ? '' : `No veo ${w} abierto.` }
}
const sure = (q, f) => { confirm = { f, at: Date.now() }; setTimeout(() => { if (ear.mode === 'espera') post({ to: 'talk' }) }, 3500); return `${q} Di «sí» o «no».` }
const setLive = on => { live = on; mem.set('activo', on); post({ to: 'mode', mode: on ? 'activo' : 'espera' }) }
let clock; const arm = () => { clearTimeout(clock); const all = mem.get('avisos', []).sort((a, b) => a.at - b.at); if (!all.length) return; clock = setTimeout(() => { const now = Date.now(); const due = mem.get('avisos', []).filter(a => a.at <= now + 500); mem.set('avisos', mem.get('avisos', []).filter(a => a.at > now + 500)); if (due.length) { ding(880); setTimeout(() => ding(1100), 260); pc.do('show').catch(() => {}); reply(due.map(a => a.what ? `Recuerda: ${a.what}.` : 'Se acabó el tiempo.').join(' ')) } arm() }, Math.min(2 ** 31 - 1, Math.max(0, all[0].at - Date.now()))) }
const called = () => mem.get('nombre', '') || 'Mon'
const WHO = () => `Eres ${called()}, el asistente de voz de Mon IA en la computadora con Windows de la persona, con el estilo de un asistente de película: atento, breve y con un toque de humor. Hoy es ${new Date().toLocaleString('es', { dateStyle: 'full', timeStyle: 'short' })}. Te van a oír, no a leer: contesta en una a tres frases, en el idioma en que te hablen, sin Markdown ni emojis. La persona habla y el reconocimiento de voz se equivoca: interpreta lo que quiso decir. No tienes datos en vivo ni ves la pantalla: si te piden eso, dilo y ofrece buscarlo.
Si te pide que HAGAS algo en la compu, contesta solo con una o más líneas «HAZ: orden», usando exactamente estas formas: abre <app o página>; busca <texto> en <youtube, google, netflix, spotify, wikipedia, maps o imagenes>; sube el volumen; baja el volumen; volumen al <número>; silencio; pausa; siguiente; anterior; captura de pantalla; minimiza todo; holograma de <algo>; mapa de <lugar>; ruta a <lugar>; poderes; avísame en <n> minutos. No inventes otras órdenes ni digas que hiciste algo que no está en esa lista.`
async function think (t) {
  if (!linked) return 'Para conversar necesito tu cuenta de Mon IA. Toca «Ajustes» y luego «Vincular mi cuenta». Lo demás funciona sin ella.'
  past = [...past, { role: 'user', content: t }].slice(-12); const a = String(await pc.do('ask', { system: WHO(), messages: past, fast: true, tokens: 500 })).trim(); past.push({ role: 'assistant', content: a })
  const jobs = [...a.matchAll(/^\s*HAZ:\s*(.+)$/gm)].slice(0, 5).map(m => understand(m[1])?.[0]).filter(o => o && SAFE.has(o.do)); if (!/^\s*HAZ:/m.test(a)) return a; if (!jobs.length) return 'Eso todavía no lo puedo hacer en la compu.'; return run(jobs)
}
const run = async all => { const said = []; for (const o of all) { const r = await RUN[o.do](o); if (r) said.push(r); if (all.length > 1) await new Promise(f => setTimeout(f, 500)) } return said.join(' ') }
/** Todo entra por aquí: lo dicho y lo escrito. */
async function order (text) {
  const t = String(text).trim(); if (!t) return; $('said').textContent = t; hush(); const n = ++busy
  if (confirm) { const c = confirm; confirm = null; const s = strip(t); if (Date.now() - c.at < 30_000) { if (/^(?:si|claro|dale|hazlo|confirmo|seguro)(?: |$)/.test(s)) { try { await c.f(); reply('Listo.') } catch (e) { reply(e.message) } return } if (/^(?:no|cancela|mejor no)(?: |$)/.test(s)) { reply('Está bien, no lo hago.'); return } } }
  const nn = rename(t); if (nn) { try { reply(await baptize(nn)) } catch (e) { reply(e.message) } return }
  $('state').textContent = 'Pensando'; try { const o = understand(t); const r = o ? await run(o) : await think(t); if (n === busy) reply(r) } catch (e) { if (n === busy) { if (!scene) $('info').textContent = ''; reply(e.message) } } finally { if (n === busy) state() }
}

// ───── Oído ─────
/** El nombre propio: se guarda aquí y se le enseña al oído cómo suena. */
let vocab = null; const teach = async () => { const name = mem.get('nombre', ''); let forms = []; let near = []; if (name) { vocab ||= fetch('voces.txt').then(r => r.text()).then(t => new Voices(t)); const v = await vocab; forms = v.forms(name); near = v.like(name.replace(/ /g, ''), 2).map(x => x[1]).filter(w => !forms.includes(w)).slice(0, 14) } setName(name, forms, near); post({ to: 'name', name, forms, near }) }
const baptize = async name => { const n = name.trim().replace(/\s+/g, ' ').replace(/(^| )\p{L}/gu, x => x.toUpperCase()); if (n) { const bad = nameProblem(n); if (bad) throw new Error(bad) } mem.set('nombre', n); await teach(); state(); return n ? `Listo, ahora me llamo ${n}. Di «Hey ${n}». También sigo respondiendo a «Hey Mon».` : 'Listo, vuelvo a ser Mon.' }
const state = () => { $('state').textContent = ear.fail || (!ear.ready ? 'Encendiendo el oído' : { espera: mem.get('nombre', '') ? `Di «Hey ${called()}» o «Hey Mon»` : 'Di «Hey Mon», «Mon IA» o «Jarvis»', orden: 'Te escucho', activo: 'Modo activo: háblame directo', poderes: '' }[ear.mode]); $('mic').classList.toggle('on', ear.mode === 'orden' || ear.mode === 'activo') }
addEventListener('message', ({ source, data }) => {
  if (source !== $('ear').contentWindow || !data?.ear) return; if (data.level != null) { $('mic').style.setProperty('--l', data.level.toFixed(2)); return }
  if (data.ready) { ear.ready = true; if (mem.get('nombre', '')) teach().catch(e => console.warn('nombre', e.message)); if (frame) frame.contentWindow.monWords?.(); else if (live) post({ to: 'mode', mode: 'activo' }) } if (data.fail) ear.fail = data.fail; if (data.mode) ear.mode = data.mode; if (data.wake) { hush(); ding(1240); $('said').textContent = ''; $('reply').textContent = ''; pc.do('show').catch(() => {}); pc.do('warm').catch(() => {}) }
  if (data.partial && data.power == null) $('said').textContent = data.partial; if (data.power != null) hear(data.power, data.partial); if (data.nothing) $('said').textContent = ''
  if (data.text) { const s = live ? strip(data.text) : tail(data.text); if (s && !(live && s.length < 3)) order(live && !understand(s) && s.split(' ').length < 2 ? '' : s); else if (!live) post({ to: 'talk' }) } state()
})
$('mic').onclick = () => { hush(); if (ear.ready) post({ to: 'talk' }); else reply(ear.fail || 'Todavía estoy encendiendo el oído.', false) }; $('form').onsubmit = e => { e.preventDefault(); const v = $('input').value; $('input').value = ''; order(v) }

// ───── Ajustes ─────
const SAMPLES = ['Abre YouTube', 'Busca trucos de Minecraft en YouTube', 'Sube el volumen', 'Pausa', 'Bloquea la compu', 'Captura de pantalla', 'Hazme un holograma de una moto', 'Mapa de San José en holograma', 'Hazme una ruta de mi casa al estadio', 'Mi casa es (tu dirección)', 'Escanea mi taza', 'Mon poderes', 'Crea un poder de un dragón', 'Avísame en 10 minutos', 'Mon activo']
async function settings () {
  const s = $('side'); s.hidden = false; const box = (t, on, f) => { const l = document.createElement('label'); const i = Object.assign(document.createElement('input'), { type: 'checkbox', checked: on, onchange: () => f(i.checked) }); l.append(i, t); return l }; const row = (...k) => { const d = document.createElement('div'); d.className = 'row'; d.append(...k); return d }
  const who = Object.assign(document.createElement('input'), { value: mem.get('nombre', ''), placeholder: 'Mon', maxLength: 20 }); who.setAttribute('aria-label', 'Mi nombre')
  const auto = await pc.do('auto').catch(() => false); const vs = voices(); const names = vs.map(v => { const b = btn(v.name.replace(/^Microsoft |\s-.*$/g, ''), () => { mem.set('voz', v.name); speak('Hola, así sueno.'); settings() }, v === chosen()); return b })
  s.replaceChildren(row(el('h2', 'Ajustes'), btn('Cerrar', () => { s.hidden = true })), el('h3', 'Tu cuenta'), el('p', linked ? 'Cuenta vinculada. Conversar y diseñar usan los mensajes de tu plan.' : 'Vincúlala para conversar y para que Mon invente hologramas y poderes.'), linked ? btn('Quitar la cuenta', async () => { await pc.do('unlink'); linked = false; settings() }) : btn('Vincular mi cuenta', () => pc.do('link').catch(e => reply(e.message)), true),
    el('h3', 'Mi nombre'), el('p', 'Ponme el que quieras y llámame así: «Hey» y mi nombre. «Hey Mon» sigue funcionando.'), row(who, btn('Guardar', async () => { try { reply(await baptize(who.value)); settings() } catch (e) { reply(e.message) } }, true)),
    el('h3', 'Cómo me oyes'), box('Contestar con voz', mem.get('hablar', true), v => { mem.set('hablar', v); if (!v) hush() }), box('Modo activo, sin decir «Hey Mon»', live, setLive), vs.length ? row(...names) : el('p', 'Windows no tiene una voz en español. Agrégala en Configuración → Hora e idioma → Voz.'), el('h3', 'Cámara'), box('Usar la cámara', localStorage.getItem('mon.camara') !== 'no', v => localStorage.setItem('mon.camara', v ? 'si' : 'no')), el('p', 'Es opcional. Sin ella, el mouse hace de mano: mantén el clic para cerrar el puño y suéltalo para abrirla.'), el('h3', 'Windows'), box('Abrir al encender la compu', auto, v => pc.do('auto', v)), el('p', 'Ctrl + Alt + M me llama desde cualquier programa. Al cerrar la ventana sigo junto al reloj.'), el('h3', 'Prueba a decir «Hey ' + called() + '» y…'), ...SAMPLES.map(x => el('p', x)), el('p', 'Lo que dices para despertarme y las órdenes se reconocen dentro de tu compu. La cámara no se guarda ni se envía.'))
}
pc.on((name, v) => { if (name === 'talk') { closePowers(); hush(); post({ to: 'talk' }) } if (name === 'powers') powers({}); if (name === 'visible') window.monHidden = !v || !!frame; if (name === 'linked') { linked = true; reply('Listo, ya tengo tu cuenta. ¿En qué te ayudo?'); if (!$('side').hidden) settings() } if (name === 'error') reply(v) })
idle(); state(); arm(); pc.do('linked').then(v => { linked = v; if (v) pc.do('warm') }).catch(() => {}); pc.do('apps').then(a => { apps = a }).catch(() => {}); speechSynthesis.getVoices()
window.mon = { order, hear, ear, view, calc, get scene () { return scene } }
