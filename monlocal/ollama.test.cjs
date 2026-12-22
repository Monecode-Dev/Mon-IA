'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { ollamaCandidates, findOllama, createInstaller, WINGET_ARGS } = require('./ollama.cjs');
const tick = () => new Promise(r => setImmediate(r));

test('busca Ollama en el PATH y en la carpeta donde se instala', async () => {
  const env = { LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local' };
  assert.deepEqual(ollamaCandidates(env, 'win32'), ['ollama', 'C:\\Users\\a\\AppData\\Local\\Programs\\Ollama\\ollama.exe']);
  const run = async exe => { if (exe === 'ollama') throw new Error('ENOENT'); };
  assert.match(await findOllama(run, env, 'win32'), /ollama\.exe$/);
  assert.equal(await findOllama(async () => { throw new Error('no'); }, env, 'win32'), null);
});

test('instala el paquete oficial, una vez a la vez, y confirma que responde', async () => {
  const proc = new EventEmitter(); const calls = [];
  const ins = createInstaller({ spawn: (...a) => { calls.push(a); return proc; }, isInstalled: async () => true });
  assert.equal(ins.start(), 'running'); assert.equal(ins.start(), 'busy'); assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'winget'); assert.ok(WINGET_ARGS.includes('Ollama.Ollama'));
  proc.emit('close', 1); await tick();
  assert.equal(ins.status().state, 'done');
});

test('dice qué pasó si falla y permite reintentar', async () => {
  const proc = new EventEmitter();
  const ins = createInstaller({ spawn: () => proc, isInstalled: async () => false });
  ins.start(); proc.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' }));
  assert.equal(ins.status().state, 'failed'); assert.match(ins.status().error, /winget/);
  assert.equal(ins.start(), 'running');
});
