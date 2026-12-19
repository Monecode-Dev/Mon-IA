// Dibuja gráficas (barras, líneas, área, pastel, ranking) a partir de un bloque ```mon-chart y tablas tipo Excel.
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { BarChart3, Download, Table2 } from "lucide-react";
import { fmt, parseChart, toCsv, type ChartSpec } from "../lib/chartSpec";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
function download(name: string, text: string, type: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const niceMax = (v: number) => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };

/** Ancho real del contenedor: la gráfica se dibuja a ese tamaño para que el texto no se encoja en el teléfono. */
function useWidth<T extends HTMLElement>(fallback: number): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null); const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => { const v = Math.round(el.clientWidth); if (v > 0) setW(prev => Math.abs(prev - v) > 4 ? v : prev); };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function Cartesian({ c }: { c: ChartSpec }) {
  const [box, boxW] = useWidth<HTMLDivElement>(560);
  // Entre 280 y 720 de ancho: en el teléfono se usa su ancho real (letras de 11 px de verdad), en la computadora no crece de más.
  const W = Math.max(280, Math.min(720, boxW)), narrow = W < 420;
  const H = narrow ? 230 : 260, L = narrow ? 38 : 46, R = 10, T = 14, B = narrow ? 52 : 46;
  const all = c.series.flatMap(s => s.data); const max = niceMax(Math.max(0, ...all)); const min = Math.min(0, ...all);
  const span = max - min || 1; const n = c.labels.length; const iw = W - L - R, ih = H - T - B;
  const y = (v: number) => T + ih - ((v - min) / span) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => min + span * t);
  // Cuántas etiquetas caben sin pisarse (≈ 7 px por letra); en pantallas angostas se inclinan.
  const maxLabels = Math.max(2, Math.floor(iw / (narrow ? 34 : 56)));
  const step = Math.max(1, Math.ceil(n / maxLabels));
  const cut = narrow ? 7 : 10;
  return <div ref={box} className="chart-box"><svg viewBox={`0 0 ${W} ${H}`} width="100%" className="chart-svg" role="img" aria-label={c.title || "Gráfica"}>
    {ticks.map(t => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="chart-grid"/><text x={L - 6} y={y(t) + 4} textAnchor="end" className="chart-axis">{fmt(t)}</text></g>)}
    {c.labels.map((l, i) => i % step === 0 && <text key={i} x={L + (i + 0.5) * iw / n} y={H - B + 16} textAnchor={narrow ? "end" : "middle"} transform={narrow ? `rotate(-35 ${L + (i + 0.5) * iw / n} ${H - B + 16})` : undefined} className="chart-axis">{l.length > cut ? `${l.slice(0, cut - 1)}…` : l}</text>)}
    {c.type === "bar" ? c.series.map((s, k) => { const bw = iw / n / (c.series.length + 0.6);
      return s.data.map((v, i) => <rect key={`${k}-${i}`} className="chart-bar" style={{ animationDelay: `${i * 40}ms` }} x={L + i * iw / n + (k + 0.3) * bw} width={bw * 0.92} y={Math.min(y(v), y(0))} height={Math.abs(y(v) - y(0))} rx={3} fill={COLORS[k]}><title>{`${s.name} · ${c.labels[i]}: ${fmt(v, c.unit)}`}</title></rect>); })
      : c.series.map((s, k) => { const pts = s.data.map((v, i) => [L + (i + 0.5) * iw / n, y(v)] as const); const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
        return <g key={k}>{c.type === "area" && <path d={`${d}L${pts[pts.length - 1][0]},${y(0)}L${pts[0][0]},${y(0)}Z`} fill={COLORS[k]} opacity={0.18}/>}
          <path d={d} fill="none" stroke={COLORS[k]} strokeWidth={2.5} className="chart-line"/>
          {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill={COLORS[k]}><title>{`${s.name} · ${c.labels[i]}: ${fmt(s.data[i], c.unit)}`}</title></circle>)}</g>; })}
  </svg></div>;
}

