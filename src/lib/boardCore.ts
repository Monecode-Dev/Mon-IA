// Mon Pizarra: datos, acomodo automático de lo que propone Mon y guardado en este dispositivo.
export type Shape = "note" | "box" | "circle" | "diamond" | "text";
export type BoardColor = "yellow" | "blue" | "green" | "pink" | "purple" | "orange" | "gray";
export const COLORS: BoardColor[] = ["yellow", "blue", "green", "pink", "purple", "orange", "gray"];
export const COLOR_NAMES: Record<BoardColor, string> = { yellow: "Amarillo", blue: "Azul", green: "Verde", pink: "Rosa", purple: "Morado", orange: "Naranja", gray: "Gris" };
export const INK = ["#1f2a44", "#e11d48", "#2563eb", "#16a34a", "#9333ea", "#ea580c"];
export interface BNode { id: string; x: number; y: number; w: number; h: number; text: string; shape: Shape; color: BoardColor }
export interface BEdge { id: string; from: string; to: string; label: string }
export interface BStroke { id: string; pts: number[]; color: string; width: number }
export interface Board { id: string; title: string; nodes: BNode[]; edges: BEdge[]; strokes: BStroke[]; updated: number }
export interface AiNode { id: string; text: string; shape: string; color: string; parent: string }
export interface AiBoard { title?: string; layout?: string; nodes: AiNode[]; edges: { from: string; to: string; label?: string }[] }

export const uid = () => Math.random().toString(36).slice(2, 9);
export function sizeFor(shape: Shape, text = ""): { w: number; h: number } {
  const lines = Math.max(1, Math.ceil(text.length / 22));
  if (shape === "circle") return { w: 140, h: 140 };
  if (shape === "diamond") return { w: 170, h: 120 };
  if (shape === "text") return { w: 220, h: Math.max(44, 22 + lines * 20) };
  if (shape === "box") return { w: 190, h: Math.max(70, 30 + lines * 20) };
  return { w: 180, h: Math.max(110, 40 + lines * 20) };
}
export const newBoard = (title = "Pizarra nueva"): Board => ({ id: uid(), title, nodes: [], edges: [], strokes: [], updated: Date.now() });
const asShape = (s: string): Shape => (["note", "box", "circle", "diamond", "text"].includes(s) ? s as Shape : "note");
const asColor = (c: string): BoardColor => ((COLORS as string[]).includes(c) ? c as BoardColor : "yellow");

