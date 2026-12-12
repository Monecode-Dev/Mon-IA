import { freshImport } from "./freshImport";
// Convierte una app de Mon Code en una PWA independiente: manifiesto, service worker (funciona sin internet),
// íconos propios y un LÉEME para subirla gratis a cualquier hosting. Las partes de texto son funciones puras (probadas).
export interface PwaOptions { name: string; shortName?: string; color: string; background?: string; display: "standalone" | "fullscreen"; description?: string }
export interface IconOptions { kind: "emoji" | "letter" | "image"; value: string; color: string; image?: HTMLImageElement | null }
export const ICON_FILES = ["icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function hash(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

export function manifestFor(o: PwaOptions): string {
  return JSON.stringify({
    name: o.name, short_name: (o.shortName || o.name).slice(0, 12), description: o.description || `${o.name}, creada con Mon IA`,
    start_url: "./", scope: "./", display: o.display, background_color: o.background || o.color, theme_color: o.color, lang: "es",
    icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }]
  }, null, 2);
}
/** Service worker: guarda todos los archivos de la app para que abra sin internet. Cambia de versión cuando cambian los archivos. */
export function serviceWorkerFor(paths: string[], version: string): string {
  const files = ["./", ...paths.filter(p => p !== "sw.js").map(p => `./${p}`)];
  return `// Service worker generado por Mon IA: la app funciona sin conexión.
const CACHE = "app-${version}";
const FILES = ${JSON.stringify(files, null, 2)};
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => req.mode === "navigate" ? caches.match("./index.html") : Response.error())));
});
`;
}
/** Añade al HTML el manifiesto, colores, íconos y el registro del service worker (sin duplicar si ya están). */
export function injectPwa(html: string, o: PwaOptions): string {
  let out = html;
  if (!/rel=["']manifest["']/i.test(out)) {
    const head = `\n  <link rel="manifest" href="manifest.webmanifest">\n  <meta name="theme-color" content="${esc(o.color)}">\n  <link rel="icon" type="image/png" href="icons/icon-192.png">\n  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n  <meta name="apple-mobile-web-app-capable" content="yes">\n  <meta name="apple-mobile-web-app-title" content="${esc((o.shortName || o.name).slice(0, 12))}">\n`;
    if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, m => m + head);
    else if (/<html[^>]*>/i.test(out)) out = out.replace(/<html[^>]*>/i, m => `${m}\n<head>${head}</head>`);
    else out = `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${esc(o.name)}</title>${head}</head>\n<body>\n${out}\n</body>\n</html>\n`;
  }
  if (!/serviceWorker\.register/.test(out)) {
    const reg = `\n<script>if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js"));</script>\n`;
    out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${reg}</body>`) : out + reg;
  }
  return out;
}
const LEEME = (o: PwaOptions) => `${o.name} — PWA creada con Mon IA
================================================

Esta carpeta es una app web instalable (PWA): tiene su propio nombre, ícono y funciona sin internet.

CÓMO PUBLICARLA GRATIS (elige una):
1) Netlify Drop: entra a app.netlify.com/drop y arrastra ESTA carpeta (descomprimida).
2) Vercel: vercel.com → Add New → Project → sube la carpeta (o conéctala desde GitHub).
3) GitHub Pages: sube los archivos a un repositorio y activa Settings → Pages.

CÓMO INSTALARLA:
- Computadora (Chrome/Edge): abre la dirección y pulsa el ícono de instalar en la barra de direcciones.
- Android: menú ⋮ → «Instalar app» o «Agregar a pantalla principal».
- iPhone (Safari): Compartir → «Agregar a inicio».

IMPORTANTE: tiene que abrirse desde una dirección https:// (los hostings de arriba ya lo son).
Si abres index.html con doble clic se verá, pero no se podrá instalar ni funcionará sin conexión.
`;
/** Archivos de texto de la PWA (los íconos PNG se generan aparte en el navegador). */
export function buildPwa(files: Record<string, string>, o: PwaOptions): Record<string, string> {
  const out: Record<string, string> = { ...files };
  if (!out["index.html"]) { const html = Object.keys(out).find(p => /\.html?$/i.test(p)); if (!html) throw new Error("La app necesita un archivo index.html."); out["index.html"] = out[html]; }
  out["index.html"] = injectPwa(out["index.html"], o);
  out["manifest.webmanifest"] = manifestFor(o);
  const paths = [...Object.keys(out).filter(p => p !== "LEEME.txt"), ...ICON_FILES];
  out["sw.js"] = serviceWorkerFor(paths, hash(JSON.stringify(out)));
  out["LEEME.txt"] = LEEME(o);
  return out;
}

// ── Íconos (navegador) ──
/** Dibuja el ícono: fondo de color y un emoji, una letra o una imagen. «maskable» deja margen para los recortes de Android. */
export function drawIcon(o: IconOptions, size: number, maskable = false): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = size; const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, size, size); g.addColorStop(0, o.color); g.addColorStop(1, shade(o.color, -28));
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const inner = size * (maskable ? 0.56 : 0.74);
  if (o.kind === "image" && o.image) {
    const k = Math.max(inner / o.image.width, inner / o.image.height); const w = o.image.width * k, h = o.image.height * k;
    ctx.save(); ctx.beginPath(); ctx.roundRect((size - inner) / 2, (size - inner) / 2, inner, inner, inner * 0.18); ctx.clip();
    ctx.drawImage(o.image, (size - w) / 2, (size - h) / 2, w, h); ctx.restore();
  } else {
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (o.kind === "emoji") { ctx.font = `${Math.round(inner * 0.8)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.fillText(o.value || "⭐", size / 2, size / 2 + inner * 0.04); }
    else { ctx.font = `800 ${Math.round(inner * 0.78)}px "Archivo",system-ui,sans-serif`; ctx.fillStyle = "#ffffff"; ctx.fillText((o.value || "A").slice(0, 2).toUpperCase(), size / 2, size / 2 + inner * 0.05); }
  }
  return c;
}
function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, "0")).join("")}`;
}
const blob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, bad) => c.toBlob(b => (b ? ok(b) : bad(new Error("No se pudo crear el ícono."))), "image/png"));
export async function iconSet(o: IconOptions): Promise<Record<string, Blob>> {
  return {
    "icons/icon-192.png": await blob(drawIcon(o, 192)), "icons/icon-512.png": await blob(drawIcon(o, 512)),
    "icons/maskable-512.png": await blob(drawIcon(o, 512, true)), "icons/apple-touch-icon.png": await blob(drawIcon(o, 180))
  };
}
export const iconDataUrl = (o: IconOptions, size: number, maskable = false) => drawIcon(o, size, maskable).toDataURL("image/png");

/** ZIP listo para subir a cualquier hosting gratuito. */
export async function zipPwa(files: Record<string, string>, o: PwaOptions, icon: IconOptions): Promise<Blob> {
  const { default: JSZip } = await freshImport(() => import("jszip"));
  const zip = new JSZip(); const root = zip.folder(o.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "mi-app")!;
  for (const [p, c] of Object.entries(buildPwa(files, o))) root.file(p, c);
  for (const [p, b] of Object.entries(await iconSet(icon))) root.file(p, b);
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
