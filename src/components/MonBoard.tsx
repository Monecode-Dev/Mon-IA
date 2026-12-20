// Mon Pizarra: notas, formas, flechas y dibujo libre en un lienzo sin fin. Mon puede armar la pizarra o ampliar una idea.
// Todo se guarda en este dispositivo. Pedirle algo a Mon gasta 1 mensaje del plan.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { ArrowRight, Circle, Copy, Diamond, Download, Eraser, Hand, Maximize, MousePointer2, Pencil, Plus, Redo2, Sparkles, Square, StickyNote, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { post } from "../lib/api";
import { COLORS, COLOR_NAMES, INK, bounds, edgePoint, layoutAi, loadBoards, newBoard, saveBoards, simplify, sizeFor, uid as newId, type AiBoard, type BNode, type Board, type BoardColor, type Shape } from "../lib/boardCore";
import ErrorCard from "./ErrorCard";
import "./monExtra.css";

type Tool = "select" | "hand" | "note" | "box" | "circle" | "diamond" | "text" | "arrow" | "pen" | "erase";
interface View { x: number; y: number; z: number }
const LAYOUTS = [["", "Automático"], ["mindmap", "Mapa mental"], ["flow", "Diagrama de flujo"], ["timeline", "Línea de tiempo"], ["grid", "Lluvia de ideas"]] as const;
const IDEAS = ["Plan para lanzar mi juego en 30 días", "Lluvia de ideas para un video de YouTube", "Cómo funciona una app de mensajería", "Pasos para estudiar para un examen"];
const FILL: Record<BoardColor, string> = { yellow: "#fff3b0", blue: "#cfe4ff", green: "#cdf5d8", pink: "#ffd6e7", purple: "#e3d7ff", orange: "#ffe0c2", gray: "#e6e9f0" };
const clampZ = (z: number) => Math.min(3, Math.max(0.15, z));

