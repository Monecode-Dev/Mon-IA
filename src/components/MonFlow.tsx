// Mon Flow + Mon Knowledge Graph: un entorno visual para conectar conocimientos, modelos, herramientas y automatizaciones.
// Flujos: cajas conectadas (Entrada → Modelo/Herramienta → Salida) que se ejecutan paso a paso en el servidor.
// Mapa: notas conectadas que Mon IA usa en el chat cuando vienen al caso.
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Copy, Link2, Network, Play, Plus, Save, Square, Trash2, Workflow, X } from "lucide-react";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import { modelsForPlan } from "../lib/plans";
import { FLOW_TOOLS, GRAPH_KINDS, featureOn, newId, sys, type Features, type Flow, type FlowNode, type FlowNodeType, type FlowRunLog, type FlowTool, type Graph, type GraphKind, type GraphNode } from "../lib/systems";

const TOOL_LABEL: Record<FlowTool, string> = { resumir: "Resumir", traducir: "Traducir", lista: "Hacer lista", mejorar: "Mejorar texto", ideas: "Dar ideas", revisar: "Revisar", extraer: "Extraer datos", formato: "Dar formato" };
const TYPE_LABEL: Record<FlowNodeType, string> = { entrada: "Entrada", modelo: "Modelo Mon", herramienta: "Herramienta", conocimiento: "Nota del mapa", salida: "Salida" };
const KIND_LABEL: Record<GraphKind, string> = { nota: "Nota", idea: "Idea", proyecto: "Proyecto", persona: "Persona", enlace: "Enlace", dato: "Dato" };
const NODE_W = 170, NODE_H = 64;

function node(type: FlowNodeType, x: number, y: number, model: string, extra: Partial<FlowNode> = {}): FlowNode {
  return { id: newId(6), type, x, y, label: "", model, tool: "resumir", instruction: "", nodeRef: "", text: "", ...extra };
}
function templates(model: string): { name: string; make: () => Flow }[] {
  const mk = (name: string, nodes: FlowNode[]): Flow => ({ id: newId(), name, nodes, edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })), updatedMs: Date.now() });
  return [
    { name: "Resumir y traducir", make: () => mk("Resumir y traducir", [node("entrada", 40, 40, model), node("herramienta", 40, 150, model, { tool: "resumir" }), node("herramienta", 40, 260, model, { tool: "traducir", instruction: "al inglés" }), node("salida", 40, 370, model)]) },
    { name: "De idea a publicación", make: () => mk("De idea a publicación", [node("entrada", 40, 40, model, { label: "Tu idea" }), node("herramienta", 40, 150, model, { tool: "ideas" }), node("modelo", 40, 260, model, { label: "Elegir la mejor", instruction: "Elige la mejor idea y escribe una publicación corta y atractiva para redes sociales, con llamada a la acción." }), node("salida", 40, 370, model)]) },
    { name: "Revisar y mejorar", make: () => mk("Revisar y mejorar", [node("entrada", 40, 40, model, { label: "Texto o código" }), node("herramienta", 40, 150, model, { tool: "revisar" }), node("herramienta", 40, 260, model, { tool: "mejorar", instruction: "Aplica las correcciones de la revisión." }), node("salida", 40, 370, model)]) }
  ];
}

