'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'service-worker.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'));

function harness() {
  const listeners = { message: [], installed: [], startup: [], alarm: [], command: [], removed: [] };
  const local = new Map();
  const session = new Map();
  const registered = [];
  const tabsById = new Map([
    [1, { id: 1, windowId: 7, active: true, url: 'https://mon-ia-system.vercel.app/chat', title: 'Mon IA' }],
    [2, { id: 2, windowId: 7, active: false, url: 'https://example.com/account?access_token=do-not-leak&view=home', title: 'Cuenta' }]
  ]);
  const chrome = {
    runtime: {
      getURL: file => `chrome-extension://monchrome/${file}`,
      onMessage: { addListener: fn => listeners.message.push(fn) },
      onInstalled: { addListener: fn => listeners.installed.push(fn) },
      onStartup: { addListener: fn => listeners.startup.push(fn) }
    },
    storage: {
      local: {
        get: async key => ({ [key]: local.get(key) }),
        set: async values => Object.entries(values).forEach(([k, v]) => local.set(k, v))
      },
      session: {
        get: async key => ({ [key]: session.get(key) }),
        set: async values => Object.entries(values).forEach(([k, v]) => session.set(k, v)),
        remove: async key => session.delete(key)
      }
    },
    tabs: {
      query: async () => [...tabsById.values()],
      get: async id => tabsById.get(id) || null,
      update: async (id, props) => { const tab = tabsById.get(id); if (tab) Object.assign(tab, props); return tab; },
      onRemoved: { addListener: fn => listeners.removed.push(fn) }
    },
    scripting: {
      unregisterContentScripts: async ({ ids }) => { for (let i = registered.length - 1; i >= 0; i--) if (ids.includes(registered[i].id)) registered.splice(i, 1); },
      registerContentScripts: async scripts => registered.push(...scripts),
      executeScript: async () => [{ result: {} }]
    },
    alarms: {
      clear: async () => true,
      create: async () => undefined,
      onAlarm: { addListener: fn => listeners.alarm.push(fn) }
    },
    commands: { onCommand: { addListener: fn => listeners.command.push(fn) } }
  };
  vm.runInNewContext(source, { chrome, URL, Date, Math, Promise, setTimeout, clearTimeout, crypto: { randomUUID: () => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }, console });
  const dispatch = (message, sender) => new Promise(resolve => {
    listeners.message[0](message, sender, resolve);
  });
  return { dispatch, registered, local, session, tabsById };
}

test('el manifiesto no inyecta bridge.js en todos los sitios', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.content_scripts, undefined);
  assert.ok(manifest.permissions.includes('scripting'));
});

test('vincula y registra el puente solo para el origen exacto de Mon IA', async () => {
  const h = harness();
  const result = await h.dispatch({ kind: 'monchrome-pair-origin' }, { url: 'chrome-extension://monchrome/popup.html' });
  assert.equal(result.ok, true);
  assert.equal(result.data.origin, 'https://mon-ia-system.vercel.app');
  assert.equal(h.registered.length, 1);
  assert.deepEqual(Array.from(h.registered[0].matches), ['https://mon-ia-system.vercel.app/*']);
});

test('no permite que una página web se auto-vincule como Mon IA', async () => {
  const h = harness();
  const result = await h.dispatch({ kind: 'monchrome-pair-origin' }, { url: 'https://attacker.example/' });
  assert.equal(result.ok, false);
});

test('oculta tokens de consulta al enumerar pestañas', async () => {
  const h = harness();
  await h.dispatch({ kind: 'monchrome-pair-origin' }, { url: 'chrome-extension://monchrome/popup.html' });
  const result = await h.dispatch({ kind: 'monchrome-bridge', type: 'list-tabs' }, {
    url: 'https://mon-ia-system.vercel.app/chat', frameId: 0,
    tab: { id: 1, windowId: 7 }
  });
  assert.equal(result.ok, true);
  assert.equal(result.data.tabs.length, 1);
  assert.equal(result.data.tabs[0].url, 'https://example.com/account?view=home');
  assert.equal(JSON.stringify(result).includes('do-not-leak'), false);
});

test('valida el token de estado de la sesión', async () => {
  const h = harness();
  await h.dispatch({ kind: 'monchrome-pair-origin' }, { url: 'chrome-extension://monchrome/popup.html' });
  const sender = { url: 'https://mon-ia-system.vercel.app/chat', frameId: 0, tab: { id: 1, windowId: 7 } };
  const started = await h.dispatch({ kind: 'monchrome-bridge', type: 'start', payload: { targetTabId: 2 } }, sender);
  assert.equal(started.ok, true);
  const wrong = await h.dispatch({ kind: 'monchrome-bridge', type: 'status', payload: { token: 'wrong-token' } }, sender);
  assert.equal(wrong.ok, false);
  const right = await h.dispatch({ kind: 'monchrome-bridge', type: 'status', payload: { token: started.data.token } }, sender);
  assert.equal(right.ok, true);
  assert.equal(right.data.active, true);
});


test('detiene la sesión si la pestaña objetivo navega a otro origen', async () => {
  const h = harness();
  await h.dispatch({ kind: 'monchrome-pair-origin' }, { url: 'chrome-extension://monchrome/popup.html' });
  const sender = { url: 'https://mon-ia-system.vercel.app/chat', frameId: 0, tab: { id: 1, windowId: 7 } };
  const started = await h.dispatch({ kind: 'monchrome-bridge', type: 'start', payload: { targetTabId: 2 } }, sender);
  assert.equal(started.ok, true);
  // Simula un cambio de dominio real en la pestaña que el usuario había seleccionado.
  h.tabsById.get(2).url = 'https://different.example/path';
  const status = await h.dispatch({ kind: 'monchrome-bridge', type: 'status', payload: { token: started.data.token } }, sender);
  assert.equal(status.ok, true);
  assert.equal(status.data.active, false);
  assert.equal(h.session.has('monChromeSession'), false);
});
