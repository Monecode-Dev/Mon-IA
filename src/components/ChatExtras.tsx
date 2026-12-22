// Piezas del chat para los grandes sistemas: historial de pasos, fuentes, memoria, rutinas, trabajo en segundo plano
// y el botón de herramientas (Mon Multiverse).
import { useEffect, useRef, useState } from "react";
import { Blocks, Brain, CalendarClock, ChevronDown, Code2, EyeOff, FlaskConical, Globe, Image as ImageIcon, LayoutGrid, Link2, ListChecks, Network, Newspaper, Scale, Search, Sparkles, Square, Users, Workflow, X, Compass } from "lucide-react";
import Markdown from "./Markdown";
import Mascot from "./Mascot";
import type { ChatMessage, ChatMeta } from "../lib/types";
import { REPEAT_LABEL, fmtTime, type Extension, type Routine } from "../lib/systems";
import type { WorkMode } from "../lib/workMode";

const secs = (ms: number) => (ms < 1000 ? "0 s" : ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);

/** Historial de pasos: qué hizo Mon IA para esta respuesta, en orden. */
export function StepsTrail({ steps }: { steps: NonNullable<ChatMessage["steps"]> }) {
  if (!steps.length) return null;
  return <details className="steps-trail"><summary><ListChecks size={13}/> Cómo lo hizo <span className="muted">· {steps.length} paso{steps.length === 1 ? "" : "s"}</span></summary>
    <ol>{steps.map((s, i) => <li key={i}><span>{s.t}</span><small className="muted">{secs(s.ms)}</small></li>)}</ol>
  </details>;
}

/** Mon Sources: páginas que usó la respuesta (las citas [1], [2] del texto). */
export function SourcesList({ sources }: { sources: NonNullable<ChatMessage["sources"]> }) {
  if (!sources.length) return null;
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  return <div className="sources-list"><div className="sources-head"><Globe size={13}/> Fuentes</div>
    {sources.map(s => <a key={s.n} className="source-card" href={s.url} target="_blank" rel="noopener noreferrer nofollow"><b>[{s.n}]</b><span>{s.title}</span><small className="muted">{host(s.url) || s.title}</small></a>)}
  </div>;
}

/** Mon Memoria: lo que recordó u olvidó con esta respuesta, con «Deshacer». */
export function MemoryChip({ changes, onUndo }: { changes: NonNullable<ChatMessage["memoryChanges"]>; onUndo?: (id: string) => Promise<void> }) {
  const [undone, setUndone] = useState<string[]>([]);
  const added = changes.added.filter(a => !undone.includes(a.id));
  if (!added.length && !changes.removed.length) return null;
  return <div className="memory-chip" role="status"><Brain size={13}/>
    {added.length ? <span>Recordé: {added.map(a => <span key={a.id} className="mem-item">{a.text}{onUndo && <button className="linkish" onClick={() => void onUndo(a.id).then(() => setUndone(u => [...u, a.id])).catch(() => undefined)}>Deshacer</button>}</span>)}</span> : null}
    {changes.removed.length ? <span>Olvidé: {changes.removed.map(r => r.text).join(" · ")}</span> : null}
  </div>;
}

/** Rutinas que Mon Duet creó con esta respuesta. */
export function RoutinesChip({ items }: { items: NonNullable<ChatMessage["routinesAdded"]> }) {
  return <div className="memory-chip routine-chip"><CalendarClock size={13}/>
    <span>Rutina creada: {items.map(r => <span key={r.id} className="mem-item">{r.text} · {REPEAT_LABEL[r.repeat as Routine["repeat"]] ?? r.repeat} a las {r.time}{r.nextMs ? ` (la primera: ${fmtTime(r.nextMs)})` : ""}</span>)}</span>
    <small className="muted">La ves y la pausas en el tablero de Mon Duet.</small></div>;
}

/** ¿Sigue trabajando el servidor? (Una función de Vercel no pasa de 5 minutos: después de eso se da por terminada.) */
export const isWorking = (w?: ChatMeta["working"]) => !!w && Date.now() - Number(w.since || 0) < 330_000 && Date.now() - Number(w.atMs || 0) < 200_000;

