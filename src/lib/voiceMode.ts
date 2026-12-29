// Modo voz: ajustes (guardados en este dispositivo) y cómo habla Mon IA.
// Por defecto usa la voz del navegador (gratis). La voz natural de la nube la enciende el administrador porque gasta cuota.
import { post } from "./api";
import { isMascot, type MascotId } from "./mascots/cast";

export interface VoiceSettings {
  engine: "navegador" | "personaje" | "nube";
  /** Personaje de Codyslearn (Cody, Phony, Tabsy, Calc, Arduy) y si usa la voz humana en vez de la original. */
  mascot: MascotId; human: boolean;
  /** Voz del navegador (voiceURI) y voz de la nube (nombre del locutor). */
  voiceURI: string; speaker: string;
  rate: number; pitch: number;
  /** Seguir escuchando sola después de responder. */
  autoListen: boolean; subtitles: boolean;
}
export const DEFAULT_VOICE: VoiceSettings = { engine: "navegador", mascot: "cody", human: false, voiceURI: "", speaker: "diana", rate: 1.05, pitch: 1, autoListen: true, subtitles: true };
export const CLOUD_SPEAKERS: { id: string; name: string }[] = [
  { id: "diana", name: "Diana (mujer)" }, { id: "javier", name: "Javier (hombre)" }, { id: "celeste", name: "Celeste (mujer joven)" },
  { id: "nestor", name: "Néstor (hombre joven)" }, { id: "estrella", name: "Estrella (voz infantil)" }, { id: "sirio", name: "Sirio (voz infantil)" }
];
const KEY = "mon-voice";
export function readVoice(): VoiceSettings {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return { ...DEFAULT_VOICE, ...v, mascot: isMascot(v.mascot) ? v.mascot : DEFAULT_VOICE.mascot, human: v.human === true, rate: clamp(Number(v.rate ?? DEFAULT_VOICE.rate), 0.6, 1.6), pitch: clamp(Number(v.pitch ?? DEFAULT_VOICE.pitch), 0.6, 1.5) }; }
  catch { return DEFAULT_VOICE; }
}
export function saveVoice(v: VoiceSettings) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* sin almacenamiento */ } window.dispatchEvent(new CustomEvent("mon-voice")); }
const clamp = (n: number, a: number, b: number) => (Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : a);

/** Voces del navegador en español (las mejores primero: «Natural», «Google», «Online»). */
export function spanishVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === "undefined") return [];
  const all = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith("es"));
  const score = (v: SpeechSynthesisVoice) => (/natural|neural|online/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/(es-(419|mx|us|gt))/i.test(v.lang) ? 1 : 0);
  return all.sort((a, b) => score(b) - score(a));
}

/** Texto que se lee en voz alta: sin código, sin Markdown, sin marcas ni enlaces. */
export function speakable(md: string): string {
  return md
    .replace(/```[\s\S]*?(```|$)/g, " Te dejé el código en el chat. ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[\[[^\]]*\]\]/g, " ")
    .replace(/https?:\/\/\S+/g, " un enlace ")
    .replace(/[#*_`>|~]/g, " ").replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ").trim();
}
/** Corta el texto en frases completas; devuelve las frases listas y lo que falta (aún escribiéndose).
 *  first=true: la primera frase puede salir antes (en una coma, desde 24 letras) para que Mon IA empiece a hablar más rápido. */
export function sentences(text: string, first = false): { ready: string[]; rest: string } {
  const ready: string[] = []; let rest = text;
  for (;;) {
    const m = /^([\s\S]{12,}?[.!?…:;])(\s+|$)/.exec(rest);
    const early = first && !ready.length ? /^([\s\S]{24,}?,)\s+/.exec(rest) : null;
    const pick = early && (!m || early[0].length < m[0].length) ? early : m;
    if (!pick || (!pick[2] && rest.length === pick[1].length)) break;
    ready.push(pick[1].trim()); rest = rest.slice(pick[0].length);
  }
  return { ready, rest };
}

/** Voz de la nube (texto → MP3/WAV). La revisa el servidor: puede estar apagada por el administrador. */
export async function cloudAudio(text: string, speaker: string): Promise<string> {
  const r = await post<{ audio: string; type: string }>("speak", { text, lang: "es", speaker, voiceMode: true });
  const bin = atob(r.audio); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([u8], { type: r.type }));
}
