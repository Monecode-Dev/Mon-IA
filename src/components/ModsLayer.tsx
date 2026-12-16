// Mods activos de la persona: pone el tema y los ajustes en toda la app, muestra los paneles al lado del chat
// y lanza los avisos. Todo pasa en este dispositivo.
import { useEffect, useState, type ReactNode } from "react";
import { CheckSquare, Droplets, Minus, NotebookPen, Pause, Play, Plus, RotateCcw, Timer, Trash2, X } from "lucide-react";
import { FONTS, THEME_VARS, useMods, type PanelId } from "../lib/mods";
import { notify } from "../lib/notify";

const PANELS: Record<PanelId, { name: string; icon: ReactNode }> = {
  notas: { name: "Notas rápidas", icon: <NotebookPen size={18}/> },
  pomodoro: { name: "Pomodoro", icon: <Timer size={18}/> },
  tareas: { name: "Tareas", icon: <CheckSquare size={18}/> },
  agua: { name: "Agua del día", icon: <Droplets size={18}/> }
};
const key = (uid: string | null, what: string) => `mon-mod-${what}-${uid ?? "local"}`;
const load = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin espacio */ } };

export default function ModsLayer({ uid }: { uid: string | null }) {
  const { active } = useMods(uid);
  const [open, setOpen] = useState<PanelId | null>(null);
  const themeMod = active.find(m => m.kind === "tema");
  const fontId = active.find(m => m.kind === "fuente")?.tweak;
  const tweaks = active.filter(m => m.kind !== "fuente").map(m => m.tweak).filter(Boolean).join(" ");
  const notices = active.filter(m => m.notice).map(m => `${m.id}|${m.notice!.everyMin}|${m.notice!.text}`).join("\n");
  const panels = active.map(m => m.panel).filter((p): p is PanelId => !!p);

  // Tema: variables de color en la raíz (pisan el modo claro u oscuro mientras el mod esté encendido).
  useEffect(() => {
    const root = document.documentElement;
    if (!themeMod?.theme) return;
    for (const [k, v] of Object.entries(themeMod.theme.vars)) root.style.setProperty(k, v);
    root.style.setProperty("color-scheme", themeMod.theme.scheme);
    root.dataset.modTheme = themeMod.id;
    return () => { THEME_VARS.forEach(k => root.style.removeProperty(k)); root.style.removeProperty("color-scheme"); delete root.dataset.modTheme; };
  }, [themeMod?.id, themeMod?.theme]);
  // Tipografía: una fuente del dispositivo para toda la app.
  useEffect(() => {
    const stack = fontId ? FONTS[fontId] : "";
    if (!stack) return;
    const root = document.documentElement;
    root.style.setProperty("--mod-font", stack); root.dataset.modFont = fontId;
    return () => { root.style.removeProperty("--mod-font"); delete root.dataset.modFont; };
  }, [fontId]);
  // Ajustes: clases en la raíz (mod-compacto, mod-lectura).
  useEffect(() => {
    const list = tweaks.split(" ").filter(Boolean).map(t => `mod-${t}`);
    document.documentElement.classList.add(...list);
    return () => { document.documentElement.classList.remove(...list); };
  }, [tweaks]);
  // Avisos cada cierto tiempo, mientras la app esté abierta.
  useEffect(() => {
    const timers = notices.split("\n").filter(Boolean).map(line => {
      const [, every, text] = line.split("|");
      return setInterval(() => notify({ kind: "info", title: "Mon IA", body: text }), Number(every) * 60_000);
    });
    return () => timers.forEach(clearInterval);
  }, [notices]);
  useEffect(() => { if (open && !panels.includes(open)) setOpen(null); }, [open, panels.join(",")]);

  if (!panels.length) return null;
  return <>
    <div className="mod-dock" aria-label="Paneles de tus mods">
      {panels.map(p => <button key={p} className={`mod-dock-btn${open === p ? " on" : ""}`} title={PANELS[p].name} aria-label={PANELS[p].name} onClick={() => setOpen(open === p ? null : p)}>{PANELS[p].icon}</button>)}
    </div>
    {open && <aside className="mod-panel" aria-label={PANELS[open].name}>
      <div className="row between"><b>{PANELS[open].name}</b><button className="ghost small" onClick={() => setOpen(null)} aria-label="Cerrar panel"><X size={15}/></button></div>
      {open === "notas" && <Notes uid={uid}/>}
      {open === "pomodoro" && <Pomodoro/>}
      {open === "tareas" && <Tasks uid={uid}/>}
      {open === "agua" && <Water uid={uid}/>}
    </aside>}
  </>;
}

function Notes({ uid }: { uid: string | null }) {
  const k = key(uid, "notas");
  const [text, setText] = useState(() => load(k, ""));
  useEffect(() => { const t = setTimeout(() => save(k, text), 300); return () => clearTimeout(t); }, [k, text]);
  return <textarea className="mod-notes" value={text} maxLength={20000} onChange={e => setText(e.target.value)} placeholder="Escribe aquí lo que no quieres olvidar. Se guarda solo en este dispositivo."/>;
}

