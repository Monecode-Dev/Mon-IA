// Editor de fotos de Mon Pics: todo en el navegador (ajustes, filtros, recorte, giro, texto y máscara para la IA).
export interface Adjust { brightness: number; contrast: number; saturate: number; hue: number; blur: number; sepia: number; grayscale: number; warmth: number }
export const NO_ADJUST: Adjust = { brightness: 100, contrast: 100, saturate: 100, hue: 0, blur: 0, sepia: 0, grayscale: 0, warmth: 0 };
export const FILTERS: { id: string; name: string; adjust: Partial<Adjust> }[] = [
  { id: "original", name: "Original", adjust: {} },
  { id: "vivido", name: "Vívido", adjust: { saturate: 145, contrast: 112 } },
  { id: "bn", name: "Blanco y negro", adjust: { grayscale: 100, contrast: 115 } },
  { id: "sepia", name: "Sepia", adjust: { sepia: 85, contrast: 105 } },
  { id: "retro", name: "Retro", adjust: { sepia: 35, saturate: 80, contrast: 92, brightness: 105, warmth: 25 } },
  { id: "frio", name: "Frío", adjust: { warmth: -35, saturate: 110 } },
  { id: "calido", name: "Cálido", adjust: { warmth: 35, saturate: 115 } },
  { id: "noir", name: "Noir", adjust: { grayscale: 100, contrast: 160, brightness: 90 } },
  { id: "ensueno", name: "Ensueño", adjust: { brightness: 112, saturate: 120, blur: 1, contrast: 90 } },
  { id: "neon", name: "Neón", adjust: { saturate: 190, contrast: 125, hue: 20 } },
  { id: "pastel", name: "Pastel", adjust: { saturate: 70, brightness: 115, contrast: 85 } },
  { id: "dramatico", name: "Dramático", adjust: { contrast: 145, saturate: 85, brightness: 92 } }
];
export const CROPS: { id: string; name: string; ratio: number | null }[] = [
  { id: "orig", name: "Original", ratio: null }, { id: "1:1", name: "Cuadrado 1:1", ratio: 1 }, { id: "4:5", name: "Instagram 4:5", ratio: 4 / 5 },
  { id: "9:16", name: "TikTok / Reels 9:16", ratio: 9 / 16 }, { id: "16:9", name: "YouTube 16:9", ratio: 16 / 9 }, { id: "3:2", name: "Foto 3:2", ratio: 3 / 2 }
];
export interface TextLayer { text: string; size: number; color: string; position: "top" | "center" | "bottom" }
export interface EditState { adjust: Adjust; crop: string; rotate: 0 | 90 | 180 | 270; flipX: boolean; flipY: boolean; text: TextLayer }
export const NEW_STATE: EditState = { adjust: NO_ADJUST, crop: "orig", rotate: 0, flipX: false, flipY: false, text: { text: "", size: 8, color: "#ffffff", position: "bottom" } };

export const cssFilter = (a: Adjust) =>
  `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturate}%) hue-rotate(${a.hue}deg) blur(${a.blur}px) sepia(${a.sepia}%) grayscale(${a.grayscale}%)`;

