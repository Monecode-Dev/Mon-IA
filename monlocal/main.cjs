'use strict';

const electron = require('electron');
const { app, BrowserWindow, shell, dialog } = electron;
const { createControl } = require('./control.cjs');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createHash, randomUUID } = require('node:crypto');
const { validateTerminalCommand, appendBoundedOutput, MAX_ACTIVE_JOBS, MAX_OUTPUT_CHARS, MAX_JOB_LIFETIME_MS, JOB_RETENTION_MS, hasTerminalCapacity, isValidJobId } = require('./terminal.cjs');
const { findOllama, createInstaller } = require('./ollama.cjs');
const execFileAsync = promisify(execFile);
const ollamaExe = () => findOllama(execFileAsync);
const ollamaInstaller = createInstaller({ spawn, isInstalled: async () => Boolean(await ollamaExe()) });
let installAsking = false;

const HOST = '127.0.0.1';
const PORT = 32145;
const OLLAMA = 'http://127.0.0.1:11434';
const ALLOWED_FQBN = new Set(['arduino:avr:uno','arduino:avr:mega','arduino:avr:nano','arduino:avr:nano:cpu=atmega328old','arduino:renesas_uno:unor4wifi','arduino:renesas_uno:unor4minima']);
const ALLOWED_CORES = new Set(['arduino:avr','arduino:renesas_uno']);
const ALLOWED_BAUD = new Set([300,600,1200,2400,4800,9600,14400,19200,28800,38400,57600,74880,115200,230400]);
let server;
let control;
let ollamaProcess;
let monitorProcess;
let monitorBuffer = '';
let win;
const terminalJobs = new Map();
let pendingTerminalApprovals = 0;
const MAX_RETAINED_TERMINAL_JOBS = 20;
const configPath = () => path.join(app.getPath('userData'), 'monlocal-settings.json');
async function readConfig() { try { return JSON.parse(await fs.promises.readFile(configPath(), 'utf8')); } catch { return {}; } }
async function writeConfig(config) { const target = configPath(); await fs.promises.mkdir(path.dirname(target), { recursive: true }); const temp = `${target}.tmp`; await fs.promises.writeFile(temp, JSON.stringify(config, null, 2), { mode: 0o600 }); await fs.promises.rename(temp, target); }
async function modelDirectory() { const config = await readConfig(); return process.env.OLLAMA_MODELS || config.modelsDirectory || path.join(os.homedir(), '.ollama', 'models'); }

