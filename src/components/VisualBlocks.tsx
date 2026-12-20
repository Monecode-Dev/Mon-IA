// Hojitas (tarjetas tipo presentación que se pasan una a una) y diagramas (árbol, mapa mental, flujo, línea de tiempo,
// ciclo, comparación, pirámide, conjuntos). Se dibujan con la app a partir de JSON validado: nunca HTML del modelo.
import { useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type TouchEvent } from "react";
import {
  AlertTriangle, ArrowRight, Atom, BarChart3, BatteryCharging, BookOpen, Brain, Bug, Calendar, Camera, Car, CheckCircle2, ChevronLeft, ChevronRight,
  Clock, Cloud, Code2, Copy, Dna, Download, Droplets, Dumbbell, Flag, Flame, FlaskConical, Gamepad2, Globe, GraduationCap, Heart, HeartPulse, HelpCircle,
  Home, Image as ImageIcon, Info, LayoutGrid, Leaf, Lightbulb, ListChecks, Lock, Mail, Map as MapIcon, MessageCircle, Monitor, Moon, Music2, Network, Palette,
  Presentation, Puzzle, Rocket, Search, Settings, ShoppingBag, Smartphone, Sprout, Star, Sun, Target, Trophy, Users, Utensils, Video, Wallet, Workflow, Wrench,
  type LucideIcon
} from "lucide-react";
import { parseDiagram, parseSlides, slidesToMarkdown, treeShape, type DNode, type DiagramSpec, type IconName } from "../lib/visualSpec";
import { looksLikeChart } from "../lib/chartSpec";
import { ChartBlock } from "./ChartBlock";

const ICON: Record<IconName, LucideIcon> = {
  idea: Lightbulb, steps: ListChecks, check: CheckCircle2, warning: AlertTriangle, info: Info, book: BookOpen, code: Code2, computer: Monitor, phone: Smartphone,
  game: Gamepad2, music: Music2, image: ImageIcon, video: Video, chart: BarChart3, money: Wallet, time: Clock, calendar: Calendar, map: MapIcon, home: Home,
  school: GraduationCap, science: FlaskConical, health: HeartPulse, food: Utensils, plant: Sprout, nature: Leaf, tools: Wrench, rocket: Rocket, star: Star,
  heart: Heart, people: Users, chat: MessageCircle, lock: Lock, cloud: Cloud, world: Globe, target: Target, trophy: Trophy, question: HelpCircle,
  settings: Settings, car: Car, camera: Camera, paint: Palette, sport: Dumbbell, shop: ShoppingBag, mail: Mail, search: Search, flag: Flag, puzzle: Puzzle,
  battery: BatteryCharging, fire: Flame, water: Droplets, sun: Sun, moon: Moon, leaf: Leaf, bug: Bug, brain: Brain, dna: Dna, atom: Atom
};
const Ico = ({ name, size = 18 }: { name: IconName | ""; size?: number }) => { const I = name ? ICON[name] : null; return I ? <I size={size} aria-hidden/> : null; };
function download(name: string, blob: Blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
/** Mientras la IA escribe, el JSON llega a medias: se muestra «preparando» en vez de un error. */
const unfinished = (raw: string) => { let d = 0; for (const ch of raw) { if (ch === "{" || ch === "[") d++; else if (ch === "}" || ch === "]") d--; } return d > 0; };
const fileName = (t: string) => (t || "hojitas").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").slice(0, 50);

/** Gráfica o diagrama pequeño dentro de una hojita. */
function MiniVisual({ raw }: { raw: string }) {
  if (parseDiagram(raw)) return <DiagramBlock raw={raw} compact/>;
  if (looksLikeChart(raw)) return <ChartBlock raw={raw}/>;
  return null;
}

/** Imagen de una hojita: si el enlace no carga (inventado, caído o bloqueado), se quita en vez de dejar un icono roto. */
function SlideImg({ src, alt }: { src: string; alt: string }) {
  const [bad, setBad] = useState(false);
  const ok = /^(https:\/\/|\/api\/|data:image\/)/i.test(src);
  if (bad || !ok) return null;
  return <img className="slide-img" src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)}/>;
}