/** Convierte la pizarra que propone Mon en notas con posición. origin = dónde poner el centro. */
export function layoutAi(ai: AiBoard, origin = { x: 0, y: 0 }, existing: BNode[] = []): { nodes: BNode[]; edges: BEdge[] } {
  const known = new Map(existing.map(n => [n.id, n]));
  const nodes: BNode[] = ai.nodes.map(n => { const shape = asShape(n.shape); return { id: n.id, x: 0, y: 0, ...sizeFor(shape, n.text), text: n.text, shape, color: asColor(n.color) }; });
  const byId = new Map(nodes.map(n => [n.id, n]));
  const edges: BEdge[] = ai.edges.filter(e => (byId.has(e.from) || known.has(e.from)) && (byId.has(e.to) || known.has(e.to))).map(e => ({ id: uid(), from: e.from, to: e.to, label: e.label ?? "" }));
  const layout = ai.layout ?? "mindmap";
  const place = (n: BNode, cx: number, cy: number) => { n.x = Math.round(cx - n.w / 2); n.y = Math.round(cy - n.h / 2); };
  // Ampliar una pizarra: cada nota nueva va alrededor de su padre (si ya existía) o en una fila debajo.
  if (existing.length) {
    const maxY = Math.max(...existing.map(n => n.y + n.h)); let i = 0;
    const around = new Map<string, number>();
    for (const n of nodes) {
      const p = known.get(ai.nodes.find(a => a.id === n.id)?.parent ?? "") ?? null;
      if (p) { const k = around.get(p.id) ?? 0; around.set(p.id, k + 1); const a = (k * 0.9) + Math.PI / 4; place(n, p.x + p.w / 2 + Math.cos(a) * 280, p.y + p.h / 2 + Math.sin(a) * 220); }
      else { place(n, origin.x + (i % 4) * 230 - 345, maxY + 120 + Math.floor(i / 4) * 170); i++; }
    }
    return { nodes, edges };
  }
  if (layout === "timeline") {
    nodes.forEach((n, i) => place(n, origin.x + (i - (nodes.length - 1) / 2) * 230, origin.y + (i % 2 ? 110 : -110)));
    for (let i = 1; i < nodes.length; i++) if (!edges.some(e => e.from === nodes[i - 1].id && e.to === nodes[i].id)) edges.push({ id: uid(), from: nodes[i - 1].id, to: nodes[i].id, label: "" });
    return { nodes, edges };
  }
  if (layout === "grid") {
    const groups = new Map<BoardColor, BNode[]>();
    for (const n of nodes) groups.set(n.color, [...(groups.get(n.color) ?? []), n]);
    let col = 0; const cols = groups.size;
    for (const list of groups.values()) { list.forEach((n, r) => place(n, origin.x + (col - (cols - 1) / 2) * 230, origin.y - 160 + r * 165)); col++; }
    return { nodes, edges };
  }
  if (layout === "flow") {
    const level = new Map<string, number>(nodes.map(n => [n.id, 0]));
    for (let k = 0; k < nodes.length; k++) for (const e of edges) { if (!byId.has(e.from) || !byId.has(e.to)) continue; const l = (level.get(e.from) ?? 0) + 1; if (l > (level.get(e.to) ?? 0) && l < nodes.length) level.set(e.to, l); }
    const rows = new Map<number, BNode[]>();
    for (const n of nodes) { const l = level.get(n.id) ?? 0; rows.set(l, [...(rows.get(l) ?? []), n]); }
    const depth = Math.max(...rows.keys());
    for (const [l, list] of rows) list.forEach((n, i) => place(n, origin.x + (i - (list.length - 1) / 2) * 230, origin.y + (l - depth / 2) * 180));
    return { nodes, edges };
  }
  // Mapa mental: una idea en el centro y ramas alrededor, repartidas según cuántas hojas tiene cada rama.
  const parent = new Map(ai.nodes.map(n => [n.id, byId.has(n.parent) ? n.parent : ""]));
  const kids = new Map<string, BNode[]>();
  for (const n of nodes) { const p = parent.get(n.id) ?? ""; kids.set(p, [...(kids.get(p) ?? []), n]); }
  const leaves = (id: string, seen = new Set<string>()): number => { if (seen.has(id)) return 1; seen.add(id); const k = kids.get(id) ?? []; return k.length ? k.reduce((a, c) => a + leaves(c.id, seen), 0) : 1; };
  const roots = kids.get("") ?? [];
  const center = roots.length === 1 ? roots[0] : null;
  const ring = (list: BNode[], cx: number, cy: number, a0: number, a1: number, r: number, depth: number, seen: Set<string>) => {
    const total = list.reduce((a, n) => a + leaves(n.id), 0) || 1; let a = a0;
    for (const n of list) {
      if (seen.has(n.id)) continue; seen.add(n.id);
      const span = (a1 - a0) * leaves(n.id) / total; const mid = a + span / 2;
      place(n, cx + Math.cos(mid) * r, cy + Math.sin(mid) * r * 0.8);
      ring(kids.get(n.id) ?? [], cx, cy, a, a + span, r + 250, depth + 1, seen);
      a += span;
    }
  };
  if (center) { place(center, origin.x, origin.y); ring(kids.get(center.id) ?? [], origin.x, origin.y, -Math.PI / 2, Math.PI * 1.5, 280, 1, new Set([center.id])); }
  else ring(roots, origin.x, origin.y, -Math.PI / 2, Math.PI * 1.5, roots.length > 1 ? 260 : 0, 0, new Set());
  for (const n of nodes) if (n.x === 0 && n.y === 0 && n !== center) place(n, origin.x + 400, origin.y); // por si quedó un ciclo
  return { nodes, edges };
}

