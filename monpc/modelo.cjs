// Prepara lo que la app lleva dentro: el reconocedor de voz en español (Vosk, Apache 2.0), en el formato que pide vosk-browser.
const { createHash } = require('node:crypto'); const { execFileSync } = require('node:child_process'); const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os')
const NAME = 'vosk-model-small-es-0.42'; const SHA = '09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f'; const OUT = path.join(__dirname, 'app')
const get = async (url, sha) => { const b = Buffer.from(await (await fetch(url)).arrayBuffer()); if (createHash('sha256').update(b).digest('hex') !== sha) throw new Error(`${path.basename(url)} no coincide con su huella`); return b }
/** MediaPipe (Apache 2.0): sigue la mano sin internet. Las mismas huellas que en android-mon/app/build.gradle.kts. */
async function vision () {
  const V = path.join(OUT, 'vision'); if (fs.existsSync(path.join(V, 'hand_landmarker.task')) && fs.existsSync(path.join(V, 'wasm', 'vision_wasm_module_internal.wasm'))) return
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vision-')); fs.writeFileSync(path.join(dir, 'v.tgz'), await get('https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz', 'a7c5ae711487d0d68b30d8d725d8fd468f89b3573a80d37d22879cab57db1350'))
  execFileSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar', ['-xzf', 'v.tgz'], { cwd: dir }); fs.mkdirSync(path.join(V, 'wasm'), { recursive: true }); for (const f of ['vision_bundle.mjs', 'wasm/vision_wasm_module_internal.js', 'wasm/vision_wasm_module_internal.wasm']) fs.copyFileSync(path.join(dir, 'package', f), path.join(V, f))
  fs.writeFileSync(path.join(V, 'hand_landmarker.task'), await get('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')); fs.rmSync(dir, { recursive: true })
}
;(async () => {
  await vision(); fs.copyFileSync(require.resolve('vosk-browser/dist/vosk.js'), path.join(OUT, 'vosk.js')); if (fs.existsSync(path.join(OUT, 'es.tar.gz'))) return
  const zip = process.argv[2] ? fs.readFileSync(process.argv[2]) : Buffer.from(await (await fetch(`https://alphacephei.com/vosk/models/${NAME}.zip`)).arrayBuffer()); if (createHash('sha256').update(zip).digest('hex') !== SHA) throw new Error('El modelo de voz no coincide con su huella')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vosk-')); fs.writeFileSync(path.join(dir, 'm.zip'), zip)
  // El tar de Windows (bsdtar) abre zip; en Linux se usa unzip.
  const win = process.platform === 'win32'; const tar = win ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'; if (win) execFileSync(tar, ['-xf', 'm.zip'], { cwd: dir }); else execFileSync('unzip', ['-q', 'm.zip'], { cwd: dir })
  fs.renameSync(path.join(dir, NAME), path.join(dir, 'model')); execFileSync(tar, ['-czf', 'es.tar.gz', 'model'], { cwd: dir }); fs.copyFileSync(path.join(dir, 'es.tar.gz'), path.join(OUT, 'es.tar.gz')); fs.rmSync(dir, { recursive: true })
})().catch(e => { console.error(e.message); process.exit(1) })
