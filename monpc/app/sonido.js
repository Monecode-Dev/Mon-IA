// El reconocedor solo oye palabras de su diccionario (voces.txt). Si le falta una, como «antigravedad», la cambia en silencio por otra que sí conoce.
// Aquí cada palabra nueva se escribe con palabras que él conoce y que suenan igual. El mismo algoritmo vive en Sound.kt.
const bare = t => String(t).toLowerCase().normalize('NFD').replace(/(?!ñ)[\u0300-\u036f]/g, m => m === '\u0303' ? m : '').normalize('NFC')
/** Cómo suena en español de América: «vaca» y «baca» son lo mismo. */
export const sound = t => bare(t).replace(/[^a-zñ]/g, '').replace(/ch/g, 'C').replace(/sh/g, 'C').replace(/ph/g, 'f').replace(/h/g, '').replace(/qu(?=[ei])/g, 'k').replace(/gu(?=[ei])/g, 'G').replace(/g(?=[ei])/g, 'j').replace(/G/g, 'g').replace(/c(?=[ei])/g, 's').replace(/[cq]/g, 'k').replace(/z/g, 's').replace(/v/g, 'b').replace(/w/g, 'gu').replace(/x/g, 'ks').replace(/ll/g, 'y').replace(/y$/, 'i').replace(/(.)\1+/g, '$1')
const NEAR = ['bp', 'dt', 'gk', 'mn', 'nñ', 'lr', 'ei', 'ou', 'sC', 'iy', 'bg', 'jg']; const cost = (a, b) => a === b ? 0 : NEAR.some(p => p.includes(a) && p.includes(b)) ? .5 : 1
/** Distancia entre dos sonidos; se rinde en cuanto pasa de max. */
export function far (a, b, max = 9) { let r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; let low = i; for (let j = 1; j <= b.length; j++) { n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + cost(a[i - 1], b[j - 1])); if (n[j] < low) low = n[j] } if (low > max) return 99; r = n } return r[b.length] }
export class Voices {
  constructor (text) { this.words = text.split('\n').filter(Boolean); this.has = new Set(this.words); this.by = new Map(); this.snd = this.words.map(w => { const s = sound(w); const l = this.by.get(s); if (l) l.push(w); else this.by.set(s, [w]); return s }) }
  /** Las palabras conocidas que suenan igual o casi, de la más parecida a la menos. */
  like (word, max) { const s = sound(word); const out = []; for (let i = 0; i < this.snd.length; i++) { if (Math.abs(this.snd[i].length - s.length) > max) continue; const d = far(s, this.snd[i], max); if (d <= max) out.push([d, this.words[i]]) } return out.sort((a, b) => a[0] - b[0]) }
  /** Formas de decir una palabra: ella misma si la conoce; si no, partida en trozos conocidos o la que más se le parece. */
  one (word) {
    const s = sound(word); if (!s) return []; const same = this.by.get(s) || []; const mine = same.filter(w => bare(w) === bare(word)); if (mine.length) return mine.slice(0, 3); const out = same.slice(0, 3)
    const cuts = []; const go = (i, parts) => { if (i === s.length) { cuts.push(parts); return } if (parts.length === 3) return; for (let j = s.length; j >= i + 2; j--) { const w = this.by.get(s.slice(i, j)); if (w && !(i === 0 && j === s.length)) go(j, [...parts, w.reduce((a, b) => b.length < a.length ? b : a)]) } }; go(0, [])
    cuts.sort((a, b) => a.length - b.length || Math.min(...b.map(x => x.length)) - Math.min(...a.map(x => x.length))); out.push(...cuts.slice(0, 3).map(c => c.join(' ')))
    out.push(...this.like(word, s.length >= 7 ? 1.5 : 1).filter(x => x[0] > 0).slice(0, 3).map(x => x[1])); return [...new Set(out)].slice(0, 6)
  }
  /** Lo mismo para una frase corta. */
  forms (phrase) { let all = ['']; for (const w of bare(phrase).replace(/[^a-zñ ]+/g, ' ').split(' ').filter(Boolean)) { const f = this.one(w); if (!f.length) return []; all = all.flatMap(a => f.map(x => (a + ' ' + x).trim())).slice(0, 8) } return all.filter(Boolean) }
}
const TAKEN = 'hey ey oye ok hola activo pasivo bloquea apaga enciende prende abre busca escucha activa poderes modo todo jarvis mon simon ramon que como cuando donde este esta para por con los las una uno bueno mira ven vamos hoy hay muy mas'.split(' ')
/** null si el nombre sirve; si no, el motivo. */
export function nameProblem (name) { const t = bare(name).replace(/[^a-zñ ]+/g, ' ').trim(); if (t.replace(/ /g, '').length < 3) return 'El nombre necesita al menos 3 letras.'; if (t.length > 20 || t.split(' ').length > 2) return 'Elige un nombre más corto, de una o dos palabras.'; return TAKEN.includes(t) ? 'Ese nombre se confunde con otras palabras que digo. Elige otro.' : null }