// ───────── Hojitas ─────────
export function SlidesBlock({ raw }: { raw: string }) {
  const s = useMemo(() => parseSlides(raw), [raw]);
  const [i, setI] = useState(0); const [all, setAll] = useState(false); const [busy, setBusy] = useState(false);
  const touch = useRef<number | null>(null);
  if (!s) return <pre className="chart-bad">{unfinished(raw) ? "Preparando hojitas…" : "No se pudieron mostrar las hojitas."}</pre>;
  const n = s.slides.length; const at = Math.min(i, n - 1);
  const go = (d: number) => setI(x => Math.max(0, Math.min(n - 1, x + d)));
  const onKey = (e: KeyboardEvent) => { if (e.key === "ArrowRight") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } };
  const onStart = (e: TouchEvent) => { touch.current = e.touches[0].clientX; };
  const onEnd = (e: TouchEvent) => { if (touch.current === null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); };
  const pptx = async () => { setBusy(true); try { const { exportPptx } = await import("../lib/files"); download(`${fileName(s.title)}.pptx`, await exportPptx(slidesToMarkdown(s), s.title || "Hojitas")); } finally { setBusy(false); } };
  const card = (h: (typeof s.slides)[number], k: number) => <article key={k} className={`slide${h.image ? " has-img" : ""}`} aria-roledescription="hojita" aria-label={`${k + 1} de ${n}`}>
    <div className="slide-head">{h.icon ? <span className="slide-icon"><Ico name={h.icon} size={20}/></span> : <span className="slide-num">{k + 1}</span>}<h4>{h.title || `Paso ${k + 1}`}</h4></div>
    {h.image && <SlideImg src={h.image} alt={h.title}/>}
    {h.text && <p className="slide-text">{h.text}</p>}
    {h.steps.length > 0 && <ol className="slide-steps">{h.steps.map((p, j) => <li key={j}>{p}</li>)}</ol>}
    {h.visual && <MiniVisual raw={h.visual}/>}
    {h.code && <pre className="slide-code"><code>{h.code}</code></pre>}
    {h.tip && <p className="slide-tip"><Lightbulb size={14} aria-hidden/> {h.tip}</p>}
  </article>;
  return <section className="slides-card" tabIndex={0} onKeyDown={onKey} aria-label={s.title || "Hojitas"}>
    <header className="slides-bar"><b><Presentation size={15}/> {s.title || "Hojitas"}</b>
      <span className="row">
        <button className="ghost small" onClick={() => setAll(a => !a)} title={all ? "Ver una por una" : "Ver todas"}>{all ? <Presentation size={14}/> : <LayoutGrid size={14}/>}</button>
        <button className="ghost small" title="Copiar como texto" onClick={() => void navigator.clipboard.writeText(slidesToMarkdown(s))}><Copy size={14}/></button>
        <button className="ghost small" title="Descargar como PowerPoint" disabled={busy} onClick={() => void pptx()}><Download size={14}/></button>
      </span></header>
    {all ? <div className="slides-all">{s.slides.map(card)}</div> : <>
      <div className="slides-progress" aria-hidden><i style={{ width: `${((at + 1) / n) * 100}%` }}/></div>
      <div className="slides-stage" onTouchStart={onStart} onTouchEnd={onEnd}>
        <div className="slides-track" style={{ transform: `translateX(-${at * 100}%)` }}>{s.slides.map((h, k) => <div key={k} className="slides-cell" aria-hidden={k !== at}>{card(h, k)}</div>)}</div>
      </div>
      <footer className="slides-nav">
        <button className="ghost small" onClick={() => go(-1)} disabled={at === 0} aria-label="Anterior"><ChevronLeft size={18}/></button>
        <span className="slides-dots">{s.slides.map((_, k) => <button key={k} className={k === at ? "on" : ""} onClick={() => setI(k)} aria-label={`Ir a la hojita ${k + 1}`}/>)}</span>
        <span className="tiny muted">{at + 1} / {n}</span>
        <button className="ghost small" onClick={() => go(1)} disabled={at === n - 1} aria-label="Siguiente"><ChevronRight size={18}/></button>
      </footer></>}
  </section>;
}

