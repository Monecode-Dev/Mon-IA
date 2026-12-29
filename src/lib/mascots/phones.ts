// De texto en español a los sonidos que entiende la voz humana (alfabeto fonético), con el acento de América. Hecho a mano con las reglas
// de nuestra ortografía: el español se escribe casi como suena, así que no hace falta un diccionario ni un programa de otros.
const UNO = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(" ");
const DIEZ = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"], CIEN = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
/** Un número entero en palabras. */
export function inFull(n: number): string {
  if (n < 30) return UNO[n]; if (n < 100) return DIEZ[Math.floor(n / 10)] + (n % 10 ? ` y ${UNO[n % 10]}` : ""); if (n === 100) return "cien"; if (n < 1000) return CIEN[Math.floor(n / 100)] + (n % 100 ? ` ${inFull(n % 100)}` : "");
  const big = (size: number, one: string, many: string) => { const k = Math.floor(n / size), r = n % size; return (k === 1 ? one : `${short(inFull(k))} ${many}`) + (r ? ` ${inFull(r)}` : ""); };
  return n < 1e6 ? big(1000, "mil", "mil") : n < 1e12 ? big(1e6, "un millón", "millones") : [...String(n)].map(c => UNO[+c] ?? "").join(" ");
}
const short = (t: string) => t.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
const LINK = /^(a|y|o|e|u|por|más|menos|es|son|de|del|en|entre|con|igual|mayor|menor|elevado|se|que|para|si|no|dos|tres|punto|coma|como|solo|cada|al|cuando|porque|ya)$/i;
/** Los números escritos con cifras, en palabras: «0,5» → «cero coma cinco», «21 leds» → «veintiún leds». */
export const numbers = (t: string) => t.replace(/(\p{L})(?=\d)|(\d)(?=\p{L})/gu, "$& ").replace(/\b(\d{1,2}):([0-5]\d)\b/g, (_, h: string, m: string) => `${h} ${+m ? `y ${+m}` : "en punto"}`).replace(/(\d)\.(?=\d{3}(?:\D|$))(?!\d{3}\.\d{1,2}\b)/g, "$1")
  .replace(/(\d+)(?:([.,])(\d+))?(\s+(\p{L}+))?/gu, (_, a: string, mark: string | undefined, b: string | undefined, tail = "", next = "") => {
    let w = a.length > 1 && a[0] === "0" || a.length > 12 ? [...a].map(c => UNO[+c]).join(" ") : inFull(+a);
    if (b) w += ` ${mark === "," ? "coma" : "punto"} ${b.length > 3 || b[0] === "0" ? [...b].map(c => UNO[+c]).join(" ") : inFull(+b)}`; else if (next && !LINK.test(next)) w = /(a|as|ión|iones|dad|dades)$/.test(next) && !/(ma|mas|día|días)$/.test(next) ? w.replace(/uno$/, "una").replace(/cientos\b/g, "cientas") : short(w); return w + tail;
  });

const LETTER: Record<string, string> = { a: "a", b: "be", c: "ce", d: "de", e: "e", f: "efe", g: "ge", h: "hache", i: "i", j: "jota", k: "ka", l: "ele", m: "eme", n: "ene", ñ: "eñe", o: "o", p: "pe", q: "cu", r: "erre", s: "ese", t: "te", u: "u", v: "ve", w: "doble u", x: "equis", y: "ye", z: "zeta" };
const SPELL = new Set(["ESP", "DNI", "ADN", "PDF", "PNG", "GPS"]);
/** Palabras que casi no se acentúan al hablar: van pegadas a la que sigue. */
const SOFT = new Set("el la los las lo le les me te se nos al del de a en con por para sin y e o u ni que si mi tu su mis tus sus un porque como cuando donde pues aunque mientras desde hasta entre sobre pero".split(" "));
const VOWEL = "aeiou", ACUTE: Record<string, string> = { á: "a", é: "e", í: "i", ó: "o", ú: "u" };