function Pie({ c }: { c: ChartSpec }) {
  const data = c.series[0].data.map(v => Math.max(0, v)); const total = data.reduce((a, b) => a + b, 0) || 1;
  let a0 = -Math.PI / 2; const R = 90, r = c.type === "donut" ? 52 : 0, cx = 110, cy = 110;
  return <div className="chart-pie"><svg viewBox="0 0 220 220" className="chart-svg pie" role="img" aria-label={c.title || "Gráfica de pastel"}>
    {data.map((v, i) => { const a1 = a0 + (v / total) * Math.PI * 2; const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (ang: number, rad: number) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
      const d = v >= total ? `M${cx - R},${cy}A${R},${R} 0 1 1 ${cx + R},${cy}A${R},${R} 0 1 1 ${cx - R},${cy}Z` : `M${p(a0, r)}L${p(a0, R)}A${R},${R} 0 ${large} 1 ${p(a1, R)}L${p(a1, r)}${r ? `A${r},${r} 0 ${large} 0 ${p(a0, r)}` : ""}Z`;
      a0 = a1; return <path key={i} d={d} fill={COLORS[i % COLORS.length]} className="chart-slice"><title>{`${c.labels[i]}: ${fmt(v, c.unit)} (${Math.round(v / total * 100)}%)`}</title></path>; })}
  </svg><ul className="chart-legend">{data.map((v, i) => <li key={i}><i style={{ background: COLORS[i % COLORS.length] }}/>{c.labels[i]} <b>{Math.round(v / total * 100)}%</b></li>)}</ul></div>;
}

function Bars({ c, ranking }: { c: ChartSpec; ranking: boolean }) {
  const rows = c.labels.map((l, i) => ({ l, v: c.series[0].data[i] }));
  if (ranking) rows.sort((a, b) => b.v - a.v);
  const max = Math.max(1, ...rows.map(r => Math.abs(r.v)));
  return <ol className={`chart-hbars${ranking ? " ranking" : ""}`}>{rows.map((r, i) => <li key={i}>
    {ranking && <span className={`rank-pos p${i + 1}`}>{i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>}
    <span className="hb-label">{r.l}</span><span className="hb-track"><span className="hb-fill" style={{ width: `${Math.abs(r.v) / max * 100}%`, animationDelay: `${i * 50}ms` }}/></span><b>{fmt(r.v, c.unit)}</b></li>)}</ol>;
}

export function ChartBlock({ raw }: { raw: string }) {
  const c = parseChart(raw); const [table, setTable] = useState(false);
  if (!c) return <pre className="chart-bad">No se pudo dibujar la gráfica.</pre>;
  const rows = [["", ...c.series.map(s => s.name)], ...c.labels.map((l, i) => [l, ...c.series.map(s => String(s.data[i]))])];
  return <figure className="chart-card">
    <figcaption><b><BarChart3 size={15}/> {c.title || "Gráfica"}</b>
      <span className="row"><button className="ghost small" onClick={() => setTable(t => !t)} title={table ? "Ver gráfica" : "Ver datos"}>{table ? <BarChart3 size={14}/> : <Table2 size={14}/>}</button>
        <button className="ghost small" title="Descargar CSV (abre en Excel)" onClick={() => download(`${(c.title || "datos").replace(/[^\w-]+/g, "_")}.csv`, "﻿" + toCsv(rows), "text/csv")}><Download size={14}/></button></span></figcaption>
    {table ? <div className="sheet"><table><thead><tr>{rows[0].map((h, i) => <th key={i}>{h || "#"}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, i) => <tr key={i}>{r.map((x, k) => <td key={k}>{k ? fmt(Number(x)) : x}</td>)}</tr>)}</tbody></table></div>
      : c.type === "pie" || c.type === "donut" ? <Pie c={c}/> : c.type === "hbar" || c.type === "ranking" ? <Bars c={c} ranking={c.type === "ranking"}/> : <Cartesian c={c}/>}
    {c.series.length > 1 && !table && c.type !== "pie" && c.type !== "donut" && <ul className="chart-legend">{c.series.map((s, i) => <li key={i}><i style={{ background: COLORS[i] }}/>{s.name}</li>)}</ul>}
  </figure>;
}

/** Tabla de Markdown con aspecto de hoja de cálculo: filas numeradas, columnas A, B, C… y descarga a CSV. */
export function SheetTable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const csv = () => { const t = ref.current?.querySelector("table"); if (!t) return ""; return toCsv([...t.querySelectorAll("tr")].map(tr => [...tr.querySelectorAll("th,td")].map(c => (c.textContent ?? "").trim()))); };
  return <div className="sheet-wrap"><div className="sheet-bar"><span><Table2 size={13}/> Tabla</span>
    <span className="row"><button className="ghost small" title="Copiar (pégalo en Excel)" onClick={() => void navigator.clipboard.writeText(csv().replace(/,/g, "\t"))}>Copiar</button>
      <button className="ghost small" title="Descargar CSV (abre en Excel)" onClick={() => download("tabla-mon-ia.csv", "﻿" + csv(), "text/csv")}><Download size={13}/> CSV</button></span></div>
    <div className="sheet" ref={ref}><table>{children}</table></div></div>;
}
