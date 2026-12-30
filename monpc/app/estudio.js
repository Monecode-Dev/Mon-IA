// La pantalla de los poderes (y del holograma con la mano). La usan el teléfono, dentro de un WebView, y la compu.
import { MANUAL, read } from './manual.js'
import { ANCHORS, Book, Box, DOES, STYLES, Stage, WHENS, clean, hear } from './powers.js'
import { Voices } from './sonido.js'
import { HoloView } from './holo.js'
const $ = id => document.getElementById(id); const app = window.MonApp || (window.parent !== window && window.parent.monApp) || {}; const phone = !!app.phone
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e }
const book = new Book(localStorage); const fx = new Stage($('fx'), $('solid')); fx.box = new Box(); fx.onFail = e => toast(`Ese poder falló: ${e}`); const cam = $('cam'); let worker; let ready = false; let asked = 0; let facing = phone ? 'environment' : 'user'; let stream; let mode = 'poderes'; let view; let last = ''; let lastAt = 0; let camError = ''

// ───── Avisos ─────
let tt; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2600) }
const hasCam = () => localStorage.getItem('mon.camara') !== 'no'
const GUIDE = phone ? 'Mueve el poder con el dedo.' : 'Mueve el poder con el mouse.'
/** Sin cámara, el mouse o el dedo hacen de mano: mantener es cerrar el puño y soltar es abrirla. */
const HAND = { ya: WHENS.ya, puño: phone ? 'Al mantener el dedo' : 'Al mantener el clic', abierta: 'Al soltar', pellizco: phone ? 'Al tocar' : 'Al hacer clic', rapido: phone ? 'Al tocar' : 'Al hacer clic' }
const status = () => { if (mode === 'holo') { $('info').textContent = camError ? (phone ? 'Arrástralo con el dedo para girarlo.' : 'Arrástralo con el mouse para girarlo. Con la rueda lo acercas.') : ready ? 'Pellizca en el aire para girarlo. Con dos manos lo acercas.' : 'Preparando la cámara'; return } const w = fx.power; $('title').textContent = w ? w.name : 'Mon Poderes'; const set = book.set ? `Set: ${book.set.name}` : 'Todos los poderes'; $('info').textContent = w?.steps.length ? w.steps.filter((s, i) => i === 0 || s.when !== 'ya').slice(0, 3).map(s => `${(camError ? HAND : WHENS)[s.when]}: ${DOES[s.do].toLowerCase()}`).join('. ') : camError || set }
fx.onEnd = status

// ───── Voz ─────
const sendWords = () => app.words?.(JSON.stringify(book.words()))
fetch('voces.txt').then(r => r.text()).then(t => { book.hearing(new Voices(t)); sendWords() }).catch(e => console.warn('voces', e))
window.monWords = sendWords
/** Lo llaman el teléfono y la compu con lo que van oyendo. */
window.monHear = (text, partial) => {
  if (!$('sheet').hidden) return; const r = hear(book, text, partial); if (!r) return; const id = r.do + (r.power?.id || r.set || ''); const now = Date.now(); if (id === last && now - lastAt < 1800) return; last = id; lastAt = now
  if (r.do === 'crear') return invent(r.idea); if (r.do === 'cerrar') leave(); else if (mode === 'holo') { if (r.do === 'parar') leave() } else if (r.do === 'parar') fx.stop(); else if (r.do === 'set') useSet(r.set); else if (r.do === 'noset') toast(`No tienes un set llamado ${r.name}.`); else if (r.do === 'fuera') blocked(r.power); else launch(r.power)
}
const blocked = w => toast(`«${w.name}» no está en el set ${book.set.name}.`)
const launch = w => { fx.start(w); status(); toast(w.name) }
const useSet = id => { book.active = id; book.save(); if (fx.power && !book.allowed(fx.power.id)) fx.stop(); toast(id ? `Set activo: ${book.set.name}` : 'Todos los poderes activos'); status() }
const leave = () => { stopCam(); app.close?.() }