interface Sound { p: string; /** Vocal que hace sílaba. */ v?: boolean; /** Con tilde. */ hit?: boolean }
/** Los sonidos de una palabra, todavía sin suavizar b, d y g. */
function sounds(w: string): Sound[] {
  const out: Sound[] = [], at = (i: number) => w[i] ?? "", plain = (c: string) => ACUTE[c] ?? (c === "ü" ? "u" : c), isV = (c: string) => !!c && VOWEL.includes(plain(c)), add = (p: string) => out.push({ p });
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = at(i + 1), soft = "eiéí".includes(n) && n !== "";
    if (isV(c)) {
      const b = plain(c), prev = out[out.length - 1];
      // i y u sin tilde se apoyan en la vocal de al lado: «bien», «agua», «hoy», «causa».
      if ((c === "i" || c === "u" || c === "ü") && isV(n) && !(c === n) && !prev?.v) { if (i === 0 || (w[i - 1] === "h" && i === 1)) out.push({ p: c === "i" ? "j" : "w" }); else out.push({ p: c === "i" ? "j" : "w" }); continue; }
      if ((c === "i" || c === "u") && prev?.v && plain(prev.p) !== b && !(isV(n) && !"iu".includes(n)) && !(prev.p === "i" || prev.p === "u")) { out.push({ p: c === "i" ? "ɪ" : "ʊ" }); continue; }
      if ((c === "i" || c === "u") && prev?.v && isV(n)) { out.push({ p: c === "i" ? "ʝ" : "w" }); continue; }
      out.push({ p: b, v: true, hit: c in ACUTE }); continue;
    }
    if (c === "h") continue;
    if (c === "c") { if (n === "h") { add("tʃ"); i++; } else if (!(soft && out[out.length - 1]?.p === "s")) add(soft ? "s" : "k"); } else if (c === "z") add("s"); else if (c === "ç") add("s");
    else if (c === "q") { add("k"); if (n === "u") i++; } else if (c === "g") { if (soft) add("x"); else { add("ɡ"); if (n === "u" && "eiéí".includes(at(i + 2)) && at(i + 2)) i++; } }
    else if (c === "j") add("x"); else if (c === "l" && n === "l") { add(i ? "jj" : "ʝ"); i++; } else if (c === "p" && n === "h") { add("f"); i++; } else if (c === "ñ") add("ɲ"); else if (c === "v" || c === "b") add("b"); else if (c === "w") add("w");
    else if (c === "x") { if (i) add("k"); add("s"); } else if (c === "s" && n === "h") { add("ʃ"); i++; }
    else if (c === "r") { if (n === "r") { add("r"); i++; } else add(i === 0 || "nls".includes(w[i - 1]) ? "r" : "ɾ"); }
    else if (c === "y") { const prev = out[out.length - 1]; if (isV(n)) add("ʝ"); else if (prev?.v) add(prev.p === "u" ? "j" : "ɪ"); else out.push({ p: "i", v: true }); }
    else if ("dfklmnpst".includes(c)) { if (out[out.length - 1]?.p !== c) add(c); }
  }
  return out;
}
function word(raw: string, end = false): string {
  const w = raw.toLowerCase(), s = sounds(w), v = s.flatMap((x, i) => (x.v ? [i] : [])); if (!v.length) return s.map(x => x.p).join("");
  let hit = v.findIndex(i => s[i].hit); const soft = hit < 0 && !end && SOFT.has(w); if (hit < 0) hit = v.length === 1 ? 0 : /[aeiouns]$|[^aeiou]y$/.test(w) ? v.length - 2 : v.length - 1;
  // «rápidamente» lleva dos golpes de voz.
  return s.map((x, i) => { const k = v.indexOf(i), p = x.p === "e" && k === hit && s[i + 1]?.p === "n" && s[i + 2] && !s[i + 2].v ? "ɛ" : x.p; return (soft || k < 0 ? "" : k === hit ? "ˈ" : (k === 0 && hit >= 2) || (/mente$/.test(w) && w.length > 7 && k === v.length - 2) ? "ˌ" : "") + p; }).join("");
}
/** El texto como suena. Recibe lo que ya pasó por `spoken`. */
export function phones(text: string): string {
  let t = numbers(text).replace(/\p{L}+/gu, w => (w.length > 1 && w === w.toUpperCase() && (SPELL.has(w) || !/[AEIOUÁÉÍÓÚ]/.test(w)) ? [...w.toLowerCase()].map(c => LETTER[c] ?? c).join(" ") : w.length === 1 && !/[aeouyáéíóú]/i.test(w) ? LETTER[w.toLowerCase()] ?? w : w));
  t = t.replace(/\.{2,}/g, ".").replace(/([!?])[.!?]+/g, "$1").replace(/[-–—_'’]/g, " ").replace(/\p{L}+/gu, (w, i: number, all: string) => word(w.normalize("NFC"), /^\s*([.,;:!?]|$)/.test(all.slice(i + w.length)))).replace(/[^\p{L}ˈˌ .,;:!?]/gu, " ").replace(/\s+([.,;:!?])/g, "$1").replace(/\s+/g, " ").trim();
  // Al hablar de corrido, b, d y g se suavizan, y la n se acomoda a lo que sigue, también entre palabras.
  return t.replace(/n(?=[ˈˌ ]*[bpm])/g, "m").replace(/n(?= ?[ˈˌ]?ɡ| [ˈˌ]?w)/g, "ŋ").replace(/([^\s.,;:!?ˈˌmnŋ])([ ˈˌ]*)([bdɡ])/g, (all, a: string, gap: string, c: string) => (c === "d" && a === "l") ? all : a + gap + (c === "b" ? "β" : c === "d" ? "ð" : "ɣ")).replace(/ð(?=$|[ .,;:!?s])/g, "d");
}
// Número de cada sonido en la voz «claude» de México. 0 separa, 1 empieza y 2 termina.
const ID: Record<string, number> = { " ": 3, ".": 10, ",": 8, ";": 12, ":": 11, "!": 4, "?": 13, "a": 14, "b": 15, "d": 17, "e": 18, "f": 19, "i": 21, "j": 22, "k": 23, "l": 24, "m": 25, "n": 26, "o": 27, "p": 28, "r": 30, "s": 31, "t": 32, "u": 33, "w": 35, "x": 36, "ɲ": 82, "ɾ": 92, "ʝ": 115, "β": 125, "ð": 41, "ɣ": 68, "ŋ": 44, "ʃ": 96, "ɡ": 66, "ɪ": 74, "ʊ": 100, "ɛ": 61, "ˈ": 120, "ˌ": 121 };
export function ids(sound: string): number[] { const out = [1, 0]; for (const c of sound) { const n = ID[c]; if (n !== undefined) out.push(n, 0); } out.push(2); return out; }

/** Parte un texto en frases, con la pausa que sigue a cada una. La primera va corta, para que empiece a sonar pronto; ninguna se corta a mitad de una idea. */
export function phrases(text: string): { text: string; rest: number }[] {
  const out: { text: string; rest: number }[] = [];
  for (const s of text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+(?=\S)[^\s]*|$)/g) ?? [text]) {
    let rest = s.trim(); if (!/\p{L}|\d/u.test(rest)) continue;
    while (rest.length > 220) { const cut = Math.max(...[", ", "; ", ": "].map(m => rest.lastIndexOf(m, 200))), at = cut > 50 ? cut + 1 : Math.max(rest.lastIndexOf(" ", 200), 60); out.push({ text: rest.slice(0, at).trim(), rest: cut > 50 ? 0.16 : 0.03 }); rest = rest.slice(at).trim(); }
    // Las frases cortas van juntas: «¡Hola! Soy Cody.» se dice de un tirón, como una persona.
    const last = out[out.length - 1]; if (rest && last && last.rest >= 0.3 && last.text.length + rest.length < 110) { last.text += ` ${rest}`; continue; }
    if (rest) out.push({ text: rest, rest: /[!?]$/.test(rest) ? 0.34 : 0.3 });
  }
  if (out.length) out[out.length - 1].rest = 0; return out;
}
