'use strict';
// Encontrar e instalar Ollama. Separado de main.cjs para poder probarlo sin Electron.
const path = require('node:path');

/** Recién instalado, Ollama no está todavía en el PATH de MonLocal: también se busca en su carpeta de siempre. */
function ollamaCandidates(env = process.env, platform = process.platform) {
  if (platform !== 'win32') return ['ollama'];
  const list = ['ollama'];
  if (env.LOCALAPPDATA) list.push(path.win32.join(env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe'));
  if (env.ProgramFiles) list.push(path.win32.join(env.ProgramFiles, 'Ollama', 'ollama.exe'));
  return list;
}

/** El primer ollama que responde a --version, o null. */
async function findOllama(run, env, platform) {
  for (const exe of ollamaCandidates(env, platform)) {
    try { await run(exe, ['--version'], { timeout: 10000, windowsHide: true }); return exe; } catch { /* siguiente */ }
  }
  return null;
}

/** Paquete oficial de Ollama en winget (el instalador de aplicaciones de Windows). Argumentos fijos: nada viene de la web. */
const WINGET_ARGS = ['install', '--id', 'Ollama.Ollama', '--exact', '--source', 'winget', '--silent', '--accept-source-agreements', '--accept-package-agreements', '--disable-interactivity'];

/** Una instalación a la vez. start() → 'running' | 'busy'; status() → { state, error }. */
function createInstaller({ spawn, isInstalled }) {
  let state = 'idle'; let error = '';
  const finish = (s, e = '') => { if (state === 'running') { state = s; error = e; } };
  return {
    status: () => ({ state, error }),
    start() {
      if (state === 'running') return 'busy';
      state = 'running'; error = '';
      let proc;
      try { proc = spawn('winget', WINGET_ARGS, { windowsHide: true, stdio: 'ignore' }); }
      catch (e) { finish('failed', e.message); return 'running'; }
      proc.on('error', e => finish('failed', e.code === 'ENOENT' ? 'Windows no tiene «winget». Instala Ollama desde ollama.com/download.' : e.message));
      // winget también termina con error si ya estaba instalado: lo que cuenta es que Ollama responda.
      proc.on('close', async code => { if (await isInstalled()) finish('done'); else finish('failed', `La instalación no terminó (código ${code}). Instala Ollama desde ollama.com/download.`); });
      return 'running';
    }
  };
}

module.exports = { ollamaCandidates, findOllama, createInstaller, WINGET_ARGS };
