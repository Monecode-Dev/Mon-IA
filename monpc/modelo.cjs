// Prepara lo que la app lleva dentro: el reconocedor de voz en español (Vosk, Apache 2.0), en el formato que pide vosk-browser.
const { createHash } = require('node:crypto'); const { execFileSync } = require('node:child_process'); const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os')
const NAME = 'vosk-model-small-es-0.42'; const SHA = '09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f'; const OUT = path.join(__dirname, 'app')
;(async () => {
  fs.copyFileSync(require.resolve('vosk-browser/dist/vosk.js'), path.join(OUT, 'vosk.js')); if (fs.existsSync(path.join(OUT, 'es.tar.gz'))) return
  const zip = process.argv[2] ? fs.readFileSync(process.argv[2]) : Buffer.from(await (await fetch(`https://alphacephei.com/vosk/models/${NAME}.zip`)).arrayBuffer()); if (createHash('sha256').update(zip).digest('hex') !== SHA) throw new Error('El modelo de voz no coincide con su huella')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vosk-')); fs.writeFileSync(path.join(dir, 'm.zip'), zip)
  // El tar de Windows (bsdtar) abre zip; en Linux se usa unzip.
  const win = process.platform === 'win32'; const tar = win ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'; if (win) execFileSync(tar, ['-xf', 'm.zip'], { cwd: dir }); else execFileSync('unzip', ['-q', 'm.zip'], { cwd: dir })
  fs.renameSync(path.join(dir, NAME), path.join(dir, 'model')); execFileSync(tar, ['-czf', 'es.tar.gz', 'model'], { cwd: dir }); fs.copyFileSync(path.join(dir, 'es.tar.gz'), path.join(OUT, 'es.tar.gz')); fs.rmSync(dir, { recursive: true })
})().catch(e => { console.error(e.message); process.exit(1) })
