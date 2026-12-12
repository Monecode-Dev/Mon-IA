// Lee CSV, TSV y Excel (.xlsx) en el navegador y prepara un resumen para que Mon IA lo analice.
// Sin dependencias: el .xlsx es un ZIP y se descomprime con DecompressionStream.

export type Table = string[][];

export function parseDelimited(text: string, sep?: string): Table {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const d = sep ?? ([",", ";", "\t", "|"].map(c => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]);
  const rows: Table = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === d) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(x => x !== ""));
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const out = new Response(new Blob([data]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}
async function unzip(buf: ArrayBuffer, wanted: (name: string) => boolean): Promise<Record<string, string>> {
  const v = new DataView(buf); const bytes = new Uint8Array(buf); const dec = new TextDecoder();
  let eocd = -1; for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("El archivo de Excel no es válido.");
  const count = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  for (let n = 0; n < count && v.getUint32(p, true) === 0x02014b50; n++) {
    const method = v.getUint16(p + 10, true); const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true); const extra = v.getUint16(p + 30, true); const comment = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true); const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    if (!wanted(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    out[name] = dec.decode(method === 8 ? await inflate(raw) : raw);
  }
  return out;
}
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const colIndex = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/** Primera hoja de un .xlsx como tabla de texto. */
export async function readXlsx(buf: ArrayBuffer): Promise<{ sheet: string; rows: Table }> {
  const files = await unzip(buf, n => n === "xl/sharedStrings.xml" || n === "xl/workbook.xml" || /^xl\/worksheets\/sheet1\.xml$/.test(n));
  const shared = [...(files["xl/sharedStrings.xml"] ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => unxml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => t[1]).join("")));
  const sheet = /<sheet [^>]*name="([^"]+)"/.exec(files["xl/workbook.xml"] ?? "")?.[1] ?? "Hoja1";
  const xml = files["xl/worksheets/sheet1.xml"]; if (!xml) throw new Error("No encontré la primera hoja del Excel.");
  const rows: Table = [];
  for (const r of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]; const body = c[2] ?? ""; const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? "";
      const t = /t="([^"]+)"/.exec(attrs)?.[1]; const val = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
      const text = t === "s" ? shared[Number(val)] ?? "" : t === "inlineStr" ? unxml([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join("")) : unxml(val);
      const i = ref ? colIndex(ref) : row.length; while (row.length < i) row.push(""); row[i] = text;
    }
    if (row.some(x => x !== "")) rows.push(row);
  }
  return { sheet, rows };
}

const toNum = (s: string) => { const t = s.replace(/[\s$Q€%]/g, "").replace(/,(?=\d{3}(\D|$))/g, ""); const n = Number(t.replace(",", ".")); return t !== "" && Number.isFinite(n) ? n : null; };
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Resumen con estadísticas por columna y una muestra de filas, dentro de un presupuesto de caracteres. */
export function summarize(name: string, rows: Table, budget = 3500): string {
  if (!rows.length) return `📎 ${name}: el archivo está vacío.`;
  const head = rows[0]; const body = rows.slice(1); const cols = head.length;
  const lines = [`📎 Archivo «${name}»: ${body.length} filas y ${cols} columnas (${head.join(", ").slice(0, 300)}).`, "Resumen por columna (calculado sobre todas las filas):"];
  for (let c = 0; c < cols; c++) {
    const vals = body.map(r => r[c] ?? ""); const nums = vals.map(toNum).filter((x): x is number => x !== null);
    if (nums.length >= Math.max(2, vals.length * 0.6)) {
      const sum = nums.reduce((a, b) => a + b, 0); const half = Math.floor(nums.length / 2);
      const a = nums.slice(0, half).reduce((x, y) => x + y, 0) / (half || 1); const b = nums.slice(half).reduce((x, y) => x + y, 0) / ((nums.length - half) || 1);
      const trend = a === 0 ? "" : ` · tendencia ${b >= a ? "+" : ""}${r2(((b - a) / Math.abs(a)) * 100)}% (2.ª mitad vs 1.ª)`;
      lines.push(`- ${head[c] || `Col ${c + 1}`}: numérica · suma ${r2(sum)} · promedio ${r2(sum / nums.length)} · mín ${r2(Math.min(...nums))} · máx ${r2(Math.max(...nums))}${trend}`);
    } else {
      const freq = new Map<string, number>(); vals.forEach(v => v && freq.set(v, (freq.get(v) ?? 0) + 1));
      const top = [...freq.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, n]) => `${k.slice(0, 30)} (${n})`).join(", ");
      lines.push(`- ${head[c] || `Col ${c + 1}`}: texto · ${freq.size} valores distintos${top ? ` · más comunes: ${top}` : ""}`);
    }
  }
  let out = lines.join("\n").slice(0, Math.floor(budget * 0.6));
  out += "\nMuestra de filas:\n```csv\n";
  const esc = (x: string) => (/[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
  let shown = 0;
  for (const r of rows) { const line = r.map(esc).join(",") + "\n"; if (out.length + line.length > budget - 60) break; out += line; shown++; }
  out += "```";
  if (shown < rows.length) out += `\n(Se muestran ${shown - 1} de ${body.length} filas; el resumen de arriba usa todas.)`;
  return out;
}

export async function readTableFile(f: File, budget: number): Promise<string> {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (f.size > 15 * 1024 * 1024) throw new Error("El archivo es muy grande (máximo 15 MB).");
  if (ext === "xlsx") { const { sheet, rows } = await readXlsx(await f.arrayBuffer()); return summarize(`${f.name} · hoja ${sheet}`, rows, budget); }
  if (ext === "xls") throw new Error("Guarda el archivo como .xlsx o .csv y vuelve a subirlo.");
  const text = await f.text();
  if (ext === "csv" || ext === "tsv") return summarize(f.name, parseDelimited(text, ext === "tsv" ? "\t" : undefined), budget);
  return `📎 Archivo «${f.name}»:\n\`\`\`\n${text.slice(0, budget - 60)}\n\`\`\``;
}
