// Mon Flow + Mon Knowledge Graph.
// Mapa de conocimiento: notas conectadas de cada persona (users/{uid}/mon/graph). Mon IA usa las relevantes en el chat.
// Flujos: cadenas visuales de pasos (entrada → modelos y herramientas → salida) guardadas en users/{uid}/mon/flows.

export const GRAPH_KINDS = ["nota", "idea", "proyecto", "persona", "enlace", "dato"] as const;
export type GraphKind = (typeof GRAPH_KINDS)[number];
export interface GraphNode { id: string; title: string; text: string; kind: GraphKind; x: number; y: number; tags: string[] }
export interface GraphEdge { id: string; a: string; b: string; label: string }
export interface Graph { nodes: GraphNode[]; edges: GraphEdge[]; useInChat: boolean }
export const GRAPH_MAX_NODES = 150;
export const GRAPH_MAX_EDGES = 400;

const idOk = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(v);
const txt = (v: unknown, n: number) => String(v ?? "").replace(/[<>]/g, " ").replace(/\r/g, "").trim().slice(0, n);
const line = (v: unknown, n: number) => txt(v, n).replace(/\s+/g, " ");
const coord = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.max(-5000, Math.min(5000, Math.round(n))) : 0; };

export function normalizeGraph(raw: unknown): Graph {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const nodes = (Array.isArray(r.nodes) ? r.nodes : []).slice(0, GRAPH_MAX_NODES).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { id: idOk(o.id) ? String(o.id) : "", title: line(o.title, 80), text: txt(o.text, 2000), kind: (GRAPH_KINDS as readonly string[]).includes(String(o.kind)) ? o.kind as GraphKind : "nota", x: coord(o.x), y: coord(o.y),
      tags: (Array.isArray(o.tags) ? o.tags : []).map(t => line(t, 24).toLowerCase()).filter(Boolean).slice(0, 8) };
  }).filter(n => n.id && n.title && !seen.has(n.id) && !!seen.add(n.id));
  const pair = new Set<string>();
  const edges = (Array.isArray(r.edges) ? r.edges : []).slice(0, GRAPH_MAX_EDGES).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { id: idOk(o.id) ? String(o.id) : "", a: String(o.a ?? ""), b: String(o.b ?? ""), label: line(o.label, 40) };
  }).filter(e => e.id && e.a !== e.b && seen.has(e.a) && seen.has(e.b) && !pair.has([e.a, e.b].sort().join("|")) && !!pair.add([e.a, e.b].sort().join("|")));
  return { nodes, edges, useInChat: r.useInChat !== false };
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const STOP = new Set("para como cuando donde porque sobre entre desde hasta este esta estos estas pero tambien tiene tengo quiero puedes hacer hazme dame algo cosa cosas favor gracias hola".split(" "));
const words = (s: string) => [...new Set(norm(s).split(/[^a-z0-9ñ]+/).filter(w => w.length > 3 && !STOP.has(w)))];
/** Elige las notas que tienen que ver con lo que pregunta la persona, y sus vecinas directas. */
export function pickGraphNodes(g: Graph, question: string, max = 6): { node: GraphNode; links: string[] }[] {
  const q = words(question); if (!q.length || !g.nodes.length) return [];
  const scored = g.nodes.map(n => {
    const title = norm(n.title); const body = norm(n.text); const tags = n.tags.join(" ");
    const s = q.reduce((a, w) => a + (title.includes(w) ? 3 : 0) + (tags.includes(w) ? 2 : 0) + (body.includes(w) ? 1 : 0), 0);
    return { n, s };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const picked = new Map<string, GraphNode>();
  for (const { n } of scored.slice(0, max)) picked.set(n.id, n);
  // Una capa de vecinos: así Mon ve con qué se conecta cada nota.
  for (const { n } of scored.slice(0, 3)) for (const e of g.edges) {
    if (picked.size >= max + 3) break;
    const other = e.a === n.id ? e.b : e.b === n.id ? e.a : "";
    const o = other ? g.nodes.find(x => x.id === other) : undefined;
    if (o) picked.set(o.id, o);
  }
  const byId = new Map(g.nodes.map(n => [n.id, n]));
  return [...picked.values()].map(node => ({ node, links: g.edges.filter(e => e.a === node.id || e.b === node.id).map(e => {
    const o = byId.get(e.a === node.id ? e.b : e.a); return o ? `${e.label || "se relaciona con"} «${o.title}»` : "";
  }).filter(Boolean).slice(0, 6) }));
}
export function graphContext(items: ReturnType<typeof pickGraphNodes>): string {
  if (!items.length) return "";
  return `## Mapa de conocimiento de la persona (Mon Knowledge Graph)
Son notas que la persona guardó y conectó. Úsalas si ayudan; si citas una, menciona su título. No inventes conexiones que no están.
${items.map(({ node, links }) => `- «${node.title}» (${node.kind})${node.tags.length ? ` [${node.tags.join(", ")}]` : ""}: ${node.text.slice(0, 600) || "(sin texto)"}${links.length ? `\n  Conexiones: ${links.join("; ")}` : ""}`).join("\n")}`;
}

// ───────────── Flujos ─────────────
export const FLOW_NODE_TYPES = ["entrada", "modelo", "herramienta", "conocimiento", "salida"] as const;
export type FlowNodeType = (typeof FLOW_NODE_TYPES)[number];
export const FLOW_TOOLS = ["resumir", "traducir", "lista", "mejorar", "ideas", "revisar", "extraer", "formato"] as const;
export type FlowTool = (typeof FLOW_TOOLS)[number];
export interface FlowNode { id: string; type: FlowNodeType; x: number; y: number; label: string; model: string; tool: FlowTool; instruction: string; nodeRef: string; text: string }
export interface Flow { id: string; name: string; nodes: FlowNode[]; edges: { from: string; to: string }[]; updatedMs: number }
export const FLOW_MAX = 20;
export const FLOW_MAX_NODES = 16;
/** Pasos que llaman a un modelo (cada uno gasta 1 mensaje del plan). */
export const FLOW_MAX_AI_STEPS = 8;

export const TOOL_PROMPT: Record<FlowTool, string> = {
  resumir: "Resume el texto en pocas líneas claras, con lo más importante primero.",
  traducir: "Traduce el texto al idioma indicado en la instrucción (si no se indica, al inglés). Devuelve solo la traducción.",
  lista: "Convierte el texto en una lista ordenada de puntos o pasos concretos.",
  mejorar: "Mejora la redacción del texto: más claro, correcto y natural, sin cambiar lo que dice.",
  ideas: "Da 5 ideas nuevas, concretas y distintas a partir del texto.",
  revisar: "Revisa el texto o código: señala errores, riesgos o huecos y propone la corrección.",
  extraer: "Extrae del texto los datos clave (nombres, fechas, cantidades, tareas) en una lista.",
  formato: "Da formato al texto según la instrucción (tabla, correo, publicación, guion…)."
};

export function normalizeFlows(raw: unknown, allowedModels: string[]): Flow[] {
  const list = Array.isArray(raw) ? raw : [];
  const ids = new Set<string>();
  return list.slice(0, FLOW_MAX).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const nIds = new Set<string>();
    const nodes = (Array.isArray(o.nodes) ? o.nodes : []).slice(0, FLOW_MAX_NODES).map(n => {
      const x = (n && typeof n === "object" ? n : {}) as Record<string, unknown>;
      const type = (FLOW_NODE_TYPES as readonly string[]).includes(String(x.type)) ? x.type as FlowNodeType : "herramienta";
      return { id: idOk(x.id) ? String(x.id) : "", type, x: coord(x.x), y: coord(x.y), label: line(x.label, 40),
        model: allowedModels.includes(String(x.model)) ? String(x.model) : allowedModels[0] ?? "",
        tool: (FLOW_TOOLS as readonly string[]).includes(String(x.tool)) ? x.tool as FlowTool : "resumir",
        instruction: txt(x.instruction, 1500), nodeRef: idOk(x.nodeRef) ? String(x.nodeRef) : "", text: txt(x.text, 4000) };
    }).filter(n => n.id && !nIds.has(n.id) && !!nIds.add(n.id));
    const edges = (Array.isArray(o.edges) ? o.edges : []).slice(0, 40).map(e => {
      const x = (e && typeof e === "object" ? e : {}) as Record<string, unknown>;
      return { from: String(x.from ?? ""), to: String(x.to ?? "") };
    }).filter((e, i, a) => e.from !== e.to && nIds.has(e.from) && nIds.has(e.to) && a.findIndex(y => y.from === e.from && y.to === e.to) === i);
    return { id: idOk(o.id) ? String(o.id) : "", name: line(o.name, 50) || "Flujo", nodes, edges, updatedMs: Number(o.updatedMs) || 0 };
  }).filter(f => f.id && !ids.has(f.id) && !!ids.add(f.id));
}

