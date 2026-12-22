'use strict';
const KEY = 'monChromeAppOrigin';
const field = document.getElementById('app-origin');
const message = document.getElementById('message');
const save = document.getElementById('save');

chrome.storage.local.get(KEY).then(data => { field.value = data[KEY] || ''; });
save.addEventListener('click', async () => {
  let origin = '';
  try {
    const url = new URL(field.value.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
    if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error();
    origin = url.origin;
  } catch {
    message.textContent = 'Escribe una dirección HTTPS válida de Mon IA. Para pruebas locales usa http://localhost.';
    message.className = 'message error';
    return;
  }
  await chrome.storage.local.set({ [KEY]: origin });
  field.value = origin;
  message.textContent = `Listo. Mon Chrome aceptará órdenes desde ${origin}.`;
  message.className = 'message success';
});
