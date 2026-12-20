// Notificaciones de Mon IA: lista en la campana, avisos flotantes dentro de la app y notificaciones del navegador
// (solo si la persona las activa). Todo vive en este dispositivo; no se envía nada a ningún servidor.
// Cada aviso tiene un tipo (como en Claude Duet): terminé, te necesito, algo falló o novedades. La persona elige
// cuáles quiere recibir, con o sin sonido y vibración, y puede pausarlos un rato («No molestar»).
import { useEffect, useState } from "react";

export type NotifKind = "aviso" | "reply" | "code" | "pics" | "stickys" | "support" | "duet" | "info";
/** done: terminó algo · needs: te necesita (una pregunta o algo que revisar) · error: algo falló · news: avisos y novedades. */
export type NotifCat = "done" | "needs" | "error" | "news";
export interface Notif { id: string; kind: NotifKind; cat?: NotifCat; title: string; body: string; atMs: number; read: boolean; tab?: string }
interface Toast { id: string; kind: NotifKind; cat: NotifCat; title: string; body: string; tab?: string }

export interface NotifPrefs { working: boolean; done: boolean; needs: boolean; error: boolean; news: boolean; sound: boolean; vibrate: boolean; quietUntil: number }
export const DEFAULT_PREFS: NotifPrefs = { working: true, done: true, needs: true, error: true, news: true, sound: true, vibrate: true, quietUntil: 0 };

const KEY = "mon-notifs";
const PREF = "mon-notif-browser";
const PREFS = "mon-notif-prefs";
const MAX = 40;
const read = (): Notif[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.slice(0, MAX) : []; } catch { return []; } };
const readPrefs = (): NotifPrefs => { try { const v = JSON.parse(localStorage.getItem(PREFS) || "{}") as Partial<NotifPrefs>; return { ...DEFAULT_PREFS, ...(v && typeof v === "object" ? v : {}) }; } catch { return { ...DEFAULT_PREFS }; } };
let list: Notif[] = typeof localStorage !== "undefined" ? read() : [];
let prefs: NotifPrefs = typeof localStorage !== "undefined" ? readPrefs() : { ...DEFAULT_PREFS };
let toasts: Toast[] = [];
/** Apartado que la persona tiene abierto (lo pone App). Si algo termina justo ahí, no hace falta un aviso flotante. */
let currentTab = "";
const listeners = new Set<() => void>();
const emit = () => { listeners.forEach(f => f()); updateBadge(); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* sin espacio: se ignora */ } };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function subscribeNotifs(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }
export function setCurrentTab(tab: string) { currentTab = tab; }
export const getCurrentTab = () => currentTab;
export const getPrefs = () => prefs;
export function setPrefs(p: Partial<NotifPrefs>) { prefs = { ...prefs, ...p }; try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* sin espacio */ } emit(); }
/** «No molestar» activo: no hay avisos flotantes ni del sistema (la campana sigue guardando todo). */
export const quietNow = () => prefs.quietUntil > Date.now();
/** Tipo por defecto según de dónde viene el aviso. */
export const catOf = (kind: NotifKind): NotifCat => kind === "aviso" || kind === "info" ? "news" : "done";

export const browserSupported = () => typeof window !== "undefined" && "Notification" in window;
/** La persona activó las notificaciones del navegador en este dispositivo y el navegador dio permiso. */
export const browserEnabled = () => browserSupported() && Notification.permission === "granted" && localStorage.getItem(PREF) !== "off";
export const pageHidden = () => typeof document !== "undefined" && (document.hidden || !document.hasFocus());

/** Pide permiso (debe llamarse al pulsar un botón). Devuelve si quedaron activadas. */
export async function enableBrowserNotifications(): Promise<boolean> {
  if (!browserSupported()) return false;
  let perm = Notification.permission;
  if (perm === "default") perm = await Notification.requestPermission();
  localStorage.setItem(PREF, perm === "granted" ? "on" : "off");
  emit();
  return perm === "granted";
}
export function disableBrowserNotifications() { localStorage.setItem(PREF, "off"); emit(); }

/** Notificación del sistema. Con la misma etiqueta (tag) reemplaza a la anterior, como el aviso de «trabajando» al terminar. */
export async function showSystem(n: { title: string; body: string; tab?: string; tag: string; silent?: boolean; sticky?: boolean }) {
  if (!browserEnabled()) return;
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body: n.body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: n.tag, data: { tab: n.tab ?? "" },
    silent: !!n.silent || !prefs.sound, ...(n.silent ? {} : { renotify: true }), ...(n.sticky ? { requireInteraction: true } : {}),
    ...(!n.silent && prefs.vibrate ? { vibrate: [80, 50, 80] } : {}),
  };
  try {
    // En Android, «new Notification» no funciona: se usa el service worker si está registrado.
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) { await reg.showNotification(n.title, options); return; }
    const x = new Notification(n.title, options);
    x.onclick = () => { window.focus(); if (n.tab) window.dispatchEvent(new CustomEvent("mon-open-tab", { detail: n.tab })); x.close(); };
  } catch { /* el navegador no la mostró: queda en la campana */ }
}
/** Cierra las notificaciones del sistema con esa etiqueta (o las que empiecen así, si termina en «*»). */
export async function closeSystem(tag: string) {
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (!reg?.getNotifications) return;
    const all = await reg.getNotifications();
    all.filter(x => tag.endsWith("*") ? x.tag.startsWith(tag.slice(0, -1)) : x.tag === tag).forEach(x => x.close());
  } catch { /* nada que cerrar */ }
}

