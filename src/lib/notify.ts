// Notificaciones de Mon IA: lista en la campana, avisos flotantes dentro de la app y notificaciones del navegador
// (solo si la persona las activa). Todo vive en este dispositivo; no se envía nada a ningún servidor.
import { useEffect, useState } from "react";

export type NotifKind = "aviso" | "reply" | "code" | "pics" | "stickys" | "support" | "duet" | "info";
export interface Notif { id: string; kind: NotifKind; title: string; body: string; atMs: number; read: boolean; tab?: string }
interface Toast { id: string; kind: NotifKind; title: string; body: string; tab?: string }

const KEY = "mon-notifs";
const PREF = "mon-notif-browser";
const MAX = 40;
const read = (): Notif[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.slice(0, MAX) : []; } catch { return []; } };
let list: Notif[] = typeof localStorage !== "undefined" ? read() : [];
let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const emit = () => { listeners.forEach(f => f()); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* sin espacio: se ignora */ } };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const browserSupported = () => typeof window !== "undefined" && "Notification" in window;
/** La persona activó las notificaciones del navegador en este dispositivo y el navegador dio permiso. */
export const browserEnabled = () => browserSupported() && Notification.permission === "granted" && localStorage.getItem(PREF) !== "off";
const pageHidden = () => typeof document !== "undefined" && (document.hidden || !document.hasFocus());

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

async function showBrowser(n: { title: string; body: string; tab?: string; tag: string }) {
  if (!browserEnabled()) return;
  const options: NotificationOptions = { body: n.body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: n.tag, data: { tab: n.tab ?? "" } };
  try {
    // En Android, «new Notification» no funciona: se usa el service worker si está registrado.
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) { await reg.showNotification(n.title, options); return; }
    const x = new Notification(n.title, options);
    x.onclick = () => { window.focus(); if (n.tab) window.dispatchEvent(new CustomEvent("mon-open-tab", { detail: n.tab })); x.close(); };
  } catch { /* el navegador no la mostró: queda en la campana */ }
}

/**
 * Agrega una notificación. Con `onlyWhenHidden`, solo se guarda y se muestra si la persona no está mirando la app
 * (por ejemplo, la respuesta de la IA llega mientras está en otra pestaña).
 */
export function notify(n: { kind: NotifKind; title: string; body?: string; tab?: string; onlyWhenHidden?: boolean; toast?: boolean }) {
  const hidden = pageHidden();
  if (n.onlyWhenHidden && !hidden) return;
  const body = (n.body ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  const item: Notif = { id: newId(), kind: n.kind, title: n.title.slice(0, 80), body, atMs: Date.now(), read: false, ...(n.tab ? { tab: n.tab } : {}) };
  list = [item, ...list].slice(0, MAX); save();
  if (!hidden && n.toast !== false) { toasts = [...toasts, { id: item.id, kind: item.kind, title: item.title, body, tab: n.tab }].slice(-3); setTimeout(() => dismissToast(item.id), 6000); }
  if (hidden) void showBrowser({ title: item.title, body, tab: n.tab, tag: `mon-${n.kind}` });
  emit();
}
export function dismissToast(id: string) { if (toasts.some(t => t.id === id)) { toasts = toasts.filter(t => t.id !== id); emit(); } }
export function markAllRead() { list = list.map(x => ({ ...x, read: true })); save(); emit(); }
export function clearNotifs() { list = []; save(); emit(); }

export function useNotifs() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return { list, toasts, unread: list.filter(x => !x.read).length, browser: browserEnabled(), supported: browserSupported(), permission: browserSupported() ? Notification.permission : "denied" as NotificationPermission };
}
