// Mon Videos y Mon Música: lee las fotos y archivos que adjunta la persona (todo en el navegador).

export const MAX_PHOTOS = 4;
export const MAX_TEXT = 8000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const TEXT_EXT = ["txt", "md", "csv", "tsv", "json", "srt", "vtt", "lrc", "html", "htm", "xml", "yaml", "yml", "rtf"];

export type Attachment = { id: string; name: string } & ({ type: "photo"; data: string } | { type: "text"; text: string });

const ext = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
const uid = () => Math.random().toString(36).slice(2, 10);

/** Foto reducida a 1024 px de lado como máximo, en JPG (pesa poco y la IA la ve igual de bien). */
export async function readPhoto(f: Blob, max = 1024): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No pude abrir esa foto. Prueba con un JPG o PNG.")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d"); if (!g) throw new Error("No pude preparar esa foto.");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.72, 0.6]) { const d = c.toDataURL("image/jpeg", q); if (d.length <= 440_000) return d; }
    throw new Error("Esa foto es demasiado grande. Prueba con otra.");
  } finally { URL.revokeObjectURL(url); }
}

/** Texto de un documento de Word (.docx): los párrafos de word/document.xml. */
export async function docxText(f: Blob): Promise<string> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(f);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("No pude leer ese documento de Word.");
  return xml.replace(/<w:tab\/>/g, "\t").replace(/<\/w:p>/g, "\n").replace(/<w:br\/>/g, "\n").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/** Convierte un archivo elegido en un adjunto, o lanza un error que se le puede mostrar a la persona. */
export async function readAttachment(f: File, kind: "video" | "music"): Promise<Attachment> {
  const e = ext(f.name);
  if (f.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp"].includes(e)) {
    if (f.size > 25 * 1024 * 1024) throw new Error("Esa foto pesa más de 25 MB.");
    return { id: uid(), name: f.name, type: "photo", data: await readPhoto(f) };
  }
  if (f.type.startsWith("audio/") || ["mp3", "wav", "m4a", "ogg", "flac", "aac"].includes(e))
    throw new Error(kind === "music"
      ? "Mon Música todavía no puede escuchar canciones subidas. Describe cómo suena (género, ritmo, instrumentos) o adjunta la letra en un archivo de texto."
      : "Mon Videos no usa audio subido: el sonido del video se compone solo. Puedes adjuntar fotos o un guion de texto.");
  if (f.type.startsWith("video/") || ["mp4", "mov", "webm", "avi", "mkv"].includes(e))
    throw new Error("Por ahora no se pueden adjuntar videos. Adjunta fotos (aparecen en el video) o un guion de texto.");
  if (f.size > MAX_FILE_BYTES) throw new Error("Ese archivo pesa más de 5 MB.");
  let text = "";
  if (e === "docx") text = await docxText(f);
  else if (e === "pdf") throw new Error("Todavía no puedo leer PDF aquí. Copia el texto en un archivo .txt o pégalo en la descripción.");
  else if (TEXT_EXT.includes(e) || f.type.startsWith("text/")) {
    text = await f.text();
    if (e === "html" || e === "htm" || e === "xml") text = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ");
    if (e === "rtf") text = text.replace(/\\par[d]?/g, "\n").replace(/\{\\[^{}]*\}|\\[a-z]+-?\d* ?|[{}]/gi, "");
    if (e === "srt" || e === "vtt") text = text.replace(/^\d+\s*$|^[\d:.,]+ --> [\d:.,]+.*$|^WEBVTT.*$/gm, "");
  } else throw new Error("Ese tipo de archivo no se puede usar. Adjunta fotos, o texto (.txt, .md, .docx, .csv…).");
  text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new Error("Ese archivo no tiene texto.");
  return { id: uid(), name: f.name, type: "text", text };
}

/** Une el texto de los archivos (con su nombre) sin pasar del máximo. */
export function joinTexts(list: Attachment[]): { fileText: string; fileName: string } {
  const texts = list.filter((a): a is Extract<Attachment, { type: "text" }> => a.type === "text");
  if (!texts.length) return { fileText: "", fileName: "" };
  const fileText = texts.length === 1 ? texts[0].text : texts.map(t => `[${t.name}]\n${t.text}`).join("\n\n");
  return { fileText: fileText.slice(0, MAX_TEXT), fileName: texts.map(t => t.name).join(", ").slice(0, 80) };
}