/** Rectángulo que abarca todo lo que hay en la pizarra. */
export function bounds(b: Pick<Board, "nodes" | "strokes">): { x: number; y: number; w: number; h: number } | null {
  const xs: number[] = [], ys: number[] = [];
  for (const n of b.nodes) { xs.push(n.x, n.x + n.w); ys.push(n.y, n.y + n.h); }
  for (const s of b.strokes) for (let i = 0; i < s.pts.length; i += 2) { xs.push(s.pts[i]); ys.push(s.pts[i + 1]); }
  if (!xs.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Punto del borde de una nota en dirección a otro punto (para que las flechas no entren en la nota). */
export function edgePoint(n: BNode, tx: number, ty: number): [number, number] {
  const cx = n.x + n.w / 2, cy = n.y + n.h / 2; const dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return [cx, cy];
  if (n.shape === "circle") { const r = n.w / 2; const d = Math.hypot(dx, dy); return [cx + dx / d * r, cy + dy / d * r]; }
  const sx = (n.w / 2) / Math.abs(dx || 1e-9), sy = (n.h / 2) / Math.abs(dy || 1e-9);
  const s = n.shape === "diamond" ? 1 / (Math.abs(dx) / (n.w / 2) + Math.abs(dy) / (n.h / 2)) : Math.min(sx, sy);
  return [cx + dx * s, cy + dy * s];
}

/** Lo que se guarda: se limpia por si el almacenamiento trae algo raro. */
export function cleanBoards(raw: unknown): Board[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 50).flatMap(b0 => {
    const b = (b0 ?? {}) as Partial<Board>; if (typeof b.id !== "string") return [];
    const nodes = (Array.isArray(b.nodes) ? b.nodes : []).filter(n => n && typeof n.id === "string" && Number.isFinite(n.x) && Number.isFinite(n.y)).slice(0, 500)
      .map(n => ({ ...n, text: String(n.text ?? "").slice(0, 2000), shape: asShape(String(n.shape)), color: asColor(String(n.color)), w: Math.max(40, Number(n.w) || 160), h: Math.max(30, Number(n.h) || 100) }));
    const ids = new Set(nodes.map(n => n.id));
    const edges = (Array.isArray(b.edges) ? b.edges : []).filter(e => e && ids.has(e.from) && ids.has(e.to)).slice(0, 1000).map(e => ({ id: String(e.id || uid()), from: e.from, to: e.to, label: String(e.label ?? "").slice(0, 60) }));
    const strokes = (Array.isArray(b.strokes) ? b.strokes : []).filter(s => s && Array.isArray(s.pts)).slice(0, 400).map(s => ({ id: String(s.id || uid()), pts: s.pts.filter(Number.isFinite).slice(0, 4000), color: String(s.color || INK[0]).slice(0, 20), width: Math.min(20, Math.max(1, Number(s.width) || 3)) }));
    return [{ id: b.id, title: String(b.title ?? "Pizarra").slice(0, 80) || "Pizarra", nodes, edges, strokes, updated: Number(b.updated) || Date.now() }];
  });
}
const key = (owner: string | null) => `mon-boards:${owner ?? "local"}`;
export function loadBoards(owner: string | null): Board[] { try { return cleanBoards(JSON.parse(localStorage.getItem(key(owner)) || "[]")); } catch { return []; } }
export function saveBoards(owner: string | null, list: Board[]): boolean { try { localStorage.setItem(key(owner), JSON.stringify(list.slice(0, 50))); return true; } catch { return false; } }

/** Simplifica un trazo a mano alzada (quita puntos casi en línea recta) para que pese menos. */
export function simplify(pts: number[], tol = 1.5): number[] {
  if (pts.length <= 4) return pts;
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length - 2; i += 2) {
    const [px, py] = [out[out.length - 2], out[out.length - 1]];
    if (Math.hypot(pts[i] - px, pts[i + 1] - py) >= tol * 2) out.push(pts[i], pts[i + 1]);
  }
  out.push(pts[pts.length - 2], pts[pts.length - 1]);
  return out;
}
