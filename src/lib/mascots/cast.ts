// Los personajes de Codyslearn que le prestan su voz a Mon IA. Cada uno puede hablar con su voz original (la del propio
// dispositivo, más aguda o más grave) o con la voz humana (humanVoice.ts), que se baja una sola vez.
import { checkHuman, humanReady, humanSay } from "./humanVoice";
import { spoken } from "./spoken";

export type MascotId = "cody" | "phony" | "tabsy" | "calc" | "arduy";
export const MASCOTS: { id: MascotId; name: string; desc: string; sample: string }[] = [
  { id: "cody", name: "Cody", desc: "Curioso y paciente", sample: "Hola, soy Cody. Así suena Mon IA con mi voz." },
  { id: "phony", name: "Phony", desc: "Acelerado y fiestero", sample: "¡Holaaa, soy Phony! ¡Así suena Mon IA con mi voz!" },
  { id: "tabsy", name: "Tabsy", desc: "Tranquila y clara", sample: "Hola, soy Tabsy. Así suena Mon IA con mi voz." },
  { id: "calc", name: "Calc", desc: "Seria y grave", sample: "Soy Calc. Así suena Mon IA con mi voz. Exacto." },
  { id: "arduy", name: "Arduy", desc: "Inventora y muy aguda", sample: "¡Bip! Soy Arduy. ¡Así suena Mon IA con mi voz!" }
];
/** Los tonos originales de Codyslearn: no acercarlos a 1 o todas suenan igual. */
export const PITCH: Record<MascotId, number> = { cody: 1.3, phony: 1.6, calc: 0.8, tabsy: 1.15, arduy: 1.75 };
export const isMascot = (v: unknown): v is MascotId => typeof v === "string" && MASCOTS.some(m => m.id === v);

/** La voz original de las mascotas: la primera de América de la lista del dispositivo. */
export const mascotVoice = (all: readonly SpeechSynthesisVoice[]) => { const es = all.filter(v => /^es/i.test(v.lang)); return es.find(v => /^es[-_](MX|US|419)/i.test(v.lang)) ?? es[0]; };

/** Dice un texto con la voz del personaje. Devuelve cómo callarla. `end` siempre llega una vez, aunque falle. */
export function mascotSpeak(text: string, who: MascotId, human: boolean, rate: number, end: () => void): () => void {
  let over = false, hush: () => void = () => undefined; const done = () => { if (over) return; over = true; end(); };
  const what = spoken(text);
  const original = () => {
    if (over) return;
    if (typeof speechSynthesis === "undefined" || !what) { done(); return; }
    const v = mascotVoice(speechSynthesis.getVoices()), u = new SpeechSynthesisUtterance(what);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "es-MX";
    u.pitch = PITCH[who]; u.rate = rate; u.onend = done; u.onerror = done; hush = () => speechSynthesis.cancel(); speechSynthesis.speak(u);
  };
  if (human && /[\p{L}\d]/u.test(what)) {
    void (async () => {
      if (!humanReady() && !(await checkHuman())) { original(); return; }
      if (!over) hush = humanSay(what, who, rate, { start: () => undefined, end: done, lost: original });
    })();
  } else original();
  return () => { if (over) return; over = true; hush(); };
}