// ───── Cámara y manos ─────
const mirror = () => facing === 'user'
const stopCam = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; cam.classList.remove('on') }
async function startCam () {
  stopCam(); camError = ''; if (!hasCam()) { camError = 'Cámara apagada. ' + GUIDE; fx.hands.list = []; status(); bar(); return }
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); cam.srcObject = stream; cam.classList.toggle('mirror', mirror()); await cam.play(); cam.classList.add('on'); if (!worker) track() } catch (e) { camError = e.name === 'NotAllowedError' ? 'Sin permiso de cámara. ' + GUIDE : 'No encontré la cámara. ' + GUIDE } status()
}
function track () { worker = new Worker('mano.js', { type: 'module' }); worker.onmessage = ({ data }) => { if (data.ready) { ready = true; status() } if (data.error) { console.warn('manos', data.error); if (!ready) { camError = 'Este equipo no puede seguir la mano. ' + GUIDE; status() } } if (data.hands) { asked = 0; fx.hands.read(data.hands, toScreen, performance.now()) } }; worker.onerror = e => { console.warn(e.message); camError = 'Este equipo no puede seguir la mano. ' + GUIDE; status() }; worker.postMessage({ start: true, gpu: true }) }
/** De la imagen de la cámara (recortada para llenar la pantalla) al punto en la pantalla. */
const toScreen = (x, y) => { const W = innerWidth; const H = innerHeight; const vw = cam.videoWidth || W; const vh = cam.videoHeight || H; const k = Math.max(W / vw, H / vh); const X = (x - .5) * vw * k + W / 2; return { x: mirror() ? W - X : X, y: (y - .5) * vh * k + H / 2 } }
let frameAt = 0
async function look (now) { if (!ready || !stream || cam.readyState < 2 || (asked && now - asked < 1000) || cam.currentTime === frameAt) return; frameAt = cam.currentTime; asked = now; try { const k = 384 / Math.max(cam.videoWidth, cam.videoHeight); const frame = await createImageBitmap(cam, { resizeWidth: Math.round(cam.videoWidth * k), resizeHeight: Math.round(cam.videoHeight * k) }); worker.postMessage({ frame, t: now }, [frame]) } catch { asked = 0 } }

// ───── Holograma con la mano ─────
const grab = {}
function handHolo () {
  const l = fx.hands.list.filter(h => h.pose === 'pellizco'); const two = l.length === 2 ? Math.hypot(l[0].show.tip.x - l[1].show.tip.x, l[0].show.tip.y - l[1].show.tip.y) : 0
  for (const h of fx.hands.list) { const c = h.pose === 'pellizco' ? [1, .7, .2] : [.2, .8, 1]; fx.glow(h.show.tip.x, h.show.tip.y, 26, c, .9) }
  if (two) { if (grab.two) view.zoom = Math.min(5, Math.max(.5, view.zoom * two / grab.two)); grab.two = two; grab.one = null; view.down = true; return } grab.two = 0
  const h = l[0]; if (!h) { if (grab.one) { view.down = false; grab.one = null } return } const p = h.show.tip
  if (!grab.one) { const n = view.meshes.length > 1 && view.apart > .3 ? view.near(p.x, p.y) : -1; grab.piece = n; if (n >= 0) { view.picked = n; view.onPick({ name: view.meshes[n].p.name }) } view.down = true } else { const dx = p.x - grab.one.x; const dy = p.y - grab.one.y; const m = view.meshes[grab.piece]; if (m) { const k = 2.4 / view.zoom / innerHeight; m.move[0] += dx * k * Math.cos(view.yaw); m.move[2] += dx * k * Math.sin(view.yaw); m.move[1] -= dy * k } else { view.yaw += dx * .009; view.pitch = Math.min(1.5, Math.max(-1.5, view.pitch + dy * .007)); view.spin = Math.min(6, Math.max(-6, dx * .3)) } } grab.one = { x: p.x, y: p.y }
}
window.monHolo = h => { mode = 'holo'; fx.power = null; $('title').textContent = h.title; $('holo').hidden = false; $('fx').style.pointerEvents = 'none'; view = view || new HoloView($('holo')); view.show(h); if (h.credit) view.pitch = .8; view.onPick = p => { $('title').textContent = p ? p.name : h.title }; bar(); status() }