/** Lienzo con cajas que se arrastran (ratón o dedo) y líneas entre ellas. */
function Canvas<T extends { id: string; x: number; y: number }>({ items, lines, render, onMove, onPick, selected, onBackground }: {
  items: T[]; lines: { a: string; b: string; label?: string; key: string; onClick?: () => void }[]; render: (it: T) => React.ReactNode;
  onMove: (id: string, x: number, y: number) => void; onPick: (id: string) => void; selected: string | null; onBackground?: () => void;
}) {
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pos = new Map(items.map(i => [i.id, i]));
  const w = Math.max(900, ...items.map(i => i.x + NODE_W + 80)), h = Math.max(560, ...items.map(i => i.y + NODE_H + 80));
  return <div className="flow-canvas" ref={box} onPointerDown={e => { if (e.target === e.currentTarget) onBackground?.(); }}>
    <div className="flow-plane" style={{ width: w, height: h }} onPointerMove={e => {
      const d = drag.current; if (!d || !box.current) return;
      const r = box.current.getBoundingClientRect();
      const x = Math.max(0, Math.round(e.clientX - r.left + box.current.scrollLeft - d.dx)), y = Math.max(0, Math.round(e.clientY - r.top + box.current.scrollTop - d.dy));
      d.moved = true; onMove(d.id, x, y);
    }} onPointerUp={() => { const d = drag.current; drag.current = null; if (d && !d.moved) onPick(d.id); }} onPointerLeave={() => { drag.current = null; }}>
      <svg className="flow-lines" width={w} height={h}>
        {lines.map(l => { const a = pos.get(l.a), b = pos.get(l.b); if (!a || !b) return null;
          const x1 = a.x + NODE_W / 2, y1 = a.y + NODE_H, x2 = b.x + NODE_W / 2, y2 = b.y; const my = (y1 + y2) / 2;
          return <g key={l.key} className={l.onClick ? "clickable" : ""} onClick={l.onClick}>
            <path d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`} className="flow-line"/>
            <path d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`} className="flow-hit"/>
            {l.label && <text x={(x1 + x2) / 2} y={my - 4} className="flow-label">{l.label}</text>}</g>; })}
      </svg>
      {items.map(it => <div key={it.id} className={`flow-node${selected === it.id ? " on" : ""}`} style={{ left: it.x, top: it.y, width: NODE_W }}
        onPointerDown={e => { if (!box.current) return; const r = box.current.getBoundingClientRect(); drag.current = { id: it.id, dx: e.clientX - r.left + box.current.scrollLeft - it.x, dy: e.clientY - r.top + box.current.scrollTop - it.y, moved: false }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}>
        {render(it)}</div>)}
    </div>
  </div>;
}

export default function MonFlow({ plan, isAdmin, features, signedIn, onLogin }: { plan: string; isAdmin: boolean; features: Features; signedIn: boolean; onLogin: () => void }) {
  const canFlow = featureOn(features, "flow", plan, isAdmin), canGraph = featureOn(features, "graph", plan, isAdmin);
  const [view, setView] = useState<"flows" | "graph">(() => (localStorage.getItem("mon-flow-view") === "graph" && canGraph) || !canFlow ? "graph" : "flows");
  useEffect(() => { const f = () => { const v = localStorage.getItem("mon-flow-view"); if (v === "graph" || v === "flows") setView(v); }; window.addEventListener("focus", f); return () => window.removeEventListener("focus", f); }, []);
  if (!signedIn) return <section className="content-view"><h1>Mon Flow</h1><div className="panel"><p>Inicia sesión para crear flujos y tu mapa de conocimiento.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div></section>;
  return <section className="content-view flow-view"><div className="row between wrap"><h1><Workflow size={22}/> Mon Flow</h1>
    <div className="seg" role="tablist">{canFlow && <button className={view === "flows" ? "on" : ""} onClick={() => setView("flows")}><Workflow size={15}/> Flujos</button>}
      {canGraph && <button className={view === "graph" ? "on" : ""} onClick={() => setView("graph")}><Network size={15}/> Mapa de conocimiento</button>}</div></div>
    {view === "flows" && canFlow ? <Flows plan={plan}/> : canGraph ? <KnowledgeGraph/> : <p className="muted">Estas funciones no están disponibles en tu plan.</p>}
  </section>;
}

