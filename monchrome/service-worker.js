'use strict';

const SESSION_KEY = 'monChromeSession';
const APP_ORIGIN_KEY = 'monChromeAppOrigin';
const SESSION_MS = 10 * 60 * 1000;
const MAX_ACTIONS = 200;
const MIN_GAP_MS = 180;
const MAX_TEXT = 500;
const MAX_IMAGE_CHARS = 620_000;
const ALARM_NAME = 'monchrome-session-expiry';
const BRIDGE_SCRIPT_ID = 'monchrome-app-bridge';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const clamp01 = n => Math.min(1, Math.max(0, Number(n)));

async function getSession() {
  const data = await chrome.storage.session.get(SESSION_KEY);
  return data[SESSION_KEY] || null;
}
async function saveSession(session) {
  await chrome.storage.session.set({ [SESSION_KEY]: session });
}
async function clearSession() {
  await chrome.storage.session.remove(SESSION_KEY);
  await chrome.alarms.clear(ALARM_NAME);
}

async function pairActiveOrigin(sender) {
  // Solo el popup oficial puede vincular el origen; una página web no puede autoautorizarse.
  if (sender?.url !== chrome.runtime.getURL('popup.html')) throw new Error('Abre el menú de la extensión para vincular Mon IA.');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url;
  try { url = new URL(String(tab?.url || '')); } catch { throw new Error('Abre primero la página HTTPS de Mon IA en esta pestaña.'); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    throw new Error('Por seguridad, Mon Chrome solo se puede vincular a una página HTTPS (o localhost para pruebas).');
  }
  const origin = url.origin;
  await clearSession();
  await chrome.storage.local.set({ [APP_ORIGIN_KEY]: origin });
  await syncBridgeRegistration(origin);
  return { origin };
}

async function configuredOrigin() {
  const data = await chrome.storage.local.get(APP_ORIGIN_KEY);
  return data[APP_ORIGIN_KEY] || '';
}

// El puente solo se inyecta en el origen exacto que la persona vinculó desde el popup.
// Las páginas objetivo se inspeccionan bajo demanda con scripting, no necesitan bridge.js.
async function syncBridgeRegistration(origin) {
  if (origin === undefined) origin = await configuredOrigin();
  await chrome.scripting.unregisterContentScripts({ ids: [BRIDGE_SCRIPT_ID] }).catch(() => undefined);
  if (!origin) return;
  const url = new URL(origin);
  const match = `${url.protocol}//${url.hostname}/*`;
  await chrome.scripting.registerContentScripts([{
    id: BRIDGE_SCRIPT_ID,
    matches: [match],
    js: ['bridge.js'],
    runAt: 'document_start',
    allFrames: false,
    persistAcrossSessions: true
  }]);
}

function safeTabUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    for (const key of [...url.searchParams.keys()]) {
      if (/token|secret|password|auth|session|code|key|signature|state|credential|assertion|ticket/i.test(key)) url.searchParams.delete(key);
    }
    return `${url.origin}${url.pathname}${url.search}`.slice(0, 1000);
  } catch { return ''; }
}
function assertWebTab(tab, appOrigin) {
  const url = String(tab?.url || '');
  if (!Number.isInteger(tab?.id) || !Number.isInteger(tab.windowId) || tab.windowId < 0 || !/^https?:\/\//i.test(url)) {
    throw new Error('Esa pestaña no es una página web controlable. No se permiten páginas internas de Chrome ni archivos locales.');
  }
  if (new URL(url).origin === appOrigin) throw new Error('Elige otra pestaña: Mon IA no puede controlarse a sí misma.');
}
function requireSender(sender, appOrigin) {
  const senderUrl = sender?.url || sender?.tab?.url || '';
  let origin = '';
  try { origin = new URL(senderUrl).origin; } catch { /* mensaje sin origen válido */ }
  if (!Number.isInteger(sender?.tab?.id) || sender.frameId !== 0 || !appOrigin || origin !== appOrigin) {
    throw new Error('Mon Chrome solo acepta órdenes desde el origen exacto de Mon IA que configuraste en la extensión.');
  }
}
async function requireActiveSession(payload, sender, appOrigin) {
  const session = await getSession();
  if (!session || Date.now() >= session.expiresAtMs) {
    await clearSession();
    throw new Error('La sesión de Mon Chrome terminó. Vuelve a iniciarla cuando estés listo.');
  }
  if (session.controllerTabId !== sender.tab.id || payload?.token !== session.token) {
    throw new Error('La sesión de Mon Chrome no coincide con esta pestaña de Mon IA.');
  }
  const tab = await chrome.tabs.get(session.targetTabId).catch(() => null);
  if (!tab) { await clearSession(); throw new Error('La pestaña controlada se cerró. Mon Chrome se detuvo.'); }
  assertWebTab(tab, appOrigin);
  if (!session.targetOrigin || new URL(tab.url).origin !== session.targetOrigin) { await clearSession(); throw new Error('La pestaña cambió de sitio. Mon Chrome se detuvo para pedirte que selecciones de nuevo el destino.'); }
  return session;
}
async function withTargetVisible(session, work) {
  const controller = await chrome.tabs.get(session.controllerTabId).catch(() => null);
  const target = await chrome.tabs.get(session.targetTabId).catch(() => null);
  if (!controller || !target) throw new Error('No se encuentra la pestaña de Mon IA o la pestaña controlada.');
  if (controller.windowId !== target.windowId) throw new Error('La pestaña controlada debe estar en la misma ventana de Chrome que Mon IA.');
  if (!session.targetOrigin || new URL(target.url).origin !== session.targetOrigin) { await clearSession(); throw new Error('La pestaña cambió de sitio. Mon Chrome se detuvo para pedirte que selecciones de nuevo el destino.'); }
  try {
    await chrome.tabs.update(target.id, { active: true });
    await wait(180);
    return await work(target);
  } finally {
    // Se vuelve a Mon IA para que la persona pueda ver la respuesta y aprobar el siguiente paso.
    await chrome.tabs.update(controller.id, { active: true }).catch(() => undefined);
  }
}

