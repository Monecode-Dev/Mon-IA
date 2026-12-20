// Mon Paneles: subes una tabla (Excel, CSV o pegada) y se arma un panel con tarjetas y gráficas al instante.
// Los números se calculan aquí con tus datos. Mon puede proponer un panel mejor o responder preguntas (1 mensaje cada vez).
import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Download, FileSpreadsheet, MessageSquare, Plus, Save, Sparkles, Trash2, Upload, Wand2, X } from "lucide-react";
import { post } from "../lib/api";
import { parseDelimited, readXlsx } from "../lib/tabular";
import { fmt } from "../lib/chartSpec";
import { AGG_NAMES, CHART_NAMES, autoDash, chartJson, colIndex, filterRows, newId, profileCols, profileText, sampleRows, tileValue, type Agg, type ChartDef, type ChartKind, type Dash, type Table } from "../lib/dashCore";
import { ChartBlock } from "./ChartBlock";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import "./monExtra.css";

interface Saved { id: string; name: string; at: number; dash: Dash; rows?: string[][] }
const KEY = (owner: string | null) => `mon-dashboards:${owner ?? "local"}`;
const readSaved = (owner: string | null): Saved[] => { try { const l = JSON.parse(localStorage.getItem(KEY(owner)) || "[]"); return Array.isArray(l) ? l.slice(0, 12) : []; } catch { return []; } };
const MAX_ROWS = 20_000;
const SAMPLE = `Fecha,Producto,Tienda,Unidades,Ventas
2026-09-02,Peluche Zorry,Centro,12,1440
2026-09-05,Taza Pingüi,Norte,20,600
2026-09-11,Peluche Zorry,Norte,8,960
2026-09-19,Gorra Palito,Centro,15,750
2026-10-01,Taza Pingüi,Centro,25,750
2026-10-08,Peluche Mone,Sur,10,1300
2026-10-15,Peluche Zorry,Sur,14,1680
2026-10-27,Gorra Palito,Norte,9,450
2026-11-03,Peluche Mone,Centro,18,2340
2026-11-12,Taza Pingüi,Sur,30,900
2026-11-20,Peluche Zorry,Centro,22,2640
2026-11-29,Gorra Palito,Sur,11,550
2026-12-04,Peluche Mone,Norte,16,2080
2026-12-10,Peluche Zorry,Norte,25,3000
2026-12-15,Taza Pingüi,Centro,28,840`;

