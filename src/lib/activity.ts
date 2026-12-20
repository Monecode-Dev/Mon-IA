// Actividad de Mon IA (como en Claude Duet): qué está haciendo ahora mismo, en qué paso va y cuánto lleva.
// - Dentro de la app: el indicador «Trabajando» de arriba y la campana muestran cada trabajo en curso.
// - Fuera de la app (pestaña oculta o minimizada): si un trabajo tarda, llega un aviso silencioso «Mon IA está
//   trabajando…» y, al terminar, ese mismo aviso se reemplaza por «terminó», «te necesita» o «algo falló».
// - El título de la pestaña y el ícono de la app instalada muestran si está trabajando o cuántas cosas terminaron.
// Todo vive en este dispositivo.
import { useEffect, useState } from "react";
import { closeSystem, getPrefs, importantUnread, notify, pageHidden, quietNow, showSystem, subscribeNotifs, type NotifCat, type NotifKind } from "./notify";

export interface Job {
  id: string; kind: NotifKind; title: string; step: string; tab?: string; startMs: number;
  /** Abre el trabajo (por ejemplo, la conversación exacta). Si no hay, se abre `tab`. */
  open?: () => void;
  /** Ya se mostró el aviso del sistema «trabajando» (y con qué paso). */
  shown?: string;
}
export interface JobEnd { cat: NotifCat; title: string; body?: string; tab?: string; onlyWhenAway?: boolean }
export interface JobHandle { id: string; step: (text: string) => void; done: (end?: Partial<JobEnd>) => void; needs: (end: Partial<JobEnd>) => void; fail: (end?: Partial<JobEnd>) => void; cancel: () => void }

/** Tras cuántos segundos de trabajo con la app oculta llega el aviso «trabajando». */
export const WORKING_AFTER_MS = 12_000;
let jobs: Job[] = [];
const listeners = new Set<() => void>();
const emit = () => { listeners.forEach(f => f()); refreshTitle(); };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const tagOf = (id: string) => `mon-job-${id}`;
export const getJobs = () => jobs;

