// Mon Duet proactivo en el cliente: tablero (pendientes y memoria), recordatorios en la campana
// y limpieza de las marcas internas mientras llega la respuesta.
import { useEffect, useState } from "react";
import { call } from "./api";
import { notify } from "./notify";
import type { DuetState, DuetTask } from "./types";

/** Quita las marcas [[pendiente: …]], [[siguiente: …]], etc. (y una marca a medio llegar) del texto visible. */
export function hideDuetTags(text: string): string {
  return text
    .replace(/\[\[\s*(pendiente|recordar|hecho|olvidar|siguiente|canal|rutina|minimon)\s*:[^\]\n]*\]\]/gi, "")
    .replace(/\[\[[^\]\n]*$/, "")
    .replace(/\n{3,}/g, "\n\n").trimEnd();
}

let state: DuetState | null = null;
let loading = false;
let ownerUid: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());

export async function refreshDuet(uid: string | null): Promise<void> {
  if (!uid) { state = null; ownerUid = null; emit(); return; }
  if (loading && ownerUid === uid) return;
  if (ownerUid !== uid) state = null;
  ownerUid = uid; loading = true;
  try { state = await call.duetState(); } catch { /* sin conexión o sin sesión: se queda lo que había */ }
  finally { loading = false; emit(); }
}
export async function duetAction(d: Parameters<typeof call.duetUpdate>[0]): Promise<string | undefined> {
  const r = await call.duetUpdate(d);
  const { createdId, ...rest } = r;
  state = rest; emit();
  return createdId;
}

// Canal elegido para la próxima conversación con Mon Duet («» = general). El servidor lo lee al crear el chat.
const CH_KEY = "mon-duet-channel";
let channel = (() => { try { return localStorage.getItem(CH_KEY) ?? ""; } catch { return ""; } })();
export function setDuetChannel(id: string) {
  channel = id;
  try { if (id) localStorage.setItem(CH_KEY, id); else localStorage.removeItem(CH_KEY); } catch { /* sin almacenamiento */ }
  emit();
}
export function useDuetChannel(): string {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  // Si el canal ya no existe, vuelve a la conversación general.
  return channel && state && !state.channels.some(c => c.id === channel) ? "" : channel;
}
export const REPEAT_TEXT = { daily: "Cada día", weekdays: "Lunes a viernes", weekly: "Cada semana", monthly: "Cada mes" } as const;
/** Mañana a las 9:00 (hora del dispositivo), para «Posponer». */
export function tomorrowNine(now = Date.now()): number { const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.getTime(); }
export function useDuetState(uid: string | null, refreshKey: unknown = 0): DuetState | null {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => { void refreshDuet(uid); }, [uid, refreshKey]);
  return ownerUid === uid ? state : null;
}

const dayKey = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
export const isToday = (ms: number, now = Date.now()) => dayKey(ms) === dayKey(now);
export function fmtDue(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const time = d.toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" });
  if (isToday(ms, now)) return `hoy, ${time}`;
  if (isToday(ms, now + 86_400_000)) return `mañana, ${time}`;
  if (isToday(ms, now - 86_400_000)) return `ayer, ${time}`;
  return `${d.toLocaleDateString("es-GT", { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}
/** Qué tan cargado está el día: según los pendientes de hoy y los vencidos. */
export function dayLoad(tasks: DuetTask[], now = Date.now()): { level: "libre" | "ligero" | "normal" | "cargado"; today: number; overdue: number } {
  const open = tasks.filter(t => !t.done);
  const overdue = open.filter(t => t.dueMs && t.dueMs < now && !isToday(t.dueMs, now)).length;
  const today = open.filter(t => t.dueMs && isToday(t.dueMs, now)).length;
  const n = today + overdue;
  return { level: n === 0 ? "libre" : n <= 2 ? "ligero" : n <= 5 ? "normal" : "cargado", today, overdue };
}

const NOTIFIED = "mon-duet-notified";
const readNotified = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(NOTIFIED) || "{}") as Record<string, number>; } catch { return {}; } };

/**
 * Recordatorios de Mon Duet: cuando llega la hora de un pendiente, avisa en la campana (y en el navegador si la
 * persona lo activó). Funciona mientras Mon IA está abierta; revisa los pendientes cada 5 minutos.
 */
export function useDuetReminders(uid: string | null, enabled: boolean) {
  useEffect(() => {
    if (!uid || !enabled) return;
    let stop = false;
    const timers: number[] = [];
    const check = () => {
      if (stop || !state || ownerUid !== uid) return;
      const now = Date.now();
      const done = readNotified();
      let changed = false;
      for (const t of state.tasks) {
        if (t.done || !t.dueMs || done[t.id] === t.dueMs) continue;
        if (t.dueMs <= now + 30_000) {
          // Solo los que vencieron hace menos de 12 horas; los más viejos se ven en el tablero.
          if (now - t.dueMs < 12 * 3_600_000) notify({ kind: "duet", tab: "duet", title: "Mon Duet te recuerda", body: t.text });
          done[t.id] = t.dueMs; changed = true;
        }
      }
      if (changed) { const keep = new Set(state.tasks.map(t => t.id)); localStorage.setItem(NOTIFIED, JSON.stringify(Object.fromEntries(Object.entries(done).filter(([k]) => keep.has(k))))); }
      // Programa los que vencen en los próximos 5 minutos para avisar a la hora exacta.
      timers.splice(0).forEach(id => window.clearTimeout(id));
      for (const t of state.tasks) if (!t.done && t.dueMs && t.dueMs > now && t.dueMs - now < 300_000) timers.push(window.setTimeout(check, t.dueMs - now + 500));
    };
    listeners.add(check);
    void refreshDuet(uid).then(check);
    const iv = window.setInterval(() => { void refreshDuet(uid).then(check); }, 300_000);
    return () => { stop = true; listeners.delete(check); window.clearInterval(iv); timers.forEach(id => window.clearTimeout(id)); };
  }, [uid, enabled]);
}