// Sonido corto hecho con el navegador (sin archivos): dos notas al terminar, tres más altas si te necesita, dos graves si falló.
let audio: AudioContext | null = null;
export function chime(cat: NotifCat, force = false) {
  if ((!prefs.sound && !force) || typeof window === "undefined") return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = audio ?? new AC(); audio = ctx;
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    const notes = cat === "needs" ? [660, 880, 990] : cat === "error" ? [330, 262] : [660, 990];
    const t0 = ctx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t = t0 + i * 0.12;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.25);
    });
  } catch { /* sin audio */ }
}
function buzz(cat: NotifCat) {
  if (!prefs.vibrate || cat === "news" || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try { navigator.vibrate(cat === "needs" ? [70, 50, 70, 50, 70] : [60, 40, 60]); } catch { /* sin vibración */ }
}

/** Lo que terminó, te necesita o falló y no has visto (para el número del ícono y de la pestaña). */
export const importantUnread = () => list.filter(x => !x.read && x.cat && x.cat !== "news").length;
function updateBadge() {
  if (typeof navigator === "undefined") return;
  const n = importantUnread();
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try { if (n && nav.setAppBadge) void nav.setAppBadge(n).catch(() => undefined); else if (!n && nav.clearAppBadge) void nav.clearAppBadge().catch(() => undefined); } catch { /* no soportado */ }
}

/**
 * Agrega una notificación.
 * - `onlyWhenHidden`: solo si la persona no está mirando la app.
 * - `onlyWhenAway`: solo si no está mirando la app o está en otro apartado (por ejemplo, la respuesta del chat llega mientras está en Mon Pics).
 * - Si algo termina en el apartado que tienes abierto, se guarda en la campana ya leído y sin aviso flotante.
 * - `tag`: etiqueta de la notificación del sistema (reemplaza la de «trabajando» del mismo trabajo).
 */
export function notify(n: { kind: NotifKind; cat?: NotifCat; title: string; body?: string; tab?: string; onlyWhenHidden?: boolean; onlyWhenAway?: boolean; toast?: boolean; tag?: string }) {
  const hidden = pageHidden();
  const here = !hidden && !!n.tab && n.tab === currentTab && n.toast !== true;
  if (n.onlyWhenHidden && !hidden) { if (n.tag) void closeSystem(n.tag); return; }
  if (n.onlyWhenAway && here) { if (n.tag) void closeSystem(n.tag); return; }
  const cat = n.cat ?? catOf(n.kind);
  const body = (n.body ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  const item: Notif = { id: newId(), kind: n.kind, cat, title: n.title.slice(0, 80), body, atMs: Date.now(), read: here && cat !== "needs", ...(n.tab ? { tab: n.tab } : {}) };
  list = [item, ...list].slice(0, MAX); save();
  const wanted = prefs[cat] && !quietNow();
  if (wanted && !hidden && !here && n.toast !== false) {
    toasts = [...toasts, { id: item.id, kind: item.kind, cat, title: item.title, body, tab: n.tab }].slice(-3);
    setTimeout(() => dismissToast(item.id), cat === "needs" ? 15000 : 6000);
    if (cat !== "news") { chime(cat); buzz(cat); }
  }
  if (hidden && wanted) void showSystem({ title: item.title, body, tab: n.tab, tag: n.tag ?? `mon-${n.kind}`, sticky: cat === "needs" });
  else if (n.tag) void closeSystem(n.tag); // sin aviso del sistema: al menos se quita el de «trabajando» de ese trabajo
  emit();
}
export function dismissToast(id: string) { if (toasts.some(t => t.id === id)) { toasts = toasts.filter(t => t.id !== id); emit(); } }
export function markAllRead() { list = list.map(x => ({ ...x, read: true })); save(); emit(); }
export function markRead(id: string) { if (list.some(x => x.id === id && !x.read)) { list = list.map(x => x.id === id ? { ...x, read: true } : x); save(); emit(); } }
export function clearNotifs() { list = []; save(); emit(); }

export function useNotifs() {
  const [, force] = useState(0);
  useEffect(() => subscribeNotifs(() => force(x => x + 1)), []);
  return { list, toasts, prefs, unread: list.filter(x => !x.read).length, needs: list.filter(x => !x.read && x.cat === "needs"), browser: browserEnabled(), supported: browserSupported(), permission: browserSupported() ? Notification.permission : "denied" as NotificationPermission };
}