/** Aplica todas las ediciones y devuelve un lienzo del tamaño final. */
export function render(img: HTMLImageElement | HTMLCanvasElement, s: EditState): HTMLCanvasElement {
  const rot = s.rotate % 180 !== 0;
  const W0 = rot ? img.height : img.width, H0 = rot ? img.width : img.height;
  const ratio = CROPS.find(c => c.id === s.crop)?.ratio ?? null;
  let cw = W0, ch = H0;
  if (ratio) { if (W0 / H0 > ratio) cw = Math.round(H0 * ratio); else ch = Math.round(W0 / ratio); }
  const c = document.createElement("canvas"); c.width = cw; c.height = ch;
  const ctx = c.getContext("2d")!;
  ctx.filter = cssFilter(s.adjust);
  ctx.save(); ctx.translate(cw / 2, ch / 2); ctx.rotate((s.rotate * Math.PI) / 180); ctx.scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1);
  ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
  ctx.filter = "none";
  if (s.adjust.warmth) { // temperatura: capa naranja o azul en modo «soft-light»
    ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = Math.min(0.6, Math.abs(s.adjust.warmth) / 80);
    ctx.fillStyle = s.adjust.warmth > 0 ? "#ff9a3c" : "#3c8cff"; ctx.fillRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }
  if (s.text.text.trim()) {
    const fs = Math.round((Math.min(cw, ch) * s.text.size) / 100);
    ctx.font = `800 ${fs}px "Archivo", system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, fs * 0.16); ctx.strokeStyle = "#0b1020"; ctx.fillStyle = s.text.color;
    const lines = wrap(ctx, s.text.text, cw * 0.92); const lh = fs * 1.1; const block = (lines.length - 1) * lh;
    const y0 = s.text.position === "top" ? fs * 0.9 : s.text.position === "center" ? ch / 2 - block / 2 : ch - fs * 0.9 - block;
    lines.forEach((l, i) => { ctx.strokeText(l, cw / 2, y0 + i * lh); ctx.fillText(l, cw / 2, y0 + i * lh); });
  }
  return c;
}
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []; let line = "";
  for (const w of text.trim().split(/\s+/)) { const t = line ? `${line} ${w}` : w; if (ctx.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out.slice(0, 4);
}
/** Medidas para el modelo: misma proporción que la foto, con el lado largo en 512 px (lo máximo que acepta). */
export function modelSize(w: number, h: number, max = 512): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(16, Math.round(w * k)), height: Math.max(16, Math.round(h * k)) };
}
/** Para la IA: imagen y máscara de hasta 512 px SIN deformarlas (antes se aplastaban a un cuadrado). La máscara es blanca donde se pintó. */
export function toModelInputs(base: HTMLCanvasElement | HTMLImageElement, mask: HTMLCanvasElement | null): { image: string; mask: string | null } {
  const { width: W, height: H } = modelSize(base.width, base.height);
  const a = document.createElement("canvas"); a.width = W; a.height = H;
  const ax = a.getContext("2d")!; ax.imageSmoothingQuality = "high"; ax.drawImage(base, 0, 0, W, H);
  let m: string | null = null;
  if (mask) {
    const b = document.createElement("canvas"); b.width = W; b.height = H; const x = b.getContext("2d")!;
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H); x.drawImage(mask, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const on = d.data[i + 3] > 0 && (d.data[i] + d.data[i + 1] + d.data[i + 2]) > 30; d.data[i] = d.data[i + 1] = d.data[i + 2] = on ? 255 : 0; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); m = b.toDataURL("image/png");
  }
  return { image: a.toDataURL("image/jpeg", 0.92), mask: m };
}
const loadImage = (src: string, error: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(error)); i.src = src; });
/**
 * El modelo devuelve la foto con la misma proporción (1024 px de lado largo): se vuelve al tamaño original.
 * Con «keep» (la foto original) y «mask» (la máscara blanca de toModelInputs), solo se cambia la zona pintada:
 * el resto de la foto queda exactamente igual, aunque el modelo haya retocado toda la imagen.
 */
export async function fromModel(dataUrl: string, w: number, h: number, keep?: { original: HTMLCanvasElement | HTMLImageElement; mask: string }): Promise<string> {
  const img = await loadImage(dataUrl, "La IA no devolvió una imagen válida.");
  const c = document.createElement("canvas"); c.width = w; c.height = h; const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (!keep) { ctx.drawImage(img, 0, 0, w, h); return c.toDataURL("image/jpeg", 0.92); }
  // Máscara en blanco y negro → transparencia (blanco = zona que cambia), con el borde un poco suavizado.
  const m = await loadImage(keep.mask, "La selección no es válida.");
  const alpha = document.createElement("canvas"); alpha.width = w; alpha.height = h; const ax = alpha.getContext("2d")!;
  ax.filter = `blur(${Math.max(1, Math.round(Math.min(w, h) / 256))}px)`; ax.drawImage(m, 0, 0, w, h); ax.filter = "none";
  const d = ax.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = d.data[i]; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; }
  ax.putImageData(d, 0, 0);
  const edited = document.createElement("canvas"); edited.width = w; edited.height = h; const ex = edited.getContext("2d")!;
  ex.drawImage(img, 0, 0, w, h); ex.globalCompositeOperation = "destination-in"; ex.drawImage(alpha, 0, 0);
  ctx.drawImage(keep.original, 0, 0, w, h); ctx.drawImage(edited, 0, 0);
  return c.toDataURL("image/jpeg", 0.9);
}
/** Lienzo final a data URL que cabe en la galería (~650 KB). */
export function toSavable(c: HTMLCanvasElement): string {
  const k = Math.min(1, 1024 / Math.max(c.width, c.height));
  const o = document.createElement("canvas"); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext("2d")!.drawImage(c, 0, 0, o.width, o.height);
  for (const q of [0.88, 0.8, 0.7, 0.6]) { const u = o.toDataURL("image/jpeg", q); if (u.length < 650_000) return u; }
  throw new Error("La imagen editada es demasiado grande.");
}
