// El manual que se le da a una IA (ChatGPT, Claude, Mon IA…) para que programe un poder, y cómo se lee lo que conteste. Menos de 3900 letras: es el límite del servidor de Mon IA.
export const MANUAL = `Programas «poderes» para Mon IA: efectos que se dibujan encima de la cámara, alrededor de la mano de la persona. Responde SOLO con un bloque de código JavaScript con este formato exacto:

// MON PODER 1
// nombre: Lobo de luz
// clave: lobo
// color: #7fd4ff
// color2: #ffffff
// descripcion: Un lobo que sale de la palma y corre.
function dibujar(m) { … }

«clave» es la palabra que dirá en voz alta: una palabra real en español, corta y sin signos. No uses set, basta, cierra, mon ni poderes.
dibujar(m) se llama unas 60 veces por segundo y pinta el cuadro entero cada vez. Todo está en píxeles; y crece hacia abajo.

DATOS
m.t segundos desde que empezó; m.dt segundos desde el cuadro anterior
m.ancho, m.alto tamaño de la pantalla
m.mano siempre existe: x, y (centro del poder), R (tamaño de referencia, según la mano), gesto ('puño', 'abierta', 'pellizco' o ''), vx, vy (velocidad), angulo (hacia dónde apunta, radianes), puntaX, puntaY (punta del índice)
m.manos lista de 0 a 2 manos vistas, con lo mismo
m.color, m.color2 los colores que eligió la persona: úsalos
m.guardar objeto vacío que se conserva entre cuadros, para posiciones y estados

DIBUJAR (colores '#rrggbb'; fuerza y alfa de 0 a 1)
Con brillo: m.luz(x,y,tam,color,fuerza) punto que resplandece; m.linea(x1,y1,x2,y2,color,fuerza); m.circulo(x,y,r,color,fuerza); m.forma([[x,y],…],color,cerrar,fuerza) contorno; m.chispa(x,y,vx,vy,vida,tam,color,gravedad) partícula que sigue sola
Sólido: m.relleno([[x,y],…],color,alfa); m.elipse(x,y,rx,ry,giro,color,alfa); m.texto(x,y,tam,texto,color,alfa,giro) texto o emoji centrado

REGLAS
- Solo JavaScript normal y Math. No hay document, window, fetch, imágenes, sonido, temporizadores ni librerías.
- Mide todo con m.mano.R para que se vea bien en cualquier pantalla.
- Mueve con m.dt, no por cuadros. Crea lo que dure en m.guardar una sola vez: if (!m.guardar.lista) m.guardar.lista = [].
- Máximo por cuadro: 6000 trazos y 500 sólidos. Pon tope a las listas y quita lo que sale de la pantalla.
- Que reaccione a la mano: que la siga y cambie con al menos un gesto. Para detectar el cambio, guarda el gesto anterior.
- Que se vea espectacular: núcleo brillante, movimiento fluido, chispas y una entrada rápida con m.t.
- Animales, objetos y personajes: constrúyelos con varias elipses, rellenos y formas (cuerpo, cabeza, patas, cola) y anímalos con Math.sin(m.t). Que se reconozcan.

EJEMPLO
// MON PODER 1
// nombre: Bola de energía
// clave: esfera
// color: #7fd4ff
// color2: #ffffff
// descripcion: Una bola que crece al cerrar el puño y estalla al abrir la mano.
function dibujar(m) {
  const g = m.guardar, h = m.mano; if (!g.r) g.r = 0.2
  g.r += ((h.gesto === 'puño' ? 2 : 1) - g.r) * Math.min(1, m.dt * 4)
  const r = h.R * g.r
  m.luz(h.x, h.y, r * 3, m.color, 0.8); m.luz(h.x, h.y, r, m.color2, 1); m.circulo(h.x, h.y, r * 1.4, m.color2, 0.7)
  if (g.antes === 'puño' && h.gesto === 'abierta') for (let i = 0; i < 80; i++) { const a = Math.random() * 6.28; m.chispa(h.x, h.y, Math.cos(a) * r * 6, Math.sin(a) * r * 6, 0.8, 8, m.color, 0) }
  g.antes = h.gesto
}`
/** Lee lo que pegó la persona: el código de una IA (con o sin ```) o un archivo exportado. */
export function read (text) {
  const t = String(text).replace(/\r/g, '').trim(); if (!t) return { error: 'No hay nada que leer.' }; if (t.length > 3e6) return { error: 'Ese archivo es demasiado grande.' }
  const a = t.indexOf('{'); if (/"(?:monPoderes|poderes|style|code)"/.test(t) && a >= 0) { try { const o = JSON.parse(t.slice(a, t.lastIndexOf('}') + 1)); const list = Array.isArray(o.poderes) ? o.poderes : o.style || o.code ? [o] : []; if (list.length || o.sets?.length) return { powers: list, sets: Array.isArray(o.sets) ? o.sets : [] } } catch {} }
  if ((t.match(/```/g) || []).length === 1) return { error: 'La respuesta llegó cortada. Pide algo un poco más sencillo o usa «Copiar para ChatGPT».' }
  const blocks = [...t.matchAll(/```[a-z]*\n([\s\S]*?)```/gi)].map(m => m[1]).filter(b => /dibujar/.test(b)); const src = blocks.length ? blocks : [t.replace(/^```[a-z]*\n?|```$/gi, '')]; const powers = src.flatMap(s => s.split(/(?=^\s*\/\/\s*MON PODER\b)/im)).filter(s => /dibujar\s*(?:=|\()/.test(s)).map(s => { const f = k => (new RegExp(`^\\s*//\\s*${k}\\s*:\\s*(.+)$`, 'im').exec(s)?.[1] || '').trim(); return { name: f('nombre') || 'Poder nuevo', key: f('clave'), color: f('color'), color2: f('color2'), desc: f('descripci[oó]n'), style: 'codigo', code: s.replace(/^\s*\/\/\s*(?:MON PODER\b.*|(?:nombre|clave|color2?|descripci[oó]n)\s*:.*)$/gim, '').trim() } })
  return powers.length ? { powers, sets: [] } : { error: 'No encontré un poder ahí. Copia el bloque de código completo, desde «// MON PODER 1».' }
}
export const RABBITS = `function dibujar(m) {
  const g = m.guardar, h = m.mano, R = h.R; if (!g.l) { g.l = []; g.next = 0 }
  m.luz(h.x, h.y, R * 1.6, m.color, 0.5)
  g.next -= m.dt; if (g.next <= 0 && g.l.length < 9) { g.next = h.gesto === 'puño' ? 0.15 : 0.7; const s = Math.random() < 0.5 ? -1 : 1; g.l.push({ x: h.x, y: h.y, s, v: R * (2 + Math.random() * 1.6), n: Math.random() * 3, t: 0, z: 0.7 + Math.random() * 0.5 }); for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28; m.chispa(h.x, h.y, Math.cos(a) * R * 3, Math.sin(a) * R * 3, 0.5, 6, m.color2, 0) } }
  if (h.gesto === 'abierta' && g.antes === 'puño') for (const c of g.l) c.v *= 2
  g.antes = h.gesto
  g.l = g.l.filter(c => {
    c.t += m.dt; c.x += c.s * c.v * m.dt; c.y += (m.alto * 0.7 - c.y) * m.dt * 1.2
    const k = R * 0.62 * c.z * Math.min(1, c.t * 3), j = Math.abs(Math.sin(c.t * 7 + c.n)), y = c.y - j * k * 1.5, s = c.s, u = -s * (0.5 - j) * 0.5
    const e = (a, b, rx, ry, q, col, al) => m.elipse(c.x + s * a * k, y + b * k, rx * k, ry * k, s * q, col, al)
    e(-0.95, -0.1, 0.26, 0.24, 0, m.color2, 0.95); e(-0.55, 0.5 - j * 0.2, 0.5, 0.2, 0.5 + u, m.color, 0.95); e(0.4, 0.55 - j * 0.2, 0.34, 0.13, -0.6 - u, m.color, 0.95)
    e(0, 0, 0.95, 0.6, -0.12, m.color, 0.95); e(0.72, -1.1, 0.14, 0.52, -0.35 - j * 0.4, m.color, 0.95); e(0.98, -1.1, 0.14, 0.52, -0.05 - j * 0.4, m.color, 0.95); e(0.98, -1.08, 0.06, 0.36, -0.05 - j * 0.4, m.color2, 0.9)
    e(0.9, -0.5, 0.43, 0.37, 0, m.color, 1); e(1.06, -0.58, 0.075, 0.09, 0, '#02101c', 1); e(1.31, -0.45, 0.06, 0.05, 0, m.color2, 1)
    m.luz(c.x, y, k * 3.4, m.color, 0.35); if (Math.random() < m.dt * 14) m.chispa(c.x - s * k, y + k * 0.5, -s * R * 0.4, -R * 0.3, 0.6, 6, m.color2, R)
    return c.x > -k * 3 && c.x < m.ancho + k * 3
  })
}`
