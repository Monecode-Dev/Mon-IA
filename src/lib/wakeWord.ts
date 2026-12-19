// «Oye Mon»: con Mon IA abierta (y el modo voz cerrado), el navegador escucha la palabra para abrir el modo voz.
// Viene apagado; se enciende en Configuración o diciendo «activa Oye Mon» en el modo voz. Solo funciona con la pestaña visible.
import { useEffect, useRef, useState } from "react";

type SR = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SpeechRec = (globalThis as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
  ?? (globalThis as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

const KEY = "mon-wake";
export const wakeSupported = () => !!SpeechRec;
export const wakeEnabled = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function wakeOn(on: boolean) { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* sin almacenamiento */ } window.dispatchEvent(new CustomEvent("mon-wake")); }
export function useWakeSetting(): [boolean, (on: boolean) => void] {
  const [on, set] = useState(wakeEnabled);
  useEffect(() => { const f = () => set(wakeEnabled()); window.addEventListener("mon-wake", f); return () => window.removeEventListener("mon-wake", f); }, []);
  return [on, wakeOn];
}
/** ¿El texto trae la palabra de activación? («oye mon», «hola mon», «hey mon», «ok mon»). */
export function hasWakeWord(text: string): boolean {
  const t = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]/g, " ");
  return /\b(?:oye|hola|hey|ey|ok|okay|oi)\s+(?:mon|mom|mona|moon|monia|mon ia)\b/.test(t);
}

export function useWakeWord(enabled: boolean, onWake: () => void) {
  const [on] = useWakeSetting();
  const cb = useRef(onWake); cb.current = onWake;
  useEffect(() => {
    if (!enabled || !on || !SpeechRec) return;
    let rec: SR | null = null; let stopped = false; let fails = 0; let timer = 0;
    const start = () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        rec = new SpeechRec(); rec.lang = navigator.language || "es-ES"; rec.continuous = true; rec.interimResults = true;
        rec.onresult = e => {
          for (let i = e.resultIndex; i < e.results.length; i++) if (hasWakeWord(e.results[i][0].transcript)) { stopped = true; try { rec?.abort(); } catch { /* ya cerrado */ } cb.current(); return; }
          fails = 0;
        };
        rec.onerror = e => { if (/not-allowed|service-not-allowed/.test(e.error)) { stopped = true; wakeOn(false); } else fails++; };
        rec.onend = () => { rec = null; if (!stopped) timer = window.setTimeout(start, Math.min(30_000, 400 * 2 ** Math.min(fails, 6))); };
        rec.start();
      } catch { fails++; timer = window.setTimeout(start, 3000); }
    };
    const vis = () => { if (document.visibilityState === "visible") { if (!rec && !stopped) start(); } else { try { rec?.abort(); } catch { /* ya cerrado */ } rec = null; } };
    document.addEventListener("visibilitychange", vis);
    start();
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", vis); try { rec?.abort(); } catch { /* ya cerrado */ } };
  }, [enabled, on]);
}
