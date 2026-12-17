// Empaqueta la extensión Mon Chrome (carpeta monchrome/) en public/downloads/mon-chrome.zip para descargarla desde la app.
// Corre en cada build, así el zip siempre coincide con el código publicado. Las pruebas no se incluyen.
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import JSZip from "jszip";

const ROOT = new URL("..", import.meta.url).pathname;
const SRC = join(ROOT, "monchrome");
const OUT_DIR = join(ROOT, "public", "downloads");
const LEEME = `Mon Chrome · extensión de Mon IA para Chrome o Edge (computadora)

Cómo instalarla:
1. Descomprime este archivo. Queda una carpeta «mon-chrome».
2. En Chrome abre chrome://extensions (en Edge: edge://extensions).
3. Activa «Modo de desarrollador» (arriba a la derecha).
4. Pulsa «Cargar descomprimida» y elige la carpeta «mon-chrome».
5. Abre Mon IA (https://mon-ia-system.vercel.app) y recarga la página.
6. Pulsa el icono de Mon Chrome en la barra de extensiones y confirma «Conectar este sitio».
7. En Mon IA abre el modo voz y toca el botón del globo para elegir la pestaña que Mon controlará.

Cada acción se aprueba. Atajo para detener todo: Ctrl + Shift + Y.
No borres la carpeta después de instalarla: Chrome la usa desde ahí.
`;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else if (!/\.test\.c?js$/.test(e.name)) out.push(p);
  }
  return out;
}

const zip = new JSZip();
const folder = zip.folder("mon-chrome");
for (const file of (await walk(SRC)).sort()) folder.file(relative(SRC, file).split(sep).join("/"), await readFile(file), { date: new Date(0) });
folder.file("LEEME.txt", LEEME, { date: new Date(0) });
await mkdir(OUT_DIR, { recursive: true });
const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
await writeFile(join(OUT_DIR, "mon-chrome.zip"), buf);
console.log(`Mon Chrome empaquetada: public/downloads/mon-chrome.zip (${Math.round(buf.length / 1024)} KB)`);