/** Mon Background: la respuesta sigue en el servidor aunque la persona haya salido. */
export function WorkingBubble({ working, onStop }: { working: NonNullable<ChatMeta["working"]>; onStop: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  return <div className="message assistant"><div className="avatar"><img src="/brand/mon-ia-mark.webp" alt="" width={30} height={30}/></div>
    <div className="msg-col"><div className="bubble bg-bubble">
      <div className="bg-head"><Mascot kind="chat" size={26} busy/><span><b>Mon sigue trabajando en segundo plano</b> · {working.status || "Escribiendo"} · {secs(Date.now() - working.since)}</span>
        <button className="ghost small" onClick={onStop} title="Detener"><Square size={13}/> Detener</button></div>
      {working.text ? <div className="bg-text"><Markdown text={working.text}/></div> : null}
      <small className="muted">Puedes cerrar la pestaña o ir a otro apartado: la respuesta se guarda sola y te aviso cuando termine.</small>
    </div></div></div>;
}

/** Selector compacto del agente integrado al chat normal. */
export function WorkModeMenu({ value, onChange, disabled = false }: { value: WorkMode; onChange: (mode: WorkMode) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const options: { id: WorkMode; name: string; desc: string }[] = [
    { id: "app", name: "Solo aplicación", desc: "Resuelve dentro de Mon IA con tus conectores (clima, correo, GitHub…), sin herramientas de tu PC ni del navegador." },
    { id: "tools", name: "Aplicación + herramientas", desc: "Además usa los Monlearns disponibles y puede preparar pasos para tu PC o navegador con MonLocal o Mon Chrome." },
    { id: "auto", name: "Automático", desc: "Mon elige entre las herramientas conectadas a este chat. Las acciones en tu PC o navegador requieren activar su módulo y aprobarlas." }
  ];
  const selected = options.find(x => x.id === value) ?? options[0];
  return <div className="model-menu work-mode-menu" ref={ref}>
    <button className="model-btn work-mode-trigger" disabled={disabled} onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open} title={`Modo de trabajo: ${selected.name}`} aria-label={`Modo de trabajo: ${selected.name}`}>
      <Sparkles size={15}/><span>{selected.name}</span><ChevronDown size={13}/>
    </button>
    {open && <div className="model-pop work-mode-pop" role="menu" aria-label="Modo de trabajo">
      <div className="model-group-title">Cómo trabaja Mon</div>
      {options.map(o => <button key={o.id} className={`model-opt${value === o.id ? " on" : ""}`} role="menuitemradio" aria-checked={value === o.id} onClick={() => { onChange(o.id); setOpen(false); }}>
        <span className="mo-text"><b>{o.name}</b><small>{o.desc}</small></span>{value === o.id ? <b aria-hidden="true">✓</b> : null}
      </button>)}
    </div>}
  </div>;
}

export type ToolId = "image" | "artifact" | "sources" | "browser" | "temporary" | "research" | "judge" | "flow" | "graph" | "spaces" | "pulse" | "lab" | "code" | "store";
interface Tool { id: ToolId; icon: React.ReactNode; name: string; desc: string; on: boolean }
/** Mon Multiverse: todas las herramientas de Mon IA en un solo botón dentro del chat. */
export function ToolsMenu({ available, sourcesOn, browseOn = false, tempOn = false, canTemp = false, extensions, onPick, onExtension }: {
  available: Partial<Record<ToolId, boolean>>; sourcesOn: boolean; browseOn?: boolean; tempOn?: boolean; canTemp?: boolean; extensions: Extension[];
  onPick: (id: ToolId) => void; onExtension: (e: Extension) => void;
}) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const tools: Tool[] = ([
    { id: "image", icon: <ImageIcon size={16}/>, name: "Crear imagen", desc: "Con Mon Pics, usando lo que escribiste", on: true },
    { id: "artifact", icon: <Sparkles size={16}/>, name: "Crear app o juego", desc: "Un artefacto que funciona en el chat", on: !!available.artifact },
    { id: "sources", icon: <Globe size={16}/>, name: sourcesOn ? "Búsqueda con fuentes: activada" : "Buscar con fuentes", desc: "Mon busca en la web y cita sus fuentes", on: !!available.sources },
    { id: "browser", icon: <Compass size={16}/>, name: browseOn ? "Navegador: activado" : "Usar el navegador", desc: "Mon abre páginas, hace clic y te cuenta lo que vio", on: !!available.browser },
    { id: "temporary", icon: <EyeOff size={16}/>, name: tempOn ? "Chat temporal: activado" : "Chat temporal", desc: "No se guarda en tu historial ni en tu memoria", on: canTemp },
    { id: "research", icon: <Search size={16}/>, name: "Investigar a fondo", desc: "Informe completo sobre un tema", on: true },
    { id: "judge", icon: <Scale size={16}/>, name: "Juez de ideas", desc: "Varios Mons opinan sobre tu idea", on: true },
    { id: "flow", icon: <Workflow size={16}/>, name: "Mon Flow", desc: "Correr o armar un flujo de pasos", on: !!available.flow },
    { id: "graph", icon: <Network size={16}/>, name: "Mapa de conocimiento", desc: "Tus notas conectadas", on: !!available.graph },
    { id: "spaces", icon: <Users size={16}/>, name: "Espacio compartido", desc: "Trabajar con otras personas y Mon", on: !!available.spaces },
    { id: "pulse", icon: <Newspaper size={16}/>, name: "Mon Pulse", desc: "Lo más reciente de tus temas", on: !!available.pulse },
    { id: "lab", icon: <FlaskConical size={16}/>, name: "Comparar modelos", desc: "Mon Open Lab", on: !!available.lab },
    { id: "code", icon: <Code2 size={16}/>, name: "Mon Code", desc: "Proyectos grandes, GitHub y más", on: true },
    { id: "store", icon: <LayoutGrid size={16}/>, name: "Tienda Mon", desc: "Extensiones, Monlearns y mods", on: !!available.store }
  ] as Tool[]).filter(t => t.on);
  return <div className="model-menu tools-menu" ref={ref}>
    <button className={`tool${sourcesOn || browseOn || tempOn ? " on" : ""}`} onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open} title="Herramientas" aria-label="Herramientas"><Blocks size={18}/></button>
    {open && <div className="model-pop tools-pop" role="menu">
      <div className="model-group-title">Herramientas</div>
      {tools.map(t => <button key={t.id} role="menuitem" className={`model-opt${(t.id === "sources" && sourcesOn) || (t.id === "browser" && browseOn) || (t.id === "temporary" && tempOn) ? " on" : ""}`} onClick={() => { onPick(t.id); setOpen(false); }}>
        {t.icon}<span className="mo-text"><b>{t.name}</b><small>{t.desc}</small></span></button>)}
      {extensions.length > 0 && <><div className="model-group-title">Tus extensiones</div>
        {extensions.map(e => <button key={e.id} role="menuitem" className="model-opt" onClick={() => { onExtension(e); setOpen(false); }}>
          {e.kind === "panel" ? <LayoutGrid size={16}/> : <Link2 size={16}/>}<span className="mo-text"><b>{e.kind === "comando" ? `/${e.command}` : e.name}</b><small>{e.description}</small></span></button>)}</>}
    </div>}
  </div>;
}

/** Panel de una extensión (mini app HTML aislada) al lado del chat. */
export function ExtensionPanel({ ext, onClose }: { ext: Extension; onClose: () => void }) {
  const key = `mon-ext-${ext.id}`;
  const saved = (() => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } })();
  useEffect(() => {
    const f = (e: MessageEvent) => { const d = e.data as { type?: string; value?: unknown }; if (d?.type === "mon-ext-save" && typeof d.value === "string") { try { localStorage.setItem(key, d.value.slice(0, 50_000)); } catch { /* sin espacio */ } } };
    window.addEventListener("message", f); return () => window.removeEventListener("message", f);
  }, [key]);
  const html = `<script>window.monSaved=${JSON.stringify(saved).replace(/</g, "\\u003c")};</script>${ext.html}`;
  return <aside className="ext-panel" aria-label={ext.name}>
    <div className="ext-head"><b>{ext.name}</b><span className="muted tiny">· extensión</span><span className="spacer"/><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={15}/></button></div>
    <iframe title={ext.name} sandbox="allow-scripts allow-modals allow-forms" srcDoc={html}/>
  </aside>;
}
