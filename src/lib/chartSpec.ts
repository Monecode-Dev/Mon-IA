// Gráficas dentro del chat: la IA escribe un bloque ```mon-chart con JSON y el chat lo dibuja (sin HTML de la IA).
export type ChartType = "bar" | "hbar" | "line" | "area" | "pie" | "donut" | "ranking";
export interface ChartSeries { name: string; data: number[] }
export interface ChartSpec { type: ChartType; title: string; labels: string[]; series: ChartSeries[]; unit: string }
const TYPES: ChartType[] = ["bar", "hbar", "line", "area", "pie", "donut", "ranking"];
const txt = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, max) : "");
const num = (v: unknown) => { const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d.eE+-]/g, "")); return Number.isFinite(n) ? n : 0; };

export function parseChart(raw: string): ChartSpec | null {
  let x: Record<string, unknown>;
  try { x = JSON.parse(raw); } catch { return null; }
  if (!x || typeof x !== "object") return null;
  const type = (TYPES as string[]).includes(String(x.type)) ? x.type as ChartType : "bar";
  let labels: string[] = Array.isArray(x.labels) ? x.labels.slice(0, 40).map(l => txt(l, 40)) : [];
  let series: ChartSeries[] = Array.isArray(x.series) ? x.series.slice(0, 6).map((s, i) => {
    const o = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    return { name: txt(o.name, 40) || `Serie ${i + 1}`, data: (Array.isArray(o.data) ? o.data : []).slice(0, 40).map(num) };
  }) : [];
  // Formas cortas: {"data":[…]} o {"items":[{"name","value"}]}
  if (!series.length && Array.isArray(x.data)) series = [{ name: txt(x.name, 40) || "Valores", data: x.data.slice(0, 40).map(num) }];
  if (Array.isArray(x.items)) {
    const items = x.items.slice(0, 40).map(i => (i && typeof i === "object" ? i : {}) as Record<string, unknown>);
    labels = items.map(i => txt(i.name ?? i.label, 40));
    series = [{ name: txt(x.name, 40) || "Valor", data: items.map(i => num(i.value)) }];
  }
  if (!series.length || !series[0].data.length) return null;
  const n = Math.max(...series.map(s => s.data.length));
  while (labels.length < n) labels.push(String(labels.length + 1));
  labels = labels.slice(0, n);
  return { type, title: txt(x.title, 80), labels, series: series.map(s => ({ ...s, data: labels.map((_, i) => s.data[i] ?? 0) })), unit: txt(x.unit, 12) };
}

export const fmt = (n: number, unit = "") => `${Math.abs(n) >= 1000 ? n.toLocaleString("es-GT", { maximumFractionDigits: 0 }) : n.toLocaleString("es-GT", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;

/** Convierte filas a CSV (con comillas cuando hace falta). */
export function toCsv(rows: string[][]): string {
  return rows.map(r => r.map(c => /[",\n;]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(",")).join("\n");
}