export default function MonDashboards({ uid, onLogin, onPlans }: { uid: string | null; onLogin: () => void; onPlans: () => void }) {
  const [name, setName] = useState(""); const [rows, setRows] = useState<string[][] | null>(null);
  const [dash, setDash] = useState<Dash | null>(null); const [saved, setSaved] = useState<Saved[]>(() => readSaved(uid)); const [savedId, setSavedId] = useState<string | null>(null);
  const [paste, setPaste] = useState(""); const [over, setOver] = useState(false);
  const [fCol, setFCol] = useState(""); const [fVal, setFVal] = useState(""); const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [note, setNote] = useState("");
  const [want, setWant] = useState(""); const [question, setQuestion] = useState(""); const [answer, setAnswer] = useState("");
  const [adding, setAdding] = useState<null | "tile" | "chart">(null);
  const [draft, setDraft] = useState<{ label: string; type: ChartKind; x: string; y: string; agg: Agg }>({ label: "", type: "bar", x: "", y: "", agg: "sum" });
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setSaved(readSaved(uid)), [uid]);

  const full: Table | null = useMemo(() => rows && rows.length > 1 ? { cols: profileCols(rows), rows: rows.slice(1, MAX_ROWS + 1).filter(r => r.some(v => String(v ?? "").trim())) } : null, [rows]);
  const table = useMemo(() => full ? filterRows(full, { col: fCol, value: fVal, search }) : null, [full, fCol, fVal, search]);
  const filterCols = full?.cols.filter(c => c.type === "text" && c.distinct > 1 && c.distinct <= 60) ?? [];
  const filterValues = useMemo(() => { if (!full || !fCol) return []; const i = colIndex(full, fCol); return [...new Set(full.rows.map(r => String(r[i] ?? "").trim()).filter(Boolean))].sort().slice(0, 60); }, [full, fCol]);

  function load(r: string[][], n: string) {
    const clean = r.filter(x => x.some(v => String(v ?? "").trim()));
    if (clean.length < 2) { setError(new Error("La tabla necesita una fila de títulos y al menos una fila de datos.")); return; }
    setRows(clean); setName(n); setFCol(""); setFVal(""); setSearch(""); setAnswer(""); setSavedId(null);
    const t = { cols: profileCols(clean), rows: clean.slice(1) };
    setDash(autoDash(t, n.replace(/\.[a-z0-9]+$/i, "") || "Mi panel"));
    setNote(clean.length - 1 > MAX_ROWS ? `Tu tabla tiene ${clean.length - 1} filas; el panel usa las primeras ${MAX_ROWS.toLocaleString("es-GT")}.` : "");
  }
  async function readFile(f?: File) {
    if (!f) return; setError(null);
    try {
      if (f.size > 15 * 1024 * 1024) throw new Error("El archivo pesa más de 15 MB. Usa uno más pequeño o guarda solo la hoja que necesitas.");
      if (/\.xlsx$/i.test(f.name)) { const x = await readXlsx(await f.arrayBuffer()); load(x.rows, f.name); return; }
      if (/\.xls$/i.test(f.name)) throw new Error("Ese Excel es del formato viejo (.xls). Ábrelo y guárdalo como .xlsx o .csv.");
      const text = await f.text();
      if (/\.json$/i.test(f.name) || /^\s*\[/.test(text)) {
        const arr = JSON.parse(text) as Record<string, unknown>[]; if (!Array.isArray(arr) || !arr.length) throw new Error("El JSON debe ser una lista de objetos.");
        const keys = [...new Set(arr.slice(0, 200).flatMap(o => Object.keys(o ?? {})))];
        load([keys, ...arr.map(o => keys.map(k => { const v = (o ?? {})[k]; return v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); }))], f.name); return;
      }
      load(parseDelimited(text), f.name);
    } catch (e) { setError(e); }
  }

  async function improve() {
    if (!uid) { onLogin(); return; } if (!full || !table) return;
    setBusy("Mon está armando un panel mejor…"); setError(null);
    try {
      const r = await post<{ result: { title: string; tiles: { label: string; col: string; agg: Agg }[]; charts: { title: string; type: ChartKind; x: string; y: string; agg: Agg }[]; insights: string[] } }>("monCanvas",
        { kind: "dashboard", prompt: want.trim(), profile: profileText(table, name), columns: full.cols.map(c => c.name) });
      const d = r.result;
      setDash({ title: d.title || dash?.title || "Mi panel", tiles: d.tiles.map(t => ({ ...t, id: newId() })), charts: d.charts.map(c => ({ ...c, id: newId() })), insights: d.insights }); setWant("");
    } catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function ask() {
    if (!uid) { onLogin(); return; } if (!table || !question.trim()) return;
    setBusy("Mon está revisando tus datos…"); setError(null); setAnswer("");
    try { const r = await post<{ text: string }>("monCanvas", { kind: "dataAsk", question: question.trim(), profile: profileText(table, name), rows: sampleRows(table) }); setAnswer(r.text); }
    catch (e) { setError(e); } finally { setBusy(""); }
  }
  function save() {
    if (!dash || !rows) return;
    const item: Saved = { id: savedId ?? newId(), name, at: Date.now(), dash };
    const withRows = { ...item, rows };
    const others = saved.filter(s => s.id !== item.id);
    const tryWrite = (list: Saved[]) => { try { localStorage.setItem(KEY(uid), JSON.stringify(list)); return true; } catch { return false; } };
    const list = [withRows, ...others].slice(0, 12);
    if (tryWrite(list)) { setSaved(list); setSavedId(item.id); setNote("Panel guardado en este dispositivo."); return; }
    const light = [item, ...others].slice(0, 12);
    if (tryWrite(light)) { setSaved(light); setSavedId(item.id); setNote("Guardé el panel, pero los datos son muy grandes para este dispositivo: la próxima vez vuelve a subir el archivo."); }
    else setError(new Error("No hay espacio en este dispositivo para guardar el panel. Borra paneles viejos."));
  }
  function open(s: Saved) { if (s.rows) { setRows(s.rows); setName(s.name); setDash(s.dash); setSavedId(s.id); setFCol(""); setFVal(""); setSearch(""); setAnswer(""); setNote(""); } else { setDash(s.dash); setSavedId(s.id); setRows(null); setNote(`Vuelve a subir «${s.name}» para ver este panel con los datos.`); } }
  function removeSaved(id: string) { const l = saved.filter(s => s.id !== id); setSaved(l); try { localStorage.setItem(KEY(uid), JSON.stringify(l)); } catch { /* sin espacio */ } if (savedId === id) setSavedId(null); }
  function exportCsv() {
    if (!table) return; const esc = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const text = "\ufeff" + [table.cols.map(c => esc(c.name)).join(","), ...table.rows.map(r => r.map(v => esc(String(v ?? ""))).join(","))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = `${(dash?.title || "datos").replace(/[^\wáéíóúñ -]+/gi, "")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  function addItem() {
    if (!dash || !full) return;
    if (adding === "tile") { if (!draft.x && draft.agg !== "count") return; setDash({ ...dash, tiles: [...dash.tiles, { id: newId(), label: draft.label || `${AGG_NAMES[draft.agg]}${draft.x ? ` de ${draft.x}` : ""}`, col: draft.x, agg: draft.agg }] }); }
    else { if (!draft.x) return; setDash({ ...dash, charts: [...dash.charts, { id: newId(), title: draft.label || `${draft.y ? `${AGG_NAMES[draft.agg]} de ${draft.y}` : "Cantidad"} por ${draft.x}`, type: draft.type, x: draft.x, y: draft.y, agg: draft.y ? draft.agg : "count" }] }); }
    setAdding(null); setDraft({ label: "", type: "bar", x: "", y: "", agg: "sum" });
  }
  const setChart = (id: string, p: Partial<ChartDef>) => dash && setDash({ ...dash, charts: dash.charts.map(c => c.id === id ? { ...c, ...p } : c) });
  const numCols = full?.cols.filter(c => c.type === "number") ?? [];

  return <section className="content-view dash-view">
    <div className="dash-hero"><BarChart3 size={30}/><div><h1 className="pixel">Mon Paneles</h1>
      <p className="muted">Sube un Excel o un CSV y se arma un panel con tarjetas y gráficas. Tus datos se quedan en este dispositivo.</p></div></div>
    {saved.length > 0 && <div className="dash-saved">{saved.map(s => <span key={s.id} className={`chip${savedId === s.id ? " on" : ""}`}>
      <button className="linkish" onClick={() => open(s)}>{s.dash.title || s.name}</button>
      <button className="ghost small" aria-label={`Borrar ${s.dash.title || s.name}`} onClick={() => removeSaved(s.id)}><Trash2 size={12}/></button></span>)}</div>}

    {!full ? <div className={`dash-drop${over ? " over" : ""}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); void readFile(e.dataTransfer.files?.[0]); }}>
      <FileSpreadsheet size={34}/>
      <b>Arrastra aquí tu archivo o elígelo</b>
      <span className="muted tiny">Excel (.xlsx), CSV, TSV o JSON. La primera fila deben ser los títulos.</span>
      <input ref={fileRef} type="file" hidden accept=".xlsx,.csv,.tsv,.txt,.json,text/csv" onChange={e => { void readFile(e.target.files?.[0]); e.target.value = ""; }}/>
      <div className="row" style={{ justifyContent: "center" }}>
        <button className="primary" onClick={() => fileRef.current?.click()}><Upload size={15}/> Elegir archivo</button>
        <button className="secondary" onClick={() => load(parseDelimited(SAMPLE), "Ventas de ejemplo")}>Probar con un ejemplo</button></div>
      <textarea rows={4} value={paste} onChange={e => setPaste(e.target.value)} placeholder="O pega aquí una tabla copiada de Excel o Google Sheets"/>
      {paste.trim() && <button className="secondary small" onClick={() => { load(parseDelimited(paste.trim()), "Tabla pegada"); setPaste(""); }}>Usar la tabla pegada</button>}
    </div> : dash && table && <>
      <div className="dash-head">
        <h2><input className="board-title" value={dash.title} maxLength={80} onChange={e => setDash({ ...dash, title: e.target.value })} aria-label="Nombre del panel"/></h2>
        <button className="secondary small" onClick={save}><Save size={14}/> Guardar</button>
        <button className="ghost small" onClick={exportCsv} title="Descargar los datos filtrados"><Download size={15}/> CSV</button>
        <button className="ghost small" onClick={() => { setRows(null); setDash(null); setSavedId(null); }} title="Usar otra tabla"><X size={15}/> Otra tabla</button>
      </div>
      <p className="muted tiny">{name} · {table.rows.length.toLocaleString("es-GT")}{table.rows.length !== full.rows.length ? ` de ${full.rows.length.toLocaleString("es-GT")}` : ""} filas · {full.cols.length} columnas</p>
      {note && <p className="tiny muted">{note}</p>}
      <div className="dash-filters">
        {filterCols.length > 0 && <select value={fCol} onChange={e => { setFCol(e.target.value); setFVal(""); }} aria-label="Filtrar por columna"><option value="">Filtrar por…</option>{filterCols.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select>}
        {fCol && <select value={fVal} onChange={e => setFVal(e.target.value)} aria-label="Valor del filtro"><option value="">Todos</option>{filterValues.map(v => <option key={v} value={v}>{v}</option>)}</select>}
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar en las filas" aria-label="Buscar en las filas"/>
      </div>
      <div className="dash-tiles">{dash.tiles.map(t => <div key={t.id} className="dash-tile"><small title={t.label}>{t.label}</small><b>{fmt(tileValue(table, t))}</b>
        <button className="ghost small" aria-label={`Quitar ${t.label}`} onClick={() => setDash({ ...dash, tiles: dash.tiles.filter(x => x.id !== t.id) })}><X size={12}/></button></div>)}</div>
      {dash.insights.length > 0 && <div className="panel"><h3><Sparkles size={15}/> Lo que Mon nota</h3><ul className="dash-insights">{dash.insights.map((i, k) => <li key={k}>{i}</li>)}</ul>
        <small className="muted">Mon lo escribió a partir de las estadísticas de toda la tabla; los números de las tarjetas y gráficas se calculan aquí con tus datos.</small></div>}
      <div className="dash-charts">{dash.charts.map(c => <div key={c.id} className="dash-chart">

        <ChartBlock raw={chartJson(table, c)}/>
        <div className="dash-chart-actions">
          <select className="mini-select" value={c.type} onChange={e => setChart(c.id, { type: e.target.value as ChartKind })} aria-label="Tipo de gráfica">{(Object.keys(CHART_NAMES) as ChartKind[]).map(k => <option key={k} value={k}>{CHART_NAMES[k]}</option>)}</select>
          <button className="ghost small" aria-label={`Quitar la gráfica ${c.title}`} onClick={() => setDash({ ...dash, charts: dash.charts.filter(x => x.id !== c.id) })}><X size={13}/></button></div></div>)}</div>
      <div className="row">
        <button className="secondary small" onClick={() => setAdding(adding === "tile" ? null : "tile")}><Plus size={14}/> Tarjeta</button>
        <button className="secondary small" onClick={() => setAdding(adding === "chart" ? null : "chart")}><Plus size={14}/> Gráfica</button>
        <button className="ghost small" onClick={() => setDash({ ...autoDash(table, dash.title), insights: [] })}><Wand2 size={14}/> Volver al panel automático</button>
      </div>
      {adding && <div className="panel dash-builder">
        <input value={draft.label} onChange={e => setDraft({ ...draft, label: e.target.value })} placeholder={adding === "tile" ? "Nombre (opcional)" : "Título (opcional)"} maxLength={70}/>
        {adding === "chart" && <select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value as ChartKind })} aria-label="Tipo">{(Object.keys(CHART_NAMES) as ChartKind[]).map(k => <option key={k} value={k}>{CHART_NAMES[k]}</option>)}</select>}
        <select value={draft.agg} onChange={e => setDraft({ ...draft, agg: e.target.value as Agg })} aria-label="Cálculo">{(Object.keys(AGG_NAMES) as Agg[]).map(k => <option key={k} value={k}>{AGG_NAMES[k]}</option>)}</select>
        {adding === "tile" ? <select value={draft.x} onChange={e => setDraft({ ...draft, x: e.target.value })} aria-label="Columna"><option value="">{draft.agg === "count" ? "Todas las filas" : "Columna…"}</option>{(draft.agg === "distinct" || draft.agg === "count" ? full.cols : numCols).map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select>
          : <><select value={draft.x} onChange={e => setDraft({ ...draft, x: e.target.value })} aria-label="Agrupar por"><option value="">Agrupar por…</option>{full.cols.filter(c => c.type !== "number").map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select>
            <select value={draft.y} onChange={e => setDraft({ ...draft, y: e.target.value })} aria-label="Valor"><option value="">Contar filas</option>{numCols.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}</select></>}
        <button className="primary small" onClick={addItem}>Agregar</button>
      </div>}
      <div className="panel dash-ask">
        <h3><Sparkles size={15}/> Mon mejora el panel</h3>
        <p className="muted tiny">Mon mira las columnas y propone tarjetas y gráficas más útiles. Gasta 1 mensaje.</p>
        <div className="row"><input value={want} onChange={e => setWant(e.target.value)} placeholder="Opcional: qué quieres ver (por ejemplo, qué tienda vende más)" maxLength={300}/>
          <button className="primary small" onClick={() => void improve()} disabled={!!busy}><Sparkles size={14}/> {uid ? "Mejorar" : "Inicia sesión"}</button></div>
      </div>
      <div className="panel dash-ask">
        <h3><MessageSquare size={15}/> Pregúntale a tus datos</h3>
        <textarea rows={2} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Por ejemplo: ¿cuál fue el mejor mes y por qué?" maxLength={1000}/>
        <div className="row"><button className="primary small" onClick={() => void ask()} disabled={!!busy || !question.trim()}>{uid ? "Preguntar" : "Inicia sesión para preguntar"}</button>
          <small className="muted">Mon ve las estadísticas y hasta unas 12 000 letras de filas. Gasta 1 mensaje.</small></div>
        {answer && <div className="dash-answer"><Markdown text={answer}/></div>}
      </div>
      <details className="panel"><summary>Ver los datos ({Math.min(200, table.rows.length)} primeras filas)</summary>
        <div className="dash-table"><table><thead><tr>{table.cols.map(c => <th key={c.name} title={c.type === "number" ? "Número" : c.type === "date" ? "Fecha" : "Texto"}>{c.name}</th>)}</tr></thead>
          <tbody>{table.rows.slice(0, 200).map((r, i) => <tr key={i}>{table.cols.map((_, k) => <td key={k}>{r[k]}</td>)}</tr>)}</tbody></table></div></details>
    </>}
    {busy && <p className="muted"><span className="spin-dot"/> {busy}</p>}
    <ErrorCard error={error} onClose={() => setError(null)} compact onLogin={onLogin} onPlans={onPlans}/>
  </section>;
}