// ───────── Diagramas ─────────
const TITLES: Record<DiagramSpec["type"], [string, LucideIcon]> = {
  tree: ["Árbol de información", Network], mindmap: ["Mapa mental", Brain], flow: ["Diagrama de flujo", Workflow], timeline: ["Línea de tiempo", Clock],
  cycle: ["Ciclo", Network], compare: ["Comparación", LayoutGrid], pyramid: ["Pirámide", Target], venn: ["Conjuntos", Target]
};
const Label = ({ n }: { n: DNode }) => <span className="dg-node-in"><Ico name={n.icon} size={14}/><b>{n.label}</b>{n.note && <small>{n.note}</small>}</span>;

function OrgTree({ n, root }: { n: DNode; root?: boolean }) {
  return <li className={root ? "dg-root" : ""}><span className="dg-node"><Label n={n}/></span>
    {n.children.length > 0 && <ul>{n.children.map((c, i) => <OrgTree key={i} n={c}/>)}</ul>}</li>;
}
function Outline({ n, depth = 0 }: { n: DNode; depth?: number }) {
  return <li className={`dg-out d${Math.min(depth, 3)}`}><span className="dg-node"><Label n={n}/></span>
    {n.children.length > 0 && <ul>{n.children.map((c, i) => <Outline key={i} n={c} depth={depth + 1}/>)}</ul>}</li>;
}
function MindMap({ root }: { root: DNode }) {
  const half = Math.ceil(root.children.length / 2);
  const side = (list: DNode[], dir: "l" | "r") => <div className={`mm-side mm-${dir}`}>{list.map((b, i) => <div key={i} className="mm-branch" style={{ ["--c" as string]: `var(--chart-${((dir === "l" ? i : i + half) % 6) + 1})` }}>
    <span className="mm-b"><Ico name={b.icon} size={14}/>{b.label}</span>
    {b.children.length > 0 && <span className="mm-leaves">{b.children.map((c, j) => <span key={j} className="mm-leaf">{c.label}</span>)}</span>}
    {b.note && <small className="muted">{b.note}</small>}</div>)}</div>;
  return <div className="mindmap">{side(root.children.slice(0, half), "l")}<div className="mm-center"><Ico name={root.icon} size={18}/><b>{root.label}</b>{root.note && <small>{root.note}</small>}</div>{side(root.children.slice(half), "r")}</div>;
}
function Cycle({ d }: { d: DiagramSpec }) {
  const n = d.items.length; const R = 92, cx = 130, cy = 120;
  const pos = (k: number) => { const a = -Math.PI / 2 + (k / n) * Math.PI * 2; return [cx + R * Math.cos(a), cy + R * Math.sin(a)] as const; };
  return <div className="dg-cycle"><svg viewBox="0 0 260 240" role="img" aria-label={d.title || "Ciclo"}>
    <defs><marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="currentColor"/></marker></defs>
    <circle cx={cx} cy={cy} r={R} className="dg-ring"/>
    {d.items.map((_, k) => { const a0 = -Math.PI / 2 + ((k + 0.28) / n) * Math.PI * 2, a1 = -Math.PI / 2 + ((k + 0.72) / n) * Math.PI * 2;
      return <path key={`a${k}`} d={`M${cx + R * Math.cos(a0)},${cy + R * Math.sin(a0)}A${R},${R} 0 0 1 ${cx + R * Math.cos(a1)},${cy + R * Math.sin(a1)}`} className="dg-arc" markerEnd="url(#dg-arrow)"/>; })}
    {d.items.map((_, k) => { const [x, y] = pos(k); return <g key={k}><circle cx={x} cy={y} r={17} style={{ fill: `var(--chart-${(k % 6) + 1})` }}/><text x={x} y={y + 5} textAnchor="middle" className="dg-num">{k + 1}</text></g>; })}
  </svg>
    <ol className="dg-legend">{d.items.map((it, k) => <li key={k}><i style={{ background: `var(--chart-${(k % 6) + 1})` }}>{k + 1}</i><span><b>{it.label}</b>{it.text && <small>{it.text}</small>}</span></li>)}</ol></div>;
}

