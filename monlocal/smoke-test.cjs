'use strict';
// Smoke test del puente HTTP sin instalar Electron, Ollama ni Arduino CLI.
const Module = require('node:module');
const http = require('node:http');
const originalLoad = Module._load;
const listeners = new Map();
const temp = require('node:os').tmpdir() + '/monlocal-smoke-' + process.pid;
const electronStub = {
  app: { getPath: () => temp, getVersion: () => '0.4.0-test', requestSingleInstanceLock: () => true, quit: () => {}, whenReady: () => Promise.resolve(), on: (name, fn) => listeners.set(name, fn) },
  BrowserWindow: class { constructor() { this.webContents = { setWindowOpenHandler() {}, on() {} }; } loadURL() {} isDestroyed() { return false; } isMinimized() { return false; } restore() {} focus() {} },
  shell: { openExternal: async () => {} },
  dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) }
};
Module._load = function (request, parent, isMain) { if (request === 'electron') return electronStub; return originalLoad.call(this, request, parent, isMain); };
require('./main.cjs');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const requestWithHost = () => new Promise((resolve, reject) => { const req = http.request({ hostname: '127.0.0.1', port: 32145, path: '/health', headers: { Host: 'attacker.invalid:32145', Origin: 'http://localhost:5173' } }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); }); req.on('error', reject); req.end(); });
(async () => {
  try {
    await wait(150);
    const base = 'http://127.0.0.1:32145';
    const health = await fetch(`${base}/health`);
    if (!health.ok || !(await health.json()).ok) throw new Error('health check failed');
    const resources = await fetch(`${base}/system/resources`);
    if (!resources.ok || !(await resources.json()).totalRamBytes) throw new Error('resources check failed');
    const arduino = await fetch(`${base}/arduino/status`);
    const arduinoData = await arduino.json();
    if (!arduino.ok || typeof arduinoData.arduinoCli !== 'boolean') throw new Error('Arduino status check failed');
    const rejected = await fetch(`${base}/health`, { headers: { Origin: 'https://attacker.invalid' } });
    if (rejected.status !== 403) throw new Error('untrusted origin was not rejected');
    const allowed = await fetch(`${base}/health`, { headers: { Origin: 'http://localhost:5173' } });
    if (!allowed.ok || allowed.headers.get('access-control-allow-origin') !== 'http://localhost:5173') throw new Error('local development origin was not allowed');
    const rebindingStatus = await requestWithHost();
    if (rebindingStatus !== 403) throw new Error('host header rebinding was not rejected');
    const noConfirm = await fetch(`${base}/arduino/upload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fqbn: 'arduino:avr:uno', port: 'COM3', code: 'void setup(){} void loop(){}' }) });
    if (noConfirm.status !== 400) throw new Error('Arduino upload without confirmation was not rejected');
    const installGuard = await fetch(`${base}/arduino/install-cli`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: true }) });
    if (installGuard.status !== 501) throw new Error('Windows-only installer guard failed');
    const desktopHealth = await fetch(`${base}/health`, { headers: { Origin: 'null' } });
    if (!desktopHealth.ok) throw new Error('MonLocal desktop data URL could not access health');
    const desktopModels = await fetch(`${base}/models`, { headers: { Origin: 'null' } });
    if (desktopModels.status !== 403) throw new Error('null origin was allowed to access protected model routes');
    const configuredOrigin = await fetch(`${base}/settings/allow-origin`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'null' }, body: JSON.stringify({ origin: 'https://monia.example', confirm: true }) });
    if (!configuredOrigin.ok) throw new Error('origin configuration flow failed');
    const newlyAllowed = await fetch(`${base}/health`, { headers: { Origin: 'https://monia.example' } });
    if (!newlyAllowed.ok) throw new Error('configured origin was not accepted');
    const realFetch = global.fetch;
    global.fetch = async (url, options) => String(url).startsWith('http://127.0.0.1:11434/api/chat')
      ? new Response('{\"message\":{\"content\":\"Hola \"},\"done\":false}\n{\"message\":{\"content\":\"Mon\"},\"done\":true}\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } })
      : realFetch(url, options);
    const localChat = await realFetch(`${base}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'test-model:latest', messages: [{ role: 'user', content: 'hola' }], context: 2048 }) });
    const localChatText = await localChat.text(); global.fetch = realFetch;
    if (!localChat.ok || !localChatText.includes('Hola ') || !localChatText.includes('Mon')) throw new Error('Ollama chat streaming proxy failed');
    const ctl = await (await fetch(`${base}/control/status`)).json();
    if (!ctl.ok || ctl.active !== false) throw new Error('control status failed');
    const ctlNoConfirm = await fetch(`${base}/control/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (ctlNoConfirm.status !== 400) throw new Error('control start without confirmation was not rejected');
    const ctlNoSession = await fetch(`${base}/control/act`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'x'.repeat(64), action: { type: 'click', x: 0.5, y: 0.5 } }) });
    if (ctlNoSession.status !== 409) throw new Error('control action without a session was not rejected');
    console.log('PASS health');
    console.log('PASS control is off by default and needs confirmation and a session');
    console.log('PASS system resources');
    console.log(`PASS Arduino CLI detection endpoint (installed=${arduinoData.arduinoCli})`);
    console.log('PASS rejects untrusted origin');
    console.log('PASS permits explicit local development origin');
    console.log('PASS rejects DNS rebinding Host header');
    console.log('PASS blocks Arduino upload without confirmation');
    console.log('PASS limits Arduino CLI installer to Windows x64');
    console.log('PASS allows user-approved exact HTTPS origin');
    console.log('PASS restricts null-origin desktop access to a small allowlist');
    console.log('PASS streams local Ollama chat responses');
  } catch (error) {
    console.error('FAIL', error.message);
    process.exitCode = 1;
  } finally {
    listeners.get('before-quit')?.();
    await wait(50);
    process.exit(process.exitCode || 0);
  }
})();
