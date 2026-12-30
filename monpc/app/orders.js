// Lo que Mon entiende en la compu sin gastar la IA. Cada orden sale como un objeto { do, … } que app.js ejecuta.
import { plain } from './powers.js'
import { far, sound } from './sonido.js'
const HELLO = ['hey', 'ey', 'oye', 'ok', 'hola']; const VERBS = ['activo', 'pasivo', 'bloquea', 'apaga', 'abre', 'busca', 'escucha', 'activa', 'poderes']
/** Lo que oye mientras espera que lo llamen: las llamadas y palabras parecidas, para no confundir «monte» con «mon». */
export const DECOYS = `montaña monte monitor montón ramón mónica moneda monedas mono mona limón jamón jabón salmón camión demonio armonía ceremonia amoniaco montar montamos mucho mundo millón corazón razón común sermón mamá amor man no me mi muy más hay hoy ahí ay ya yo tú que qué de la el los las un una unos en y a es está son por para con se te lo le al del si sí como cómo pero hermano harina bonito tres dos uno tele casa oye hey hola bueno mira ven vamos tengo tiene esto eso ese esa monja mover moto modo momento mañana simón pon sube baja llama dime modo basta suave cuidado jarabe javier jardín servicio travis elvis harvey carlos martes vis bis volumen teléfono luz`.split(' ')
/** El nombre propio: cómo se escribe, cómo lo oye el reconocedor y las palabras que se le parecen. */
let own = { name: '', forms: [], near: [] }; let CALL
export const phrases = () => [...['mon', 'jarvis', ...own.forms].flatMap(n => HELLO.map(h => `${h} ${n}`)), 'mon ia', 'jarvis', ...own.forms, ...['mon', ...own.forms].flatMap(n => [...VERBS.map(v => `${n} ${v}`), `${n} modo activo`, `${n} modo pasivo`])]
/** Las parecidas al nombre, menos el nombre mismo. */
export const decoys = () => { const f = own.forms.map(plain); return [...DECOYS, ...own.near].filter(w => !f.includes(plain(w))) }
export function setName (name = '', forms = [], near = []) {
  own = { name: plain(name), forms, near }; const mine = [...new Set([own.name, ...forms.map(plain)])].filter(Boolean).sort((a, b) => b.length - a.length); const all = ['mon', 'jarvis', ...mine].join('|')
  CALL = new RegExp(`(?:^| )(?:(?:${HELLO.join('|')}) (?:${all})|mon ia|(?:${['mon', ...mine].join('|')})(?= (?:${VERBS.join('|')}|modo (?:activo|pasivo))(?: |$))|jarvis${mine.length ? `|(?:${mine.join('|')})$` : ''})(?= |$)`)
}
setName()
/** Solo lo llamaron, sin pedir nada todavía. */
export const lone = t => called(t) && strip(t) === ''
/** Solo vale al empezar a hablar: así «el salmón abre» no lo despierta. zzz es algo que no se entendió. */
export const called = text => { const t = plain(text); const m = CALL.exec(t); return !!m && (m.index === 0 || (/^(?:zzz )+$/.test(t.slice(0, m.index + 1)) && HELLO.includes(m[0].trim().split(' ')[0]))) }
/** Quita el nombre propio aunque el oído libre lo escriba a su manera: «ey novak abre» → «abre». */
const noName = t => { if (!own.name) return t; const w = t.split(' '); let i = 0; while (i < 2 && HELLO.concat('el', 'eh', 'e', 'y', 'a', 'he', 'hay', 'ay').includes(w[i])) i++; const s = sound(own.name); for (const n of [3, 2, 1]) if (w.length >= i + n && far(sound(w.slice(i, i + n).join('')), s) <= Math.max(1, s.length * .34)) return w.slice(i + n).join(' '); return t }
/** Lo dicho justo después de despertar: el oído libre escribe el nombre a su manera («hemón», «ey món»). */
export const tail = text => strip(plain(text).replace(/^(?:(?:el|eh|e|y|a|he|hey|ey|hay|ay|oye|ok|hola|si) )*(?:\w{0,3}mon[dt]?|mom|jarvi\w*|harvis|charvis)(?: (?:ia|i a|y a))?(?= |$)/, '').replace(/^.*$/, noName))
/** Quita la llamada y lo que se oyó antes: «eh hey mon abre youtube» → «abre youtube». */
export const strip = text => { const t = plain(text); const m = CALL.exec(t); return (m ? t.slice(m.index + m[0].length) : t.replace(new RegExp(`^(?:hey )?(?:mon|mom|jarvis${own.name ? '|' + own.name : ''}) (?:ia )?`), '')).trim().replace(/^(?:por favor|porfa|podrias|puedes|quiero que) /, '').replace(/ (?:por favor|porfa|please)$/, '') }
export const SITES = { youtube: 'https://www.youtube.com', netflix: 'https://www.netflix.com', whatsapp: 'https://web.whatsapp.com', gmail: 'https://mail.google.com', correo: 'https://mail.google.com', google: 'https://www.google.com', spotify: 'https://open.spotify.com', chatgpt: 'https://chatgpt.com', claude: 'https://claude.ai', facebook: 'https://www.facebook.com', instagram: 'https://www.instagram.com', tiktok: 'https://www.tiktok.com', twitter: 'https://x.com', discord: 'https://discord.com/app', twitch: 'https://www.twitch.tv', disney: 'https://www.disneyplus.com', roblox: 'https://www.roblox.com', drive: 'https://drive.google.com', maps: 'https://maps.google.com', github: 'https://github.com', 'mon ia': 'https://mon-ia-system.vercel.app' }
const SEARCH = { youtube: 'https://www.youtube.com/results?search_query=', google: 'https://www.google.com/search?q=', netflix: 'https://www.netflix.com/search?q=', spotify: 'https://open.spotify.com/search/', wikipedia: 'https://es.wikipedia.org/w/index.php?search=', maps: 'https://www.google.com/maps/search/', imagenes: 'https://www.google.com/search?udm=2&q=', tiktok: 'https://www.tiktok.com/search?q=' }
export const searchUrl = (q, where = 'google') => (SEARCH[where] || SEARCH.google) + encodeURIComponent(q)
const lev = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n } return r[b.length] }
/** La app instalada que más se parece a lo dicho, o null. */
export function best (said, names) { const q = plain(said).replace(/^(?:la app de |la aplicacion |el juego |el |la )/, ''); if (q.length < 2) return null; const tight = q.replace(/ /g, ''); let top = null; let score = 0; for (const n of names) { const p = plain(n); const c = p.replace(/ /g, ''); const s = c === tight ? 100 : p.startsWith(q + ' ') ? 90 : (` ${p} `).includes(` ${q} `) ? 80 : tight.length >= 5 && lev(tight, c) <= (tight.length >= 9 ? 2 : 1) ? 70 : tight.length >= 5 && p.split(' ').some(w => w.length >= 5 && lev(tight, w) <= 1) ? 60 : 0; if (s && s - p.length / 100 > score) { score = s - p.length / 100; top = n } } return top }
const UNITS = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split(' '); const TENS = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 }; const HUND = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900 }
/** Pasa «treinta y dos» a «32» dentro de una frase. */
export function digits (text) { const out = []; let total = 0; let part = 0; let on = false; const flush = () => { if (on) out.push(String(total + part)); total = part = 0; on = false }; const w = text.split(' '); w.forEach((x, i) => { const u = UNITS.indexOf(x); const v = u >= 0 ? u : TENS[x] ?? (x === 'ciento' && w[i - 1] === 'por' ? undefined : HUND[x]); if (v != null) { if (on && part && (v >= 100 || (v >= 10 && part % 100) || (v < 10 && part % 10))) flush(); part += v; on = true } else if (x === 'mil') { total += (on ? part || 1 : 1) * 1000; part = 0; on = true } else if (x === 'y' && on && part % 100 >= 30 && part % 10 === 0 && UNITS.indexOf(w[i + 1]) > 0 && UNITS.indexOf(w[i + 1]) < 10) { /* treinta «y» dos */ } else { flush(); out.push(x) } }); flush(); return out.join(' ') }
/** Calculadora propia: solo números y signos, sin ejecutar nada. */
export function calc (text) {
  let t = ` ${digits(plain(text.replace(/[x×]/g, m => m === '×' ? ' por ' : m).replace(/\+/g, ' mas ').replace(/\*/g, ' por ').replace(/(\d)[.,](\d)/g, '$1punto$2').replace(/\//g, ' entre ').replace(/(\d) *- *(\d)/g, '$1 menos $2').replace(/%/g, ' por ciento ')))} `.replace(/(\d)punto(\d)/g, '$1.$2').replace(/ (?:cuanto es|cuanto da|calcula|cuanto son|el|la|es) /g, ' ').replace(/ (?:cuanto es|calcula) /g, ' ')
  t = t.replace(/ raiz cuadrada de ([\d.]+) /g, (_, a) => ` ${Math.sqrt(+a)} `).replace(/ ([\d.]+) por ciento de ([\d.]+) /g, (_, a, b) => ` ${a / 100 * b} `).replace(/ al cuadrado /g, ' ^ 2 ').replace(/ elevado a(?: la)? /g, ' ^ ').replace(/ (?:dividido (?:entre|por|para)|entre|sobre) /g, ' / ').replace(/ (?:multiplicado )?por /g, ' * ').replace(/ mas /g, ' + ').replace(/ menos /g, ' - ').trim()
  const k = t.split(/ +/); if (!/^\d+(?:\.\d+)?$/.test(k[0]) || k.some(x => !/^(?:\d+(?:\.\d+)?|[-+*/^])$/.test(x))) return null; let i = 0; const num = () => { const v = Number(k[i++]); if (!Number.isFinite(v)) throw 0; return v }; const pow = () => { const v = num(); if (k[i] === '^') { i++; return v ** pow() } return v }; const mul = () => { let v = pow(); while (k[i] === '*' || k[i] === '/') v = k[i++] === '*' ? v * pow() : v / pow(); return v }
  try { let v = mul(); while (k[i] === '+' || k[i] === '-') v = k[i++] === '+' ? v + mul() : v - mul(); return i === k.length && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null } catch { return null }
}
const DO = '(?:arma|armame|haz|has|hazme|hasme|crea|creame|muestra|muestrame|pon|ponme|dame|ensename|genera|proyecta|quiero|construye|construyeme|dibuja|dibujame)'; const H = '(?:holograma|olograma|hologramas|ologramas|3d|tres de)'; const ART = '(?:un |una |mi |el |la |los |las |este |esta )?'
const first = (t, re) => { const m = new RegExp(`^(?:${re})$`).exec(t); return m?.slice(1).find(x => x?.trim()) }
/** Hologramas, mapas, rutas y poderes: las mismas frases que en el teléfono (Holos.request). */
export function holo (t) {
  let q; if (new RegExp('^(?:(?:abre|activa|pon|muestra|muestrame|quiero|usa|usar) )?(?:los |mis |el |la )?(?:modo |enciclopedia de )?poderes(?: del? (?:el )?clan peluche)?$').test(t)) return { do: 'poderes' }
  if ((q = first(t, '(?:crea|creame|haz|hazme|inventa|inventame|programa|programame) (?:un |el )?(?:nuevo )?poder (?:de |que |con )?(.{3,200})'))) return { do: 'poderes', idea: q }
  if (new RegExp(`^(?:cierra|quita|apaga|borra) (?:el |la )?(?:${H}|mapa)$`).test(t)) return { do: 'cerrarHolo' }
  if (new RegExp(`^(?:separa|separalo|desarma|desarmalo|explota) ?(?:el ${H}|las piezas|lo)?$`).test(t)) return { do: 'separar', on: true }; if (new RegExp(`^(?:junta|juntalo|armalo|une|unelo|vuelve a armarlo) ?(?:el ${H}|las piezas)?$`).test(t)) return { do: 'separar', on: false }
  if ((q = first(t, `(?:toma|saca|tomar|sacar|tomale|sacale|haz|hazle) (?:varias |unas |una )?fotos? (?:de|a|para) (?:un ${H} de |el ${H} de )?${ART}(.{2,40}?)(?: para (?:el |un )?${H})`) || first(t, `(?:escanea|escaneame) ${ART}(.{2,40})`))) return { do: 'fotos', name: q }
  const m = new RegExp(`^(?:${DO} )?(?:la |una )?ruta (?:en ${H} |de ${H} )?(?:(?:desde|de) (.{2,60}?) )?(?:a |al |hasta |hacia |para )(.{2,60}?)(?: (?:en|como) (?:un )?${H})?$`).exec(t); if (m) return { do: 'ruta', to: m[2].replace(/^(?:la|el) /, ''), from: m[1] || null }
  if ((q = first(t, `(?:${DO} )?(?:un |el )?mapa (?:en ${H} )?(?:de |del )(?:la |el )?(.{2,60}?)(?: (?:en|como) (?:un )?${H})?`))) return { do: 'mapa', where: q.replace(new RegExp(`^${H} de `), '') }
  if ((q = first(t, `(?:${DO} )?(?:un |el |una )?${H} (?:de |del )${ART}(.{2,60}?)(?: en (?:la |mi )?pantalla)?`))) return q.startsWith('mapa de ') ? { do: 'mapa', where: q.slice(8) } : { do: 'holo', what: q }
  if ((q = first(t, `${DO} (?:un |una |mi |el |la )?(.{2,60}?) (?:en|como) (?:un )?${H}(?: en (?:la |mi )?pantalla)?`))) return { do: 'holo', what: q }
  return null
}
const one = raw => {
  const t = digits(plain(raw)); let m; if (!t) return null; const h = holo(plain(raw)); if (h) return h
  if ((m = /^mi casa es (?:en )?(.{4,})$/.exec(plain(raw)))) return { do: 'casa', where: m[1] }
  if (/^(?:modo )?activo$|^activa(?:te| el modo activo)?$/.test(t)) return { do: 'modo', on: true }; if (/^(?:modo )?pasivo$|^descansa$/.test(t)) return { do: 'modo', on: false }
  if (/^(?:ya )?(?:callate|silencio mon|para de hablar|basta|cancela|olvidalo)$/.test(t)) return { do: 'callar' }; if (/^(?:escondete|ocultate|minimizate|cierrate)$/.test(t)) return { do: 'ocultar' }
  if (/^(?:que hora es|dime la hora|la hora|hora)$/.test(t)) return { do: 'hora' }; if (/^(?:que (?:dia|fecha) (?:es|es hoy|estamos)|(?:la )?fecha(?: de hoy)?|que dia es hoy)$/.test(t)) return { do: 'fecha' }
  if (/^(?:que puedes hacer|ayuda|comandos|que sabes hacer)$/.test(t)) return { do: 'ayuda' }
  if ((m = /^(?:pon|ponme|crea|inicia|haz)?(?: ?(?:un|el))? ?(?:temporizador|cronometro|timer|alarma) (?:de|en|a|para) (?:dentro de )?(\d+|un|una|media) (segundo|minuto|hora)s?$/.exec(t)) || (m = /^avisame en (\d+|un|una|media) (segundo|minuto|hora)s?$/.exec(t))) { const n = m[1] === 'media' ? .5 : /^u/.test(m[1]) ? 1 : +m[1]; return { do: 'timer', s: Math.round(n * { segundo: 1, minuto: 60, hora: 3600 }[m[2]]) } }
  if ((m = /^(?:recuerdame|avisame) (.{2,80}?) (?:en|dentro de) (\d+|un|una|media) (segundo|minuto|hora)s?$/.exec(t))) { const n = m[2] === 'media' ? .5 : /^u/.test(m[2]) ? 1 : +m[2]; return { do: 'timer', what: m[1].replace(/^(?:que|de) /, ''), s: Math.round(n * { segundo: 1, minuto: 60, hora: 3600 }[m[3]]) } }
  if ((m = /^(?:pon|sube|baja)?(?: ?(?:el|al))? ?volumen (?:a|al|en) (\d{1,3})(?: por ciento)?$/.exec(t))) return { do: 'volumen', to: Math.min(100, +m[1]) }; if (/^(?:volumen al maximo|sube(?:le)? (?:el volumen )?al maximo)$/.test(t)) return { do: 'volumen', to: 100 }
  if ((m = /^(sube|subele|baja|bajale)(?: (?:al |el )?(?:volumen|sonido))?(?: (\d{1,2}))?$/.exec(t)) || (m = /^(mas|menos) volumen$/.exec(t))) return { do: 'volumen', by: (/^(?:sub|mas)/.test(m[1]) ? 1 : -1) * (+m[2] || 10) }
  if (/^(?:silencia|silencio|mutea|quita el (?:sonido|silencio)|activa el sonido|desmutea|mudo)(?: (?:la )?(?:compu|computadora|pc))?$/.test(t)) return { do: 'tecla', key: 'mute' }
  if (/^(?:pausa|pausalo|pausala|play|reproduce|continua|sigue|dale play|quita la pausa|para la musica|pon la musica)(?: (?:la )?(?:musica|cancion|video|pelicula|serie))?$/.test(t)) return { do: 'tecla', key: 'play' }
  if (/^(?:siguiente|pasa|salta|otra|cambia)(?: (?:la |de )?(?:cancion|video|musica))?$|^(?:pon )?la siguiente(?: cancion)?$/.test(t)) return { do: 'tecla', key: 'next' }; if (/^(?:anterior|cancion anterior|la anterior|(?:pon )?la cancion anterior)$/.test(t)) return { do: 'tecla', key: 'prev' }
  const PC = '(?:la |mi |el )?(?:compu|computadora|pc|ordenador|laptop|pantalla|equipo)'; if (new RegExp(`^bloquea(?: ${PC})?$`).test(t)) return { do: 'bloquear' }; if (new RegExp(`^(?:suspende|duerme)(?: ${PC})?$`).test(t)) return { do: 'suspender' }; if ((m = new RegExp(`^(apaga|reinicia) ${PC}$`).exec(t))) return { do: 'energia', what: m[1] === 'apaga' ? 'apagar' : 'reiniciar' }
  if (/^(?:toma|haz|saca|tomar)?(?: ?una?)? ?(?:captura|foto|pantallazo|screenshot)(?: de (?:la )?pantalla)?$/.test(t)) return { do: 'captura' }; if (/^(?:minimiza (?:todo|las ventanas)|muestra(?:me)? el escritorio|ve al escritorio|escritorio)$/.test(t)) return { do: 'minimizar' }
  if ((m = /^(?:busca|buscame|buscar|investiga) (?:en )(youtube|google|netflix|spotify|wikipedia|maps|imagenes|tiktok) (.{2,})$/.exec(t))) return { do: 'buscar', where: m[1], q: m[2] }; if ((m = /^(?:busca|buscame|buscar|pon|ponme|reproduce) (.{2,}?) en (youtube|google|netflix|spotify|wikipedia|maps|imagenes|tiktok)$/.exec(t))) return { do: 'buscar', where: m[2], q: m[1].replace(/^(?:la cancion|el video|videos) (?:de )?/, '') }
  if ((m = /^(?:busca|buscame|buscar) (?:fotos|imagenes) de (.{2,})$/.exec(t))) return { do: 'buscar', where: 'imagenes', q: m[1] }; if ((m = /^(?:busca|buscame|buscar) (.{2,})$/.exec(t))) return { do: 'buscar', where: 'google', q: m[1] }
  if ((m = /^(?:abre|abreme|abrir|inicia|entra a|ve a|pon) (.{2,60})$/.exec(plain(raw))) && (!/^pon/.test(t) || SITES[m[1]])) return { do: 'abrir', what: m[1] }; if ((m = /^(?:cierra|cerrar|cierrame) (.{3,60})$/.exec(plain(raw)))) return { do: 'cerrar', what: m[1].replace(/^(?:la app de |la aplicacion |el juego |el |la )/, '') }
  const c = calc(raw); if (c != null && /[a-z+*/x×-]/.test(plain(raw) + raw.replace(/[\d\s.,]/g, '')) && !/^\d+$/.test(t)) return { do: 'cuenta', value: c }
  return null
}
/** Una frase puede traer varias órdenes: «abre youtube y sube el volumen». Si alguna parte no se entiende, contesta la IA. */
export function understand (said) {
  const t = strip(said); if (!t) return []; const raw = /[+*/%×]|\d[.,]\d|\d *-/.test(said) ? said : t; const whole = one(raw); if (whole && !/ y (?:luego |despues )?(?:abre|busca|sube|baja|pon|cierra|bloquea|haz|toma|minimiza|silencia|pausa) /.test(t + ' ')) return [whole]
  const parts = t.split(/ (?:y luego|y despues|luego|despues|y) (?=(?:abre|busca|sube|baja|pon|cierra|bloquea|haz|hazme|toma|minimiza|silencia|pausa|muestra|avisame|recuerdame|apaga|calla|activa|modo)\b)/).map(one); return parts.length > 1 && parts.every(Boolean) ? parts : whole ? [whole] : null
}
/** Lo que la IA puede pedir por su cuenta con «HAZ: …». Nada de apagar, cerrar ni bloquear. */
export const SAFE = new Set(['abrir', 'buscar', 'volumen', 'tecla', 'captura', 'minimizar', 'holo', 'mapa', 'ruta', 'poderes', 'timer', 'hora', 'fecha', 'cuenta'])

/** «Te llamas Nova», «quiero llamarte Nova». */
export const rename = text => { const m = /^(?:(?:ahora|desde ahora|a partir de ahora|desde hoy) )?(?:te llamas|te llamaras|tu nombre es|tu nombre sera|quiero llamarte|quiero que te llames|te voy a llamar|cambia tu nombre a|ponte de nombre) ([a-zñ ]{2,24})$/.exec(strip(text)); return m && !/^(?:como|asi|que)\b/.test(m[1]) ? m[1] : null }
