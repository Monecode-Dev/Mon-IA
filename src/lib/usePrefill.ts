// Un apartado recibe lo que pediste por voz («crea una imagen de…») cuando se abre o si ya estaba abierto.
import { useEffect, useRef } from "react";
import { takePrefill, type CreateTab, type Prefill } from "./voiceCommands";

export function usePrefill(tab: CreateTab, onPrefill: (p: Prefill) => void, ready = true) {
  const ref = useRef(onPrefill); ref.current = onPrefill;
  useEffect(() => {
    if (!ready) return;
    const take = () => { const p = takePrefill(tab); if (p) ref.current(p); };
    take();
    const f = (e: Event) => { if ((e as CustomEvent<Prefill>).detail?.tab === tab) setTimeout(take, 0); };
    window.addEventListener("mon:prefill", f);
    return () => window.removeEventListener("mon:prefill", f);
  }, [tab, ready]);
}
