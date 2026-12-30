// Mon IA para Windows: una ventana con hologramas, un icono junto al reloj y un oído que espera «Hey Mon».
const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, nativeImage, protocol, safeStorage, session, shell } = require('electron')
const fs = require('node:fs'); const path = require('node:path'); const maps = require('./mapas.cjs'); const win32 = require('./windows.cjs')
const TEST = process.argv.includes('--prueba'); const ROOT = path.join(__dirname, 'app'); const HOME = 'app://mon/index.html'; const SHORT = 'Control+Alt+M'
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }])
if (TEST) { app.setPath('userData', path.join(app.getPath('temp'), `mon-prueba-${process.pid}`)); app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream') }
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
let win; let tray; let quitting = false
const file = () => path.join(app.getPath('userData'), 'ajustes.json'); let prefs = {}
const keep = () => { fs.writeFileSync(file() + '.nuevo', JSON.stringify(prefs)); fs.renameSync(file() + '.nuevo', file()) }
const account = require('./cuenta.cjs')({ load: () => { try { return prefs.cuenta ? safeStorage.decryptString(Buffer.from(prefs.cuenta, 'base64')) : null } catch { return null } }, save: v => { if (v) prefs.cuenta = safeStorage.encryptString(v).toString('base64'); else delete prefs.cuenta; keep() } })
const tell = (name, value) => { if (win && !win.isDestroyed()) win.webContents.send('mon', name, value) }
const show = focus => { if (!win) return; if (win.isMinimized()) win.restore(); if (focus) { win.show(); win.focus() } else if (!win.isVisible()) win.showInactive() }
const text = (v, n) => { if (typeof v !== 'string' || !v || v.length > n) throw new Error('Orden inválida'); return v }
const DO = {
  apps: () => win32.apps(), open: v => win32.open(text(v, 200)), close: v => win32.close(text(v, 60)), key: v => win32.key(v), volume: v => win32.volume(v), minimize: () => win32.minimize(), lock: () => win32.lock(), sleep: () => win32.sleep(), power: v => win32.power(v === 'reiniciar' ? 'reiniciar' : 'apagar'),
  shot: () => shell.openExternal('ms-screenclip:'), web: v => { const u = new URL(text(v, 2000)); if (u.protocol !== 'https:') throw new Error('Solo abro páginas seguras.'); return shell.openExternal(u.href) },
  find: v => maps.find(text(v, 200), (app.getLocaleCountryCode() || '').toLowerCase()), around: v => maps.around(+v.lat, +v.lon, +v.r), route: v => maps.route(v.a, v.b), where: () => win32.where(),
  linked: () => account.linked(), link: () => shell.openExternal(account.link()), unlink: () => account.unlink(), ask: v => account.ask(text(v.system, 9000), v.messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 6000) })), { fast: !!v.fast, tokens: +v.tokens || 500 }), warm: () => { account.warm() },
  show: v => show(!!v), hide: () => win.hide(), auto: v => { if (typeof v === 'boolean') app.setLoginItemSettings({ openAtLogin: v, args: ['--oculto'] }); return app.getLoginItemSettings({ args: ['--oculto'] }).openAtLogin }, shortcut: () => globalShortcut.isRegistered(SHORT)
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png' }
const serve = async q => { const u = new URL(q.url); const f = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname))); if (u.host !== 'mon' || !f.startsWith(ROOT + path.sep)) return new Response('No', { status: 404 }); try { return new Response(await fs.promises.readFile(f), { headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } }) } catch { return new Response('No', { status: 404 }) } }
const back = async url => { try { const u = new URL(url); if (u.protocol !== 'monia:') return; show(true); const code = u.searchParams.get('code'); if (code && code.length < 600) { await account.finish(code); tell('linked', true) } } catch (e) { tell('error', e.message) } }
const link = argv => argv.find(a => /^monia:/i.test(a))
function open () {
  win = new BrowserWindow({ width: 1120, height: 760, minWidth: 420, minHeight: 560, show: false, backgroundColor: '#02060c', autoHideMenuBar: true, title: 'Mon IA', icon: path.join(ROOT, 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } })
  win.removeMenu(); win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault()); win.webContents.on('will-frame-navigate', e => { if (!e.url.startsWith('app://mon/')) e.preventDefault() })
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); if (!prefs.avisado) { prefs.avisado = true; keep(); tray?.displayBalloon({ title: 'Sigo aquí', content: 'Te escucho desde el icono junto al reloj. Di «Hey Mon» o pulsa Ctrl+Alt+M.' }) } } })
  for (const n of ['show', 'restore']) win.on(n, () => tell('visible', true)); for (const n of ['hide', 'minimize']) win.on(n, () => tell('visible', false))
  win.webContents.on('render-process-gone', () => { if (!quitting && !TEST) win.reload() }); win.loadURL(HOME); if (!process.argv.includes('--oculto')) win.once('ready-to-show', () => win.show())
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_, argv) => { const u = link(argv); if (u) back(u); else show(true) })
  app.on('before-quit', () => { quitting = true }); app.on('window-all-closed', () => app.quit())
  app.whenReady().then(async () => {
    app.setAppUserModelId('ia.mon.pc'); try { prefs = JSON.parse(fs.readFileSync(file(), 'utf8')) } catch {}
    if (app.isPackaged && !TEST) app.setAsDefaultProtocolClient('monia')
    protocol.handle('app', serve); const ours = o => String(o || '').startsWith('app://mon'); const may = ['media', 'clipboard-sanitized-write']
    session.defaultSession.setPermissionRequestHandler((_, p, done, d) => done(may.includes(p) && ours(d.requestingUrl))); session.defaultSession.setPermissionCheckHandler((_, p, origin) => may.includes(p) && ours(origin))
    ipcMain.handle('mon', async (e, name, arg) => { try { if (e.senderFrame !== win.webContents.mainFrame || !ours(e.senderFrame.url) || !Object.hasOwn(DO, name)) throw new Error('No permitido'); return { value: await DO[name](arg) } } catch (x) { return { error: x.message } } })
    open(); tray = new Tray(nativeImage.createFromPath(path.join(ROOT, 'icon.png')).resize({ width: 32, height: 32 })); tray.setToolTip('Mon IA'); tray.on('click', () => show(true)); tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Abrir Mon IA', click: () => show(true) }, { label: 'Hablarle (Ctrl+Alt+M)', click: () => { show(false); tell('talk') } }, { label: 'Poderes', click: () => { show(true); tell('powers') } }, { type: 'separator' }, { label: 'Salir', click: () => app.quit() }]))
    globalShortcut.register(SHORT, () => { show(false); tell('talk') }); const u = link(process.argv); if (u) back(u)
    if (TEST) require('./prueba.cjs')({ app, win, DO })
  })
}
