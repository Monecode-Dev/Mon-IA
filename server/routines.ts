// Mon Rutinas (dentro de Mon Duet): tareas que Mon Duet hace sola a una hora fija (un resumen diario, un aviso, una revisión).
// Viven en users/{uid}/duet/routines. Las corre el servidor: cuando la persona abre Mon IA (cada pocos minutos mientras
// está abierta) y una vez al día con el cron de Vercel, aunque la app esté cerrada.
import { isRepeat, nextDue, parseLocal, validTz, type DuetRepeat } from "./duet.js";

export interface Routine { id: string; text: string; time: string; repeat: DuetRepeat; tz: string; enabled: boolean; nextMs: number; lastRunMs?: number; lastChatId?: string; createdMs: number }
export const ROUTINES_MAX = 10;
export const ROUTINE_TAG = /\[\[\s*rutina\s*:([^\]\n]{0,400})\]\]/gi;
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\r\n\[\]<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
export const routineId = () => Math.random().toString(36).slice(2, 9);

/** «7:30», «07:30», «19:05» → «07:30». */
export function cleanTime(v: unknown): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return "";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}
function repeatFrom(s: string): DuetRepeat | undefined {
  const t = s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (/lunes a viernes|dias habiles|entre semana/.test(t)) return "weekdays";
  if (/cada dia|diari|todos los dias/.test(t)) return "daily";
  if (/cada semana|semanal|todas las semanas|cada lunes|cada martes|cada miercoles|cada jueves|cada viernes|cada sabado|cada domingo/.test(t)) return "weekly";
  if (/cada mes|mensual|todos los meses/.test(t)) return "monthly";
  return undefined;
}
const isoDay = (ms: number, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

/** Primera vez que toca correr: hoy a esa hora si aún no pasó; si no, la siguiente repetición. */
export function firstRun(time: string, repeat: DuetRepeat, tz: string, nowMs: number): number {
  const today = parseLocal(`${isoDay(nowMs, tz)} ${time}`, tz) ?? nowMs + 3600_000;
  let at = today;
  if (repeat === "weekdays") { const wd = new Date(isoDay(nowMs, tz) + "T12:00:00Z").getUTCDay(); if (wd === 0 || wd === 6) at = nextDue(today, "weekdays", tz, nowMs) ?? today; }
  if (at > nowMs) return at;
  return nextDue(today, repeat, tz, nowMs) ?? nowMs + 86400_000;
}
/** Después de correr: la siguiente vez, siempre en el futuro. */
export function afterRun(r: Routine, nowMs: number): number {
  return nextDue(r.nextMs, r.repeat, r.tz, nowMs) ?? firstRun(r.time, r.repeat, r.tz, nowMs + 60_000);
}

export function normalizeRoutines(raw: unknown): Routine[] {
  return (Array.isArray(raw) ? raw : []).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const time = cleanTime(o.time);
    return { id: typeof o.id === "string" && /^[a-z0-9]{4,12}$/.test(o.id) ? o.id : "", text: clean(o.text, 300), time, repeat: isRepeat(o.repeat) ? o.repeat : "daily",
      tz: validTz(o.tz), enabled: o.enabled !== false, nextMs: Number(o.nextMs) || 0, createdMs: Number(o.createdMs) || 0,
      ...(Number(o.lastRunMs) ? { lastRunMs: Number(o.lastRunMs) } : {}), ...(typeof o.lastChatId === "string" && /^[A-Za-z0-9]{10,30}$/.test(o.lastChatId) ? { lastChatId: o.lastChatId } : {}) } as Routine;
  }).filter(r => r.id && r.text && r.time).slice(0, ROUTINES_MAX);
}

/** [[rutina: texto | 07:30 | cada día]] → rutina nueva (o null si no se entiende). */
export function parseRoutineTag(value: string, tz: string, nowMs: number): Routine | null {
  const parts = value.split("|").map(s => s.trim());
  const text = clean(parts[0], 300);
  let time = ""; let repeat: DuetRepeat | undefined;
  for (const p of parts.slice(1)) { time ||= cleanTime(/\d{1,2}:\d{2}/.exec(p)?.[0]); repeat ??= repeatFrom(p); }
  if (!text || !time) return null;
  const rep = repeat ?? "daily";
  return { id: routineId(), text, time, repeat: rep, tz, enabled: true, nextMs: firstRun(time, rep, tz, nowMs), createdMs: nowMs };
}
export const stripRoutineTags = (s: string) => s.replace(ROUTINE_TAG, "").replace(/\n{3,}/g, "\n\n").trimEnd();
export const dueRoutines = (list: Routine[], nowMs: number) => list.filter(r => r.enabled && r.nextMs > 0 && r.nextMs <= nowMs).sort((a, b) => a.nextMs - b.nextMs);

export const ROUTINES_PROMPT = `## Mon Rutinas
La persona puede pedirte cosas que hagas SOLA a una hora fija y que se repitan (por ejemplo: «cada mañana a las 7 hazme un resumen de mis pendientes», «los viernes a las 5 revisa qué me falta de la semana»).
Cuando lo pida, crea la rutina con esta marca al FINAL de tu respuesta, en su propia línea:
[[rutina: lo que harás, escrito como instrucción para ti | HH:MM | cada día]]   (repeticiones: cada día, de lunes a viernes, cada semana, cada mes; la hora es la local de la persona)
Dile con naturalidad cuándo empezará («Listo, cada día a las 7:00 te dejo el resumen en una conversación nueva de Mon Duet»). Máximo ${ROUTINES_MAX} rutinas.
No crees rutinas que manden mensajes a otras personas, compren o borren cosas: las rutinas solo preparan textos para la persona.`;
