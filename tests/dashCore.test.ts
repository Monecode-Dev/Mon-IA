// Mon Paneles: números y fechas escritos de muchas formas, tipos de columna, agrupaciones y panel automático.
import { describe, expect, it } from "vitest";
import { autoDash, chartJson, filterRows, groupBy, profileCols, profileText, sampleRows, tileValue, toDate, toNum, type Table } from "../src/lib/dashCore";

const rows = [["Fecha", "Producto", "Ventas", "Vendedor"],
  ["2026-01-05", "Peluche", "1,200.50", "Ana"], ["2026-01-20", "Taza", "300", "Luis"], ["2026-02-03", "Peluche", "800", "Ana"],
  ["2026-03-15", "Gorra", "450", "Ana"], ["2026-03-28", "Taza", "", "Luis"]];
const table = (): Table => ({ cols: profileCols(rows), rows: rows.slice(1) });

describe("números y fechas", () => {
  it("lee números con miles, decimales, moneda y paréntesis", () => {
    expect(toNum("1,234.5")).toBe(1234.5); expect(toNum("1.234,5")).toBe(1234.5); expect(toNum("Q 120")).toBe(120);
    expect(toNum("45%")).toBe(45); expect(toNum("(30)")).toBe(-30); expect(toNum("-7,5")).toBe(-7.5); expect(toNum("1.234.567")).toBe(1234567);
    expect(toNum("hola")).toBeNull(); expect(toNum("")).toBeNull();
  });
  it("lee fechas ISO y día/mes/año", () => {
    expect(toDate("2026-12-18")).toBe(Date.UTC(2026, 11, 18)); expect(toDate("18/12/2026")).toBe(Date.UTC(2026, 11, 18));
    expect(toDate("05/01/26")).toBe(Date.UTC(2026, 0, 5)); expect(toDate("2026-13-01")).toBeNull(); expect(toDate("mañana")).toBeNull();
  });
});

describe("tabla", () => {
  it("detecta los tipos de columna", () => { expect(table().cols.map(c => c.type)).toEqual(["date", "text", "number", "text"]); });
  it("calcula tarjetas", () => {
    const t = table();
    expect(tileValue(t, { col: "", agg: "count" })).toBe(5);
    expect(tileValue(t, { col: "Ventas", agg: "sum" })).toBeCloseTo(2750.5);
    expect(tileValue(t, { col: "Vendedor", agg: "distinct" })).toBe(2);
  });
  it("agrupa por categoría con orden de mayor a menor", () => {
    const g = groupBy(table(), "Producto", "Ventas", "sum");
    expect(g.labels[0]).toBe("Peluche"); expect(g.data[0]).toBe(2000.5);
  });
  it("agrupa fechas por mes cuando abarcan varios meses, en orden", () => {
    const g = groupBy(table(), "Fecha", "", "count");
    expect(g.labels).toEqual(["ene 2026", "feb 2026", "mar 2026"]); expect(g.data).toEqual([2, 1, 2]);
  });
  it("agrupa por día cuando el rango es corto", () => {
    const t: Table = { cols: profileCols([["F", "V"], ["2026-12-01", "1"], ["2026-12-03", "2"]]), rows: [["2026-12-01", "1"], ["2026-12-03", "2"]] };
    expect(groupBy(t, "F", "V", "sum").labels).toEqual(["1 dic", "3 dic"]);
  });
  it("junta lo que sobra en «Otros»", () => {
    const many: Table = { cols: profileCols([["C", "V"], ...Array.from({ length: 20 }, (_, i) => [`k${i}`, String(i + 1)])]), rows: Array.from({ length: 20 }, (_, i) => [`k${i}`, String(i + 1)]) };
    const g = groupBy(many, "C", "V", "sum", 5);
    expect(g.labels.length).toBe(5); expect(g.labels[4]).toMatch(/^Otros/);
    expect(g.data.reduce((a, b) => a + b, 0)).toBe(210);
  });
  it("arma un panel automático con columnas reales", () => {
    const d = autoDash(table());
    expect(d.tiles.length).toBeGreaterThan(1);
    expect(d.charts.some(c => c.x === "Fecha")).toBe(true);
    expect(d.tiles[1].col).toBe("Ventas");
    const spec = JSON.parse(chartJson(table(), d.charts[0]));
    expect(spec.labels.length).toBe(spec.series[0].data.length);
  });
  it("filtra y resume para la IA", () => {
    expect(filterRows(table(), { col: "Vendedor", value: "Ana" }).rows.length).toBe(3);
    expect(filterRows(table(), { search: "taza" }).rows.length).toBe(2);
    expect(profileText(table())).toContain("Ventas (número): suma");
    expect(sampleRows(table()).split("\n")[0]).toBe("Fecha,Producto,Ventas,Vendedor");
  });
});