const OFFICIAL_ORIGINS = ['https://mon-ia-system.vercel.app'];
async function allowedOrigin(origin) {
  if (!origin) return true; // CLI / procesos locales; los navegadores siempre envían Origin.
  if (origin === 'null') return false;
  try {
    const u = new URL(origin);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    if (['localhost', '127.0.0.1'].includes(u.hostname) && [5173, 4173, 32145].includes(Number(u.port || (u.protocol === 'https:' ? 443 : 80)))) return true;
    // La web oficial de Mon IA viene autorizada: no hace falta escribir el dominio a mano (cada acción delicada sigue pidiendo permiso aquí).
    if (OFFICIAL_ORIGINS.includes(origin)) return true;
    const config = await readConfig();
    const configured = [...(process.env.MONLOCAL_ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean), ...(Array.isArray(config.allowedOrigins) ? config.allowedOrigins : [])];
    return configured.includes(origin);
  } catch { return false; }
}
function send(res, status, data, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin', 'Access-Control-Allow-Private-Network': 'true' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  res.writeHead(status, headers);
  if (status === 204) return res.end();
  res.end(JSON.stringify(data));
}
function readBody(req, max = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = ''; let size = 0; let settled = false;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > max && !settled) { settled = true; reject(new Error('El contenido supera el límite permitido.')); req.destroy(); }
      else if (!settled) body += chunk.toString('utf8');
    });
    req.on('end', () => { if (settled) return; try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('JSON no válido.')); } });
    req.on('error', e => { if (!settled) reject(e); });
  });
}
function validModel(value) { return typeof value === 'string' && /^[a-zA-Z0-9._:/-]{1,160}$/.test(value) && !value.includes('..'); }
function validPort(value) { return typeof value === 'string' && (/^COM[1-9][0-9]*$/i.test(value) || /^\/dev\/(tty(USB|ACM|S)[A-Za-z0-9._-]*|cu\.[A-Za-z0-9._-]+)$/.test(value)); }
function cliPath() {
  const local = path.join(app.getPath('userData'), 'bin', process.platform === 'win32' ? 'arduino-cli.exe' : 'arduino-cli');
  if (fs.existsSync(local)) return local;
  if (process.platform === 'win32') {
    const candidates = [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Arduino IDE', 'resources', 'app', 'lib', 'backend', 'resources', 'arduino-cli.exe'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Arduino IDE', 'resources', 'app', 'lib', 'backend', 'resources', 'arduino-cli.exe')];
    const found = candidates.find(p => p && fs.existsSync(p)); if (found) return found;
  }
  return 'arduino-cli';
}
async function runArduino(args, options = {}) {
  const result = await execFileAsync(cliPath(), args, { timeout: options.timeout || 180000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, cwd: app.getPath('userData') });
  return `${result.stdout || ''}${result.stderr || ''}`.trim();
}
async function ollamaJson(pathname, options) {
  const response = await fetch(`${OLLAMA}${pathname}`, options);
  if (!response.ok) throw new Error(`Ollama respondió ${response.status}. ${response.status === 404 ? 'Comprueba que el modelo o la ruta existan.' : ''}`);
  return response.json();
}
async function systemResources() {
  const dir = await modelDirectory();
  let storage = null;
  try { const s = await fs.promises.statfs(dir); storage = { path: dir, freeBytes: s.bavail * s.bsize, totalBytes: s.blocks * s.bsize }; }
  catch { try { await fs.promises.mkdir(dir, { recursive: true }); const s = await fs.promises.statfs(dir); storage = { path: dir, freeBytes: s.bavail * s.bsize, totalBytes: s.blocks * s.bsize }; } catch { storage = { path: dir, available: false }; } }
  return { platform: process.platform, arch: process.arch, cpu: os.cpus()?.[0]?.model || 'No disponible', cpuCores: os.cpus()?.length || null, totalRamBytes: os.totalmem(), freeRamBytes: os.freemem(), storage, gpu: { detected: false, note: 'La detección de GPU no está disponible en esta versión.' } };
}
async function listPorts() {
  const raw = await runArduino(['board', 'list', '--json'], { timeout: 20000 });
  let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Error('Arduino CLI devolvió una lista de puertos no válida.'); }
  const ports = (Array.isArray(parsed) ? parsed : (parsed.detected_ports || parsed.ports || [])).map(p => ({ address: p.port?.address || p.address || '', protocol: p.port?.protocol || p.protocol || '', protocolLabel: p.port?.protocol_label || p.port?.label || p.protocol_label || p.label || '', boards: p.matching_boards || p.boards || [] })).filter(p => validPort(p.address));
  return ports;
}
async function createSketch(code) {
  if (typeof code !== 'string' || !code.trim() || code.length > 100000) throw new Error('El código está vacío o supera el límite de 100 KB.');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'monlocal-arduino-'));
  const sketchDir = path.join(dir, 'MonArduino');
  await fs.promises.mkdir(sketchDir);
  await fs.promises.writeFile(path.join(sketchDir, 'MonArduino.ino'), code, 'utf8');
  return { dir, sketchDir };
}
function stopMonitor() {
  if (monitorProcess && !monitorProcess.killed) monitorProcess.kill();
  monitorProcess = null;
}
async function getTerminalWorkspace() {
  const config = await readConfig();
  const candidate = typeof config.terminalWorkspace === 'string' ? config.terminalWorkspace : '';
  if (!candidate || !path.isAbsolute(candidate)) return null;
  try {
    const real = await fs.promises.realpath(candidate);
    const stat = await fs.promises.stat(real);
    return stat.isDirectory() ? real : null;
  } catch { return null; }
}
function activeTerminalJobs() { return [...terminalJobs.values()].filter(job => job.status === 'running').length; }
function appendTerminalOutput(job, chunk) {
  const result = appendBoundedOutput(job.output, chunk, MAX_OUTPUT_CHARS);
  job.output = result.output;
  job.truncated = job.truncated || result.truncated;
}
function finishTerminalJob(job, status, exitCode = null, error = '') {
  if (!job || job.status !== 'running') return;
  job.status = status;
  job.exitCode = Number.isInteger(exitCode) ? exitCode : null;
  if (error) appendTerminalOutput(job, `\n${error}\n`);
  job.finishedAt = Date.now();
  clearTimeout(job.timer);
  job.cleanupTimer = setTimeout(() => terminalJobs.delete(job.id), JOB_RETENTION_MS);
  job.cleanupTimer.unref?.();
}
function stopTerminalJob(job, reason = 'stopped') {
  if (!job || job.status !== 'running') return false;
  clearTimeout(job.timer);
  job.status = reason;
  job.finishedAt = Date.now();
  try {
    if (process.platform === 'win32' && job.proc?.pid) {
      execFile('taskkill', ['/PID', String(job.proc.pid), '/T', '/F'], { windowsHide: true }, () => {});
    } else if (job.proc?.pid) {
      try { process.kill(-job.proc.pid, 'SIGTERM'); } catch { job.proc.kill('SIGTERM'); }
      const killTimer = setTimeout(() => { try { process.kill(-job.proc.pid, 'SIGKILL'); } catch { /* terminó */ } }, 1200);
      killTimer.unref?.();
    }
  } catch { try { job.proc?.kill(); } catch { /* terminado */ } }
  job.cleanupTimer = setTimeout(() => terminalJobs.delete(job.id), JOB_RETENTION_MS);
  job.cleanupTimer.unref?.();
  return true;
}
function pruneTerminalJobs() {
  const ended = [...terminalJobs.values()].filter(job => job.status !== 'running').sort((a, b) => (a.finishedAt || a.startedAt) - (b.finishedAt || b.startedAt));
  while (terminalJobs.size >= MAX_ACTIVE_JOBS + MAX_RETAINED_TERMINAL_JOBS && ended.length) {
    const oldest = ended.shift();
    clearTimeout(oldest.cleanupTimer);
    terminalJobs.delete(oldest.id);
  }
}
function startTerminalJob(command, cwd) {
  pruneTerminalJobs();
  let executable; let args;
  if (process.platform === 'win32') {
    executable = process.env.MONLOCAL_POWERSHELL || 'powershell.exe';
    args = ['-NoLogo', '-NoProfile', '-Command', command];
  } else if (process.platform === 'darwin') {
    executable = '/bin/zsh';
    args = ['-lc', command];
  } else {
    executable = '/bin/bash';
    args = ['-lc', command];
  }
  const proc = spawn(executable, args, { cwd, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  const job = { id: randomUUID(), command, cwd, proc, output: '', truncated: false, status: 'running', exitCode: null, startedAt: Date.now(), finishedAt: null, timer: null, cleanupTimer: null };
  terminalJobs.set(job.id, job);
  proc.stdout?.on('data', chunk => appendTerminalOutput(job, chunk.toString('utf8')));
  proc.stderr?.on('data', chunk => appendTerminalOutput(job, chunk.toString('utf8')));
  proc.once('error', error => finishTerminalJob(job, 'error', null, error.message || 'No se pudo iniciar el comando.'));
  proc.once('close', (code, signal) => {
    if (job.status !== 'running') return;
    if (signal) appendTerminalOutput(job, `\n[Proceso finalizado por señal ${signal}]\n`);
    finishTerminalJob(job, code === 0 ? 'completed' : 'failed', code);
  });
  job.timer = setTimeout(() => {
    appendTerminalOutput(job, '\n[MonLocal detuvo el proceso al alcanzar el límite de 10 minutos.]\n');
    stopTerminalJob(job, 'timeout');
  }, MAX_JOB_LIFETIME_MS);
  job.timer.unref?.();
  return job;
}
function terminalJobView(job) {
  return { jobId: job.id, command: job.command, cwd: job.cwd, output: job.output, truncated: job.truncated, status: job.status, exitCode: job.exitCode, startedAt: job.startedAt, finishedAt: job.finishedAt };
}

function startBridge() {
  control = createControl(electron);
  server = http.createServer(async (req, res) => {
    const origin = req.headers.origin || '';
    const host = String(req.headers.host || '').toLowerCase();
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    if (!['127.0.0.1:32145', 'localhost:32145'].includes(host)) return send(res, 403, { ok: false, error: 'Host local no autorizado.' }, '');
    const localDesktopPaths = new Set(['/health', '/open/ollama', '/settings/allow-origin', '/settings/choose-model-directory']);
    const localDesktopRequest = origin === 'null' && localDesktopPaths.has(url.pathname);
    if (!(await allowedOrigin(origin)) && !localDesktopRequest) return send(res, 403, { ok: false, error: 'Origen no autorizado. Añade el dominio exacto desde la ventana de MonLocal.' }, '');
    if (req.method === 'OPTIONS') return send(res, 204, {}, origin);
    try {
      if (req.method === 'GET' && url.pathname === '/health') {
        let version = null;
        try { version = (await ollamaJson('/api/version')).version || null; } catch { /* motor no disponible */ }
        return send(res, 200, { ok: true, name: 'MonLocal', version: app.getVersion(), engine: version ? 'Ollama' : 'not-ready', engineVersion: version }, origin);
      }
      if (req.method === 'GET' && url.pathname === '/system/resources') return send(res, 200, { ok: true, ...(await systemResources()) }, origin);
      if (req.method === 'GET' && url.pathname === '/terminal/status') {
        const workspace = await getTerminalWorkspace();
        return send(res, 200, { ok: true, supported: true, platform: process.platform, shell: process.platform === 'win32' ? 'PowerShell' : process.platform === 'darwin' ? 'zsh' : 'bash', workspace, activeJobs: activeTerminalJobs(), maxActiveJobs: MAX_ACTIVE_JOBS, maxJobMinutes: Math.round(MAX_JOB_LIFETIME_MS / 60000) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/terminal/choose-workspace') {
        if (!win || win.isDestroyed()) return send(res, 503, { ok: false, error: 'La ventana de MonLocal no está disponible.' }, origin);
        const choice = await dialog.showOpenDialog(win, { title: 'Elige la carpeta de trabajo de Mon IA', properties: ['openDirectory', 'createDirectory'] });
        if (choice.canceled || !choice.filePaths?.[0]) return send(res, 200, { ok: true, canceled: true, workspace: await getTerminalWorkspace() }, origin);
        const selected = await fs.promises.realpath(choice.filePaths[0]);
        const stat = await fs.promises.stat(selected);
        if (!stat.isDirectory()) return send(res, 400, { ok: false, error: 'Selecciona una carpeta válida.' }, origin);
        const config = await readConfig(); config.terminalWorkspace = selected; await writeConfig(config);
        return send(res, 200, { ok: true, canceled: false, workspace: selected }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/terminal/run') {
        const body = await readBody(req, 12 * 1024);
        const checked = validateTerminalCommand(body.command);
        if (!checked.ok) return send(res, 400, { ok: false, error: checked.error }, origin);
        const workspace = await getTerminalWorkspace();
        if (!workspace) return send(res, 409, { ok: false, error: 'Primero selecciona una carpeta de trabajo.' }, origin);
        if (!hasTerminalCapacity(activeTerminalJobs(), pendingTerminalApprovals, MAX_ACTIVE_JOBS)) return send(res, 429, { ok: false, error: `Ya hay ${MAX_ACTIVE_JOBS} procesos activos o esperando autorización. Detén uno o espera a que termine una autorización.` }, origin);
        if (!win || win.isDestroyed()) return send(res, 503, { ok: false, error: 'La ventana de MonLocal no está disponible para pedir autorización.' }, origin);
        // Reserva un cupo mientras el usuario decide; evita superar el límite con solicitudes simultáneas.
        pendingTerminalApprovals++;
        try {
          const approval = await dialog.showMessageBox(win, {
            type: 'warning', title: 'MonLocal · Autorizar comando de terminal', noLink: true,
            buttons: ['Ejecutar comando', 'Cancelar'], defaultId: 1, cancelId: 1,
            message: 'Mon IA solicita ejecutar un comando en tu computadora.',
            detail: `Carpeta de trabajo:\n${workspace}\n\nComando completo (sin recortar):\n${checked.command}\n\nLos comandos se ejecutan con los permisos de tu cuenta de usuario y pueden acceder a otros archivos del equipo. Revisa el comando completo antes de autorizarlo. MonLocal bloquea algunas operaciones destructivas conocidas, pero no es una caja de arena del sistema.`
          });
          if (approval.response !== 0) return send(res, 403, { ok: false, code: 'denied', error: 'Comando cancelado. No se ejecutó.' }, origin);
          const job = startTerminalJob(checked.command, workspace);
          return send(res, 202, { ok: true, ...terminalJobView(job) }, origin);
        } finally {
          pendingTerminalApprovals = Math.max(0, pendingTerminalApprovals - 1);
        }
      }
      const terminalJobMatch = /^\/terminal\/jobs\/([a-f0-9-]{36})$/i.exec(url.pathname);
      if (req.method === 'GET' && terminalJobMatch) {
        const jobId = terminalJobMatch[1];
        if (!isValidJobId(jobId) || !terminalJobs.has(jobId)) return send(res, 404, { ok: false, error: 'No se encontró ese proceso. Puede que ya haya caducado.' }, origin);
        return send(res, 200, { ok: true, ...terminalJobView(terminalJobs.get(jobId)) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/terminal/stop') {
        const body = await readBody(req, 4096);
        if (!isValidJobId(body.jobId)) return send(res, 400, { ok: false, error: 'Identificador de proceso no válido.' }, origin);
        const job = terminalJobs.get(body.jobId);
        if (!job) return send(res, 404, { ok: false, error: 'No se encontró ese proceso.' }, origin);
        const stopped = stopTerminalJob(job, 'stopped');
        return send(res, 200, { ok: true, stopped }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/settings/allow-origin') {
        const body = await readBody(req, 4096);
        if (body.confirm !== true || typeof body.origin !== 'string') return send(res, 400, { ok: false, error: 'Debes confirmar el dominio.' }, origin);
        let parsed; try { parsed = new URL(body.origin); } catch { return send(res, 400, { ok: false, error: 'Dominio no válido.' }, origin); }
        if (parsed.protocol !== 'https:' || parsed.origin !== body.origin || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return send(res, 400, { ok: false, error: 'Usa únicamente el origen HTTPS exacto, sin rutas ni parámetros.' }, origin);
        const config = await readConfig(); const origins = Array.isArray(config.allowedOrigins) ? config.allowedOrigins : [];
        if (!origins.includes(parsed.origin)) origins.push(parsed.origin);
        config.allowedOrigins = origins.slice(-10); await writeConfig(config);
        return send(res, 200, { ok: true, origin: parsed.origin }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/settings/choose-model-directory') {
        if (!win) return send(res, 503, { ok: false, error: 'La ventana de MonLocal no está disponible.' }, origin);
        const choice = await dialog.showOpenDialog(win, { title: 'Ubicación de los modelos locales', properties: ['openDirectory', 'createDirectory'] });
        if (choice.canceled || !choice.filePaths[0]) return send(res, 200, { ok: true, canceled: true }, origin);
        const selected = path.resolve(choice.filePaths[0]); await fs.promises.mkdir(selected, { recursive: true });
        const config = await readConfig(); config.modelsDirectory = selected; await writeConfig(config);
        return send(res, 200, { ok: true, directory: selected, restartRequired: true, message: 'Ubicación guardada. Reinicia Ollama para que utilice la nueva carpeta. Si Ollama ya se ejecuta como servicio externo, cambia su configuración por separado.' }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/engine/start') {
        try { await ollamaJson('/api/version'); return send(res, 200, { ok: true, started: false, message: 'Ollama ya está respondiendo.' }, origin); } catch { /* iniciar proceso propio */ }
        if (ollamaProcess && !ollamaProcess.killed) return send(res, 200, { ok: true, started: true, message: 'El motor está iniciándose.' }, origin);
        const exe = await ollamaExe();
        if (!exe) return send(res, 503, { ok: false, error: 'Ollama no está instalado. Instálalo desde Mon IA o desde su sitio oficial y vuelve a intentarlo.' }, origin);
        const modelsDir = await modelDirectory();
        ollamaProcess = spawn(exe, ['serve'], { detached: false, windowsHide: true, stdio: 'ignore', env: { ...process.env, OLLAMA_MODELS: modelsDir } });
        ollamaProcess.on('error', () => { ollamaProcess = null; });
        return send(res, 202, { ok: true, started: true, message: 'Se solicitó iniciar Ollama. Vuelve a comprobar el estado en unos segundos.' }, origin);
      }
      // Instalar Ollama con un permiso en una ventana nativa: la página web no puede instalar nada por su cuenta.
      if (req.method === 'GET' && url.pathname === '/engine/install') return send(res, 200, { ok: true, ...ollamaInstaller.status() }, origin);
      if (req.method === 'POST' && url.pathname === '/engine/install') {
        const body = await readBody(req, 4096); if (body.confirm !== true) return send(res, 400, { ok: false, error: 'Falta la confirmación.' }, origin);
        if (process.platform !== 'win32') return send(res, 501, { ok: false, error: 'La instalación automática solo está disponible en Windows.' }, origin);
        if (ollamaInstaller.status().state === 'running') return send(res, 202, { ok: true, state: 'running' }, origin);
        if (!win || installAsking) return send(res, 409, { ok: false, error: 'Responde primero la ventana de MonLocal.' }, origin);
        installAsking = true;
        try {
          if (win.isMinimized()) win.restore(); win.show(); win.focus();
          const answer = await dialog.showMessageBox(win, { type: 'question', title: 'Instalar Ollama', message: '¿Instalar Ollama en esta computadora?', detail: 'Mon IA lo pide para usar modelos sin Internet. Es gratis y se descarga con winget, el instalador de aplicaciones de Windows. Al aceptar, aceptas también los términos de winget y de Ollama.', buttons: ['Instalar', 'Ahora no'], defaultId: 1, cancelId: 1, noLink: true });
          if (answer.response !== 0) return send(res, 403, { ok: false, code: 'denied', error: 'No diste permiso para instalar Ollama.' }, origin);
        } finally { installAsking = false; }
        ollamaInstaller.start();
        return send(res, 202, { ok: true, state: 'running' }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/engine/stop') {
        if (!ollamaProcess || ollamaProcess.killed) return send(res, 200, { ok: true, stopped: false, message: 'MonLocal no inició este proceso. Cierra Ollama desde su propia aplicación si deseas detenerlo.' }, origin);
        ollamaProcess.kill(); ollamaProcess = null;
        return send(res, 200, { ok: true, stopped: true }, origin);
      }
      if (req.method === 'GET' && url.pathname === '/models') {
        const [tags, running] = await Promise.all([ollamaJson('/api/tags'), ollamaJson('/api/ps').catch(() => ({ models: [] }))]);
        const active = new Set((running.models || []).map(m => m.name));
        return send(res, 200, { ok: true, models: (tags.models || []).map(m => ({ name: m.name, size: m.size, modifiedAt: m.modified_at, digest: m.digest, running: active.has(m.name) })) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/models/show') {
        const body = await readBody(req, 16 * 1024); if (!validModel(body.model)) return send(res, 400, { ok: false, error: 'Identificador de modelo no válido.' }, origin);
        return send(res, 200, { ok: true, model: await ollamaJson('/api/show', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: body.model }) }) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/models/pull') {
        const body = await readBody(req, 16 * 1024);
        if (!validModel(body.model) || body.confirm !== true) return send(res, 400, { ok: false, error: 'Modelo no válido o descarga sin confirmación.' }, origin);
        const upstream = await fetch(`${OLLAMA}/api/pull`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: body.model, stream: true }) });
        if (!upstream.ok || !upstream.body) return send(res, 503, { ok: false, error: `No se pudo iniciar la descarga (Ollama ${upstream.status}).` }, origin);
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {}) });
        const reader = upstream.body.getReader();
        try { for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)); } } finally { res.end(); }
        return;
      }
      if (req.method === 'POST' && url.pathname === '/models/delete') {
        const body = await readBody(req, 16 * 1024);
        if (!validModel(body.model) || body.confirm !== true) return send(res, 400, { ok: false, error: 'Debes confirmar la eliminación del modelo.' }, origin);
        await ollamaJson('/api/delete', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: body.model }) });
        return send(res, 200, { ok: true, deleted: body.model }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/chat') {
        const body = await readBody(req);
        if (!validModel(body.model) || !Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 80) return send(res, 400, { ok: false, error: 'Modelo o historial no válido.' }, origin);
        const messages = body.messages.map(m => ({ role: ['system','user','assistant'].includes(m.role) ? m.role : 'user', content: typeof m.content === 'string' ? m.content.slice(0, 30000) : '' })).filter(m => m.content);
        const bounded = (value, fallback, min, max) => { const n = Number(value); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
        const options = { num_ctx: bounded(body.context, 2048, 512, 131072), temperature: bounded(body.temperature, 0.7, 0, 2), top_p: bounded(body.topP, 0.9, 0, 1), num_predict: bounded(body.maxOutputTokens, 1024, 64, 8192) };
        const abort = new AbortController(); res.on('close', () => abort.abort());
        const upstream = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: body.model, messages, stream: true, options }), signal: abort.signal });
        if (!upstream.ok || !upstream.body) { const detail = await upstream.text().catch(() => ''); return send(res, upstream.status || 503, { ok: false, error: detail.slice(0, 2000) || `Ollama respondió ${upstream.status}.` }, origin); }
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(origin ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {}) });
        const reader = upstream.body.getReader();
        try { for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)); } } catch (e) { if (!abort.signal.aborted) throw e; } finally { if (!res.writableEnded) res.end(); }
        return;
      }
      if (req.method === 'POST' && url.pathname === '/arduino/install-cli') {
        const body = await readBody(req, 4096);
        if (body.confirm !== true) return send(res, 400, { ok: false, error: 'La instalación requiere confirmación.' }, origin);
        if (process.platform !== 'win32' || process.arch !== 'x64') return send(res, 501, { ok: false, error: 'El instalador integrado está preparado únicamente para Windows x64.' }, origin);
        const version = '1.6.0';
        const asset = `arduino-cli_${version}_Windows_64bit.zip`;
        const expectedSha256 = '2769b9b282ce597db9679d8ec14d726d57004ca4205ef4d7a795bf36b6cdc9d8';
        const url = `https://github.com/arduino/arduino-cli/releases/download/v${version}/${asset}`;
        let response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(180000) });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          if (!location) return send(res, 502, { ok: false, error: 'GitHub no proporcionó destino de descarga.' }, origin);
          const target = new URL(location, url);
          if (target.protocol !== 'https:' || !['release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(target.hostname)) return send(res, 502, { ok: false, error: 'El servidor redirigió a un host no autorizado.' }, origin);
          response = await fetch(target, { redirect: 'error', signal: AbortSignal.timeout(180000) });
        }
        if (!response.ok || !response.body) return send(res, 503, { ok: false, error: `No se pudo descargar Arduino CLI (${response.status}).` }, origin);
        const finalHost = new URL(response.url).hostname;
        if (!['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(finalHost)) return send(res, 502, { ok: false, error: 'El servidor redirigió a un host no autorizado.' }, origin);
        const contentLength = Number(response.headers.get('content-length') || 0);
        if (contentLength > 50000000) return send(res, 502, { ok: false, error: 'El archivo excede el tamaño máximo permitido.' }, origin);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length < 1000000 || bytes.length > 50000000) return send(res, 502, { ok: false, error: 'El tamaño del archivo descargado no es válido.' }, origin);
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (digest !== expectedSha256) return send(res, 502, { ok: false, error: 'La verificación SHA-256 falló. El ejecutable no se instalará.' }, origin);
        const base = path.join(app.getPath('userData'), 'bin'); await fs.promises.mkdir(base, { recursive: true });
        const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'monlocal-cli-'));
        const zipPath = path.join(tempDir, asset); const extractDir = path.join(tempDir, 'extract');
        try {
          await fs.promises.writeFile(zipPath, bytes, { mode: 0o600 }); await fs.promises.mkdir(extractDir);
          const psQuote = value => String(value).replace(/'/g, "''");
          await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${psQuote(zipPath)}' -DestinationPath '${psQuote(extractDir)}' -Force`], { timeout: 60000, windowsHide: true, maxBuffer: 1024 * 1024 });
          const extracted = path.join(extractDir, 'arduino-cli.exe');
          if (!fs.existsSync(extracted)) throw new Error('El ZIP verificado no contiene arduino-cli.exe.');
          const target = path.join(base, 'arduino-cli.exe'); const staged = `${target}.new`;
          await fs.promises.copyFile(extracted, staged); await fs.promises.rename(staged, target);
          const check = await execFileAsync(target, ['version'], { timeout: 15000, windowsHide: true });
          return send(res, 200, { ok: true, installed: true, version, output: `${check.stdout || check.stderr || `Arduino CLI ${version}`}
SHA-256 verificado.` }, origin);
        } finally { await fs.promises.rm(tempDir, { recursive: true, force: true }); }
      }
      if (req.method === 'POST' && url.pathname === '/arduino/install-library') {
        const body = await readBody(req, 4096);
        if (body.confirm !== true || body.library !== 'Servo') return send(res, 400, { ok: false, error: 'Biblioteca no permitida o instalación sin confirmar.' }, origin);
        const indexOutput = await runArduino(['lib', 'update-index'], { timeout: 180000 });
        const output = await runArduino(['lib', 'install', 'Servo'], { timeout: 240000 });
        return send(res, 200, { ok: true, library: 'Servo', output: `${indexOutput}\n${output}`.slice(-10000) }, origin);
      }
      if (req.method === 'GET' && url.pathname === '/arduino/status') {
        const ideCandidates = process.platform === 'win32' ? [path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Arduino IDE', 'Arduino IDE.exe'), path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Arduino IDE', 'Arduino IDE.exe'), path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Arduino IDE', 'Arduino IDE.exe')] : [];
        const idePath = ideCandidates.find(p => p && fs.existsSync(p)) || null;
        try { const version = await runArduino(['version'], { timeout: 8000 }); return send(res, 200, { ok: true, arduinoCli: true, arduinoCliVersion: version.slice(0, 160), cliPath: cliPath(), arduinoIde: Boolean(idePath), arduinoIdePath: idePath }, origin); }
        catch { return send(res, 200, { ok: true, arduinoCli: false, arduinoIde: Boolean(idePath), arduinoIdePath: idePath, error: 'Arduino CLI no está instalado o no está en PATH.' }, origin); }
      }
      if (req.method === 'GET' && url.pathname === '/arduino/ports') return send(res, 200, { ok: true, ports: await listPorts() }, origin);
      if (req.method === 'GET' && url.pathname === '/arduino/cores') return send(res, 200, { ok: true, output: await runArduino(['core', 'list'], { timeout: 20000 }) }, origin);
      if (req.method === 'POST' && url.pathname === '/arduino/install-core') {
        const body = await readBody(req, 16 * 1024); if (!ALLOWED_CORES.has(body.core)) return send(res, 400, { ok: false, error: 'Paquete de placa no permitido.' }, origin);
        const output = await runArduino(['core', 'update-index'], { timeout: 180000 });
        const installed = await runArduino(['core', 'install', body.core], { timeout: 300000 });
        return send(res, 200, { ok: true, output: `${output}\n${installed}`.slice(-12000) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/arduino/upgrade-core') {
        const body = await readBody(req, 16 * 1024); if (!ALLOWED_CORES.has(body.core) || body.confirm !== true) return send(res, 400, { ok: false, error: 'Actualización no válida o sin confirmación.' }, origin);
        const output = await runArduino(['core', 'upgrade', body.core], { timeout: 300000 });
        return send(res, 200, { ok: true, output: output.slice(-12000) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/arduino/uninstall-core') {
        const body = await readBody(req, 16 * 1024); if (!ALLOWED_CORES.has(body.core) || body.confirm !== true) return send(res, 400, { ok: false, error: 'Eliminación no válida o sin confirmación.' }, origin);
        const output = await runArduino(['core', 'uninstall', body.core], { timeout: 180000 });
        return send(res, 200, { ok: true, output: output.slice(-12000) }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/arduino/compile') {
        const body = await readBody(req, 128 * 1024);
        if (!ALLOWED_FQBN.has(body.fqbn)) return send(res, 400, { ok: false, error: 'Modelo de placa no permitido.' }, origin);
        const sketch = await createSketch(body.code);
        try { const output = await runArduino(['compile', '--fqbn', body.fqbn, sketch.sketchDir], { timeout: 240000 }); return send(res, 200, { ok: true, compiled: true, output: output.slice(-16000) }, origin); }
        catch (e) { return send(res, 422, { ok: false, compiled: false, error: e.message || 'Error de compilación.', output: `${e.stdout || ''}\n${e.stderr || ''}`.slice(-16000) }, origin); }
        finally { await fs.promises.rm(sketch.dir, { recursive: true, force: true }); }
      }
      if (req.method === 'POST' && url.pathname === '/arduino/upload') {
        const body = await readBody(req, 128 * 1024);
        if (!ALLOWED_FQBN.has(body.fqbn)) return send(res, 400, { ok: false, error: 'Modelo de placa no permitido.' }, origin);
        if (!validPort(body.port)) return send(res, 400, { ok: false, error: 'Puerto serial no válido.' }, origin);
        if (body.confirm !== true) return send(res, 400, { ok: false, error: 'La carga requiere confirmación explícita.' }, origin);
        const sketch = await createSketch(body.code);
        try {
          const compile = await runArduino(['compile', '--fqbn', body.fqbn, sketch.sketchDir], { timeout: 240000 });
          const upload = await runArduino(['upload', '--fqbn', body.fqbn, '--port', body.port, sketch.sketchDir], { timeout: 180000 });
          return send(res, 200, { ok: true, compiled: true, uploaded: true, output: `${compile}\n\n${upload}`.slice(-16000) }, origin);
        } catch (e) { return send(res, 422, { ok: false, compiled: false, uploaded: false, error: e.message || 'No se pudo compilar o cargar.', output: `${e.stdout || ''}\n${e.stderr || ''}`.slice(-16000) }, origin); }
        finally { await fs.promises.rm(sketch.dir, { recursive: true, force: true }); }
      }
      if (req.method === 'POST' && url.pathname === '/arduino/monitor/start') {
        const body = await readBody(req, 16 * 1024);
        if (!validPort(body.port) || !ALLOWED_BAUD.has(Number(body.baud))) return send(res, 400, { ok: false, error: 'Puerto o velocidad serial no permitidos.' }, origin);
        stopMonitor(); monitorBuffer = '';
        monitorProcess = spawn(cliPath(), ['monitor', '--port', body.port, '--config', `baudrate=${Number(body.baud)}`], { windowsHide: true, stdio: ['pipe','pipe','pipe'], cwd: app.getPath('userData') });
        monitorProcess.stdout.on('data', d => { monitorBuffer = (monitorBuffer + d.toString('utf8')).slice(-100000); });
        monitorProcess.stderr.on('data', d => { monitorBuffer = (monitorBuffer + d.toString('utf8')).slice(-100000); });
        monitorProcess.on('error', e => { monitorBuffer += `\n${e.message}`; monitorProcess = null; });
        monitorProcess.on('exit', () => { monitorProcess = null; });
        return send(res, 202, { ok: true, started: true }, origin);
      }
      if (req.method === 'GET' && url.pathname === '/arduino/monitor/read') { const output = monitorBuffer; monitorBuffer = ''; return send(res, 200, { ok: true, running: Boolean(monitorProcess && !monitorProcess.killed), output }, origin); }
      if (req.method === 'POST' && url.pathname === '/arduino/monitor/write') {
        const body = await readBody(req, 4096); if (!monitorProcess || !monitorProcess.stdin.writable) return send(res, 409, { ok: false, error: 'El monitor serial no está conectado.' }, origin);
        if (typeof body.text !== 'string' || body.text.length > 2048) return send(res, 400, { ok: false, error: 'Texto no válido.' }, origin);
        monitorProcess.stdin.write(body.text); return send(res, 200, { ok: true }, origin);
      }
      if (req.method === 'POST' && url.pathname === '/arduino/monitor/stop') { stopMonitor(); return send(res, 200, { ok: true, stopped: true }, origin); }
      if (req.method === 'POST' && url.pathname === '/open/ollama') { await shell.openExternal('https://ollama.com/download/windows'); return send(res, 200, { ok: true }, origin); }
      // ───── Control del equipo (Mon Dive Fase 2): solo con permiso nativo, con atajo de emergencia ─────
      if (url.pathname.startsWith('/control/')) {
        const fail = (e) => send(res, { unsupported: 501, denied: 403, busy: 409, no_killswitch: 503, stopped: 409, bad_token: 401 }[e.code] || 422, { ok: false, code: e.code || 'error', error: e.message || 'No se pudo completar la acción.' }, origin);
        try {
          if (req.method === 'GET' && url.pathname === '/control/status') return send(res, 200, { ok: true, ...control.status() }, origin);
          if (req.method === 'POST' && url.pathname === '/control/start') {
            const body = await readBody(req, 4096); if (body.confirm !== true) return send(res, 400, { ok: false, error: 'Falta la confirmación.' }, origin);
            return send(res, 200, { ok: true, ...(await control.start(origin)) }, origin);
          }
          if (req.method === 'GET' && url.pathname === '/control/screenshot') return send(res, 200, { ok: true, ...(await control.screenshot(url.searchParams.get('token') || '')) }, origin);
          if (req.method === 'POST' && url.pathname === '/control/act') { const body = await readBody(req, 16 * 1024); return send(res, 200, { ok: true, ...(await control.act(body.token, body.action)) }, origin); }
          if (req.method === 'POST' && url.pathname === '/control/overlay') { const body = await readBody(req, 8 * 1024); return send(res, 200, { ok: true, ...(await control.setMarks(body.token, body.marks)) }, origin); }
          if (req.method === 'POST' && url.pathname === '/control/stop') { control.stop('web'); return send(res, 200, { ok: true, stopped: true }, origin); }
        } catch (e) { return fail(e); }
      }
      return send(res, 404, { ok: false, error: 'Ruta no encontrada.' }, origin);
    } catch (error) {
      return send(res, 503, { ok: false, error: error.message || 'No se pudo completar la operación local.' }, origin);
    }
  });
  server.on('error', err => { console.error('MonLocal bridge:', err.message); });
  server.listen(PORT, HOST);
}
function createWindow() {
  win = new BrowserWindow({ width: 520, height: 620, resizable: true, title: 'MonLocal', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, target) => { if (!String(target).startsWith('data:text/html')) event.preventDefault(); });
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src http://127.0.0.1:32145"><title>MonLocal</title><style>body{font:15px Segoe UI,Arial;background:#080d20;color:#edf2ff;padding:28px}h1{margin:0 0 8px}p{color:#aab6d2;line-height:1.5}.card{background:#111c38;border:1px solid #25375e;border-radius:14px;padding:18px;margin:18px 0}button{background:#2563eb;color:white;border:0;border-radius:9px;padding:12px 16px;font-weight:600;cursor:pointer}a{color:#8db7ff}small{color:#9eaccb}</style><h1>🐰 MonLocal</h1><p>Componente local de Mon IA · Windows</p><div class="card"><b>Estado del motor local</b><p id="status">Comprobando…</p><button id="check">Comprobar conexión</button></div><div class="card"><b>Preparar motor local</b><p>Ollama es un motor de terceros. MonLocal no lo presenta como software propio y no descarga modelos sin tu autorización.</p><button id="install">Abrir descarga oficial de Ollama</button></div><div class="card"><b>Conectar tu aplicación web</b><p>Escribe el origen HTTPS exacto de tu app (por ejemplo, https://tu-app.vercel.app). Solo ese dominio podrá acceder al puente local.</p><input id="origin" placeholder="https://tu-app.vercel.app" style="width:100%;padding:10px;margin:8px 0;border-radius:8px"><button id="allow">Autorizar este dominio</button><p id="originStatus"></p></div><p><small>El puente local escucha únicamente en 127.0.0.1. Los permisos se guardan en este equipo.</small></p><script>async function check(){const el=document.querySelector('#status');try{const r=await fetch('http://127.0.0.1:32145/health');const d=await r.json();el.textContent=d.engine==='Ollama'?'Ollama conectado · '+d.engineVersion:'MonLocal activo; Ollama no está iniciado o no está instalado.'}catch{el.textContent='No se pudo consultar el motor local.'}}document.querySelector('#check').onclick=check;document.querySelector('#install').onclick=()=>fetch('http://127.0.0.1:32145/open/ollama',{method:'POST'});document.querySelector('#allow').onclick=async()=>{const el=document.querySelector('#originStatus');try{const r=await fetch('http://127.0.0.1:32145/settings/allow-origin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({origin:document.querySelector('#origin').value.trim(),confirm:true})});const d=await r.json();el.textContent=r.ok?'Autorizado: '+d.origin:d.error||'No se pudo autorizar.'}catch{el.textContent='No se pudo guardar el permiso.'}};check();</script></html>`));
}
if (!app.requestSingleInstanceLock()) { app.quit(); } else {
  app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { startBridge(); createWindow(); });
}
app.on('before-quit', () => { for (const job of terminalJobs.values()) stopTerminalJob(job, 'stopped'); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { try { control?.stop('quit'); } catch { /* sin sesión */ } stopMonitor(); server?.close(); if (ollamaProcess && !ollamaProcess.killed) ollamaProcess.kill(); });