// El temporizador sigue aunque cierres el panel: el estado vive en el módulo.
const pomo = { mode: "trabajo" as "trabajo" | "descanso", endsAt: 0, left: 25 * 60_000, timer: 0 as ReturnType<typeof setTimeout> | 0 };
const LEN = { trabajo: 25 * 60_000, descanso: 5 * 60_000 };
function Pomodoro() {
  const [, tick] = useState(0);
  useEffect(() => { const iv = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(iv); }, []);
  const running = pomo.endsAt > 0;
  const left = running ? Math.max(0, pomo.endsAt - Date.now()) : pomo.left;
  const start = () => {
    pomo.endsAt = Date.now() + pomo.left;
    pomo.timer = setTimeout(() => {
      const was = pomo.mode; pomo.mode = was === "trabajo" ? "descanso" : "trabajo"; pomo.left = LEN[pomo.mode]; pomo.endsAt = 0;
      notify({ kind: "info", title: "Pomodoro", body: was === "trabajo" ? "Terminaste 25 minutos. Toma 5 de descanso." : "Se acabó el descanso. ¿Seguimos?" });
    }, pomo.left);
    tick(n => n + 1);
  };
  const pause = () => { if (pomo.timer) clearTimeout(pomo.timer); pomo.left = Math.max(0, pomo.endsAt - Date.now()); pomo.endsAt = 0; tick(n => n + 1); };
  const reset = () => { if (pomo.timer) clearTimeout(pomo.timer); pomo.mode = "trabajo"; pomo.left = LEN.trabajo; pomo.endsAt = 0; tick(n => n + 1); };
  const mm = Math.floor(left / 60_000), ss = Math.floor((left % 60_000) / 1000);
  return <div className="mod-pomo">
    <small className="muted">{pomo.mode === "trabajo" ? "Trabajo" : "Descanso"}</small>
    <div className="mod-pomo-time">{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}</div>
    <div className="row">{running ? <button className="secondary small" onClick={pause}><Pause size={14}/> Pausar</button> : <button className="primary small" onClick={start}><Play size={14}/> Empezar</button>}
      <button className="ghost small" onClick={reset}><RotateCcw size={14}/> Reiniciar</button></div>
  </div>;
}

interface Task { id: string; text: string; done: boolean }
function Tasks({ uid }: { uid: string | null }) {
  const k = key(uid, "tareas");
  const [list, setList] = useState<Task[]>(() => { const v = load<unknown>(k, []); return Array.isArray(v) ? (v as Task[]).filter(t => t && typeof t.text === "string").slice(0, 100) : []; });
  const [text, setText] = useState("");
  useEffect(() => save(k, list), [k, list]);
  const add = () => { const t = text.trim(); if (!t) return; setList([...list, { id: Date.now().toString(36), text: t.slice(0, 200), done: false }]); setText(""); };
  return <div className="mod-tasks">
    <form className="row" onSubmit={e => { e.preventDefault(); add(); }}><input value={text} onChange={e => setText(e.target.value)} placeholder="Nueva tarea" maxLength={200}/><button className="primary small" type="submit">Añadir</button></form>
    {!list.length && <p className="tiny muted">No tienes tareas. Se guardan solo en este dispositivo.</p>}
    <ul>{list.map(t => <li key={t.id} className={t.done ? "done" : ""}>
      <label className="check"><input type="checkbox" checked={t.done} onChange={() => setList(list.map(x => x.id === t.id ? { ...x, done: !x.done } : x))}/> {t.text}</label>
      <button className="ghost small" onClick={() => setList(list.filter(x => x.id !== t.id))} aria-label="Quitar tarea"><Trash2 size={13}/></button></li>)}</ul>
    {list.some(t => t.done) && <button className="ghost small" onClick={() => setList(list.filter(t => !t.done))}>Quitar las terminadas</button>}
  </div>;
}

const GOAL = 8;
function Water({ uid }: { uid: string | null }) {
  const k = key(uid, "agua"); const today = new Date().toISOString().slice(0, 10);
  const [n, setN] = useState(() => { const v = load<{ day?: string; n?: number }>(k, {}); return v.day === today && Number.isFinite(v.n) ? Math.max(0, Number(v.n)) : 0; });
  useEffect(() => save(k, { day: today, n }), [k, today, n]);
  return <div className="mod-water">
    <div className="mod-water-glasses" aria-hidden>{Array.from({ length: GOAL }, (_, i) => <i key={i} className={i < n ? "on" : ""}/>)}</div>
    <div className="mod-pomo-time">{n}<small> / {GOAL}</small></div>
    <small className="muted">{n >= GOAL ? "¡Meta cumplida! Buen trabajo." : "Vasos de agua de hoy"}</small>
    <div className="row"><button className="primary small" onClick={() => setN(n + 1)}><Plus size={14}/> Un vaso</button>
      <button className="ghost small" disabled={!n} onClick={() => setN(Math.max(0, n - 1))} aria-label="Quitar un vaso"><Minus size={14}/></button></div>
  </div>;
}
