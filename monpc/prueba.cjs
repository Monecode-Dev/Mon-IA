// Prueba de la app ya empaquetada (Mon IA.exe --prueba): abre, carga el oído y las manos, mira las apps instaladas y sale con 0 o 1.
const fs = require('node:fs'); const path = require('node:path')
module.exports = async ({ app, win, DO }) => {
  const out = { ok: false }; const dir = process.env.MON_PRUEBA || app.getPath('temp'); const wait = ms => new Promise(r => setTimeout(r, ms)); const run = c => win.webContents.executeJavaScript(c); const until = async (c, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await run(c).catch(() => false)) return Date.now() - t; await wait(200) } throw new Error('Se agotó el tiempo: ' + c) }; const shot = async n => fs.writeFileSync(path.join(dir, n + '.png'), (await win.webContents.capturePage()).toPNG())
  win.webContents.on('console-message', e => { if (e.level === 'error') (out.errores ??= []).push(String(e.message).slice(0, 200)) })
  try {
    out.pagina = await until('!!window.mon', 20000); out.oido = await until('mon.ear.ready', 60000); out.apps = (await DO.apps()).length; if (out.apps < 3) throw new Error('No leyó las apps'); await DO.volume({ by: 2 }); await wait(1500); await shot('inicio')
    await run("mon.order('hazme un holograma de una moto')"); await wait(2600); await shot('moto'); out.titulo = await run('document.querySelector("#title").textContent'); if (out.titulo !== 'Moto') throw new Error('No mostró la moto')
    await run("mon.order('poderes')"); out.manos = await until("document.querySelector('#powers').contentWindow.mon?.ready", 40000); await run("mon.hear('orbe', true)"); await wait(1200); await shot('orbe'); out.poder = await run("document.querySelector('#powers').contentWindow.mon.fx.power?.name"); if (!out.poder) throw new Error('No activó el poder')
    await run("mon.hear('conejo', true)"); await wait(2500); out.trazos = await run("document.querySelector('#powers').contentWindow.mon.fx.box.solid?.length"); await shot('conejo'); if (!out.trazos) throw new Error('No corrió el poder con código'); out.ok = true
  } catch (e) { out.fallo = e.message; await shot('fallo').catch(() => {}) }
  fs.writeFileSync(path.join(dir, 'resultado.json'), JSON.stringify(out, null, 1)); app.exit(out.ok ? 0 : 1)
}