/** Empieza un trabajo. Si ya existe uno con ese id, lo actualiza (no lo duplica). */
/** Recorta un título sin partir palabras y con «…» si sobró texto (antes se cortaba a media palabra). */
export function clip(text: string, max = 50): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,.;:¿¡-]+$/, "")}…`;
}
export function startJob(o: { id?: string; kind: NotifKind; title: string; step?: string; tab?: string; open?: () => void; startMs?: number }): JobHandle {
  const id = o.id ?? newId();
  const prev = jobs.find(j => j.id === id);
  const job: Job = { id, kind: o.kind, title: clip(o.title, 90), step: (o.step ?? prev?.step ?? "").slice(0, 120), tab: o.tab, startMs: prev?.startMs ?? o.startMs ?? Date.now(), open: o.open, shown: prev?.shown };
  jobs = prev ? jobs.map(j => j.id === id ? job : j) : [...jobs, job];
  emit(); ensureTimer();
  // Cada trabajo termina una sola vez (después de «listo», un «cancelar» del finally no hace nada).
  let ended = false;
  const end = (cat: NotifCat, e?: Partial<JobEnd>) => { if (ended) return; ended = true; endJob(id, { cat, title: e?.title ?? "", body: e?.body, tab: e?.tab ?? o.tab, onlyWhenAway: e?.onlyWhenAway }); };
  return {
    id,
    step: text => updateJob(id, text),
    done: e => end("done", { title: `${o.title} · listo`, ...e }),
    needs: e => end("needs", e),
    fail: e => end("error", { title: `No se pudo terminar: ${o.title}`, ...e }),
    cancel: () => { if (ended) return; ended = true; endJob(id); },
  };
}
export function updateJob(id: string, step: string) {
  const s = step.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!s || !jobs.some(j => j.id === id && j.step !== s)) return;
  jobs = jobs.map(j => j.id === id ? { ...j, step: s } : j); emit();
}
/** Termina un trabajo. Sin `end` (cancelado) solo se quita, sin aviso. */
export function endJob(id: string, end?: JobEnd) {
  const job = jobs.find(j => j.id === id);
  if (job) { jobs = jobs.filter(j => j.id !== id); emit(); }
  if (end && end.title) notify({ kind: job?.kind ?? "info", cat: end.cat, title: end.title, body: end.body, tab: end.tab ?? job?.tab, onlyWhenAway: end.onlyWhenAway, tag: tagOf(id) });
  else if (job?.shown) void closeSystem(tagOf(id));
}
/**
 * Sincroniza trabajos que vienen de otra parte (por ejemplo, Mínimons o respuestas en segundo plano). Quita los que ya no están, sin aviso.
 * Con `closeGone` en false no se cierra su aviso «trabajando»: lo reemplaza el aviso de «terminó» que manda quien llama (misma etiqueta).
 */
export function syncJobs(prefix: string, list: Array<Omit<Job, "startMs" | "shown" | "step"> & { step?: string; startMs?: number }>, closeGone = true) {
  const want = new Set(list.map(j => j.id));
  const gone = jobs.filter(j => j.id.startsWith(prefix) && !want.has(j.id));
  let changed = gone.length > 0;
  jobs = jobs.filter(j => !(j.id.startsWith(prefix) && !want.has(j.id)));
  for (const j of list) {
    const prev = jobs.find(x => x.id === j.id);
    if (prev && prev.title === j.title && prev.step === (j.step ?? prev.step)) { prev.open = j.open; continue; }
    const next: Job = { ...j, step: j.step ?? prev?.step ?? "", startMs: prev?.startMs ?? j.startMs ?? Date.now(), shown: prev?.shown };
    jobs = prev ? jobs.map(x => x.id === j.id ? next : x) : [...jobs, next];
    changed = true;
  }
  if (closeGone) gone.forEach(j => { if (j.shown) void closeSystem(tagOf(j.id)); });
  if (changed) { emit(); ensureTimer(); }
}

// ── Aviso del sistema «trabajando» mientras la app está oculta ──
let timer: ReturnType<typeof setInterval> | null = null;
function ensureTimer() {
  if (timer || typeof window === "undefined") return;
  timer = setInterval(tick, 3000);
}
function tick() {
  if (!jobs.length) { if (timer) { clearInterval(timer); timer = null; } return; }
  refreshTitle();
  if (!pageHidden() || !getPrefs().working || quietNow()) return;
  const now = Date.now();
  for (const j of jobs) {
    if (now - j.startMs < WORKING_AFTER_MS) continue;
    const text = workingText(j);
    if (j.shown === text) continue;
    j.shown = text;
    void showSystem({ title: "Mon IA está trabajando", body: text, tab: j.tab, tag: tagOf(j.id), silent: true });
  }
}
export const workingText = (j: Pick<Job, "title" | "step">) => j.step && j.step !== j.title ? `${j.title} · ${j.step}` : j.title;
// Al volver a la app se quitan los avisos de «trabajando» (ya los ves en pantalla).
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    refreshTitle();
    if (document.hidden) return;
    for (const j of jobs) if (j.shown) { j.shown = undefined; void closeSystem(tagOf(j.id)); }
  });
  window.addEventListener("focus", () => refreshTitle());
}

// ── Título de la pestaña: «(Trabajando) Mon IA» o «(2) Mon IA» mientras no la miras ──
let baseTitle = "";
const PREFIX = /^\((Trabajando|\d+\+?)\)\s/;
export function titleFor(base: string, hidden: boolean, working: number, unread: number) {
  const clean = base.replace(PREFIX, "");
  if (!hidden) return clean;
  if (unread) return `(${unread > 9 ? "9+" : unread}) ${clean}`;
  if (working) return `(Trabajando) ${clean}`;
  return clean;
}
function refreshTitle() {
  if (typeof document === "undefined" || location.pathname.startsWith("/a/")) return; // las apps publicadas tienen su propio título
  const cur = document.title;
  if (!PREFIX.test(cur) || !baseTitle) baseTitle = cur.replace(PREFIX, "") || "Mon IA";
  const next = titleFor(baseTitle, pageHidden(), jobs.length, importantUnread());
  if (next !== cur) document.title = next;
}
if (typeof window !== "undefined") subscribeNotifs(refreshTitle);

export function useJobs() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return jobs;
}
/** Segundos o minutos que lleva un trabajo, en palabras cortas. */
export const elapsed = (startMs: number, now = Date.now()) => {
  const s = Math.max(0, Math.round((now - startMs) / 1000));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
};
/** ¿La respuesta termina con una pregunta para la persona? (entonces el aviso es «te necesita»). */
export function asksSomething(text: string) {
  const plain = text.replace(/```[\s\S]*?```/g, " ").replace(/[#*_`>\[\]]/g, "").replace(/\s+/g, " ").trim();
  return /[?？]\s*[)"»”']?\s*$/.test(plain.slice(-240));
}
