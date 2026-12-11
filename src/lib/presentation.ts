// Modo presentación: logos, «Elaborado por» y un QR para que la gente pruebe Mon IA.
// Vive en el campo «presentation» de config/public (que todos pueden leer). Al apagarlo no queda nada visible;
// «Quitar todo» borra solo ese campo, así que el resto de la configuración no cambia.
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";

export interface Presentation {
  active: boolean;
  /** Franja con los logos y los créditos arriba de la app. */
  showBand: boolean;
  /** Botón flotante «Pruébalo» que abre el QR en grande. */
  showQrButton: boolean;
  title: string; subtitle: string; madeBy: string; presentedTo: string;
  logo1: string; logo2: string;
  /** A dónde lleva el QR. Vacío = la dirección donde está abierta la app. */
  qrUrl: string; qrLabel: string;
}
export const DEFAULT_PRESENTATION: Presentation = {
  active: false, showBand: true, showQrButton: true,
  title: "Mon IA", subtitle: "", madeBy: "Monecode", presentedTo: "Municipalidad de Villanueva",
  logo1: "/brand/mon-ia-logo.webp", logo2: "", qrUrl: "", qrLabel: "Escanea el código y prueba Mon IA"
};

/** Imagen aceptada: https://… o una ruta de la propia app (/brand/…, /api/libraryImage?id=…). */
export const safeImage = (v: unknown): string => {
  const s = typeof v === "string" ? v.trim() : "";
  return /^https:\/\/\S+$/i.test(s) || /^\/(?!\/)[\w\-./?=&%]+$/.test(s) ? s.slice(0, 500) : "";
};
export const safeLink = (v: unknown): string => {
  const s = typeof v === "string" ? v.trim() : "";
  return /^https?:\/\/[^\s"<>]+$/i.test(s) ? s.slice(0, 500) : "";
};
const text = (v: unknown, def: string, max: number) => (typeof v === "string" ? v.slice(0, max) : def);
const flag = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);

export function mergePresentation(raw: unknown): Presentation {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>; const D = DEFAULT_PRESENTATION;
  return {
    active: flag(r.active, D.active), showBand: flag(r.showBand, D.showBand), showQrButton: flag(r.showQrButton, D.showQrButton),
    title: text(r.title, D.title, 80), subtitle: text(r.subtitle, D.subtitle, 160), madeBy: text(r.madeBy, D.madeBy, 120), presentedTo: text(r.presentedTo, D.presentedTo, 120),
    logo1: "logo1" in r ? safeImage(r.logo1) : D.logo1, logo2: "logo2" in r ? safeImage(r.logo2) : D.logo2,
    qrUrl: safeLink(r.qrUrl), qrLabel: text(r.qrLabel, D.qrLabel, 120)
  };
}
/** Dirección final del QR. */
export const qrTarget = (p: Presentation) => p.qrUrl || (typeof window !== "undefined" ? `${window.location.origin}/` : "");

/** Lee el modo presentación en vivo. `saved` dice si existe en la base de datos. */
export function usePresentation(): Presentation & { saved: boolean } {
  const [p, setP] = useState<Presentation & { saved: boolean }>({ ...DEFAULT_PRESENTATION, saved: false });
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "config", "public"), s => { const raw = s.get("presentation"); setP({ ...mergePresentation(raw), saved: raw !== undefined }); }, () => undefined);
  }, []);
  return p;
}
