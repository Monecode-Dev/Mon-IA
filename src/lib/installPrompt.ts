// Guarda el aviso de «Instalar app» del navegador apenas llega, para ofrecer instalar Mon IA cuando la persona quiera.
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
let saved: InstallEvent | null = null; const subs = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); saved = e as InstallEvent; subs.forEach(f => f()); });
  window.addEventListener("appinstalled", () => { saved = null; subs.forEach(f => f()); });
}
export const isInstalled = () => typeof window !== "undefined" && !!window.matchMedia?.("(display-mode: standalone), (display-mode: fullscreen), (display-mode: window-controls-overlay)").matches;
/** Devuelve la función para instalar (o null si el navegador no lo ofrece ahora). */
export function useInstall(): { canInstall: boolean; installed: boolean; install: () => Promise<boolean> } {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return {
    canInstall: !!saved, installed: isInstalled(),
    install: async () => { const e = saved; if (!e) return false; await e.prompt(); const r = await e.userChoice; saved = null; subs.forEach(f => f()); return r.outcome === "accepted"; }
  };
}