/** Orden de ejecución (cada paso después de los que lo alimentan). Lanza error si hay un ciclo. */
export function flowOrder(f: Flow): FlowNode[] {
  const indeg = new Map(f.nodes.map(n => [n.id, 0]));
  for (const e of f.edges) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const queue = f.nodes.filter(n => indeg.get(n.id) === 0).sort((a, b) => a.y - b.y || a.x - b.x);
  const out: FlowNode[] = [];
  while (queue.length) {
    const n = queue.shift()!; out.push(n);
    for (const e of f.edges.filter(e => e.from === n.id)) {
      indeg.set(e.to, (indeg.get(e.to) ?? 1) - 1);
      if (indeg.get(e.to) === 0) queue.push(f.nodes.find(x => x.id === e.to)!);
    }
  }
  if (out.length !== f.nodes.length) throw new Error("El flujo tiene un círculo: un paso termina alimentándose a sí mismo. Quita una de las conexiones.");
  return out;
}
export const aiSteps = (f: Flow) => f.nodes.filter(n => n.type === "modelo" || n.type === "herramienta").length;

/** Texto que recibe un paso: lo que salió de los pasos conectados a él (o la entrada si no tiene ninguno). */
export function stepInput(f: Flow, node: FlowNode, outputs: Record<string, string>, input: string): string {
  const parents = f.edges.filter(e => e.to === node.id).map(e => f.nodes.find(n => n.id === e.from)).filter((n): n is FlowNode => !!n);
  if (!parents.length) return input;
  return parents.map(p => (parents.length > 1 ? `### ${p.label || p.type}\n` : "") + (outputs[p.id] ?? "")).join("\n\n");
}
export function stepSystem(node: FlowNode): string {
  const base = node.type === "herramienta" ? TOOL_PROMPT[node.tool] : "Haz lo que pide la instrucción con el texto que recibes.";
  return `Eres un paso de un flujo automático de Mon Flow. ${base}${node.instruction ? `\nInstrucción de la persona para este paso: ${node.instruction}` : ""}
Responde SOLO con el resultado de este paso, sin saludar ni explicar lo que hiciste. Escribe en español salvo que se pida otro idioma.`;
}