// ───── Barra ─────
function bar () {
  const b = (t, f, main) => el('button', { textContent: t, onclick: f, className: main ? 'main' : '' }); const eye = b(hasCam() ? 'Apagar cámara' : 'Usar cámara', () => { localStorage.setItem('mon.camara', hasCam() ? 'no' : 'si'); startCam(); bar() }); const flip = phone && hasCam() ? b('Voltear', () => { facing = facing === 'user' ? 'environment' : 'user'; startCam() }) : null
  $('bar').replaceChildren(...(mode === 'holo' ? [b(view.explode ? 'Juntar' : 'Separar', () => { view.explode = !view.explode; bar() }, true), b('Color', () => { view.gold = !view.gold }), flip, eye] : [b('Enciclopedia', encyclopedia, true), b('Crear', make), b('Sets', sets), flip, eye]).filter(Boolean))
}
const open = (title, back, ...kids) => { $('sheetTitle').textContent = title; $('body').replaceChildren(...kids); $('back').onclick = back; $('sheet').hidden = false; $('sheet').scrollTop = 0 }
const shut = () => { $('sheet').hidden = true; sendWords(); status() }
window.monBack = () => { if (!$('sheet').hidden) { $('back').click(); return true } return false }
const card = (w, f, off) => { const i = el('i'); i.style.setProperty('--a', w.color); i.style.setProperty('--b', w.color2); return el('button', { className: 'card' + (off ? ' off' : ''), onclick: f }, i, el('b', { textContent: w.name }), el('span', { textContent: `Di «${w.key}»${w.who ? '. ' + w.who : ''}` })) }
const group = l => el('div', { className: 'list' }, ...l.map(w => card(w, () => detail(w), !book.allowed(w.id))))
function encyclopedia () { open('Enciclopedia de poderes', shut, el('div', { className: 'row' }, el('button', { textContent: 'Guardar todo en un archivo', onclick: () => save(book.pack(), 'Mis poderes') }), el('button', { textContent: 'Abrir archivo', onclick: load })), ...(book.set ? [el('p', { className: 'note', textContent: `Set activo: ${book.set.name}. Los apagados no se pueden usar hasta decir «todos los poderes».` })] : []), ...(book.mine.length ? [el('h3', { textContent: 'Míos' }), group(book.mine)] : []), ...[['Clan Peluche', w => w.who], ['Para empezar', w => !w.who]].flatMap(([t, f]) => [el('h3', { textContent: t }), group(book.all.filter(w => w.preset && f(w)))])) }
function detail (w) {
  open(w.name, encyclopedia, el('p', { textContent: w.desc || 'Sin descripción.' }), el('p', { className: 'note', textContent: `Palabra clave: «${w.key}». Sale en: ${ANCHORS[w.anchor].toLowerCase()}. Para apagarlo di «basta».` }), ...(w.steps.length ? [el('h3', { textContent: 'Cómo funciona' }), el('ol', {}, ...w.steps.map(s => el('li', { textContent: `${(camError ? HAND : WHENS)[s.when]}: ${DOES[s.do].toLowerCase()} (${s.s} s)` })))] : []),
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Usar', onclick: () => { if (!book.allowed(w.id)) return blocked(w); shut(); launch(w) } }), el('button', { textContent: w.preset ? 'Copiar y cambiar' : 'Editar', onclick: () => editor(w.preset ?  { ...w, id: '', name: w.name + ' mío', key: '', preset: false } : w) }), w.preset ? null : el('button', { textContent: 'Exportar', onclick: () => save(book.pack([w], []), w.name) }), w.preset ? null : el('button', { className: 'bad', textContent: 'Borrar', onclick: e => { if (e.target.dataset.sure) { book.remove(w.id); encyclopedia() } else { e.target.dataset.sure = 1; e.target.textContent = '¿Borrar? Toca otra vez' } } })))
}

// ───── Crear ─────
function editor (from) {
  const w = structuredClone(from || clean({ name: '', key: '', style: 'orbe', steps: [] })); if (!w.id) w.id = clean({}).id; const err = el('p', { className: 'err', role: 'alert' }); const field = (t, input) => el('label', { textContent: t }, input)
  const text = (k, max, ph) => el('input', { value: w[k], maxLength: max, placeholder: ph, oninput: e => { w[k] = e.target.value } }); const select = (o, v, f) => { const s = el('select', { onchange: e => f(e.target.value) }, ...Object.entries(o).map(([value, textContent]) => el('option', { value, textContent }))); s.value = v; return s }
  const steps = el('div'); const drawSteps = () => steps.replaceChildren(...w.steps.map((s, i) => el('div', { className: 'step' }, select(WHENS, s.when, v => { s.when = v }), select(DOES, s.do, v => { s.do = v }), el('input', { type: 'number', min: .1, max: 10, step: .1, value: s.s, ariaLabel: 'Segundos', oninput: e => { s.s = +e.target.value } }), el('button', { textContent: '✕', ariaLabel: 'Quitar paso', onclick: () => { w.steps.splice(i, 1); drawSteps() } })))); drawSteps()
  const pad = el('canvas', { id: 'draw', width: 340, height: 340 }); const g = pad.getContext('2d'); const paint = () => { g.clearRect(0, 0, 340, 340); g.lineWidth = 4; g.lineCap = g.lineJoin = 'round'; (w.paint || []).forEach((l, j) => { g.strokeStyle = g.shadowColor = j % 2 ? w.color2 : w.color; g.shadowBlur = 14; g.beginPath(); for (let i = 0; i < l.length; i += 2) g.lineTo((l[i] + 1) * 170, (l[i + 1] + 1) * 170); g.stroke() }) }; let line
  const at = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1].map(v => Math.max(-1, Math.min(1, +v.toFixed(3)))) }; pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); w.paint = w.paint || []; line = at(e); w.paint.push(line) }; pad.onpointermove = e => { if (!line) return; const p = at(e); if (Math.hypot(p[0] - line.at(-2), p[1] - line.at(-1)) > .03) { line.push(...p); paint() } }; pad.onpointerup = pad.onpointercancel = () => { if (line?.length < 4) w.paint.pop(); line = null }
  const art = el('div', { hidden: w.style !== 'dibujo' }, el('p', { className: 'note', textContent: 'Dibuja tu poder. Cada trazo alterna entre tus dos colores.' }), pad, el('div', { className: 'row' }, el('button', { textContent: 'Deshacer', onclick: () => { w.paint?.pop(); paint() } }))); paint()
  const code = el('div', { hidden: w.style !== 'codigo' }, el('label', { textContent: 'Código' }, el('textarea', { className: 'code', spellcheck: false, value: w.code || '', oninput: e => { w.code = e.target.value } })))
  const keep = () => { const why = book.problem(w); if (why) { err.textContent = why; return null } return book.put(w) }
  open(from?.name ? 'Tu poder' : 'Crear a mano', from ? encyclopedia : make, field('Nombre', text('name', 40, 'Bola de energía')), field('Palabra clave para activarlo', text('key', 30, 'Trueno')), el('p', { className: 'note', textContent: 'Usa una palabra que exista y suene distinta a las otras: se oye mucho mejor.' }), field('Cómo se ve', select(STYLES, w.style, v => { w.style = v; art.hidden = v !== 'dibujo'; code.hidden = v !== 'codigo' })), art, code,
    el('div', { className: 'two' }, ...[['color', 'Color'], ['color2', 'Segundo color']].map(([k, t]) => field(t, el('input', { type: 'color', value: w[k], oninput: e => { w[k] = e.target.value; paint() } })))), field('Dónde sale', select(ANCHORS, w.anchor, v => { w.anchor = v })), field('Tamaño', el('input', { type: 'range', min: .4, max: 2.5, step: .1, value: w.size, oninput: e => { w.size = +e.target.value } })), field('Cuántos segundos dura (0 es hasta que digas «basta»)', el('input', { type: 'number', min: 0, max: 120, value: w.seconds || 0, oninput: e => { w.seconds = +e.target.value } })),
    field('Qué hace', el('textarea', { rows: 3, maxLength: 300, value: w.desc, placeholder: 'Escribe aquí tu idea y cómo funciona', oninput: e => { w.desc = e.target.value } })), el('h3', { textContent: 'Prográmalo' }), el('p', { className: 'note', textContent: 'Cada paso espera su señal, hace algo y dura los segundos que pongas. Después pasa al siguiente.' }), steps, el('button', { textContent: 'Añadir paso', onclick: () => { if (w.steps.length < 12) { w.steps.push({ when: 'puño', do: 'crecer', s: 1 }); drawSteps() } } }), err,
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Guardar y probar', onclick: () => { const c = keep(); if (c) { shut(); if (book.allowed(c.id)) launch(c); else blocked(c) } } }), el('button', { textContent: 'Guardar', onclick: () => { if (keep()) encyclopedia() } })))
}

