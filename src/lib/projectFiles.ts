// Mon Code acepta cualquier archivo: texto de cualquier lenguaje (en cualquier codificación común) y binarios
// (imágenes, sonidos, fuentes, PDF…). Los binarios se guardan tal cual como «data:…;base64,» y nunca se editan
// como texto, así al descargarlos o subirlos a GitHub salen idénticos. Al editar se conservan los saltos de línea
// (CRLF o LF), la marca BOM y el salto final del archivo original.

/** Ruta de un archivo que da la persona: cualquier nombre y extensión, sin salir del proyecto. Devuelve null y el motivo. */
export function projectPath(raw: string): { path: string | null; reason?: string } {
  const p = raw.trim().replace(/\\/g, "/").replace(/^\.?\/+/, "");
  if (!p) return { path: null, reason: "ruta vacía" };
  if (p.length > 160) return { path: null, reason: "la ruta es demasiado larga" };
  if (/[<>:"|?*\u0000-\u001f]/.test(p)) return { path: null, reason: "la ruta tiene caracteres no permitidos" };
  const parts = p.split("/");
  if (parts.length > 12 || parts.some(s => !s || s === "." || s === "..")) return { path: null, reason: "ruta no válida" };
  if (parts.some(s => s === ".git")) return { path: null, reason: "es parte de la carpeta interna de Git" };
  if (parts.some(s => s === "node_modules" || s === "__MACOSX")) return { path: null, reason: "es una carpeta que se genera sola (node_modules/__MACOSX)" };
  const name = parts[parts.length - 1].toLowerCase();
  if (/^\.env(\.|$)/.test(name) && !/^\.env\.(example|sample|template)$/.test(name)) return { path: null, reason: "es un archivo de claves (.env): no se importa para proteger tus secretos; usa un .env.example" };
  if (name === ".ds_store" || name === "thumbs.db") return { path: null, reason: "es un archivo del sistema" };
  return { path: parts.join("/") };
}

const DATA_URL = /^data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/]*={0,2}$/;
/** ¿El contenido es un archivo binario guardado como data URL? */
export const isBinaryContent = (content: string) => content.startsWith("data:") && DATA_URL.test(content);
export const binaryMime = (content: string) => /^data:([^;,]+)/.exec(content)?.[1] ?? "application/octet-stream";
/** Bytes que ocupa un binario guardado como data URL. */
export function binarySize(content: string): number { const b64 = content.slice(content.indexOf(",") + 1); return Math.floor(b64.length * 3 / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0); }

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", bmp: "image/bmp", avif: "image/avif",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", pdf: "application/pdf", zip: "application/zip", wasm: "application/wasm",
  glb: "model/gltf-binary", gltf: "model/gltf+json", obj: "text/plain", stl: "model/stl", json: "application/json"
};
export const mimeFor = (path: string) => MIME[path.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
export const binaryKind = (content: string) => { const m = binaryMime(content); return m.startsWith("image/") ? "imagen" : m.startsWith("audio/") ? "sonido" : m.startsWith("video/") ? "video" : m.startsWith("font/") ? "fuente" : m === "application/pdf" ? "PDF" : "archivo binario"; };

function b64(bytes: Uint8Array): string {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export const bytesToDataUrl = (bytes: Uint8Array, mime: string) => `data:${mime};base64,${b64(bytes)}`;
export function dataUrlToBytes(content: string): Uint8Array {
  const s = atob(content.slice(content.indexOf(",") + 1)); const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export type Encoding = "utf-8" | "utf-8-bom" | "utf-16le" | "utf-16be" | "windows-1252";
/**
 * Lee los bytes de un archivo: texto (detecta UTF-8, UTF-8 con BOM, UTF-16 y Windows-1252/Latin-1, común en
 * archivos hechos en Windows en español) o null si es binario.
 */
export function decodeText(bytes: Uint8Array): { text: string; encoding: Encoding } | null {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "utf-16le" };
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "utf-16be" };
  const sample = bytes.subarray(0, 16000); let ctrl = 0;
  for (const b of sample) { if (b === 0) return null; if (b < 9 || (b > 13 && b < 32 && b !== 27)) ctrl++; }
  if (sample.length && ctrl / sample.length > 0.02) return null;
  const bom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(bom ? bytes.subarray(3) : bytes), encoding: bom ? "utf-8-bom" : "utf-8" }; }
  catch { return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" }; }
}
/** Texto → bytes. Se guarda en UTF-8 (con BOM si lo tenía); UTF-16 y Windows-1252 se convierten a UTF-8 y se avisa al importar. */
export const BOM = "﻿";
export const encodeText = (text: string) => new TextEncoder().encode(text);

