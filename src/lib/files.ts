// Archivos reales a partir de las respuestas de la IA: detección de bloques con nombre, rutas seguras,
// ZIP con carpetas y exportación a PDF, Word, PowerPoint, Excel, CSV, Markdown y texto. Todo en el navegador.

import { freshImport, isChunkError } from "./freshImport";
import { dataUrlToBytes, isBinaryContent, projectPath, readProjectFile, type Skipped } from "./projectFiles";

export interface ProjectFile { path: string; content: string; lang: string }

const ALLOWED = new Set(["html", "htm", "css", "js", "mjs", "cjs", "jsx", "ts", "tsx", "json", "md", "txt", "csv", "tsv", "xml", "svg", "yml", "yaml", "toml",
  "py", "java", "c", "cpp", "h", "hpp", "cs", "go", "rs", "rb", "php", "lua", "sh", "bat", "ps1", "sql", "ini", "env.example", "gitignore", "vue", "svelte", "kt", "swift", "dart", "gd", "glsl", "wgsl",
  "pdf", "docx", "pptx", "xlsx", "mp3", "wav", "rtf", "ics", "vcf", "srt", "log",
  // Más lenguajes y placas (Mon Code): Arduino, C/C++, Go, Haskell, Kotlin Script, configuración de proyectos y servicios de Raspberry Pi.
  "ino", "cc", "cxx", "hh", "mod", "hs", "kts", "cfg", "conf", "gradle", "properties", "lock", "service", "cmake", "zig", "nim", "jl", "r", "pl", "scala", "ex", "exs", "ml", "cr", "pas", "makefile", "dockerfile"]);
/** Archivos sin extensión que sí se aceptan (por su nombre). */
const NAMED: Record<string, string> = { makefile: "makefile", dockerfile: "dockerfile", ".gitignore": "gitignore", ".env.example": "env.example" };
/** Archivos que la IA escribe como texto (Markdown, tabla o guion) y la app convierte en el archivo real al descargarlo. */
export const CONVERTED = new Set(["pdf", "docx", "pptx", "xlsx", "mp3", "wav"]);
export const MAX_FILE_CHARS = 400_000;