// ───── Archivos y poderes hechos por una IA ─────
const save = (text, name) => { const file = `${name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 40) || 'Poder'}.monpoder.json`; if (app.save) return app.save(file, text); const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: file }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
window.monImport = text => { const r = read(text); if (r.error) { toast(r.error); return false } const n = book.merge(r); sendWords(); encyclopedia(); toast(n.powers + n.sets ? `Listo: ${n.powers} ${n.powers === 1 ? 'poder' : 'poderes'} y ${n.sets} ${n.sets === 1 ? 'set' : 'sets'}.` : 'Ese archivo no traía nada que pueda usar.'); return true }
const load = () => { if (app.load) return app.load(); const i = el('input', { type: 'file', accept: '.json,.txt,.js', onchange: async () => { if (i.files[0]) window.monImport(await i.files[0].text()) } }); i.click() }
const copy = async text => { try { if (app.copy) app.copy(text); else await navigator.clipboard.writeText(text); toast('Copiado. Pégalo en ChatGPT o en otra IA.') } catch { toast('No pude copiarlo.') } }
let waiting; window.monAnswer = (text, error) => { const f = waiting; waiting = null; f?.(text, error) }
let idea = ''
/** «Crea un poder de dragones»: lo hace Mon IA y queda guardado y activo. */
const invent = what => { idea = what; if (mode === 'holo') return; make(true) }
function make (now) {
  const err = el('p', { className: 'err', role: 'alert' }); let pasted = ''
  /** Un solo poder se revisa antes de guardarlo; varios o un archivo entran directo. */
  const take = text => { const r = read(text); if (r.error) { err.textContent = r.error; return } if (r.powers.length === 1 && !r.sets.length) { const w = clean({ ...r.powers[0], id: '' }); editor({ ...w, id: clean({}).id }); return } window.monImport(text) }
  const box = el('textarea', { rows: 3, value: idea, maxLength: 1500, placeholder: 'Un dragón pequeño que vuela alrededor de mi mano y escupe fuego al cerrar el puño', oninput: e => { idea = e.target.value } }); const need = () => { if (idea.trim().length > 3) return true; err.textContent = 'Escribe primero qué poder quieres.'; return false }
  const go = el('button', { className: 'main', textContent: 'Que lo haga Mon IA', onclick: () => { if (!need() || waiting) return; if (!app.ask) { err.textContent = 'Aquí no está Mon IA. Usa «Copiar para ChatGPT».'; return } err.textContent = ''; go.textContent = 'Creando tu poder…'; go.disabled = true; waiting = (t, e) => { go.textContent = 'Que lo haga Mon IA'; go.disabled = false; if (!go.isConnected) return; if (e) err.textContent = e; else if (now === true) { const n = book.all.length; if (window.monImport(t) && book.all.length > n) { shut(); launch(book.mine[0]) } } else take(t) }; app.ask(MANUAL, `Haz este poder: ${idea.trim()}\nEl código completo debe caber en 60 líneas; sin comentarios ni explicación.`) } })
  open('Crear un poder', shut, el('h3', { textContent: 'Con una IA' }), el('p', { className: 'note', textContent: 'Pide lo que sea: animales, armas, criaturas, magia. Mon IA lo programa, o copia el manual y pídeselo a ChatGPT, Claude u otra.' }), el('label', { textContent: '¿Qué poder quieres?' }, box), el('div', { className: 'row' }, go, el('button', { textContent: 'Copiar para ChatGPT', onclick: () => { if (need()) copy(`${MANUAL}\n\nAhora haz este poder: ${idea.trim()}`) } })),
    el('label', { textContent: 'Pega aquí lo que te dio la IA' }, el('textarea', { rows: 4, placeholder: '// MON PODER 1 …', oninput: e => { pasted = e.target.value } })), err, el('div', { className: 'row' }, el('button', { textContent: 'Usar este código', onclick: () => take(pasted) }), el('button', { textContent: 'Abrir archivo', onclick: load })), el('h3', { textContent: 'A mano' }), el('p', { className: 'note', textContent: 'Elige cómo se ve, dibújalo o escribe tu código, y prográmalo por pasos.' }), el('button', { textContent: 'Crear a mano', onclick: () => editor() }))
  if (now === true) go.click()
}

