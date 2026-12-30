import test from 'node:test'
import assert from 'node:assert/strict'
import { MANUAL, RABBITS, read } from './app/manual.js'
import { Book, PRESETS, clean, hear } from './app/powers.js'
const store = () => { const d = {}; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v } } }
test('el manual cabe y su ejemplo se puede pegar', () => { assert.ok(MANUAL.length < 3900, String(MANUAL.length)); const r = read('Claro, aquí tienes:\n```js\n' + MANUAL.slice(MANUAL.lastIndexOf('// MON PODER 1')) + '\n```\n¡Disfrútalo!'); assert.equal(r.powers.length, 1); assert.equal(r.powers[0].name, 'Bola de energía'); assert.equal(r.powers[0].key, 'esfera'); assert.ok(!/MON PODER|nombre:/.test(r.powers[0].code)); assert.ok(new Function(r.powers[0].code + ';return dibujar')()) })
test('los poderes de fábrica son válidos y no repiten palabra clave', () => { const b = new Book(store()); for (const w of PRESETS) assert.equal(b.problem(w), null, w.name); assert.ok(new Function(RABBITS + ';return dibujar')()) })
test('un set deja fuera lo demás', () => { const b = new Book(store()); b.active = 'elementos'; assert.equal(hear(b, 'orbe').do, 'fuera'); assert.equal(hear(b, 'mon hielo').do, 'poder'); assert.equal(hear(b, 'todos los poderes').do, 'set'); assert.equal(hear(b, 'set poderes de mone').set, 'mone') })
test('exportar e importar no pierde ni pisa nada', () => {
  const a = new Book(store()); const w = a.put({ ...clean({ name: 'Lobo', key: 'lobo', style: 'codigo', code: 'function dibujar(m){}' }) }); const d = a.put(clean({ id: 'd1', name: 'Estrella', key: 'estrella', style: 'dibujo', paint: [[0, 0, 0.5, 0.5]], steps: [{ when: 'puño', do: 'crecer', s: 2 }] })); a.sets.push({ id: 's1', name: 'Mis bestias', ids: [w.id, 'flamas'] }); a.save()
  const s = store(); const b = new Book(s); b.put(clean({ id: 'otro', name: 'Mi lobo', key: 'lobo' })); const n = b.merge(read(a.pack())); assert.deepEqual([n.powers, n.sets], [2, 3]); assert.equal(b.find(w.id).key, 'lobo dos'); assert.equal(b.find('otro').key, 'lobo'); assert.deepEqual(b.find('d1').steps, d.steps); assert.deepEqual(b.sets.find(x => x.id === 's1').ids, [w.id, 'flamas']); assert.equal(new Book(s).mine.length, 3); b.merge(read(a.pack())); assert.equal(b.mine.length, 3)
})
test('lo que no es un poder se rechaza sin romper nada', () => { for (const t of ['', 'hola', '{"a":1}', '```js\nalert(1)\n```', '{"poderes":', '```js\n// MON PODER 1\nfunction dibujar(m){ m.luz(']) assert.ok(read(t).error, t); const b = new Book(store()); assert.equal(b.merge({ powers: [null, 5, { name: '' }], sets: [{}, null, { name: 'x', ids: ['nada'] }] }).powers, 0); const c = clean({ style: 'x', color: 'red', size: 99, steps: 'no', paint: [[NaN, 5, 1]] }); assert.equal(c.style, 'orbe'); assert.equal(c.size, 2.5) })

test('las palabras que el oído no conoce se piden como suenan', async () => {
  const { Voices } = await import('./app/sonido.js'); const { readFileSync } = await import('node:fs'); const b = new Book(store()); b.hearing(new Voices(readFileSync(new URL('./app/voces.txt', import.meta.url), 'utf8'))); const w = b.words(); assert.ok(w.includes('anti gravedad') && w.includes('púrpura') && !w.includes('antigravedad'))
  for (const [s, id] of [['anti gravedad', 'antigravedad'], ['mon in finito', 'infinito'], ['fl amas', 'flamas'], ['púrpura', 'purpura'], ['enredadera', 'enredadera'], ['anti grabe dad', 'antigravedad']]) assert.equal(hear(b, s, true)?.power?.id, id, s); assert.equal(hear(b, 'jarabe', true), null)
})
