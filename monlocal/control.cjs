'use strict';
// MonLocal · Control del equipo (Mon Dive Fase 2).
// Mueve el ratón y escribe SOLO dentro de una sesión que la persona aprobó en un diálogo nativo de MonLocal.
// Reglas: apagado por defecto, dura 10 min, atajo global Ctrl+Alt+Esc para parar (si no se puede registrar, no se inicia),
// aviso permanente en pantalla, límite de velocidad y de acciones, combinaciones peligrosas bloqueadas.
// Solo Windows (usa SendInput de user32 mediante un PowerShell persistente; no instala nada).
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SESSION_MS = 10 * 60 * 1000;
const MAX_ACTIONS = 300;
const MIN_GAP_MS = 150;
const MAX_TEXT = 500;
const STOP_SHORTCUT = 'CommandOrControl+Alt+Escape';

// ───── Validación (pura, con pruebas) ─────
const MODS = { ctrl: 0x11, control: 0x11, shift: 0x10, alt: 0x12 };
const NAMED = {
  enter: 0x0d, intro: 0x0d, tab: 0x09, esc: 0x1b, escape: 0x1b, backspace: 0x08, delete: 0x2e, supr: 0x2e, space: 0x20, espacio: 0x20,
  left: 0x25, up: 0x26, right: 0x27, down: 0x28, home: 0x24, end: 0x23, pageup: 0x21, pagedown: 0x22
};
const EXTENDED = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2d, 0x2e]);

/** «ctrl+s» → { vks: [0x11, 0x53], label }. Lanza error si no está permitido (teclas Windows, Alt+F4, etc.). */
function parseKeyCombo(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 40) throw new Error('Combinación de teclas no válida.');
  const parts = text.toLowerCase().replace(/\s+/g, '').split('+').filter(Boolean);
  if (!parts.length || parts.length > 4) throw new Error('Combinación de teclas no válida.');
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1);
  const vks = [];
  for (const m of mods) {
    if (!(m in MODS)) throw new Error(`Modificador no permitido: ${m}.`);
    if (!vks.includes(MODS[m])) vks.push(MODS[m]);
  }
  let vk;
  if (key in NAMED) vk = NAMED[key];
  else if (/^[a-z]$/.test(key)) vk = key.toUpperCase().charCodeAt(0);
  else if (/^[0-9]$/.test(key)) vk = key.charCodeAt(0);
  else if (/^f([1-9]|1[0-2])$/.test(key)) vk = 0x70 + Number(key.slice(1)) - 1;
  else throw new Error(`Tecla no permitida: ${key}.`);
  if (mods.includes('alt') && vk === 0x73) throw new Error('Alt+F4 está bloqueado.');
  if (mods.includes('ctrl') && mods.includes('alt') && (vk === 0x2e || vk === 0x1b)) throw new Error('Esa combinación está bloqueada.');
  vks.push(vk);
  return { vks, label: parts.join('+') };
}

const clamp01 = v => Math.min(1, Math.max(0, Number(v)));
function cleanLabel(v) { return String(v ?? '').replace(/[\u0000-\u001f\u2028\u2029<>]/g, ' ').trim().slice(0, 60); }

/** Normaliza y valida una acción que viene de la web. Coordenadas de 0 a 1 sobre la pantalla principal. */
function validateAction(a) {
  if (!a || typeof a !== 'object') throw new Error('Acción no válida.');
  const xy = () => {
    const x = Number(a.x), y = Number(a.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) throw new Error('Coordenadas fuera de la pantalla.');
    return { x: clamp01(x), y: clamp01(y) };
  };
  switch (a.type) {
    case 'move': return { type: 'move', ...xy() };
    case 'click': return { type: 'click', ...xy(), button: a.button === 'right' ? 'right' : 'left', double: a.double === true };
    case 'type': {
      if (typeof a.text !== 'string' || !a.text.length || a.text.length > MAX_TEXT) throw new Error(`El texto debe tener entre 1 y ${MAX_TEXT} caracteres.`);
      return { type: 'type', text: a.text };
    }
    case 'key': { const k = parseKeyCombo(a.combo); return { type: 'key', combo: k.label, vks: k.vks }; }
    case 'scroll': {
      const amount = Math.round(Number(a.amount ?? 3));
      if (!Number.isFinite(amount) || amount < 1 || amount > 10) throw new Error('Desplazamiento no válido (1 a 10).');
      return { type: 'scroll', direction: a.direction === 'up' ? 'up' : 'down', amount };
    }
    default: throw new Error('Tipo de acción no permitido.');
  }
}
function validateMarks(marks) {
  if (!Array.isArray(marks)) return [];
  return marks.slice(0, 4).filter(m => m && Number.isFinite(Number(m.x)) && Number.isFinite(Number(m.y)) && m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1)
    .map(m => ({ x: clamp01(m.x), y: clamp01(m.y), label: cleanLabel(m.label) }));
}