/** Límites: lo que entra en un proyecto (el documento de Firestore admite ~1 MB en total). */
export const MAX_BINARY_BYTES = 300 * 1024;
export const MAX_TEXT_CHARS = 400_000;

export interface ReadResult { path: string; content: string; note?: string }
export interface Skipped { path: string; reason: string }
/** Convierte un archivo que da la persona (ZIP o subido) al contenido que guarda el proyecto. */
export function readProjectFile(rawPath: string, bytes: Uint8Array): ReadResult | Skipped {
  const { path, reason } = projectPath(rawPath);
  if (!path) return { path: rawPath, reason: reason ?? "ruta no válida" };
  const t = decodeText(bytes);
  if (t) {
    if (t.text.length > MAX_TEXT_CHARS) return { path, reason: `es un texto muy largo (${Math.round(t.text.length / 1000)} mil caracteres; máximo ${MAX_TEXT_CHARS / 1000} mil)` };
    const text = t.encoding === "utf-8-bom" ? BOM + t.text : t.text;
    return { path, content: text, ...(t.encoding === "windows-1252" || t.encoding.startsWith("utf-16") ? { note: `${path}: estaba en ${t.encoding === "windows-1252" ? "Windows-1252 (Latin-1)" : t.encoding.toUpperCase()}; se guardó en UTF-8 con los mismos caracteres` } : {}) };
  }
  if (bytes.length > MAX_BINARY_BYTES) return { path, reason: `es un archivo binario de ${Math.round(bytes.length / 1024)} KB (máximo ${MAX_BINARY_BYTES / 1024} KB por archivo binario)` };
  return { path, content: bytesToDataUrl(bytes, mimeFor(path)) };
}
/** Bytes para descargar o subir un archivo del proyecto (binarios idénticos; textos en UTF-8). */
export const fileBytes = (content: string) => (isBinaryContent(content) ? dataUrlToBytes(content) : encodeText(content));

// ───────────── Saltos de línea y forma del archivo ─────────────
export const usesCRLF = (text: string) => { const crlf = (text.match(/\r\n/g) ?? []).length; return crlf > 0 && crlf >= (text.match(/(?<!\r)\n/g) ?? []).length; };
export const toLF = (text: string) => text.replace(/\r\n/g, "\n");
/**
 * Deja un texto nuevo con la misma forma que el original: CRLF o LF, BOM y salto de línea final.
 * Así un cambio de la IA o del editor no cambia todas las líneas del archivo.
 */
export function keepShape(original: string | undefined, next: string): string {
  if (original === undefined || isBinaryContent(original) || isBinaryContent(next)) return next;
  let out = toLF(next.startsWith(BOM) ? next.slice(1) : next);
  const body = original.startsWith(BOM) ? original.slice(1) : original;
  if (/\n$/.test(body) && out && !out.endsWith("\n")) out += "\n";
  if (usesCRLF(body)) out = out.replace(/\n/g, "\r\n");
  return (original.startsWith(BOM) ? BOM : "") + out;
}

/** Lo que ve la IA de un archivo binario (no se le manda el contenido). */
export const binaryForAI = (path: string, content: string) => `(${binaryKind(content)} ${binaryMime(content)}, ${Math.max(1, Math.round(binarySize(content) / 1024))} KB. Es un archivo binario: no lo reescribas; úsalo por su ruta «${path}».)`;