// ───── Sets ─────
function sets () { open('Sets de poderes', shut, el('p', { className: 'note', textContent: 'Di «set» y el nombre. Con un set activo solo funcionan sus poderes.' }), el('div', { className: 'list' }, ...[{ id: null, name: 'Todos los poderes', ids: book.all }, ...book.sets].map(s => { const c = card({ name: s.name, key: s.id ? 'set ' + s.name : s.name, color: s.id === book.active ? '#37c4ff' : '#24506e', color2: s.id === book.active ? '#ffb347' : '#24506e' }, () => s.id ? setPage(s) : (useSet(null), sets())); c.lastChild.textContent = `${s.ids.length} ${s.ids.length === 1 ? 'poder' : 'poderes'}${s.id === book.active ? '. Activo' : ''}`; return c })), el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Crear set', onclick: () => setPage() }))) }
function setPage (from) {
  const s = structuredClone(from || { id: 's' + Date.now().toString(36), name: '', ids: [] }); const err = el('p', { className: 'err', role: 'alert' })
  const keep = () => { const n = s.name.trim(); if (!n) { err.textContent = 'Ponle un nombre.'; return false } if (!s.ids.length) { err.textContent = 'Elige al menos un poder.'; return false } if (book.sets.some(x => x.id !== s.id && x.name.trim().toLowerCase() === n.toLowerCase())) { err.textContent = 'Ya tienes un set con ese nombre.'; return false } s.name = n; const i = book.sets.findIndex(x => x.id === s.id); if (i < 0) book.sets.push(s); else book.sets[i] = s; book.save(); return true }
  open(from ? s.name : 'Crear set', sets, el('label', { textContent: 'Nombre' }, el('input', { value: s.name, maxLength: 40, placeholder: 'Poderes de fuego', oninput: e => { s.name = e.target.value } })), el('h3', { textContent: 'Poderes del set' }), ...book.all.map(w => el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: s.ids.includes(w.id), onchange: e => { s.ids = e.target.checked ? [...s.ids, w.id] : s.ids.filter(x => x !== w.id) } }), w.name)), err,
    el('div', { className: 'row' }, el('button', { className: 'main', textContent: 'Guardar y activar', onclick: () => { if (keep()) { useSet(s.id); shut() } } }), el('button', { textContent: 'Guardar', onclick: () => { if (keep()) sets() } }), from ? el('button', { textContent: 'Exportar', onclick: () => save(book.pack(book.mine.filter(w => s.ids.includes(w.id)), [s]), s.name) }) : null, from ? el('button', { className: 'bad', textContent: 'Borrar', onclick: () => { book.sets = book.sets.filter(x => x.id !== s.id); if (book.active === s.id) book.active = null; book.save(); sets() } }) : null))
}

// ───── Todo junto ─────
const c = $('fx'); const move = e => { if (e.clientX || e.clientY) fx.touch = { ...fx.touch, x: e.clientX, y: e.clientY } }; c.onpointerdown = e => { move(e); fx.tap = true; fx.touch = { ...fx.touch, pose: 'puño' }; c.setPointerCapture(e.pointerId) }; c.onpointerup = c.onpointercancel = () => { if (fx.touch) fx.touch.pose = 'abierta' }; c.onpointermove = e => { if (e.buttons || !phone) move(e) }; $('close').onclick = leave; $('holo').hidden = true
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); else startCam() })
const loop = now => { if (!document.hidden) { look(now); fx.pre = view && mode === 'holo' ? handHolo : null; fx.frame(now) } requestAnimationFrame(loop) }
bar(); status(); sendWords(); startCam(); requestAnimationFrame(loop); window.mon = { fx, book, launch, toScreen, get ready () { return ready }, get view () { return view } }; const model = app.model?.(); if (model) window.monHolo(typeof model === 'string' ? JSON.parse(model) : model); const wish = app.idea?.(); if (wish) invent(wish)