function inspectPage() {
  const visible = element => {
    const r = element.getBoundingClientRect();
    const s = getComputedStyle(element);
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const clean = value => String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
  const interactive = [...document.querySelectorAll('a,button,input:not([type="password"]),textarea,select,[role="button"],[role="link"],[contenteditable="true"],[tabindex]:not([tabindex="-1"])')]
    .filter(visible).slice(0, 65).map((element, index) => {
      const rect = element.getBoundingClientRect();
      const tag = element.tagName.toLowerCase();
      const type = tag === 'input' ? (element.getAttribute('type') || 'text') : '';
      const label = element.getAttribute('aria-label') || element.getAttribute('title') || element.innerText || element.textContent || element.getAttribute('placeholder') || element.getAttribute('name') || tag;
      return {
        id: index + 1,
        tag,
        role: clean(element.getAttribute('role')),
        type: clean(type),
        label: clean(label),
        x: Math.round((rect.left + rect.width / 2) / Math.max(1, innerWidth) * 1000) / 1000,
        y: Math.round((rect.top + rect.height / 2) / Math.max(1, innerHeight) * 1000) / 1000
      };
    });
  const text = (document.body?.innerText || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').slice(0, 9000);
  let safeUrl = location.origin + location.pathname;
  try {
    const u = new URL(location.href);
    for (const key of [...u.searchParams.keys()]) if (/token|secret|password|auth|session|code|key|signature|state/i.test(key)) u.searchParams.delete(key);
    safeUrl = `${u.origin}${u.pathname}${u.search}`.slice(0, 1000);
  } catch { /* deja solo origen y ruta */ }
  return {
    title: document.title.slice(0, 180),
    url: safeUrl,
    viewport: { width: innerWidth, height: innerHeight },
    text,
    interactive
  };
}

function performPageAction(action) {
  // Las funciones pasadas a chrome.scripting.executeScript se serializan y no
  // conservan el cierre del service worker: los helpers deben vivir aquí.
  const clamp = value => Math.min(1, Math.max(0, Number(value)));
  const actualRisk = /\b(send|submit|enviar|comprar|buy|pagar|pago|pay|checkout|eliminar|borrar|delete|remove|publicar|publish|post|instalar|install|descargar|download|suscrib|subscribe|transfer|transferir|cerrar sesi|sign ?out|log ?out|iniciar sesi[oó]n|login|sign ?in|sign ?up|register|registrar|crear cuenta|create account|aceptar|accept|firmar|sign|guardar cambios|save changes|continuar|continue|siguiente|next)\b/i;
  const safeKey = value => {
    const key = String(value || '').trim().toLowerCase();
    const allowed = new Set(['enter', 'tab', 'escape', 'esc', 'backspace', 'delete', 'space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'home', 'end', 'pageup', 'pagedown', 'ctrl+a', 'control+a']);
    if (!allowed.has(key)) throw new Error('Esa tecla o combinación no está permitida desde Mon Chrome.');
    return key;
  };
  switch (action.type) {
    case 'click': {
      const x = Math.round(clamp(action.x) * innerWidth);
      const y = Math.round(clamp(action.y) * innerHeight);
      let node = document.elementFromPoint(x, y);
      if (!node) throw new Error('No hay ningún elemento en ese punto.');
      const clickable = node.closest?.('a,button,input,textarea,select,[role="button"],[role="link"],[tabindex]');
      if (clickable) node = clickable;
      if (node instanceof HTMLInputElement && node.type === 'password') throw new Error('Mon Chrome nunca pulsa campos de contraseña. Hazlo tú directamente.');
      if (node instanceof HTMLInputElement && ['file', 'hidden', 'submit', 'image'].includes(node.type)) throw new Error('Mon Chrome no abre selectores de archivos ni envía formularios. Revisa y confirma tú ese paso.');
      if (node instanceof HTMLButtonElement && node.type === 'submit') throw new Error('Mon Chrome no envía formularios. Revisa la información y envíalos tú directamente.');
      const label = [node.getAttribute?.('aria-label'), node.getAttribute?.('title'), node.innerText, node.textContent,
        node.getAttribute?.('name'), node.getAttribute?.('value'), node.getAttribute?.('href')].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 500);
      if (/descargar|download|exportar/i.test(label) || (node instanceof HTMLAnchorElement && node.hasAttribute('download'))) throw new Error('Mon Chrome no inicia descargas ni exportaciones. Hazlo tú directamente.');
      // La etiqueta generada por el modelo puede estar equivocada. Revisa el elemento real antes de pulsarlo.
      if (actualRisk.test(label) && action.humanApproved !== true) throw new Error('La página muestra una acción sensible. Mon Chrome la bloqueó en modo autónomo; revísala y haz ese paso manualmente.');
      if (node instanceof HTMLAnchorElement && node.target === '_blank') node.target = '_self';
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      node.click();
      return { done: 'click' };
    }
    case 'type': {
      const text = String(action.text || '');
      if (!text || text.length > 500) throw new Error('El texto debe tener entre 1 y 500 caracteres.');
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) throw new Error('Primero haz clic en el campo donde quieres escribir.');
      if (el instanceof HTMLInputElement) {
        if (el.type === 'password' || el.type === 'file' || el.type === 'hidden') throw new Error('Por seguridad, Mon Chrome no escribe en ese tipo de campo.');
        if (/card|cc-|cvv|cvc|security.?code|verification|verificaci[oó]n|otp|one.?time|password|passcode|contraseñ|tarjeta|c[oó]digo|pin/i.test(`${el.name} ${el.id} ${el.autocomplete} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''}`)) throw new Error('Ese campo puede contener una contraseña, un código privado o datos de pago. Escríbelo tú directamente.');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(el, `${el.value}${text}`);
      } else if (el instanceof HTMLTextAreaElement) {
        if (/card|cvv|cvc|security.?code|verification|verificaci[oó]n|otp|password|passcode|contraseñ|tarjeta|c[oó]digo|pin/i.test(`${el.name} ${el.id} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('placeholder') || ''}`)) throw new Error('Ese campo puede contener una contraseña, un código privado o datos de pago. Escríbelo tú directamente.');
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        setter?.call(el, `${el.value}${text}`);
      } else if (el instanceof HTMLElement && el.isContentEditable) {
        document.execCommand('insertText', false, text);
      } else {
        throw new Error('Haz clic primero en una caja de texto editable.');
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { done: 'type' };
    }
    case 'key': {
      const key = safeKey(action.combo);
      const el = document.activeElement || document.body;
      if (key === 'tab') {
        const nodes = [...document.querySelectorAll('a[href],button,input:not([type="password"]),textarea,select,[tabindex]:not([tabindex="-1"])')].filter(n => !n.disabled && n.getClientRects().length);
        const i = nodes.indexOf(el);
        nodes[(i + 1 + nodes.length) % nodes.length]?.focus();
      } else if (key === 'ctrl+a' || key === 'control+a') {
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select();
        else if (el instanceof HTMLElement && el.isContentEditable) document.execCommand('selectAll');
      } else {
        if (key === 'enter' && el instanceof HTMLElement && el.closest('form')) throw new Error('Mon Chrome no envía formularios. Revisa la información y envíalos tú directamente.');
        const names = { enter: 'Enter', esc: 'Escape', escape: 'Escape', backspace: 'Backspace', delete: 'Delete', space: ' ', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown' };
        const normal = names[key] || key;
        el.dispatchEvent(new KeyboardEvent('keydown', { key: normal, bubbles: true, cancelable: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { key: normal, bubbles: true, cancelable: true }));
      }
      return { done: 'key' };
    }
    case 'scroll': {
      const amount = Math.max(1, Math.min(10, Math.round(Number(action.amount) || 3)));
      window.scrollBy({ top: (action.direction === 'up' ? -1 : 1) * amount * Math.max(120, innerHeight * 0.45), behavior: 'instant' });
      return { done: 'scroll' };
    }
    default: throw new Error('Tipo de acción de página no permitido.');
  }
}

async function compressScreenshot(dataUrl) {
  const source = await fetch(dataUrl).then(r => r.blob());
  const bitmap = await createImageBitmap(source);
  try {
    for (const [maxWidth, quality] of [[1440, 0.7], [1200, 0.62], [960, 0.54], [800, 0.48]]) {
      const scale = Math.min(1, maxWidth / bitmap.width);
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo preparar la captura de Chrome.');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      const result = `data:image/jpeg;base64,${btoa(binary)}`;
      if (result.length <= MAX_IMAGE_CHARS) return result;
    }
    throw new Error('La captura es demasiado grande. Reduce el zoom o la resolución de la página.');
  } finally { bitmap.close(); }
}

async function captureVisibleTarget(target) {
  const [info] = await chrome.scripting.executeScript({ target: { tabId: target.id }, func: inspectPage });
  const image = await chrome.tabs.captureVisibleTab(target.windowId, { format: 'jpeg', quality: 75 });
  return { image: await compressScreenshot(image), page: info?.result || {}, targetTabId: target.id };
}
async function captureTarget(session) {
  return withTargetVisible(session, captureVisibleTarget);
}

function cleanAction(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Acción no válida.');
  switch (raw.type) {
    case 'click': {
      const x = Number(raw.x), y = Number(raw.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) throw new Error('Punto de clic fuera de la página.');
      return { type: 'click', x: clamp01(x), y: clamp01(y), humanApproved: raw.humanApproved === true };
    }
    case 'type':
      if (typeof raw.text !== 'string' || !raw.text.trim() || raw.text.length > MAX_TEXT) throw new Error('El texto debe tener entre 1 y 500 caracteres.');
      return { type: 'type', text: raw.text };
    case 'key':
      if (typeof raw.combo !== 'string' || raw.combo.length > 25) throw new Error('Tecla no válida.');
      return { type: 'key', combo: raw.combo };
    case 'scroll':
      return { type: 'scroll', direction: raw.direction === 'up' ? 'up' : 'down', amount: Math.max(1, Math.min(10, Math.round(Number(raw.amount) || 3))) };
    default: throw new Error('Tipo de acción no permitido.');
  }
}

async function handleBridge(request, sender) {
  const appOrigin = await configuredOrigin();
  requireSender(sender, appOrigin);
  const type = request.type;
  const payload = request.payload || {};

  if (type === 'ping') {
    const session = await getSession();
    return { connected: true, configured: !!appOrigin, active: !!session && Date.now() < session.expiresAtMs };
  }
  if (type === 'list-tabs') {
    const tabs = await chrome.tabs.query({ windowId: sender.tab.windowId });
    return { tabs: tabs.filter(tab => { if (tab.id === sender.tab.id || !/^https?:\/\//i.test(tab.url || '')) return false; try { return new URL(tab.url).origin !== appOrigin; } catch { return false; } }).map(tab => ({ id: tab.id, title: (tab.title || 'Página sin título').slice(0, 100), url: safeTabUrl(tab.url), active: !!tab.active })) };
  }
  if (type === 'start') {
    const existing = await getSession();
    if (existing && Date.now() < existing.expiresAtMs) throw new Error('Ya hay una sesión de Mon Chrome activa. Deténla antes de iniciar otra.');
    const targetId = Number(payload.targetTabId);
    if (!Number.isInteger(targetId)) throw new Error('Selecciona una pestaña web.');
    const target = await chrome.tabs.get(targetId).catch(() => null);
    if (!target || target.windowId !== sender.tab.windowId) throw new Error('No se encontró esa pestaña en la misma ventana de Chrome.');
    assertWebTab(target, appOrigin);
    const session = {
      token: crypto.randomUUID(),
      controllerTabId: sender.tab.id,
      targetTabId: target.id,
      windowId: sender.tab.windowId,
      targetOrigin: new URL(target.url).origin,
      expiresAtMs: Date.now() + SESSION_MS,
      actions: 0,
      lastActionAt: 0
    };
    await saveSession(session);
    await chrome.alarms.create(ALARM_NAME, { when: session.expiresAtMs });
    return { token: session.token, targetTabId: target.id, title: target.title || safeTabUrl(target.url), url: safeTabUrl(target.url), expiresAtMs: session.expiresAtMs, maxActions: MAX_ACTIONS };
  }
  if (type === 'status') {
    const session = await getSession();
    if (!session || session.controllerTabId !== sender.tab.id || Date.now() >= session.expiresAtMs) return { active: false };
    const tab = await chrome.tabs.get(session.targetTabId).catch(() => null);
    if (!tab || !session.targetOrigin || new URL(tab.url).origin !== session.targetOrigin) { await clearSession(); return { active: false }; }
    if (!payload?.token || payload.token !== session.token) throw new Error('El identificador de sesión de Mon Chrome no coincide.');
    return { active: true, title: tab.title || safeTabUrl(tab.url), url: safeTabUrl(tab.url), expiresAtMs: session.expiresAtMs, actionsLeft: MAX_ACTIONS - session.actions };
  }
  if (type === 'stop') {
    const session = await getSession();
    if (session && session.controllerTabId !== sender.tab.id) throw new Error('Esta pestaña no inició la sesión de Mon Chrome.');
    await clearSession();
    return { stopped: true };
  }

  const session = await requireActiveSession(payload, sender, appOrigin);
  if (type === 'capture') return await captureTarget(session);
  if (type === 'act') {
    const action = cleanAction(payload.action);
    if (session.actions >= MAX_ACTIONS) { await clearSession(); throw new Error('Se alcanzó el límite de acciones de Mon Chrome.'); }
    const pause = Math.max(0, MIN_GAP_MS - (Date.now() - session.lastActionAt));
    if (pause) await wait(pause);
    return await withTargetVisible(session, async target => {
      await chrome.scripting.executeScript({ target: { tabId: target.id }, func: performPageAction, args: [action] });
      session.actions += 1;
      session.lastActionAt = Date.now();
      await saveSession(session);
      await wait(260);
      const capture = await captureVisibleTarget(target);
      return { ...capture, done: action.type, actionsLeft: MAX_ACTIONS - session.actions };
    });
  }
  throw new Error('Orden desconocida para Mon Chrome.');
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.kind === 'monchrome-pair-origin') {
    pairActiveOrigin(sender).then(data => sendResponse({ ok: true, data })).catch(error => sendResponse({ ok: false, error: error?.message || 'No se pudo vincular este sitio.' }));
    return true;
  }
  if (message?.kind !== 'monchrome-bridge') return false;
  handleBridge(message, sender).then(data => sendResponse({ ok: true, data })).catch(error => sendResponse({ ok: false, error: error?.message || 'Mon Chrome no pudo completar la orden.' }));
  return true;
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name !== ALARM_NAME) return;
  void getSession().then(session => { if (session && Date.now() >= session.expiresAtMs) return clearSession(); });
});

chrome.commands.onCommand.addListener(command => {
  if (command === 'stop-mon-chrome') void clearSession();
});

chrome.tabs.onRemoved.addListener(tabId => {
  void getSession().then(session => {
    if (session && [session.controllerTabId, session.targetTabId].includes(tabId)) return clearSession();
  });
});

chrome.runtime.onInstalled.addListener(() => { void clearSession().then(() => syncBridgeRegistration()).catch(() => undefined); });
chrome.runtime.onStartup.addListener(() => { void syncBridgeRegistration().catch(() => undefined); });