/** Ruta segura: sin «..», sin rutas absolutas ni caracteres raros, extensión permitida. Devuelve null si no es válida. */
export function safePath(raw: string): string | null {
  const p = raw.trim().replace(/\\/g, "/").replace(/^\.?\/+/, "");
  if (!p || p.length > 120 || /[<>:"|?*\u0000-\u001f]/.test(p)) return null;
  const parts = p.split("/");
  if (parts.length > 8 || parts.some(s => !s || s === "." || s === ".." || s.startsWith(".") && s !== ".gitignore" && s !== ".env.example")) return null;
  const name = parts[parts.length - 1].toLowerCase();
  const ext = NAMED[name] ?? (name.includes(".") ? name.split(".").pop()! : "");
  return ALLOWED.has(ext) ? parts.join("/") : null;
}
export const extOf = (path: string) => (path.includes(".") ? path.split(".").pop()!.toLowerCase() : "");

/**
 * Busca archivos en una respuesta: ```lenguaje:ruta, ```lenguaje ruta, ```ruta.ext, o un nombre de archivo
 * justo en la línea anterior al bloque (**index.html**, `style.css`, «Archivo: main.js»).
 */
export function extractFiles(markdown: string, clean: (p: string) => string | null = safePath): ProjectFile[] {
  const out = new Map<string, ProjectFile>();
  const re = /(?:^|\n)([^\n]*)\n?```([^\n`]*)\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown))) {
    const prev = m[1].trim(); const info = m[2].trim(); const content = m[3].replace(/\n$/, "");
    let lang = ""; let name = "";
    const colon = /^([\w+#-]+):(.+)$/.exec(info); const space = /^([\w+#-]+)\s+(?:title=|file=|filename=)?["']?([^"'\s]+)["']?$/.exec(info);
    if (colon) { lang = colon[1]; name = colon[2]; }
    else if (space) { lang = space[1]; name = space[2]; }
    else if (/\.[a-z0-9]+$/i.test(info) && !/\s/.test(info)) { name = info; }
    else {
      lang = info;
      const hint = /(?:^|[\s*`"'«(])((?:[\w.-]+\/)*[\w.-]+\.[a-z0-9]{1,8})[*`"'»):]*\s*:?\s*$/i.exec(prev);
      if (hint && /(archivo|file|\*\*|`|^[\w./-]+$)/i.test(prev)) name = hint[1];
    }
    const path = name ? clean(name) : null;
    if (!path || content.length > MAX_FILE_CHARS) continue;
    out.set(path, { path, content, lang: lang || extOf(path) });
  }
  return [...out.values()].slice(0, 60);
}
export const sizeLabel = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const bytes = (s: string) => new TextEncoder().encode(s).length;

export function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const MIME: Record<string, string> = { ics: "text/calendar", vcf: "text/vcard", srt: "application/x-subrip", rtf: "application/rtf", html: "text/html", css: "text/css", js: "text/javascript", json: "application/json", md: "text/markdown", csv: "text/csv", svg: "image/svg+xml", xml: "application/xml" };
export const fileBlob = (f: Pick<ProjectFile, "path" | "content">) => isBinaryContent(f.content) ? new Blob([dataUrlToBytes(f.content)], { type: f.content.slice(5, f.content.indexOf(";")) })
  : new Blob([f.content], { type: `${MIME[extOf(f.path)] ?? "text/plain"};charset=utf-8` });

/** Filas de una tabla Markdown o de un CSV sencillo (para crear un .xlsx). */
export function rowsFrom(text: string): string[][] {
  const t = firstTable(text); if (t) return t;
  return text.replace(/\r/g, "").split("\n").filter(l => l.trim()).map(l => l.split(l.includes(";") && !l.includes(",") ? ";" : ",").map(c => c.trim().replace(/^"|"$/g, "")));
}
/** El archivo real: convierte PDF, Word, PowerPoint y Excel; el audio lo crea quien llama (speak). */
export async function realBlob(f: Pick<ProjectFile, "path" | "content">, speak?: (text: string) => Promise<Blob>): Promise<Blob> {
  const ext = extOf(f.path); const title = f.path.split("/").pop()!.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  if (isBinaryContent(f.content)) return fileBlob(f); // un PDF, audio o imagen real ya está listo: se descarga tal cual
  if (ext === "pdf") return exportPdf(f.content, title);
  if (ext === "docx") return exportDocx(f.content, title);
  if (ext === "pptx") return exportPptx(f.content, title);
  if (ext === "xlsx") return exportXlsx(rowsFrom(f.content), title);
  if ((ext === "mp3" || ext === "wav") && speak) return speak(f.content);
  return fileBlob(f);
}
/** ZIP con la estructura de carpetas (máx. 25 MB). Con convert, los PDF, Word, Excel y audio van ya convertidos. */
export async function zipFiles(files: Pick<ProjectFile, "path" | "content">[], root = "", convert?: (f: Pick<ProjectFile, "path" | "content">) => Promise<Blob>): Promise<Blob> {
  const total = files.reduce((s, f) => s + f.content.length, 0);
  if (total > 25 * 1024 * 1024) throw new Error("El proyecto es demasiado grande para un ZIP (máximo 25 MB).");
  const { default: JSZip } = await freshImport(() => import("jszip"));
  const zip = new JSZip(); const base = root ? zip.folder(root)! : zip;
  for (const f of files) {
    // Cualquier archivo del proyecto sale en el ZIP, idéntico: los binarios (imágenes, sonidos…) como bytes y los textos tal cual.
    const p = projectPath(f.path).path; if (!p) continue;
    if (isBinaryContent(f.content)) { base.file(p, dataUrlToBytes(f.content)); continue; }
    if (!convert || !CONVERTED.has(extOf(p))) { base.file(p, f.content); continue; }
    // Si un archivo no se puede convertir (por ejemplo, el audio), el ZIP sale igual con su texto.
    try {
      const b = await convert(f);
      base.file(b.type.includes("wav") && extOf(p) === "mp3" ? p.replace(/\.mp3$/i, ".wav") : p, b);
    } catch (e) { if (isChunkError(e)) throw e; base.file(`${p}.txt`, f.content); }
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
/**
 * Lee un ZIP (para importar proyectos): cualquier archivo de texto en cualquier codificación común y los binarios
 * pequeños (imágenes, sonidos, fuentes…) tal cual. Dice qué archivos no entraron y por qué.
 */
export async function unzipFiles(file: Blob): Promise<{ files: ProjectFile[]; skipped: number; skippedList: Skipped[]; notes: string[] }> {
  if (file.size > 20 * 1024 * 1024) throw new Error("El ZIP pesa más de 20 MB.");
  const { default: JSZip } = await freshImport(() => import("jszip"));
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).filter(e => !e.dir);
  const prefix = (() => { const tops = new Set(entries.map(e => e.name.split("/")[0])); return tops.size === 1 && entries.every(e => e.name.includes("/")) ? `${[...tops][0]}/` : ""; })();
  const files: ProjectFile[] = []; const skippedList: Skipped[] = []; const notes: string[] = [];
  for (const e of entries.slice(0, 400)) {
    const r = readProjectFile(e.name.slice(prefix.length), await e.async("uint8array"));
    if ("reason" in r) { skippedList.push(r); continue; }
    if (r.note) notes.push(r.note);
    files.push({ path: r.path, content: r.content, lang: extOf(r.path) });
  }
  for (const e of entries.slice(400)) skippedList.push({ path: e.name.slice(prefix.length), reason: "el ZIP tiene más de 400 archivos" });
  return { files, skipped: skippedList.length, skippedList, notes };
}

// ── Exportar una respuesta como documento ──
interface Block { type: "h1" | "h2" | "h3" | "p" | "li" | "code" | "table"; text: string; rows?: string[][] }
const strip = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
/** Markdown sencillo → bloques (títulos, párrafos, listas, código y tablas). */
export function mdBlocks(md: string): Block[] {
  const out: Block[] = []; const lines = md.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("```")) { const buf: string[] = []; while (++i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i]); out.push({ type: "code", text: buf.join("\n") }); continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const rows: string[][] = []; const cells = (x: string) => x.trim().replace(/^\||\|$/g, "").split("|").map(c => strip(c.trim()));
      rows.push(cells(l)); i++; while (i + 1 < lines.length && /^\s*\|.*\|\s*$/.test(lines[i + 1])) rows.push(cells(lines[++i]));
      out.push({ type: "table", text: "", rows }); continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(l); if (h) { out.push({ type: (["h1", "h2", "h3"] as const)[h[1].length - 1], text: strip(h[2]) }); continue; }
    const li = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(l); if (li) { out.push({ type: "li", text: strip(li[1]) }); continue; }
    if (l.trim()) { const last = out[out.length - 1]; if (last?.type === "p" && lines[i - 1]?.trim()) last.text += ` ${strip(l.trim())}`; else out.push({ type: "p", text: strip(l.trim()) }); }
  }
  return out;
}
export function firstTable(md: string): string[][] | null { return mdBlocks(md).find(b => b.type === "table")?.rows ?? null; }
export const toCsv = (rows: string[][]) => "\ufeff" + rows.map(r => r.map(c => (/[",\n;]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n");

export async function exportPdf(md: string, title: string): Promise<Blob> {
  const { jsPDF } = await freshImport(() => import("jspdf"));
  const doc = new jsPDF({ unit: "pt", format: "a4" }); const W = doc.internal.pageSize.getWidth() - 96; let y = 56;
  const H = doc.internal.pageSize.getHeight() - 56;
  const write = (text: string, size: number, style: "normal" | "bold" = "normal", font = "helvetica", indent = 0) => {
    doc.setFont(font, style); doc.setFontSize(size);
    for (const line of doc.splitTextToSize(text, W - indent) as string[]) { if (y > H) { doc.addPage(); y = 56; } doc.text(line, 48 + indent, y); y += size * 1.35; }
  };
  write(title, 20, "bold"); y += 6;
  for (const b of mdBlocks(md)) {
    if (b.type === "h1") { y += 8; write(b.text, 17, "bold"); } else if (b.type === "h2") { y += 6; write(b.text, 14.5, "bold"); } else if (b.type === "h3") { y += 4; write(b.text, 12.5, "bold"); }
    else if (b.type === "li") write(`•  ${b.text}`, 11, "normal", "helvetica", 10);
    else if (b.type === "code") { write(b.text, 9.5, "normal", "courier", 10); y += 4; }
    else if (b.type === "table") for (const r of b.rows!) write(r.join("   |   "), 10);
    else { write(b.text, 11); y += 4; }
  }
  return doc.output("blob");
}
export async function exportDocx(md: string, title: string): Promise<Blob> {
  const d = await freshImport(() => import("docx"));
  const kids: InstanceType<typeof d.Paragraph | typeof d.Table>[] = [new d.Paragraph({ text: title, heading: d.HeadingLevel.TITLE })];
  for (const b of mdBlocks(md)) {
    if (b.type === "h1" || b.type === "h2" || b.type === "h3") kids.push(new d.Paragraph({ text: b.text, heading: b.type === "h1" ? d.HeadingLevel.HEADING_1 : b.type === "h2" ? d.HeadingLevel.HEADING_2 : d.HeadingLevel.HEADING_3 }));
    else if (b.type === "li") kids.push(new d.Paragraph({ text: b.text, bullet: { level: 0 } }));
    else if (b.type === "code") for (const l of b.text.split("\n")) kids.push(new d.Paragraph({ children: [new d.TextRun({ text: l, font: "Consolas", size: 19 })] }));
    else if (b.type === "table") kids.push(new d.Table({ rows: b.rows!.map((r, i) => new d.TableRow({ children: r.map(c => new d.TableCell({ children: [new d.Paragraph({ children: [new d.TextRun({ text: c, bold: i === 0 })] })] })) })) }));
    else kids.push(new d.Paragraph({ text: b.text, spacing: { after: 120 } }));
  }
  return d.Packer.toBlob(new d.Document({ creator: "Mon IA", title, sections: [{ children: kids }] }));
}
export async function exportPptx(md: string, title: string): Promise<Blob> {
  const { default: Pptx } = await freshImport(() => import("pptxgenjs"));
  const p = new Pptx(); p.layout = "LAYOUT_WIDE"; p.title = title;
  const cover = p.addSlide(); cover.background = { color: "0B1430" };
  cover.addText(title, { x: 0.6, y: 2.4, w: 12, h: 1.4, fontSize: 40, bold: true, color: "FFFFFF" });
  cover.addText("Creado con Mon IA", { x: 0.6, y: 3.8, w: 12, h: 0.6, fontSize: 18, color: "59C8FF" });
  let slide: ReturnType<typeof p.addSlide> | null = null; let items: string[] = [];
  const flush = () => { if (slide && items.length) slide.addText(items.map(t => ({ text: t, options: { bullet: true } })), { x: 0.7, y: 1.5, w: 12, h: 5.4, fontSize: 20, color: "1B2440", valign: "top" }); items = []; };
  for (const b of mdBlocks(md)) {
    if (b.type === "h1" || b.type === "h2" || !slide) {
      flush(); slide = p.addSlide();
      slide.addText(b.type === "h1" || b.type === "h2" ? b.text : title, { x: 0.6, y: 0.4, w: 12, h: 0.9, fontSize: 30, bold: true, color: "0B1430" });
      if (b.type === "h1" || b.type === "h2") continue;
    }
    if (b.type === "table") { flush(); slide.addTable(b.rows!.map(r => r.map(c => ({ text: c }))), { x: 0.7, y: 1.5, w: 12, fontSize: 14, border: { type: "solid", color: "C9D3E8", pt: 1 } }); continue; }
    if (b.text) items.push(b.text.length > 220 ? `${b.text.slice(0, 217)}…` : b.text);
    if (items.length >= 7) { flush(); slide = p.addSlide(); }
  }
  flush();
  return (await p.write({ outputType: "blob" })) as Blob;
}
/** XLSX mínimo y válido (una hoja, texto y números) sin librerías pesadas. */
export async function exportXlsx(rows: string[][], sheet = "Hoja1"): Promise<Blob> {
  const { default: JSZip } = await freshImport(() => import("jszip"));
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = (i: number) => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const data = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
    const ref = `${col(ci)}${ri + 1}`; const num = /^-?\d+(?:[.,]\d+)?$/.test(c.trim()) && ri > 0;
    return num ? `<c r="${ref}"><v>${c.trim().replace(",", ".")}</v></c>` : `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ""}><is><t>${esc(c)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheet.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`);
  zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data}</sheetData></worksheet>`);
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
