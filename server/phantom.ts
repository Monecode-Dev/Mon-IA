// Whisper inventa texto cuando el audio es silencio o ruido: repite la lista de nombres que se le da como pista
// («Clan Pez, Kunan…») o frases de subtítulos. Aquí se descarta lo que nadie dijo. Lógica pura para poder probarla.
export interface SttSegment { text?: unknown; no_speech_prob?: unknown; avg_logprob?: unknown; compression_ratio?: unknown }

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const CREDITS = /^(?:subtitulos? (?:realizados? |hechos? )?por .*|.*amara ?org.*|(?:muchas )?gracias por ver(?: el video| este video)?|suscribete(?: al canal)?|no olvides suscribirte.*|thanks for watching)$/;
const num = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? v : or);

function near(a: string, b: string): boolean {
  if (a === b) return true; if (a.length < 4 || b.length < 4) return false;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length] <= Math.floor(Math.max(a.length, b.length) / 4);
}
/** Qué parte del texto son nombres de la pista (0 a 1), aunque estén un poco deformados. */
export function hintShare(text: string, hint: string): number {
  const words = plain(text).split(" ").filter(Boolean); if (!words.length) return 0;
  const names = [...new Set(plain(hint).split(" "))]; return words.filter(w => names.some(n => near(w, n))).length / words.length;
}
/** El texto que de verdad se dijo. Devuelve "" si solo había silencio. */
export function realSpeech(text: string, segments: SttSegment[] | undefined, hint: string): string {
  const whole = text.trim(); if (!whole) return "";
  const ghost = (t: string, s?: SttSegment) => {
    if (CREDITS.test(plain(t))) return true;
    const share = hintShare(t, hint), many = plain(t).split(" ").length >= 2;
    if (!s) return share === 1 && plain(t).split(" ").length >= 5;
    const quiet = num(s.no_speech_prob, 0), sure = num(s.avg_logprob, 0);
    if (quiet > 0.6 && sure < -0.5) return true;                       // el propio modelo cree que no hay voz
    if (quiet > 0.85) return true;
    if (share >= 0.5 && many && (quiet > 0.25 || sure < -0.6)) return true; // eco de la pista, con poca seguridad
    if (share === 1 && plain(t).split(" ").length >= 5) return true;   // la lista entera, tal cual
    return num(s.compression_ratio, 1) > 2.8;                          // la misma palabra repetida sin fin
  };
  if (!segments?.length) return ghost(whole) ? "" : whole;
  const parts = segments.map(s => ({ s, t: typeof s.text === "string" ? s.text : "" })), keep = parts.filter(p => p.t.trim() && !ghost(p.t, p.s));
  if (keep.length === parts.length) return whole;
  return keep.map(p => p.t).join("").replace(/\s+/g, " ").trim();
}
