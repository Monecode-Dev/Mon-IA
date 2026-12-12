import { call, type PubKind } from "./api";

/** «Mi Juego Épico!» → «mi-juego-epico» (igual que en el servidor). */
export function slugify(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}
export const validSlug = (s: string) => /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(s) && !s.includes("--");

export const PUB_TABS: { key: PubKind | "all"; label: string }[] = [
  { key: "all", label: "Todo" }, { key: "app", label: "Juegos y apps" }, { key: "video", label: "Videos Mon" }, { key: "pic", label: "Pinturas Mon" }, { key: "music", label: "Música Mon" }
];
export const pubFileUrl = (id: string, thumb = false) => `/api/pubFile?id=${encodeURIComponent(id)}${thumb ? "&t=1" : ""}`;

/** Vista previa pequeña (JPEG) de una imagen o del primer cuadro de un video. */
export function thumbFrom(src: CanvasImageSource, w: number, h: number, max = 360): string {
  const k = Math.min(1, max / Math.max(w, h)); const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d"); if (!g) return "";
  g.drawImage(src, 0, 0, c.width, c.height);
  for (const q of [0.72, 0.6, 0.45]) { const u = c.toDataURL("image/jpeg", q); if (u.length < 110_000) return u; }
  return "";
}
export function imageThumb(url: string): Promise<string> {
  return new Promise(res => { const im = new Image(); im.onload = () => res(thumbFrom(im, im.naturalWidth, im.naturalHeight)); im.onerror = () => res(""); im.src = url; });
}
/** Cuadro del video a 1 segundo (o el primero) como vista previa. */
export function videoThumb(blob: Blob): Promise<string> {
  return new Promise(res => {
    const v = document.createElement("video"); const url = URL.createObjectURL(blob); let done = false;
    const end = (x: string) => { if (done) return; done = true; URL.revokeObjectURL(url); res(x); };
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
    v.onseeked = () => end(thumbFrom(v, v.videoWidth || 640, v.videoHeight || 360));
    v.onerror = () => end("");
    setTimeout(() => end(""), 6000);
  });
}
const toBase64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Publica un video de Mon Videos subiéndolo por partes. */
export async function publishVideo(blob: Blob, mime: string, title: string, vertical: boolean, onProgress?: (p: number) => void): Promise<string> {
  const thumb = await videoThumb(blob);
  const type = mime.includes("mp4") ? "video/mp4" : "video/webm";
  const r = await call.publishMedia({ kind: "video", title, size: blob.size, mime: type, vertical, ...(thumb ? { thumb } : {}) });
  const ch = r.chunk ?? 900_000; const n = r.chunks ?? Math.ceil(blob.size / ch);
  for (let i = 0; i < n; i++) {
    const data = await toBase64(blob.slice(i * ch, (i + 1) * ch));
    let tries = 0;
    for (;;) { try { await call.uploadPubChunk(r.id, i, data); break; } catch (e) { if (++tries >= 3) throw e; await new Promise(z => setTimeout(z, 800 * tries)); } }
    onProgress?.((i + 1) / n);
  }
  await call.finishPublish(r.id);
  return r.id;
}
