// Mon Stickys: recorte del fondo, contorno, texto y animaciones exportadas a PNG, WebP o GIF. Todo ocurre en el navegador.
import { GIFEncoder, applyPalette, quantize } from "gifenc";

export const ANIMS = [
  { id: "none", name: "Sin animación" }, { id: "bounce", name: "Rebote" }, { id: "pulse", name: "Latido" }, { id: "shake", name: "Temblor" },
  { id: "spin", name: "Giro" }, { id: "wobble", name: "Balanceo" }, { id: "float", name: "Flotar" }, { id: "jelly", name: "Gelatina" }
] as const;
export type AnimId = (typeof ANIMS)[number]["id"];
export interface Caption { text: string; position: "top" | "bottom"; color: string }

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("No se pudo abrir la imagen.")); i.src = src; });
}
function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

/**
 * Quita el fondo liso (blanco o casi del color de las esquinas) que toca los bordes, con relleno por inundación.
 * Funciona con los stickers generados (fondo blanco) y con fotos de fondo liso. No inventa recortes en fondos complejos.
 */
export function cutout(img: CanvasImageSource & { width: number; height: number }, size = 512, tolerance = 42): HTMLCanvasElement {
  const c = canvas(size, size); const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const k = Math.min(size / img.width, size / img.height);
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  const data = ctx.getImageData(0, 0, size, size); const px = data.data;
  // color de fondo: promedio de las 4 esquinas de la imagen dibujada
  const ox = Math.round((size - w) / 2), oy = Math.round((size - h) / 2);
  const corners = [[ox + 2, oy + 2], [ox + w - 3, oy + 2], [ox + 2, oy + h - 3], [ox + w - 3, oy + h - 3]].map(([x, y]) => (y * size + x) * 4);
  const bg = [0, 1, 2].map(ch => corners.reduce((s, i) => s + px[i + ch], 0) / 4);
  const near = (i: number) => px[i + 3] < 20 || Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) < tolerance * 3;
  const seen = new Uint8Array(size * size); const stack: number[] = [];
  for (let x = 0; x < size; x++) { stack.push(x, (size - 1) * size + x); }
  for (let y = 0; y < size; y++) { stack.push(y * size, y * size + size - 1); }
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p]) continue; seen[p] = 1;
    if (!near(p * 4)) continue;
    px[p * 4 + 3] = 0;
    const x = p % size, y = (p / size) | 0;
    if (x > 0) stack.push(p - 1); if (x < size - 1) stack.push(p + 1); if (y > 0) stack.push(p - size); if (y < size - 1) stack.push(p + size);
  }
  // borde suave: píxeles visibles junto al fondo quitado pierden un poco de opacidad
  for (let p = 0; p < size * size; p++) {
    if (px[p * 4 + 3] === 0) continue;
    const x = p % size, y = (p / size) | 0;
    const n = [p - 1, p + 1, p - size, p + size].filter(q => q >= 0 && q < size * size && Math.abs((q % size) - x) <= 1 && Math.abs(((q / size) | 0) - y) <= 1);
    if (n.some(q => px[q * 4 + 3] === 0)) px[p * 4 + 3] = Math.min(px[p * 4 + 3], 200);
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

/** Contorno blanco alrededor de la silueta (estilo sticker troquelado). */
export function outline(src: HTMLCanvasElement, width = 10, color = "#ffffff"): HTMLCanvasElement {
  const pad = width + 2; const c = canvas(src.width + pad * 2, src.height + pad * 2); const ctx = c.getContext("2d")!;
  const sil = canvas(c.width, c.height); const s = sil.getContext("2d")!;
  for (let a = 0; a < 360; a += 15) { const r = (a * Math.PI) / 180; s.drawImage(src, pad + Math.cos(r) * width, pad + Math.sin(r) * width); }
  s.globalCompositeOperation = "source-in"; s.fillStyle = color; s.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(sil, 0, 0); ctx.drawImage(src, pad, pad);
  return c;
}

/** Dibuja un cuadro de la animación (t de 0 a 1) con el texto. */
export function drawFrame(ctx: CanvasRenderingContext2D, st: HTMLCanvasElement, anim: AnimId, t: number, caption: Caption | null, size: number) {
  ctx.clearRect(0, 0, size, size);
  const T = Math.PI * 2 * t; const base = size * 0.8 / Math.max(st.width, st.height);
  let dx = 0, dy = 0, rot = 0, sx = 1, sy = 1;
  switch (anim) {
    case "bounce": dy = -Math.abs(Math.sin(T)) * size * 0.1; sy = 1 - Math.max(0, Math.cos(T * 2)) * 0.04; break;
    case "pulse": sx = sy = 1 + Math.max(0, Math.sin(T * 2)) * 0.12; break;
    case "shake": dx = Math.sin(T * 6) * size * 0.025; rot = Math.sin(T * 6) * 0.05; break;
    case "spin": rot = T; break;
    case "wobble": rot = Math.sin(T) * 0.22; break;
    case "float": dy = Math.sin(T) * size * 0.05; rot = Math.sin(T) * 0.04; break;
    case "jelly": sx = 1 + Math.sin(T * 2) * 0.08; sy = 1 - Math.sin(T * 2) * 0.08; break;
  }
  const capH = caption?.text ? size * 0.16 : 0;
  ctx.save();
  ctx.translate(size / 2 + dx, size / 2 + dy + (caption?.text ? (caption.position === "top" ? capH / 2 : -capH / 2) : 0));
  ctx.rotate(rot); ctx.scale(base * sx * (caption?.text ? 0.86 : 1), base * sy * (caption?.text ? 0.86 : 1));
  ctx.drawImage(st, -st.width / 2, -st.height / 2);
  ctx.restore();
  if (caption?.text) {
    const fs = Math.round(size * 0.1);
    ctx.font = `800 ${fs}px "Archivo", system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineJoin = "round"; ctx.lineWidth = fs * 0.28; ctx.strokeStyle = "#101a2e"; ctx.fillStyle = caption.color;
    const y = caption.position === "top" ? capH * 0.6 : size - capH * 0.6;
    const text = caption.text.slice(0, 40).toUpperCase(); let w = size * 0.94;
    while (ctx.measureText(text).width > w && fs > 10) { ctx.font = `800 ${Math.round(parseFloat(ctx.font) * 0.92)}px "Archivo", system-ui, sans-serif`; }
    ctx.strokeText(text, size / 2, y); ctx.fillText(text, size / 2, y); w = 0;
  }
}

/** Imagen fija (PNG o WebP con transparencia). WhatsApp usa WebP de 512×512. */
export function exportStill(st: HTMLCanvasElement, caption: Caption | null, type: "image/png" | "image/webp", size = 512): Promise<Blob> {
  const c = canvas(size, size); drawFrame(c.getContext("2d")!, st, "none", 0, caption, size);
  return new Promise((ok, bad) => c.toBlob(b => (b ? ok(b) : bad(new Error("Tu navegador no pudo crear la imagen."))), type, 0.92));
}

/** GIF animado con fondo transparente. */
export function exportGif(st: HTMLCanvasElement, anim: AnimId, caption: Caption | null, size = 320, frames = 24, fps = 20): Blob {
  const c = canvas(size, size); const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const gif = GIFEncoder(); const n = anim === "none" ? 1 : frames;
  for (let f = 0; f < n; f++) {
    drawFrame(ctx, st, anim, f / n, caption, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 128 ? 0 : 255; // GIF solo admite transparencia total o nada
    const palette = quantize(data, 256, { format: "rgba4444", oneBitAlpha: true });
    const index = applyPalette(data, palette, "rgba4444");
    const ti = palette.findIndex(p => p[3] === 0);
    gif.writeFrame(index, size, size, { palette, delay: Math.round(1000 / fps), transparent: ti >= 0, transparentIndex: Math.max(0, ti), dispose: 2 });
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}
