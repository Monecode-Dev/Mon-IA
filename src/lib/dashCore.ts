// Mon Paneles: entiende una tabla (tipos de columna, estadísticas), agrupa y arma gráficas con los números reales.
export type ColType = "number" | "date" | "text";
export type Agg = "sum" | "avg" | "count" | "min" | "max" | "distinct";
export type ChartKind = "bar" | "hbar" | "line" | "area" | "pie" | "donut" | "ranking";
export interface Col { name: string; type: ColType; distinct: number; empty: number }
export interface Tile { id: string; label: string; col: string; agg: Agg }
export interface ChartDef { id: string; title: string; type: ChartKind; x: string; y: string; agg: Agg }
export interface Dash { title: string; tiles: Tile[]; charts: ChartDef[]; insights: string[] }
export const AGG_NAMES: Record<Agg, string> = { sum: "Suma", avg: "Promedio", count: "Cantidad", min: "Mínimo", max: "Máximo", distinct: "Distintos" };
export const CHART_NAMES: Record<ChartKind, string> = { bar: "Barras", hbar: "Barras acostadas", line: "Línea", area: "Área", pie: "Pastel", donut: "Dona", ranking: "Ranking" };
const id = () => Math.random().toString(36).slice(2, 8);

/** Número escrito como «1,234.5», «1.234,5», «Q 120» o «45%». */
export function toNum(v: string): number | null {
  let s = String(v ?? "").trim(); if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s.replace(/^[^\d-]+/, ""));
  s = s.replace(/[^\d.,]/g, ""); if (!s || !/\d/.test(s)) return null;
  const lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (lc >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if (ld >= 0 && /^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s); return Number.isFinite(n) ? (neg ? -n : n) : null;
}
/** Fecha «2026-12-18», «18/12/2026» o «18/12/26» (día primero, como en Guatemala). Devuelve milisegundos. */
export function toDate(v: string): number | null {
  const s = String(v ?? "").trim(); let m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?(?:[T ](\d{1,2}):(\d{2}))?/.exec(s);
  if (m) { const t = Date.UTC(+m[1], +m[2] - 1, +(m[3] ?? 1), +(m[4] ?? 0), +(m[5] ?? 0)); return +m[2] >= 1 && +m[2] <= 12 && Number.isFinite(t) ? t : null; }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s);
  if (m) { let d = +m[1], mo = +m[2]; const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; return Date.UTC(y, mo - 1, d); }
  return null;
}

/** Tipos de columna: número o fecha si casi todos los valores lo son. rows[0] = encabezados. */
export function profileCols(rows: string[][]): Col[] {
  const head = rows[0] ?? []; const body = rows.slice(1);
  const names: string[] = []; const used = new Set<string>();
  head.forEach((h, i) => { let n = String(h ?? "").trim() || `Columna ${i + 1}`; while (used.has(n)) n = `${n} (2)`; used.add(n); names.push(n); });
  return names.map((name, i) => {
    const vals = body.map(r => String(r[i] ?? "").trim()); const filled = vals.filter(Boolean);
    const nums = filled.filter(v => toNum(v) !== null && !/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(v) && !/^\d{4}-\d{1,2}-\d{1,2}/.test(v)).length;
    const dates = filled.filter(v => toDate(v) !== null).length;
    const n = filled.length || 1;
    const type: ColType = dates / n >= 0.8 && dates > 0 ? "date" : nums / n >= 0.8 && nums > 0 ? "number" : "text";
    return { name, type, distinct: new Set(filled).size, empty: vals.length - filled.length };
  });
}

export interface Table { cols: Col[]; rows: string[][] }
export const colIndex = (t: Table, name: string) => t.cols.findIndex(c => c.name === name);