// ───── Entrada de ratón y teclado (PowerShell persistente) ─────
const PS_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Threading;
public static class MonInput {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] struct U { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public U u; }
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  public static void Init() { SetProcessDPIAware(); }
  static void Send(INPUT i) { SendInput(1, new INPUT[] { i }, Marshal.SizeOf(typeof(INPUT))); }
  static INPUT Mouse(uint flags, uint data) { var i = new INPUT(); i.type = 0; i.u.mi.dwFlags = flags; i.u.mi.mouseData = data; return i; }
  static INPUT Key(ushort vk, ushort scan, uint flags) { var i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.wScan = scan; i.u.ki.dwFlags = flags; return i; }
  public static void Move(int nx, int ny) { int w = GetSystemMetrics(0), h = GetSystemMetrics(1); SetCursorPos((int)(w * nx / 10000.0), (int)(h * ny / 10000.0)); }
  public static void Click(string b, int n) {
    uint down = b == "R" ? 0x8u : 0x2u; uint up = b == "R" ? 0x10u : 0x4u;
    for (int k = 0; k < n; k++) { Send(Mouse(down, 0)); Thread.Sleep(30); Send(Mouse(up, 0)); Thread.Sleep(60); }
  }
  public static void Scroll(int delta) { Send(Mouse(0x800, unchecked((uint)(delta * 120)))); }
  public static void Type(string s) {
    foreach (char c in s) {
      if (c == '\r') continue;
      if (c == '\n') { Keys("13"); continue; }
      Send(Key(0, c, 0x4)); Send(Key(0, c, 0x4 | 0x2)); Thread.Sleep(8);
    }
  }
  static uint Ext(ushort v) { return (v >= 0x21 && v <= 0x28) || v == 0x2D || v == 0x2E ? 0x1u : 0u; }
  public static void Keys(string csv) {
    var parts = csv.Split(','); var vks = new ushort[parts.Length];
    for (int i = 0; i < parts.Length; i++) vks[i] = ushort.Parse(parts[i]);
    for (int i = 0; i < vks.Length; i++) { Send(Key(vks[i], 0, Ext(vks[i]))); Thread.Sleep(10); }
    for (int i = vks.Length - 1; i >= 0; i--) { Send(Key(vks[i], 0, Ext(vks[i]) | 0x2)); Thread.Sleep(10); }
  }
}
"@
[MonInput]::Init()
[Console]::Out.WriteLine('ready')
while (($l = [Console]::In.ReadLine()) -ne $null) {
  try {
    $p = $l.Split(' ')
    switch ($p[0]) {
      'M' { [MonInput]::Move([int]$p[1], [int]$p[2]) }
      'C' { [MonInput]::Click($p[1], [int]$p[2]) }
      'T' { [MonInput]::Type([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1]))) }
      'K' { [MonInput]::Keys($p[1]) }
      'S' { [MonInput]::Scroll([int]$p[1]) }
    }
    [Console]::Out.WriteLine('ok')
  } catch { [Console]::Out.WriteLine('err ' + $_.Exception.Message.Replace("` + '`r`n' + `", ' ')) }
}
`;

class InputWorker {
  constructor() { this.proc = null; this.dir = null; this.waiters = []; this.buffer = ''; }
  async start() {
    if (this.proc) return;
    this.dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'monlocal-ctl-'));
    const file = path.join(this.dir, 'input.ps1');
    await fs.promises.writeFile(file, '\ufeff' + PS_SCRIPT, 'utf8');
    this.proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', chunk => {
      this.buffer += chunk;
      let i;
      while ((i = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, i).trim(); this.buffer = this.buffer.slice(i + 1);
        const w = this.waiters.shift(); if (w) w(line);
      }
    });
    this.proc.on('exit', () => { this.proc = null; while (this.waiters.length) this.waiters.shift()('err El motor de entrada se cerró.'); });
    const first = await this.wait(15000);
    if (first !== 'ready') { this.stop(); throw new Error('No se pudo preparar el control del ratón (' + first + ').'); }
  }
  wait(ms) {
    return new Promise(resolve => {
      const t = setTimeout(() => { const k = this.waiters.indexOf(done); if (k >= 0) this.waiters.splice(k, 1); resolve('err Tiempo agotado.'); }, ms);
      const done = line => { clearTimeout(t); resolve(line); };
      this.waiters.push(done);
    });
  }
  async run(line) {
    if (!this.proc) throw new Error('El control no está activo.');
    const answer = this.wait(10000);
    this.proc.stdin.write(line + '\n');
    const r = await answer;
    if (r !== 'ok') throw new Error(r.replace(/^err\s*/, '') || 'No se pudo ejecutar la acción.');
  }
  stop() {
    try { this.proc?.kill(); } catch { /* ya cerrado */ }
    this.proc = null;
    if (this.dir) fs.promises.rm(this.dir, { recursive: true, force: true }).catch(() => {});
    this.dir = null;
  }
}

// ───── Sesión de control ─────
const OVERLAY_HTML = `<!doctype html><html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>html,body{margin:0;background:transparent;overflow:hidden;font:600 14px "Segoe UI",system-ui,sans-serif}
#bar{position:fixed;top:0;left:50%;transform:translateX(-50%);background:#ff4d6d;color:#fff;padding:6px 18px;border-radius:0 0 12px 12px;box-shadow:0 4px 16px #0006}
.m{position:fixed;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:6px}
.m i{width:34px;height:34px;border-radius:50%;border:4px solid #ff4d6d;box-shadow:0 0 0 6px #ff4d6d55;animation:p 1.2s ease-out infinite}
.m b{background:#ff4d6d;color:#fff;padding:3px 10px;border-radius:9px;white-space:nowrap;font-size:13px}
@keyframes p{0%{transform:scale(.7)}70%{transform:scale(1.25);opacity:.7}100%{transform:scale(1.3);opacity:0}}</style>
<body><div id="bar">Mon IA puede controlar tu equipo · Ctrl+Alt+Esc para parar</div><div id="m"></div>
<script>window.setMarks=function(list){var h=document.getElementById('m');h.textContent='';(list||[]).forEach(function(k){var d=document.createElement('div');d.className='m';d.style.left=(k.x*100)+'%';d.style.top=(k.y*100)+'%';d.appendChild(document.createElement('i'));if(k.label){var b=document.createElement('b');b.textContent=k.label;d.appendChild(b);}h.appendChild(d);});};</script></body></html>`;

function createControl(electron) {
  const { BrowserWindow, dialog, globalShortcut, screen, desktopCapturer } = electron;
  const worker = new InputWorker();
  let session = null; // { token, origin, expiresAtMs, actions, lastAt, timer }
  let overlay = null;
  let asking = false;
  const onStopped = new Set();

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const supported = () => process.platform === 'win32';
  function active() { return Boolean(session && Date.now() < session.expiresAtMs); }

  function closeOverlay() { try { if (overlay && !overlay.isDestroyed()) overlay.destroy(); } catch { /* cerrada */ } overlay = null; }
  function openOverlay() {
    const d = screen.getPrimaryDisplay();
    overlay = new BrowserWindow({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height, transparent: true, frame: false, alwaysOnTop: true, focusable: false, skipTaskbar: true, hasShadow: false, resizable: false, show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.setIgnoreMouseEvents(true);
    overlay.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    overlay.webContents.on('will-navigate', e => e.preventDefault());
    overlay.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(OVERLAY_HTML));
    overlay.once('ready-to-show', () => { try { overlay.showInactive(); } catch { /* cerrada */ } });
  }
  function stop(reason = 'stopped') {
    if (!session) return false;
    clearTimeout(session.timer);
    session = null;
    try { globalShortcut.unregister(STOP_SHORTCUT); } catch { /* sin registrar */ }
    worker.stop(); closeOverlay();
    for (const fn of onStopped) { try { fn(reason); } catch { /* aviso opcional */ } }
    return true;
  }
  function need(token) {
    if (!session || Date.now() >= session.expiresAtMs) { stop('expired'); const e = new Error('La sesión de control terminó. Pide permiso de nuevo.'); e.code = 'stopped'; throw e; }
    if (typeof token !== 'string' || token.length !== 64 || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(session.token))) { const e = new Error('Sesión de control no válida.'); e.code = 'bad_token'; throw e; }
  }

  async function start(origin) {
    if (!supported()) { const e = new Error('El control del equipo por ahora solo funciona en Windows.'); e.code = 'unsupported'; throw e; }
    if (active()) { const e = new Error('Ya hay una sesión de control activa. Páramela desde MonLocal o con Ctrl+Alt+Esc.'); e.code = 'busy'; throw e; }
    if (asking) { const e = new Error('MonLocal ya está esperando tu respuesta.'); e.code = 'busy'; throw e; }
    asking = true;
    try {
      const r = await dialog.showMessageBox({
        type: 'warning', title: 'MonLocal · Control del equipo', noLink: true, buttons: ['Permitir 10 minutos', 'Cancelar'], defaultId: 1, cancelId: 1,
        message: 'Mon IA quiere mover tu ratón y escribir con tu teclado.',
        detail: `Sitio: ${origin || 'este equipo'}\n\nSolo durará 10 minutos. Verás una barra roja arriba en la pantalla. Para parar en cualquier momento pulsa Ctrl+Alt+Esc.\n\nNo aceptes si no estás frente al equipo ni si no pediste esto.`
      });
      if (r.response !== 0) { const e = new Error('Dijiste que no. No se activó el control.'); e.code = 'denied'; throw e; }
    } finally { asking = false; }
    const ok = globalShortcut.register(STOP_SHORTCUT, () => stop('shortcut'));
    if (!ok) { const e = new Error('No se pudo registrar el atajo de emergencia Ctrl+Alt+Esc (otro programa lo usa). Por seguridad no se activa el control.'); e.code = 'no_killswitch'; throw e; }
    try { await worker.start(); }
    catch (err) { try { globalShortcut.unregister(STOP_SHORTCUT); } catch { /* ya libre */ } throw err; }
    const token = crypto.randomBytes(32).toString('hex');
    session = { token, origin, expiresAtMs: Date.now() + SESSION_MS, actions: 0, lastAt: 0, timer: null };
    session.timer = setTimeout(() => stop('expired'), SESSION_MS + 500);
    openOverlay();
    return { token, expiresAtMs: session.expiresAtMs, maxActions: MAX_ACTIONS };
  }

  async function act(token, raw) {
    need(token);
    const a = validateAction(raw);
    const now = Date.now();
    if (session.actions >= MAX_ACTIONS) { stop('limit'); const e = new Error('Se alcanzó el máximo de acciones de la sesión.'); e.code = 'stopped'; throw e; }
    if (now - session.lastAt < MIN_GAP_MS) await sleep(MIN_GAP_MS - (now - session.lastAt));
    session.lastAt = Date.now(); session.actions += 1;
    const px = v => Math.round(v * 10000);
    switch (a.type) {
      case 'move': await worker.run(`M ${px(a.x)} ${px(a.y)}`); break;
      case 'click': await worker.run(`M ${px(a.x)} ${px(a.y)}`); await worker.run(`C ${a.button === 'right' ? 'R' : 'L'} ${a.double ? 2 : 1}`); break;
      case 'type': await worker.run(`T ${Buffer.from(a.text, 'utf8').toString('base64')}`); break;
      case 'key': await worker.run(`K ${a.vks.join(',')}`); break;
      case 'scroll': await worker.run(`S ${a.direction === 'up' ? a.amount : -a.amount}`); break;
    }
    return { done: a.type, actionsLeft: MAX_ACTIONS - session.actions };
  }

  async function setMarks(token, marks) {
    need(token);
    if (!overlay || overlay.isDestroyed()) return { shown: 0 };
    const list = validateMarks(marks);
    await overlay.webContents.executeJavaScript(`window.setMarks(${JSON.stringify(list)})`).catch(() => {});
    return { shown: list.length };
  }

  /** Captura de la pantalla principal (sin la barra ni las marcas) para que Mon IA vea lo mismo que se controla. */
  async function screenshot(token) {
    need(token);
    const visible = overlay && !overlay.isDestroyed() && overlay.isVisible();
    if (visible) { overlay.hide(); await sleep(90); }
    try {
      const d = screen.getPrimaryDisplay();
      const w = Math.round(d.size.width * d.scaleFactor), h = Math.round(d.size.height * d.scaleFactor);
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w, height: h } });
      const src = sources.find(s => String(s.display_id) === String(d.id)) || sources[0];
      if (!src) throw new Error('No se pudo capturar la pantalla.');
      let img = src.thumbnail;
      for (const [maxW, q] of [[1440, 72], [1200, 65], [960, 58], [720, 50]]) {
        const size = img.getSize();
        const scaled = size.width > maxW ? img.resize({ width: maxW }) : img;
        const buf = scaled.toJPEG(q);
        if (buf.length < 480000) return { image: 'data:image/jpeg;base64,' + buf.toString('base64'), width: scaled.getSize().width, height: scaled.getSize().height };
      }
      throw new Error('La captura salió demasiado grande.');
    } finally { if (visible && overlay && !overlay.isDestroyed()) overlay.showInactive(); }
  }

  return {
    supported, active, start, act, setMarks, screenshot, stop,
    status: () => ({ supported: supported(), active: active(), expiresAtMs: active() ? session.expiresAtMs : null, actionsLeft: active() ? MAX_ACTIONS - session.actions : null }),
    onStopped: fn => { onStopped.add(fn); return () => onStopped.delete(fn); }
  };
}

module.exports = { createControl, parseKeyCombo, validateAction, validateMarks, SESSION_MS, MAX_ACTIONS, STOP_SHORTCUT };
