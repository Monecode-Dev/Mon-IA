// Ajustes de fotos en el servidor para los modelos de Mon Pics (sin librerías nativas: jpeg-js y pngjs).
// FLUX.2 en Workers AI solo acepta fotos de entrada de hasta 512×512: aquí se reducen sin deformarlas.
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { imageSize, sniffMime } from "./images.js";

/** Lado más largo que aceptan los modelos FLUX.2 de Workers AI para las fotos de entrada. */
export const MODEL_INPUT_MAX = 512;

interface Raw { width: number; height: number; data: Uint8Array }
function decode(buf: Uint8Array): Raw | null {
  try {
    const mime = sniffMime(buf, "");
    if (mime === "image/png") { const p = PNG.sync.read(Buffer.from(buf)); return { width: p.width, height: p.height, data: p.data }; }
    if (mime === "image/jpeg") { const d = jpeg.decode(Buffer.from(buf), { useTArray: true, maxMemoryUsageInMB: 256 }); return { width: d.width, height: d.height, data: d.data }; }
  } catch { /* imagen dañada o de un tipo que no se puede leer */ }
  return null;
}

/** Reduce por promedio de área (se ve nítido y sin escalones). */
export function downscale(src: Raw, w: number, h: number): Raw {
  const out = new Uint8Array(w * h * 4); const sx = src.width / w; const sy = src.height / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy); const y1 = Math.max(y0 + 1, Math.min(src.height, Math.floor((y + 1) * sy)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx); const x1 = Math.max(x0 + 1, Math.min(src.width, Math.floor((x + 1) * sx)));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * src.width + xx) * 4; r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2]; a += src.data[i + 3]; n++; }
      const o = (y * w + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
    }
  }
  return { width: w, height: h, data: out };
}

/** Medidas que caben en max×max sin cambiar la proporción. */
export function fitInside(width: number, height: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/**
 * Deja la foto lista para el modelo: si mide más de 512 px de lado se reduce (sin deformarla) y se pasa a JPEG.
 * Si ya cabe o no se puede leer, se devuelve tal cual.
 */
export function fitForModel(buf: Uint8Array, max = MODEL_INPUT_MAX): Uint8Array {
  const size = imageSize(buf);
  if (size && size.width <= max && size.height <= max) return buf;
  const raw = decode(buf); if (!raw) return buf;
  if (raw.width <= max && raw.height <= max) return buf;
  const t = fitInside(raw.width, raw.height, max);
  // Fondo blanco para las zonas transparentes de un PNG (el JPEG no tiene transparencia).
  const small = downscale(raw, t.width, t.height);
  for (let i = 0; i < small.data.length; i += 4) { const a = small.data[i + 3] / 255; if (a < 1) for (let c = 0; c < 3; c++) small.data[i + c] = small.data[i + c] * a + 255 * (1 - a); small.data[i + 3] = 255; }
  return new Uint8Array(jpeg.encode({ data: small.data, width: small.width, height: small.height }, 90).data);
}

/**
 * Dónde está la zona pintada (máscara blanca sobre negro), en palabras para el modelo: «the upper left part».
 * null si no hay zona o no se puede leer.
 */
export function maskArea(mask: Uint8Array): string | null {
  const raw = decode(mask); if (!raw) return null;
  let minX = raw.width, minY = raw.height, maxX = -1, maxY = -1, on = 0;
  for (let y = 0; y < raw.height; y++) for (let x = 0; x < raw.width; x++) {
    const i = (y * raw.width + x) * 4;
    if (raw.data[i] + raw.data[i + 1] + raw.data[i + 2] > 384) { on++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (!on) return null;
  const share = on / (raw.width * raw.height);
  if (share > 0.6) return "most of the photo";
  const cx = (minX + maxX) / 2 / raw.width; const cy = (minY + maxY) / 2 / raw.height;
  const v = cy < 0.36 ? "upper" : cy > 0.64 ? "lower" : "middle";
  const hz = cx < 0.36 ? "left" : cx > 0.64 ? "right" : "center";
  const where = v === "middle" && hz === "center" ? "the center" : v === "middle" ? `the ${hz} side` : `the ${v} ${hz === "center" ? "" : `${hz} `}part`;
  return `${share < 0.08 ? "a small area in " : ""}${where} of the photo`.replace(/\s+/g, " ");
}