export function aggregate(values: string[], agg: Agg): number {
  if (agg === "count") return values.length;
  if (agg === "distinct") return new Set(values.map(v => v.trim()).filter(Boolean)).size;
  const nums = values.map(toNum).filter((x): x is number => x !== null);
  if (!nums.length) return 0;
  if (agg === "sum") return nums.reduce((a, b) => a + b, 0);
  if (agg === "avg") return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (agg === "min") return Math.min(...nums);
  return Math.max(...nums);
}
export function tileValue(t: Table, tile: Pick<Tile, "col" | "agg">): number {
  if (tile.agg === "count" && !tile.col) return t.rows.length;
  const i = colIndex(t, tile.col); if (i < 0) return tile.agg === "count" ? t.rows.length : 0;
  return aggregate(t.rows.map(r => r[i] ?? ""), tile.agg);
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** Agrupa filas por una columna y calcula el valor de cada grupo. Fechas: por día, mes o año según el rango. */
export function groupBy(t: Table, x: string, y: string, agg: Agg, limit = 12): { labels: string[]; data: number[] } {
  const xi = colIndex(t, x), yi = colIndex(t, y); if (xi < 0) return { labels: [], data: [] };
  const xcol = t.cols[xi]; const groups = new Map<string, { sort: number; vals: string[] }>();
  let unit: "day" | "month" | "year" = "month";
  if (xcol.type === "date") {
    const ts = t.rows.map(r => toDate(r[xi] ?? "")).filter((v): v is number => v !== null);
    const span = ts.length ? Math.max(...ts) - Math.min(...ts) : 0;
    unit = span < 62 * 864e5 ? "day" : span > 4 * 365 * 864e5 ? "year" : "month";
  }
  for (const r of t.rows) {
    const raw = String(r[xi] ?? "").trim(); let key = raw || "(vacío)", sort = 0;
    if (xcol.type === "date") {
      const d = toDate(raw); if (d === null) continue; const dt = new Date(d);
      if (unit === "day") { key = `${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]}`; sort = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()); }
      else if (unit === "month") { key = `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`; sort = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), 1); }
      else { key = String(dt.getUTCFullYear()); sort = dt.getUTCFullYear(); }
    }
    const g = groups.get(key) ?? { sort, vals: [] }; g.vals.push(yi >= 0 ? String(r[yi] ?? "") : raw); groups.set(key, g);
  }
  const effAgg: Agg = yi < 0 && agg !== "distinct" ? "count" : agg;
  let list = [...groups.entries()].map(([label, g]) => ({ label, sort: g.sort, value: aggregate(g.vals, effAgg) }));
  if (xcol.type === "date") { list.sort((a, b) => a.sort - b.sort); if (list.length > 40) list = list.slice(-40); }
  else {
    list.sort((a, b) => b.value - a.value);
    if (list.length > limit) {
      const rest = list.slice(limit - 1);
      const restVals = rest.flatMap(r => groups.get(r.label)?.vals ?? []);
      const other = effAgg === "sum" || effAgg === "count" ? rest.reduce((a, r) => a + r.value, 0) : aggregate(restVals, effAgg);
      list = [...list.slice(0, limit - 1), { label: `Otros (${rest.length})`, sort: 0, value: other }];
    }
  }
  return { labels: list.map(l => l.label.slice(0, 40)), data: list.map(l => Math.round(l.value * 100) / 100) };
}

/** Bloque JSON que entiende ChartBlock (las gráficas del chat). */
export function chartJson(t: Table, c: ChartDef): string {
  const g = groupBy(t, c.x, c.y, c.agg, c.type === "pie" || c.type === "donut" ? 7 : 12);
  return JSON.stringify({ type: c.type, title: c.title, labels: g.labels, series: [{ name: c.y ? `${AGG_NAMES[c.agg]} de ${c.y}` : "Cantidad", data: g.data }] });
}