export function DiagramBlock({ raw, compact }: { raw: string; compact?: boolean }) {
  const d = useMemo(() => parseDiagram(raw), [raw]);
  if (!d) return <pre className="chart-bad">{unfinished(raw) ? "Preparando diagrama…" : "No se pudo dibujar el diagrama."}</pre>;
  const [label, Icon] = TITLES[d.type];
  let body: ReactElement;
  if (d.type === "tree") {
    const sh = treeShape(d.root!);
    body = sh.leaves <= 7 && sh.depth <= 3 ? <div className="dg-org"><ul><OrgTree n={d.root!} root/></ul></div> : <ul className="dg-outline"><Outline n={d.root!}/></ul>;
  } else if (d.type === "mindmap") body = <MindMap root={d.root!}/>;
  else if (d.type === "flow") body = <ol className="dg-flow">{d.items.map((it, k) => <li key={k}><span className="dg-step"><span className="dg-badge">{it.icon ? <Ico name={it.icon} size={14}/> : k + 1}</span><span><b>{it.label}</b>{it.text && <small>{it.text}</small>}</span></span>{k < d.items.length - 1 && <ArrowRight className="dg-arrow" size={16} aria-hidden/>}</li>)}</ol>;
  else if (d.type === "timeline") body = <ol className="dg-time">{d.items.map((it, k) => <li key={k}><span className="dg-dot"/>{it.date && <span className="dg-date">{it.date}</span>}<b>{it.label}</b>{it.text && <small>{it.text}</small>}</li>)}</ol>;
  else if (d.type === "cycle") body = <Cycle d={d}/>;
  else if (d.type === "pyramid") body = <ol className="dg-pyr">{d.items.map((it, k) => <li key={k} style={{ width: `${38 + (62 * (k + 1)) / d.items.length}%`, background: `color-mix(in srgb, var(--chart-${(k % 6) + 1}) 70%, transparent)` }}><b>{it.label}</b>{it.text && <small>{it.text}</small>}</li>)}</ol>;
  else if (d.type === "venn") body = <div className={`dg-venn n${d.columns.length}`}>{d.columns.map((c, k) => <div key={k} className="dg-set" style={{ ["--c" as string]: `var(--chart-${k + 1})` }}><b>{c.title}</b>{c.items.slice(0, 4).map((x, j) => <small key={j}>{x}</small>)}</div>)}{d.overlap && <span className="dg-overlap">{d.overlap}</span>}</div>;
  else body = <div className="dg-compare" style={{ gridTemplateColumns: `repeat(${d.columns.length}, minmax(130px, 1fr))` }}>{d.columns.map((c, k) => <div key={k} className="dg-col" style={{ ["--c" as string]: `var(--chart-${k + 1})` }}><h5><Ico name={c.icon} size={15}/>{c.title}</h5><ul>{c.items.map((x, j) => <li key={j}>{x}</li>)}</ul></div>)}</div>;
  return <figure className={`diagram-card dg-${d.type}${compact ? " compact" : ""}`}>
    {!compact && <figcaption><b><Icon size={15}/> {d.title || label}</b><span className="tiny muted">{label}</span></figcaption>}
    {compact && d.title && <p className="tiny muted dg-ctitle">{d.title}</p>}
    <div className="dg-body">{body}</div>
  </figure>;
}