export default function MonBoard({ uid, onLogin, onPlans }: { uid: string | null; onLogin: () => void; onPlans: () => void }) {
  const [boards, setBoards] = useState<Board[]>(() => { const l = loadBoards(uid); return l.length ? l : [newBoard("Mi primera pizarra")]; });
  const [curId, setCurId] = useState(() => boards[0].id);
  useEffect(() => { const l = loadBoards(uid); const list = l.length ? l : [newBoard("Mi primera pizarra")]; setBoards(list); setCurId(list[0].id); }, [uid]);
  const board = boards.find(b => b.id === curId) ?? boards[0];
  const [view, setView] = useState<View>({ x: 0, y: 0, z: 1 });
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState<BoardColor>("yellow");
  const [ink, setInk] = useState(INK[0]);
  const [sel, setSel] = useState<{ kind: "node" | "edge"; id: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [draft, setDraft] = useState<number[] | null>(null);
  const [aiOpen, setAiOpen] = useState(false); const [prompt, setPrompt] = useState(""); const [layout, setLayout] = useState("");
  const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [saveFail, setSaveFail] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const past = useRef<Board[]>([]); const future = useRef<Board[]>([]);
  const gesture = useRef<{ mode: "pan" | "drag" | "pen" | "pinch" | null; sx: number; sy: number; vx: number; vy: number; node?: string; ox?: number; oy?: number; moved?: boolean; d0?: number; z0?: number; cx?: number; cy?: number }>({ mode: null, sx: 0, sy: 0, vx: 0, vy: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  // Guardado automático en este dispositivo.
  useEffect(() => { const t = setTimeout(() => setSaveFail(!saveBoards(uid, boards)), 400); return () => clearTimeout(t); }, [boards, uid]);

  const commit = useCallback((fn: (b: Board) => Board, record = true) => {
    setBoards(list => list.map(b => {
      if (b.id !== curId) return b;
      if (record) { past.current.push(b); if (past.current.length > 80) past.current.shift(); future.current = []; }
      return { ...fn(b), updated: Date.now() };
    }));
  }, [curId]);
  const undo = () => { const prev = past.current.pop(); if (!prev) return; future.current.push(board); setBoards(l => l.map(b => b.id === prev.id ? prev : b)); setSel(null); };
  const redo = () => { const next = future.current.pop(); if (!next) return; past.current.push(board); setBoards(l => l.map(b => b.id === next.id ? next : b)); setSel(null); };
  useEffect(() => { past.current = []; future.current = []; setSel(null); setEditing(null); setLinkFrom(null); }, [curId]);

  const toWorld = (cx: number, cy: number) => { const r = stage.current!.getBoundingClientRect(); return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z }; };
  const fit = useCallback((b: Board = board) => {
    const el = stage.current; if (!el) return; const bb = bounds(b); const r = el.getBoundingClientRect();
    if (!bb) { setView({ x: r.width / 2, y: r.height / 2, z: 1 }); return; }
    const z = clampZ(Math.min((r.width - 60) / Math.max(bb.w, 1), (r.height - 60) / Math.max(bb.h, 1), 1.2));
    setView({ z, x: r.width / 2 - (bb.x + bb.w / 2) * z, y: r.height / 2 - (bb.y + bb.h / 2) * z });
  }, [board]);
  useEffect(() => { const t = setTimeout(() => fit(), 30); return () => clearTimeout(t); }, [curId]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoomAt = (factor: number, cx?: number, cy?: number) => setView(v => {
    const r = stage.current?.getBoundingClientRect(); const px = cx ?? (r ? r.width / 2 : 0), py = cy ?? (r ? r.height / 2 : 0);
    const z = clampZ(v.z * factor); return { z, x: px - (px - v.x) * (z / v.z), y: py - (py - v.y) * (z / v.z) };
  });

  // Rueda: Ctrl + rueda acerca o aleja; sin Ctrl, mueve la pizarra.
  useEffect(() => {
    const el = stage.current; if (!el) return;
    const f = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top);
      else setView(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY })); };
    el.addEventListener("wheel", f, { passive: false }); return () => el.removeEventListener("wheel", f);
  }, []);
  // Teclas: Suprimir borra, Ctrl+Z deshace, Ctrl+Y o Ctrl+Mayús+Z rehace.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t.closest("input,textarea,select,[contenteditable]") || !stage.current?.offsetParent) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && sel) { e.preventDefault(); removeSel(); }
      else if (e.key === "Escape") { setSel(null); setLinkFrom(null); setTool("select"); }
    };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  });

  function addNode(shape: Shape, x: number, y: number, text = "") {
    const s = sizeFor(shape, text); const n: BNode = { id: newId(), x: Math.round(x - s.w / 2), y: Math.round(y - s.h / 2), ...s, text, shape, color: shape === "text" ? "gray" : color };
    commit(b => ({ ...b, nodes: [...b.nodes, n] })); setSel({ kind: "node", id: n.id }); setTool("select");
    // Se abre para escribir cuando termina el toque (si no, el navegador le quita el foco al soltar).
    setTimeout(() => setEditing(n.id), 120);
  }
  function removeSel() {
    if (!sel) return;
    if (sel.kind === "node") commit(b => ({ ...b, nodes: b.nodes.filter(n => n.id !== sel.id), edges: b.edges.filter(e => e.from !== sel.id && e.to !== sel.id) }));
    else commit(b => ({ ...b, edges: b.edges.filter(e => e.id !== sel.id) }));
    setSel(null); setEditing(null);
  }
  const selNode = sel?.kind === "node" ? board.nodes.find(n => n.id === sel.id) : undefined;
  const patchNode = (id: string, p: Partial<BNode>, record = true) => commit(b => ({ ...b, nodes: b.nodes.map(n => n.id === id ? { ...n, ...p } : n) }), record);
  function link(a: string, b2: string) { if (a === b2 || board.edges.some(e => e.from === a && e.to === b2)) return; commit(b => ({ ...b, edges: [...b.edges, { id: newId(), from: a, to: b2, label: "" }] })); }

  function eraseAt(wx: number, wy: number) {
    const hit = board.strokes.find(s => { for (let i = 0; i < s.pts.length; i += 2) if (Math.hypot(s.pts[i] - wx, s.pts[i + 1] - wy) < 12 / view.z + s.width) return true; return false; });
    if (hit) commit(b => ({ ...b, strokes: b.strokes.filter(s => s.id !== hit.id) }));
  }

  function onDown(e: RPointerEvent<HTMLDivElement>) {
    if (e.button === 2) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current; const r = stage.current!.getBoundingClientRect();
    if (pointers.current.size === 2) { // dos dedos: acercar y mover
      const [a, b] = [...pointers.current.values()];
      if (g.mode === "pen") setDraft(null);
      Object.assign(g, { mode: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), z0: view.z, vx: view.x, vy: view.y, cx: (a.x + b.x) / 2 - r.left, cy: (a.y + b.y) / 2 - r.top }); return;
    }
    if (pointers.current.size > 2) return;
    const w = toWorld(e.clientX, e.clientY);
    const nodeEl = (e.target as HTMLElement).closest<HTMLElement>("[data-node]"); const nodeId = nodeEl?.dataset.node;
    const edgeId = (e.target as Element).closest?.("[data-edge]")?.getAttribute("data-edge");
    if (editing && nodeId !== editing) setEditing(null);
    if (tool === "pen") { Object.assign(g, { mode: "pen" }); setDraft([w.x, w.y]); return; }
    if (tool === "erase") { if (nodeId) { setSel({ kind: "node", id: nodeId }); commit(b => ({ ...b, nodes: b.nodes.filter(n => n.id !== nodeId), edges: b.edges.filter(x => x.from !== nodeId && x.to !== nodeId) })); } else if (edgeId) commit(b => ({ ...b, edges: b.edges.filter(x => x.id !== edgeId) })); else eraseAt(w.x, w.y); return; }
    if (tool === "arrow") { if (nodeId) { if (linkFrom) { link(linkFrom, nodeId); setLinkFrom(null); } else setLinkFrom(nodeId); } else setLinkFrom(null); return; }
    if (tool === "note" || tool === "box" || tool === "circle" || tool === "diamond" || tool === "text") { e.preventDefault(); addNode(tool, w.x, w.y); return; }
    if (tool === "select" && nodeId) {
      const n = board.nodes.find(x => x.id === nodeId)!;
      if (editing === nodeId) return;
      const wasSel = sel?.kind === "node" && sel.id === nodeId;
      setSel({ kind: "node", id: nodeId });
      Object.assign(g, { mode: "drag", node: nodeId, ox: w.x - n.x, oy: w.y - n.y, sx: e.clientX, sy: e.clientY, moved: false, wasSel }); return;
    }
    if (tool === "select" && edgeId) { setSel({ kind: "edge", id: edgeId }); return; }
    setSel(null); Object.assign(g, { mode: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y });
  }
  const dragBase = useRef<Board | null>(null);
  function onMove(e: RPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g.mode === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]; const r = stage.current!.getBoundingClientRect();
      const z = clampZ((g.z0 ?? 1) * Math.hypot(a.x - b.x, a.y - b.y) / (g.d0 || 1));
      const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
      setView({ z, x: cx - ((g.cx ?? 0) - g.vx) * (z / (g.z0 ?? 1)), y: cy - ((g.cy ?? 0) - g.vy) * (z / (g.z0 ?? 1)) }); return;
    }
    if (g.mode === "pan") setView(v => ({ ...v, x: g.vx + e.clientX - g.sx, y: g.vy + e.clientY - g.sy }));
    else if (g.mode === "pen") { const w = toWorld(e.clientX, e.clientY); setDraft(d => d ? [...d, Math.round(w.x * 10) / 10, Math.round(w.y * 10) / 10] : d); }
    else if (g.mode === "drag" && g.node) {
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 4) return;
      if (!g.moved) { g.moved = true; dragBase.current = board; }
      const w = toWorld(e.clientX, e.clientY); patchNode(g.node, { x: Math.round(w.x - (g.ox ?? 0)), y: Math.round(w.y - (g.oy ?? 0)) }, false);
    }
  }
  function onUp(e: RPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g.mode === "pinch") { if (pointers.current.size < 2) g.mode = null; return; }
    if (g.mode === "pen" && draft && draft.length >= 4) { const pts = simplify(draft); commit(b => ({ ...b, strokes: [...b.strokes, { id: newId(), pts, color: ink, width: 3 }] })); }
    if (g.mode === "pen") setDraft(null);
    if (g.mode === "drag") {
      if (g.moved && dragBase.current) { past.current.push(dragBase.current); future.current = []; dragBase.current = null; }
      else if ((g as { wasSel?: boolean }).wasSel && g.node) { const id = g.node; setTimeout(() => setEditing(id), 60); } // tocar de nuevo una nota seleccionada = escribir
    }
    g.mode = null;
  }

  async function askMon(kind: "board" | "boardMore", text: string) {
    if (!uid) { onLogin(); return; }
    setBusy(kind === "board" ? "Mon está armando tu pizarra…" : "Mon está pensando más ideas…"); setError(null);
    try {
      const hint = layout ? ` (usa el formato ${LAYOUTS.find(l => l[0] === layout)?.[1]})` : "";
      const r = await post<{ result: AiBoard }>("monCanvas", kind === "board" ? { kind, prompt: text + hint } : { kind, prompt: text, nodes: board.nodes.map(n => ({ id: n.id, text: n.text })) });
      const ai = r.result; const bb = bounds(board);
      const origin = kind === "board" && bb ? { x: bb.x + bb.w + 700, y: bb.y + bb.h / 2 } : { x: 0, y: 0 };
      const placed = layoutAi(ai, origin, kind === "boardMore" ? board.nodes : []);
      const next: Board = { ...board, title: board.nodes.length || !ai.title ? board.title : ai.title, nodes: [...board.nodes, ...placed.nodes], edges: [...board.edges, ...placed.edges] };
      commit(() => next); setAiOpen(false); setPrompt(""); setTimeout(() => fit(next), 40);
    } catch (e) { setError(e); } finally { setBusy(""); }
  }

  function exportPng() {
    const bb = bounds(board); if (!bb) return;
    const pad = 40, scale = Math.min(2, 4000 / Math.max(bb.w + pad * 2, bb.h + pad * 2));
    const c = document.createElement("canvas"); c.width = Math.ceil((bb.w + pad * 2) * scale); c.height = Math.ceil((bb.h + pad * 2) * scale);
    const g = c.getContext("2d")!; g.scale(scale, scale); g.translate(pad - bb.x, pad - bb.y);
    g.fillStyle = "#ffffff"; g.fillRect(bb.x - pad, bb.y - pad, bb.w + pad * 2, bb.h + pad * 2);
    g.strokeStyle = "#55627f"; g.fillStyle = "#55627f"; g.lineWidth = 2;
    for (const e of board.edges) { const a = board.nodes.find(n => n.id === e.from), b = board.nodes.find(n => n.id === e.to); if (!a || !b) continue;
      const [x1, y1] = edgePoint(a, b.x + b.w / 2, b.y + b.h / 2), [x2, y2] = edgePoint(b, a.x + a.w / 2, a.y + a.h / 2);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); const ang = Math.atan2(y2 - y1, x2 - x1);
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - 12 * Math.cos(ang - 0.4), y2 - 12 * Math.sin(ang - 0.4)); g.lineTo(x2 - 12 * Math.cos(ang + 0.4), y2 - 12 * Math.sin(ang + 0.4)); g.fill(); }
    for (const s of board.strokes) { g.strokeStyle = s.color; g.lineWidth = s.width; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); for (let i = 0; i < s.pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, s.pts[i], s.pts[i + 1]); g.stroke(); }
    for (const n of board.nodes) {
      g.fillStyle = n.shape === "text" ? "transparent" : FILL[n.color]; g.strokeStyle = "#1a2b5a33"; g.lineWidth = 1.5; g.beginPath();
      if (n.shape === "circle") g.ellipse(n.x + n.w / 2, n.y + n.h / 2, n.w / 2, n.h / 2, 0, 0, Math.PI * 2);
      else if (n.shape === "diamond") { g.moveTo(n.x + n.w / 2, n.y); g.lineTo(n.x + n.w, n.y + n.h / 2); g.lineTo(n.x + n.w / 2, n.y + n.h); g.lineTo(n.x, n.y + n.h / 2); g.closePath(); }
      else g.roundRect(n.x, n.y, n.w, n.h, n.shape === "note" ? 6 : 14);
      if (n.shape !== "text") { g.fill(); g.stroke(); }
      g.fillStyle = "#1f2a44"; g.font = `${n.shape === "text" ? 600 : 500} 15px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      const maxW = n.w * (n.shape === "diamond" || n.shape === "circle" ? 0.62 : 0.86); const lines: string[] = []; let line = "";
      for (const word of n.text.split(/\s+/)) { const t = line ? `${line} ${word}` : word; if (g.measureText(t).width > maxW && line) { lines.push(line); line = word; } else line = t; }
      if (line) lines.push(line);
      lines.slice(0, 8).forEach((l, i) => g.fillText(l, n.x + n.w / 2, n.y + n.h / 2 + (i - (Math.min(lines.length, 8) - 1) / 2) * 19));
    }
    c.toBlob(b => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${board.title.replace(/[^\wáéíóúñ -]+/gi, "").trim() || "pizarra"}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }, "image/png");
  }

  const nodeMap = useMemo(() => new Map(board.nodes.map(n => [n.id, n])), [board.nodes]);
  const tools: [Tool, React.ReactNode, string][] = [["select", <MousePointer2 size={17}/>, "Seleccionar y mover"], ["hand", <Hand size={17}/>, "Mover la pizarra"], ["note", <StickyNote size={17}/>, "Nota"], ["box", <Square size={17}/>, "Cuadro"], ["circle", <Circle size={17}/>, "Círculo"], ["diamond", <Diamond size={17}/>, "Rombo (decisión)"], ["text", <Type size={17}/>, "Texto"], ["arrow", <ArrowRight size={17}/>, "Flecha: toca una nota y luego otra"], ["pen", <Pencil size={17}/>, "Dibujar"], ["erase", <Eraser size={17}/>, "Borrador"]];
  const hint = tool === "arrow" ? (linkFrom ? "Ahora toca la nota a la que va la flecha." : "Toca la nota de donde sale la flecha.") : tool === "pen" ? "Dibuja con el dedo o el ratón." : tool === "erase" ? "Toca lo que quieras borrar." : ["note", "box", "circle", "diamond", "text"].includes(tool) ? "Toca la pizarra donde quieras ponerlo." : "";

  return <section className="board-view">
    <div className="board-top">
      <select className="mini-select" value={board.id} onChange={e => setCurId(e.target.value)} aria-label="Elegir pizarra">{boards.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}</select>
      <input className="board-title" value={board.title} maxLength={80} onChange={e => commit(b => ({ ...b, title: e.target.value }), false)} aria-label="Nombre de la pizarra"/>
      <span className="spacer"/>
      <button className="ghost small" onClick={() => { const b = newBoard(); setBoards(l => [b, ...l]); setCurId(b.id); }} title="Pizarra nueva" aria-label="Pizarra nueva"><Plus size={16}/></button>
      <button className="ghost small" onClick={exportPng} disabled={!board.nodes.length && !board.strokes.length} title="Descargar como imagen" aria-label="Descargar como imagen"><Download size={16}/></button>
      <button className="ghost small" onClick={() => { if (!confirm(`¿Borrar la pizarra «${board.title}»? No se puede deshacer.`)) return; const rest = boards.filter(b => b.id !== board.id); const list = rest.length ? rest : [newBoard()]; setBoards(list); setCurId(list[0].id); }} title="Borrar pizarra" aria-label="Borrar pizarra"><Trash2 size={16}/></button>
      <button className="primary small" onClick={() => setAiOpen(true)} aria-label="Mon arma la pizarra" title="Mon arma la pizarra"><Sparkles size={15}/> <span>Mon arma</span></button>
    </div>
    <div ref={stage} className={`board-stage tool-${tool}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onDoubleClick={e => { if (tool !== "select") return; const id = (e.target as HTMLElement).closest<HTMLElement>("[data-node]")?.dataset.node; if (id) setEditing(id); else { const w = toWorld(e.clientX, e.clientY); addNode("note", w.x, w.y); } }}>
      <div className="board-world" style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.z})` }}>
        <svg className="board-svg" width="1" height="1" aria-hidden>
          <defs><marker id="mb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="be-head"/></marker></defs>
          {board.edges.map(e => { const a = nodeMap.get(e.from), b = nodeMap.get(e.to); if (!a || !b) return null;
            const [x1, y1] = edgePoint(a, b.x + b.w / 2, b.y + b.h / 2), [x2, y2] = edgePoint(b, a.x + a.w / 2, a.y + a.h / 2);
            return <g key={e.id} data-edge={e.id} className={sel?.kind === "edge" && sel.id === e.id ? "be on" : "be"}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="be-hit"/><line x1={x1} y1={y1} x2={x2} y2={y2} className="be-line" markerEnd="url(#mb-arrow)"/>
              {e.label && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle" className="be-label">{e.label}</text>}</g>; })}
          {board.strokes.map(s => <polyline key={s.id} points={s.pts.join(" ")} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round"/>)}
          {draft && <polyline points={draft.join(" ")} fill="none" stroke={ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"/>}
        </svg>
        {board.nodes.map(n => <div key={n.id} data-node={n.id} className={`bn s-${n.shape} c-${n.color}${sel?.kind === "node" && sel.id === n.id ? " on" : ""}${linkFrom === n.id ? " link" : ""}`}
          style={{ left: n.x, top: n.y, width: n.w, height: n.h }}>
          {editing === n.id ? <textarea autoFocus defaultValue={n.text} aria-label="Texto de la nota" onPointerDown={e => e.stopPropagation()}
              onBlur={e => { const t = e.target.value.slice(0, 2000); if (t !== n.text) patchNode(n.id, { text: t, ...(t.length > n.text.length + 20 ? { h: Math.max(n.h, sizeFor(n.shape, t).h) } : {}) }); setEditing(null); }}
              onKeyDown={e => { if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) (e.target as HTMLTextAreaElement).blur(); }}/>
            : <span>{n.text || <i className="bn-empty">Escribe aquí</i>}</span>}
        </div>)}
      </div>
      {!board.nodes.length && !board.strokes.length && <div className="board-empty"><StickyNote size={26}/><b>Tu pizarra está vacía</b>
        <span className="muted">Elige una herramienta abajo y toca la pizarra, o pídele a Mon que la arme por ti.</span>
        <button className="secondary small" onClick={e => { e.stopPropagation(); setAiOpen(true); }} onPointerDown={e => e.stopPropagation()}><Sparkles size={14}/> Que Mon la arme</button></div>}
      {hint && <div className="board-hint" role="status">{hint}</div>}
      <div className="board-zoom" onPointerDown={e => e.stopPropagation()}>
        <button className="ghost small" onClick={() => zoomAt(1 / 1.2)} aria-label="Alejar"><ZoomOut size={16}/></button>
        <button className="ghost small zoom-pct" onClick={() => fit()} title="Ver todo">{Math.round(view.z * 100)}%</button>
        <button className="ghost small" onClick={() => zoomAt(1.2)} aria-label="Acercar"><ZoomIn size={16}/></button>
        <button className="ghost small" onClick={() => fit()} aria-label="Ver todo" title="Ver todo"><Maximize size={15}/></button>
      </div>
    </div>
    <div className="board-tools" role="toolbar" aria-label="Herramientas de la pizarra">
      {selNode ? <>
        <span className="board-sel-label tiny muted">Nota:</span>
        {COLORS.map(c => <button key={c} className={`swatch c-${c}${selNode.color === c ? " on" : ""}`} onClick={() => patchNode(selNode.id, { color: c })} aria-label={`Color ${COLOR_NAMES[c]}`} title={COLOR_NAMES[c]}/>)}
        <select className="mini-select" value={selNode.shape} onChange={e => { const shape = e.target.value as Shape; patchNode(selNode.id, { shape, ...sizeFor(shape, selNode.text) }); }} aria-label="Forma">
          <option value="note">Nota</option><option value="box">Cuadro</option><option value="circle">Círculo</option><option value="diamond">Rombo</option><option value="text">Texto</option></select>
        <button className="ghost small" onClick={() => setEditing(selNode.id)} title="Escribir" aria-label="Escribir en la nota"><Type size={16}/></button>
        <button className="ghost small" onClick={() => { const c = { ...selNode, id: newId(), x: selNode.x + 30, y: selNode.y + 30 }; commit(b => ({ ...b, nodes: [...b.nodes, c] })); setSel({ kind: "node", id: c.id }); }} title="Duplicar" aria-label="Duplicar"><Copy size={16}/></button>
        <button className="ghost small" onClick={() => void askMon("boardMore", `Amplía la idea «${selNode.text}» con ideas que salgan de ella (usa parent = ${selNode.id}).`)} disabled={!!busy} title="Mon amplía esta idea"><Sparkles size={16}/> <span className="hide-narrow">Ampliar</span></button>
        <button className="ghost small" onClick={removeSel} title="Borrar" aria-label="Borrar la nota"><Trash2 size={16}/></button>
        <button className="ghost small" onClick={() => setSel(null)} aria-label="Listo"><X size={16}/></button>
      </> : sel?.kind === "edge" ? <>
        <span className="board-sel-label tiny muted">Flecha:</span>
        <input className="board-edge-label" placeholder="Texto de la flecha" maxLength={60} defaultValue={board.edges.find(e => e.id === sel.id)?.label ?? ""} key={sel.id}
          onBlur={e => { const label = e.target.value; commit(b => ({ ...b, edges: b.edges.map(x => x.id === sel.id ? { ...x, label } : x) })); }}/>
        <button className="ghost small" onClick={removeSel} aria-label="Borrar la flecha"><Trash2 size={16}/></button>
        <button className="ghost small" onClick={() => setSel(null)} aria-label="Listo"><X size={16}/></button>
      </> : <>
        {tools.map(([t, icon, label]) => <button key={t} className={`ghost small tool-btn${tool === t ? " on" : ""}`} onClick={() => { setTool(t); setLinkFrom(null); }} aria-label={label} title={label} aria-pressed={tool === t}>{icon}</button>)}
        <span className="tool-sep"/>
        {tool === "pen" ? INK.map(c => <button key={c} className={`swatch ink${ink === c ? " on" : ""}`} style={{ background: c }} onClick={() => setInk(c)} aria-label="Color del lápiz"/>)
          : COLORS.slice(0, 6).map(c => <button key={c} className={`swatch c-${c}${color === c ? " on" : ""}`} onClick={() => setColor(c)} aria-label={`Color ${COLOR_NAMES[c]} para lo nuevo`} title={COLOR_NAMES[c]}/>)}
        <span className="tool-sep"/>
        <button className="ghost small" onClick={undo} disabled={!past.current.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={16}/></button>
        <button className="ghost small" onClick={redo} disabled={!future.current.length} aria-label="Rehacer" title="Rehacer (Ctrl+Y)"><Redo2 size={16}/></button>
      </>}
    </div>
    {saveFail && <p className="board-warn tiny">No hay espacio para guardar más en este dispositivo. Borra pizarras viejas o descárgalas como imagen.</p>}
    {busy && <div className="board-busy" role="status"><span className="spin-dot"/> {busy}</div>}
    {error ? <div className="board-error"><ErrorCard error={error} onClose={() => setError(null)} compact onLogin={onLogin} onPlans={onPlans}/></div> : null}
    {aiOpen && <div className="modal-wrap" onClick={() => !busy && setAiOpen(false)}><div className="modal board-ai" onClick={e => e.stopPropagation()} role="dialog" aria-label="Mon arma tu pizarra">
      <div className="row between"><h3><Sparkles size={16}/> Mon arma tu pizarra</h3><button className="ghost small" onClick={() => setAiOpen(false)} aria-label="Cerrar"><X size={16}/></button></div>
      <p className="muted tiny">Describe el tema o pega tus apuntes. Mon lo convierte en notas conectadas{board.nodes.length ? " al lado de lo que ya tienes" : ""}. Gasta 1 mensaje de tu plan.</p>
      <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={4} maxLength={2000} placeholder="Ejemplo: plan para lanzar mi juego en 30 días" autoFocus/>
      <div className="board-chips">{LAYOUTS.map(([id, name]) => <button key={id} className={`chip${layout === id ? " on" : ""}`} onClick={() => setLayout(id)}>{name}</button>)}</div>
      {!prompt && <div className="board-chips">{IDEAS.map(i => <button key={i} className="chip idea" onClick={() => setPrompt(i)}>{i}</button>)}</div>}
      <button className="primary full" disabled={!prompt.trim() || !!busy} onClick={() => void askMon("board", prompt.trim())}>{busy ? busy : uid ? <><Sparkles size={15}/> Armar la pizarra</> : "Inicia sesión para pedírselo a Mon"}</button>
    </div></div>}
  </section>;
}