/** Panel automático, sin IA: lo más útil según los tipos de columna. */
export function autoDash(t: Table, title = "Mi panel"): Dash {
  // Primero las columnas de dinero o totales (Ventas, Monto, Total…), que suelen ser lo que se quiere ver.
  const money = (n: string) => /venta|total|monto|importe|ingreso|precio|costo|gasto|pago|sales|revenue|amount|price|cost/i.test(n) ? 0 : /^(id|no\.?|n[uú]mero|#|c[oó]digo|a[nñ]o|year)$/i.test(n.trim()) ? 2 : 1;
  const nums = t.cols.filter(c => c.type === "number").sort((a, b) => money(a.name) - money(b.name)), dates = t.cols.filter(c => c.type === "date");
  const cats = t.cols.filter(c => c.type === "text" && c.distinct >= 2 && c.distinct <= Math.max(25, t.rows.length * 0.5));
  const tiles: Tile[] = [{ id: id(), label: "Filas", col: "", agg: "count" }];
  nums.slice(0, 2).forEach(c => tiles.push({ id: id(), label: `Total de ${c.name}`, col: c.name, agg: "sum" }));
  if (nums[0]) tiles.push({ id: id(), label: `Promedio de ${nums[0].name}`, col: nums[0].name, agg: "avg" });
  else if (cats[0]) tiles.push({ id: id(), label: `${cats[0].name} distintos`, col: cats[0].name, agg: "distinct" });
  const charts: ChartDef[] = [];
  if (dates[0]) charts.push({ id: id(), title: nums[0] ? `${nums[0].name} en el tiempo` : "Filas en el tiempo", type: "area", x: dates[0].name, y: nums[0]?.name ?? "", agg: nums[0] ? "sum" : "count" });
  cats.slice(0, 2).forEach((c, i) => charts.push({ id: id(), title: nums[0] ? `${nums[0].name} por ${c.name}` : `Filas por ${c.name}`, type: i === 0 ? (c.distinct <= 6 ? "donut" : "bar") : "ranking", x: c.name, y: nums[0]?.name ?? "", agg: nums[0] ? "sum" : "count" }));
  if (nums[1] && cats[0]) charts.push({ id: id(), title: `${nums[1].name} por ${cats[0].name}`, type: "hbar", x: cats[0].name, y: nums[1].name, agg: "sum" });
  return { title, tiles: tiles.slice(0, 4), charts: charts.slice(0, 4), insights: [] };
}

const short = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("es-GT") : (Math.round(n * 100) / 100).toLocaleString("es-GT"));
/** Perfil de la tabla con estadísticas ya calculadas, para que la IA proponga sin inventar números. */
export function profileText(t: Table, name = "tabla", budget = 9000): string {
  const out = [`Tabla «${name}»: ${t.rows.length} filas, ${t.cols.length} columnas.`];
  t.cols.forEach((c, i) => {
    const vals = t.rows.map(r => String(r[i] ?? "").trim()).filter(Boolean);
    if (c.type === "number") { const nums = vals.map(toNum).filter((x): x is number => x !== null); out.push(`- ${c.name} (número): suma ${short(aggregate(vals, "sum"))}, promedio ${short(aggregate(vals, "avg"))}, mín ${short(Math.min(...nums))}, máx ${short(Math.max(...nums))}, vacías ${c.empty}`); }
    else if (c.type === "date") { const ds = vals.map(toDate).filter((x): x is number => x !== null); const f = (d: number) => new Date(d).toISOString().slice(0, 10); out.push(`- ${c.name} (fecha): desde ${f(Math.min(...ds))} hasta ${f(Math.max(...ds))}`); }
    else { const counts = new Map<string, number>(); vals.forEach(v => counts.set(v, (counts.get(v) ?? 0) + 1)); const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([v, n]) => `${v.slice(0, 30)} (${n})`).join(", "); out.push(`- ${c.name} (texto): ${c.distinct} valores distintos. Más comunes: ${top}`); }
  });
  return out.join("\n").slice(0, budget);
}
/** Filas como CSV corto para preguntas sobre los datos. */
export function sampleRows(t: Table, maxChars = 12000): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [t.cols.map(c => esc(c.name)).join(",")];
  let size = lines[0].length;
  for (const r of t.rows) { const l = r.map(v => esc(String(v ?? "").slice(0, 60))).join(","); if (size + l.length > maxChars) { lines.push(`… (${t.rows.length - lines.length + 1} filas más)`); break; } lines.push(l); size += l.length + 1; }
  return lines.join("\n");
}

/** Aplica un filtro de texto y uno por columna. */
export function filterRows(t: Table, f: { col?: string; value?: string; search?: string }): Table {
  const ci = f.col ? colIndex(t, f.col) : -1; const q = (f.search ?? "").trim().toLowerCase();
  if (ci < 0 && !q) return t;
  return { cols: t.cols, rows: t.rows.filter(r => (ci < 0 || !f.value || String(r[ci] ?? "").trim() === f.value) && (!q || r.some(v => String(v ?? "").toLowerCase().includes(q)))) };
}
export const newId = id;
