// Avisos del administrador: lista en el campo «notices» de config/public (todos lo leen, solo el administrador escribe).
// Se guarda aparte del resto de la configuración para que el panel de Configuración no los pise al guardar.
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { safeLink } from "./presentation";

export type NoticeLevel = "info" | "ok" | "warn" | "urgent";
export interface Notice {
  id: string; active: boolean; level: NoticeLevel; title: string; text: string;
  /** Botón opcional con enlace (https://). */
  link: string; linkLabel: string;
  /** Desde / hasta cuándo se muestra (milisegundos; 0 = sin límite). */
  startsAtMs: number; endsAtMs: number;
  /** Se puede cerrar (si no, queda fijo mientras esté activo). */
  dismissible: boolean;
  createdAtMs: number; updatedAtMs: number;
}
export const NOTICE_LEVELS: { id: NoticeLevel; name: string }[] = [
  { id: "info", name: "Información" }, { id: "ok", name: "Novedad" }, { id: "warn", name: "Importante" }, { id: "urgent", name: "Urgente" }
];
export const MAX_NOTICES = 20;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const ms = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };

export function cleanNotice(raw: unknown, i = 0): Notice | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = /^[A-Za-z0-9_-]{4,40}$/.test(String(r.id ?? "")) ? String(r.id) : `aviso-${i}`;
  const title = txt(r.title, 80).trim(), text = txt(r.text, 600).trim();
  if (!title && !text) return null;
  return {
    id, active: r.active !== false, level: (["info", "ok", "warn", "urgent"] as const).includes(r.level as "info") ? (r.level as NoticeLevel) : "info",
    title, text, link: safeLink(r.link), linkLabel: txt(r.linkLabel, 40).trim(),
    startsAtMs: ms(r.startsAtMs), endsAtMs: ms(r.endsAtMs), dismissible: r.dismissible !== false,
    createdAtMs: ms(r.createdAtMs), updatedAtMs: ms(r.updatedAtMs)
  };
}
export const cleanNotices = (raw: unknown): Notice[] =>
  (Array.isArray(raw) ? raw : []).slice(0, MAX_NOTICES).map(cleanNotice).filter((n): n is Notice => n !== null);
/** ¿Se debe ver ahora? */
export const noticeLive = (n: Notice, now = Date.now()) => n.active && (!n.startsAtMs || n.startsAtMs <= now) && (!n.endsAtMs || n.endsAtMs > now);
/** Clave para recordar que se cerró o se notificó: cambia si el administrador edita el aviso. */
export const noticeKey = (n: Notice) => `${n.id}:${n.updatedAtMs}`;

export function useNotices(): { notices: Notice[]; loaded: boolean } {
  const [s, set] = useState<{ notices: Notice[]; loaded: boolean }>({ notices: [], loaded: false });
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "config", "public"), d => set({ notices: cleanNotices(d.get("notices")), loaded: true }), () => undefined);
  }, []);
  return s;
}

// Avisos cerrados y avisos ya notificados en este dispositivo.
const read = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) || "[]"); return Array.isArray(v) ? v.map(String).slice(-100) : []; } catch { return []; } };
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v.slice(-100))); } catch { /* ignorar */ } };
export const dismissedNotices = () => read("mon-notices-closed");
export const dismissNotice = (n: Notice) => write("mon-notices-closed", [...dismissedNotices(), noticeKey(n)]);
export const seenNotices = () => read("mon-notices-seen");
export const markNoticesSeen = (keys: string[]) => write("mon-notices-seen", [...new Set([...seenNotices(), ...keys])]);
export const noticesEverSeen = () => localStorage.getItem("mon-notices-seen") !== null;