// ───────────── Flujos ─────────────
function Flows({ plan }: { plan: string }) {
  const models = useMemo(() => modelsForPlan(plan).filter(m => !/picture/i.test(m)), [plan]);
  const [flows, setFlows] = useState<Flow[] | null>(null); const [runs, setRuns] = useState<FlowRunLog[]>([]);
  const [cur, setCur] = useState<string | null>(null); const [sel, setSel] = useState<string | null>(null);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false); const [msg, setMsg] = useState(""); const [error, setError] = useState<unknown>(null);
  const [input, setInput] = useState(""); const [running, setRunning] = useState(""); const [result, setResult] = useState<{ outputs: Record<string, string>; result: string; steps: { t: string; ms: number }[] } | null>(null);
  const [graph, setGraph] = useState<Graph | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => { void sys.flows().then(r => { setFlows(r.flows); setRuns(r.runs ?? []); setCur(r.flows[0]?.id ?? null); }).catch(e => { setError(e); setFlows([]); }); void sys.graph().then(setGraph).catch(() => undefined); }, []);
  const flow = flows?.find(f => f.id === cur) ?? null;
  const node = flow?.nodes.find(n => n.id === sel) ?? null;
  const change = (f: (x: Flow) => Flow) => { setFlows(l => l?.map(x => (x.id === cur ? { ...f(x), updatedMs: Date.now() } : x)) ?? l); setDirty(true); };
  const setNode = (p: Partial<FlowNode>) => change(f => ({ ...f, nodes: f.nodes.map(n => (n.id === sel ? { ...n, ...p } : n)) }));
  async function save(list = flows) {
    if (!list) return; setMsg(""); setError(null);
    try { const r = await sys.flows(list); setFlows(r.flows); setDirty(false); setMsg("Guardado."); } catch (e) { setError(e); }
  }
  // Guardado automático un momento después de cada cambio.
  useEffect(() => { if (!dirty) return; const t = setTimeout(() => void save(), 1500); return () => clearTimeout(t); }, [dirty, flows]); // eslint-disable-line react-hooks/exhaustive-deps
  function add(type: FlowNodeType) {
    if (!flow) return; if (flow.nodes.length >= 16) { setMsg("Un flujo puede tener hasta 16 pasos."); return; }
    const last = flow.nodes[flow.nodes.length - 1];
    const n = node0(type, last ? last.x : 40, last ? last.y + 110 : 40, models[0] ?? "");
    change(f => ({ ...f, nodes: [...f.nodes, n], edges: last && type !== "entrada" ? [...f.edges, { from: last.id, to: n.id }] : f.edges })); setSel(n.id);
  }
  const node0 = (type: FlowNodeType, x: number, y: number, model: string) => ({ id: newId(6), type, x, y, label: "", model, tool: "resumir" as FlowTool, instruction: "", nodeRef: "", text: "" });
  function newFlow(t?: Flow) {
    if ((flows?.length ?? 0) >= 20) { setMsg("Puedes tener hasta 20 flujos."); return; }
    const f = t ?? { id: newId(), name: "Flujo nuevo", nodes: [node0("entrada", 40, 40, models[0] ?? ""), node0("salida", 40, 260, models[0] ?? "")], edges: [], updatedMs: Date.now() };
    const list = [...(flows ?? []), f]; setFlows(list); setCur(f.id); setSel(null); setResult(null); void save(list);
  }
  async function run() {
    if (!flow) return;
    if (dirty) await save();
    setRunning("Empezando"); setResult(null); setError(null); abort.current = new AbortController();
    try { const r = await sys.flowRun(flow.id, input, s => setRunning(s), abort.current.signal); setResult(r); setRuns(x => [{ flowId: flow.id, name: flow.name, atMs: Date.now(), input: input.slice(0, 300), result: r.result.slice(0, 3000), steps: r.steps }, ...x].slice(0, 10)); }
    catch (e) { if ((e as Error).name !== "AbortError") setError(e); } finally { setRunning(""); }
  }
  const aiCount = flow?.nodes.filter(n => n.type === "modelo" || n.type === "herramienta").length ?? 0;
  if (!flows) return <p className="muted">Cargando tus flujos…</p>;
  return <div className="flow-layout">
    <aside className="flow-side panel">
      <b>Tus flujos</b>
      {flows.map(f => <button key={f.id} className={`flow-item${f.id === cur ? " on" : ""}`} onClick={() => { setCur(f.id); setSel(null); setResult(null); }}>{f.name}</button>)}
      {!flows.length && <small className="muted">Todavía no tienes flujos. Empieza con una plantilla.</small>}
      <button className="secondary small" onClick={() => newFlow()}><Plus size={14}/> Flujo en blanco</button>
      <div className="model-group-title">Plantillas</div>
      {templates(models[0] ?? "").map(t => <button key={t.name} className="ghost small left" onClick={() => newFlow(t.make())}>{t.name}</button>)}
      {runs.length > 0 && <><div className="model-group-title">Últimas ejecuciones</div>{runs.slice(0, 5).map((r, i) => <details key={i} className="tiny"><summary>{r.name} · {new Date(r.atMs).toLocaleString("es", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</summary><p className="muted">{r.result.slice(0, 400)}</p></details>)}</>}
    </aside>
    {flow ? <div className="flow-main">
      <div className="row wrap flow-bar">
        <input className="flow-name" value={flow.name} maxLength={50} onChange={e => change(f => ({ ...f, name: e.target.value }))} aria-label="Nombre del flujo"/>
        {(["entrada", "modelo", "herramienta", "conocimiento", "salida"] as FlowNodeType[]).map(t => <button key={t} className="secondary small" onClick={() => add(t)}><Plus size={13}/> {TYPE_LABEL[t]}</button>)}
        <span className="spacer"/>
        <button className="ghost small" disabled={!dirty} onClick={() => void save()}><Save size={14}/> {dirty ? "Guardar" : "Guardado"}</button>
        <button className="ghost small danger" onClick={() => { if (confirm(`¿Borrar el flujo «${flow.name}»?`)) { const list = flows.filter(f => f.id !== flow.id); setFlows(list); setCur(list[0]?.id ?? null); void save(list); } }}><Trash2 size={14}/></button>
      </div>
      {linkFrom && <div className="notice">Toca el paso al que quieres conectar «{flow.nodes.find(n => n.id === linkFrom)?.label || TYPE_LABEL[flow.nodes.find(n => n.id === linkFrom)?.type ?? "modelo"]}». <button className="linkish" onClick={() => setLinkFrom(null)}>Cancelar</button></div>}
      <Canvas items={flow.nodes} selected={sel} onBackground={() => setSel(null)}
        lines={flow.edges.map(e => ({ a: e.from, b: e.to, key: `${e.from}-${e.to}`, onClick: () => { if (confirm("¿Quitar esta conexión?")) change(f => ({ ...f, edges: f.edges.filter(x => !(x.from === e.from && x.to === e.to)) })); } }))}
        onMove={(id, x, y) => change(f => ({ ...f, nodes: f.nodes.map(n => (n.id === id ? { ...n, x, y } : n)) }))}
        onPick={id => { if (linkFrom && linkFrom !== id) { change(f => ({ ...f, edges: f.edges.some(e => e.from === linkFrom && e.to === id) ? f.edges : [...f.edges, { from: linkFrom, to: id }] })); setLinkFrom(null); } else setSel(id); }}
        render={n => <div className={`fn fn-${n.type}`}><small>{TYPE_LABEL[n.type]}</small><b>{n.label || (n.type === "herramienta" ? TOOL_LABEL[n.tool] : n.type === "modelo" ? n.model : n.type === "conocimiento" ? (graph?.nodes.find(g => g.id === n.nodeRef)?.title ?? "Elige una nota") : TYPE_LABEL[n.type])}</b>
          {result?.outputs[n.id] && <span className="fn-done" title={result.outputs[n.id].slice(0, 300)}>✓</span>}</div>}/>
      {node && <div className="panel flow-props">
        <div className="row between"><b>{TYPE_LABEL[node.type]}</b><span className="row">
          {node.type !== "salida" && <button className="secondary small" onClick={() => setLinkFrom(node.id)}><Link2 size={13}/> Conectar a…</button>}
          <button className="ghost small danger" onClick={() => { change(f => ({ ...f, nodes: f.nodes.filter(n => n.id !== node.id), edges: f.edges.filter(e => e.from !== node.id && e.to !== node.id) })); setSel(null); }}><Trash2 size={13}/> Quitar</button>
          <button className="ghost small" onClick={() => setSel(null)} aria-label="Cerrar"><X size={14}/></button></span></div>
        <label className="field"><span>Nombre del paso (opcional)</span><input value={node.label} maxLength={40} onChange={e => setNode({ label: e.target.value })}/></label>
        {node.type === "entrada" && <label className="field"><span>Texto fijo (si no escribes uno al ejecutar)</span><textarea rows={3} value={node.text} onChange={e => setNode({ text: e.target.value })}/></label>}
        {node.type === "herramienta" && <label className="field"><span>Herramienta</span><select value={node.tool} onChange={e => setNode({ tool: e.target.value as FlowTool })}>{FLOW_TOOLS.map(t => <option key={t} value={t}>{TOOL_LABEL[t]}</option>)}</select></label>}
        {(node.type === "modelo" || node.type === "herramienta") && <>
          <label className="field"><span>Modelo</span><select value={node.model} onChange={e => setNode({ model: e.target.value })}>{models.map(m => <option key={m}>{m}</option>)}</select></label>
          <label className="field"><span>Instrucción</span><textarea rows={3} value={node.instruction} placeholder={node.type === "modelo" ? "Qué debe hacer este paso con lo que recibe" : "Opcional: un detalle (por ejemplo, «al inglés»)"} onChange={e => setNode({ instruction: e.target.value })}/></label></>}
        {node.type === "conocimiento" && <label className="field"><span>Nota de tu mapa de conocimiento</span>
          <select value={node.nodeRef} onChange={e => setNode({ nodeRef: e.target.value })}><option value="">Elige una nota</option>{graph?.nodes.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select>
          {!graph?.nodes.length && <small className="muted">Tu mapa todavía está vacío. Crea notas en «Mapa de conocimiento».</small>}</label>}
      </div>}
      <div className="panel flow-run">
        <label className="field"><span>Texto de entrada</span><textarea rows={3} value={input} onChange={e => setInput(e.target.value)} placeholder="Pega aquí el texto que pasará por el flujo"/></label>
        <div className="row wrap"><button className="primary" disabled={!!running || !aiCount} onClick={() => void run()}><Play size={15}/> {running ? `${running}…` : "Ejecutar flujo"}</button>
          {running && <button className="ghost small" onClick={() => abort.current?.abort()}><Square size={13}/> Dejar de esperar</button>}
          <small className="muted">Gasta {aiCount} mensaje{aiCount === 1 ? "" : "s"} de tu plan (uno por paso con IA). Si falla un paso, no se cobran los que faltan.</small></div>
        <ErrorCard error={error} onClose={() => setError(null)} compact/>
        {msg && <small className="muted">{msg}</small>}
        {result && <div className="flow-result"><div className="row between"><b>Resultado</b><button className="ghost small" onClick={() => void navigator.clipboard.writeText(result.result)}><Copy size={13}/> Copiar</button></div>
          <Markdown text={result.result}/>
          <details className="steps-trail"><summary>Cómo lo hizo · {result.steps.length} pasos</summary><ol>{result.steps.map((s, i) => <li key={i}><span>{s.t}</span><small className="muted">{Math.round(s.ms / 100) / 10} s</small></li>)}</ol></details></div>}
      </div>
    </div> : <div className="panel"><p>Crea un flujo para empezar. Un flujo pasa tu texto por varios pasos: por ejemplo, resumir, luego traducir y al final dar formato.</p></div>}
  </div>;
}

// ───────────── Mapa de conocimiento ─────────────
function KnowledgeGraph() {
  const [g, setG] = useState<Graph | null>(null); const [sel, setSel] = useState<string | null>(null); const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false); const [error, setError] = useState<unknown>(null); const [q, setQ] = useState("");
  useEffect(() => { void sys.graph().then(setG).catch(e => { setError(e); setG({ nodes: [], edges: [], useInChat: true }); }); }, []);
  const change = (f: (x: Graph) => Graph) => { setG(x => (x ? f(x) : x)); setDirty(true); };
  useEffect(() => { if (!dirty || !g) return; const t = setTimeout(() => { void sys.graph(g).then(() => setDirty(false)).catch(setError); }, 1500); return () => clearTimeout(t); }, [dirty, g]);
  if (!g) return <p className="muted">Cargando tu mapa…</p>;
  const node = g.nodes.find(n => n.id === sel) ?? null;
  const setNode = (p: Partial<GraphNode>) => change(x => ({ ...x, nodes: x.nodes.map(n => (n.id === sel ? { ...n, ...p } : n)) }));
  function add() {
    if (g!.nodes.length >= 150) return;
    const n: GraphNode = { id: newId(6), title: "Nota nueva", text: "", kind: "nota", x: 40 + (g!.nodes.length % 5) * 190, y: 40 + Math.floor(g!.nodes.length / 5) * 110, tags: [] };
    change(x => ({ ...x, nodes: [...x.nodes, n] })); setSel(n.id);
  }
  const shown = q.trim() ? g.nodes.filter(n => (n.title + " " + n.text + " " + n.tags.join(" ")).toLowerCase().includes(q.trim().toLowerCase())) : g.nodes;
  return <div>
    <div className="row wrap flow-bar">
      <button className="primary small" onClick={add}><Plus size={14}/> Nota</button>
      <input className="flow-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar en tu mapa" aria-label="Buscar en tu mapa"/>
      <label className="check"><input type="checkbox" checked={g.useInChat} onChange={e => change(x => ({ ...x, useInChat: e.target.checked }))}/> Mon IA usa mi mapa en el chat</label>
      <span className="spacer"/><small className="muted">{dirty ? "Guardando…" : `${g.nodes.length} notas · ${g.edges.length} conexiones`}</small>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {linkFrom && <div className="notice">Toca la nota que quieres conectar. <button className="linkish" onClick={() => setLinkFrom(null)}>Cancelar</button></div>}
    {!g.nodes.length && <div className="panel"><p><BookOpen size={16}/> Guarda aquí lo que quieres que Mon IA sepa: tus proyectos, personajes, ideas o datos. Conéctalos entre sí y Mon los usará cuando hables de esos temas.</p></div>}
    <Canvas items={shown} selected={sel} onBackground={() => setSel(null)}
      lines={g.edges.filter(e => shown.some(n => n.id === e.a) && shown.some(n => n.id === e.b)).map(e => ({ a: e.a, b: e.b, label: e.label, key: e.id, onClick: () => { const l = prompt("Nombre de la conexión (vacío para quitarla):", e.label); if (l === null) return; change(x => ({ ...x, edges: l.trim() ? x.edges.map(y => (y.id === e.id ? { ...y, label: l.trim().slice(0, 40) } : y)) : x.edges.filter(y => y.id !== e.id) })); } }))}
      onMove={(id, x, y) => change(gr => ({ ...gr, nodes: gr.nodes.map(n => (n.id === id ? { ...n, x, y } : n)) }))}
      onPick={id => { if (linkFrom && linkFrom !== id) { change(x => ({ ...x, edges: x.edges.some(e => [e.a, e.b].sort().join() === [linkFrom, id].sort().join()) ? x.edges : [...x.edges, { id: newId(6), a: linkFrom, b: id, label: "" }] })); setLinkFrom(null); } else setSel(id); }}
      render={n => <div className={`fn gk-${n.kind}`}><small>{KIND_LABEL[n.kind]}</small><b>{n.title}</b></div>}/>
    {node && <div className="panel flow-props">
      <div className="row between"><b>{KIND_LABEL[node.kind]}</b><span className="row">
        <button className="secondary small" onClick={() => setLinkFrom(node.id)}><Link2 size={13}/> Conectar con…</button>
        <button className="ghost small danger" onClick={() => { change(x => ({ ...x, nodes: x.nodes.filter(n => n.id !== node.id), edges: x.edges.filter(e => e.a !== node.id && e.b !== node.id) })); setSel(null); }}><Trash2 size={13}/> Borrar</button>
        <button className="ghost small" onClick={() => setSel(null)} aria-label="Cerrar"><X size={14}/></button></span></div>
      <label className="field"><span>Título</span><input value={node.title} maxLength={80} onChange={e => setNode({ title: e.target.value })}/></label>
      <label className="field"><span>Tipo</span><select value={node.kind} onChange={e => setNode({ kind: e.target.value as GraphKind })}>{GRAPH_KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
      <label className="field"><span>Contenido</span><textarea rows={5} maxLength={2000} value={node.text} onChange={e => setNode({ text: e.target.value })}/></label>
      <label className="field"><span>Etiquetas (separadas por comas)</span><input value={node.tags.join(", ")} onChange={e => setNode({ tags: e.target.value.split(",").map(t => t.trim().toLowerCase()).filter(Boolean).slice(0, 8) })}/></label>
      <small className="muted">Conexiones: {g.edges.filter(e => e.a === node.id || e.b === node.id).map(e => g.nodes.find(n => n.id === (e.a === node.id ? e.b : e.a))?.title).filter(Boolean).join(", ") || "ninguna"}</small>
    </div>}
  </div>;
}
