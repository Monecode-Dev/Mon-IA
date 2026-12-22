'use strict';
const KEY = 'monChromeAppOrigin';
const origin = document.getElementById('origin');
const activeSite = document.getElementById('active-site');
const message = document.getElementById('message');
const pair = document.getElementById('pair');
const session = document.getElementById('session');
const sessionText = document.getElementById('session-text');
const stop = document.getElementById('stop');
let currentTabOrigin = '';

async function refresh() {
  const [saved, active, tabs] = await Promise.all([
    chrome.storage.local.get(KEY),
    chrome.storage.session.get('monChromeSession'),
    chrome.tabs.query({ active: true, currentWindow: true })
  ]);
  const configured = saved[KEY] || '';
  try {
    const u = new URL(tabs[0]?.url || '');
    currentTabOrigin = (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))) ? u.origin : '';
  } catch { currentTabOrigin = ''; }
  origin.textContent = configured ? `Sitio vinculado: ${configured}` : 'Mon Chrome aún no está vinculado.';
  activeSite.textContent = currentTabOrigin ? `Pestaña actual: ${currentTabOrigin}. Confirma que sea tu Mon IA.` : 'Abre Mon IA en una pestaña HTTPS para vincularla.';
  pair.disabled = !currentTabOrigin;
  pair.textContent = configured ? (configured === currentTabOrigin ? 'Volver a vincular este sitio' : 'Cambiar sitio vinculado') : 'Conectar este sitio';
  const s = active.monChromeSession;
  const valid = !!s && Date.now() < s.expiresAtMs;
  session.classList.toggle('active', valid);
  sessionText.textContent = valid ? `Control activo · ${Math.max(0, Math.ceil((s.expiresAtMs - Date.now()) / 60000))} min restantes` : 'No hay control activo.';
  stop.disabled = !valid;
}

pair.addEventListener('click', async () => {
  if (!currentTabOrigin) return;
  pair.disabled = true;
  message.textContent = 'Vinculando sitio…';
  message.className = 'message';
  try {
    const response = await chrome.runtime.sendMessage({ kind: 'monchrome-pair-origin' });
    if (!response?.ok) throw new Error(response?.error || 'No se pudo vincular este sitio.');
    message.textContent = `Conectado a ${response.data.origin}. Ahora recarga Mon IA.`;
    message.className = 'message success';
  } catch (error) {
    message.textContent = error?.message || 'No se pudo vincular este sitio.';
    message.className = 'message error';
  }
  await refresh();
});
stop.addEventListener('click', async () => {
  await chrome.storage.session.remove('monChromeSession');
  await chrome.alarms.clear('monchrome-session-expiry');
  await refresh();
});
void refresh();
