// Prepara un texto para la voz: en pantalla se lee «5 V» o «edad >= 7», pero en voz alta debe sonar «5 voltios» y «edad mayor o igual que 7».
// También escribe las palabras en inglés como suenan, porque las leerá una voz en español. Solo cambia lo que se oye, nunca lo que se ve.
const SOUND: Record<string, string> = {
  html: "hache te eme ele", css: "ce ese ese", sql: "ese cu ele", usb: "u ese be", gnd: "ge ene de", vcc: "ve ce ce", url: "u erre ele", api: "a pe i", cpu: "ce pe u", led: "led", leds: "leds", ram: "ram", pwm: "pe doble u eme", sda: "ese de a", scl: "ese ce ele", gpio: "ge pe i o",
  javascript: "yávascript", typescript: "táipscript", python: "páiton", java: "yava", rust: "rast", scratch: "escrach", github: "guit jab", wifi: "guái fai", "wi-fi": "guái fai", bluetooth: "blútuz", chrome: "crom", google: "gúgol",
  loop: "lup", delay: "diléi", write: "ráit", read: "rid", output: "áutput", input: "ínput", while: "uáil", true: "tru", false: "fols", string: "estríng", strings: "estríngs", array: "arréi", arrays: "arréis", byte: "bait", bytes: "baits",
  bug: "bog", bugs: "bogs", online: "onláin", click: "clic", hardware: "járduer", software: "sófuer", display: "displéi", servo: "servo", println: "print lain", return: "ritérn", script: "escrípt", update: "apdéit", select: "selét", where: "uér", hello: "jelóu", world: "uérld"
};
const UNIT: [RegExp, string, string][] = [[/kΩ/, "kilo ohmio", "kilo ohmios"], [/MΩ/, "megaohmio", "megaohmios"], [/Ω/, "ohmio", "ohmios"], [/mA/, "miliamperio", "miliamperios"], [/µA|μA/, "microamperio", "microamperios"], [/A/, "amperio", "amperios"], [/mV/, "milivoltio", "milivoltios"], [/V/, "voltio", "voltios"], [/µF|μF|uF/, "microfaradio", "microfaradios"], [/nF/, "nanofaradio", "nanofaradios"], [/pF/, "picofaradio", "picofaradios"], [/°C|º ?C/, "grado", "grados"], [/ms/, "milisegundo", "milisegundos"], [/cm/, "centímetro", "centímetros"], [/mm/, "milímetro", "milímetros"], [/km/, "kilómetro", "kilómetros"], [/kHz/, "kilohercio", "kilohercios"], [/MHz/, "megahercio", "megahercios"], [/GHz/, "gigahercio", "gigahercios"], [/Hz/, "hercio", "hercios"], [/kB|KB/, "kilobyte", "kilobaits"], [/MB/, "mega", "megas"], [/GB/, "giga", "gigas"], [/W/, "vatio", "vatios"]];
const units = UNIT.map(([r, one, many]) => [new RegExp(`(\\d+(?:[.,]\\d+)?)\\s?(?:${r.source})(?![\\p{L}\\p{N}])`, "gu"), one, many] as const);
const SIGLAS = new Set(["ESP", "DNI", "ADN", "NASA", "ASCII", "ROM", "SIM", "PDF", "PNG", "GPS", "SOS"]);

/** Lo que se dice en voz alta. */
export function spoken(text: string): string {
  let t = text.replace(/```[\s\S]*?```/g, " ").replace(/https?:\/\/\S+/g, " el enlace ").replace(/<\/?([a-z][a-z0-9]*)[^>]*>/gi, " $1 ").replace(/<!--|-->|\/\*|\*\/|(^|\s)\/\/(?=\s|$)/g, " ");
  t = t.replace(/\bC\+\+/g, "ce más más").replace(/\bC#/g, "ce sharp").replace(/([\p{L}\p{N}])\+\+/gu, "$1 más más").replace(/\*\*(?=\S)([^*]+?)\*\*/g, "$1");
  // Primero los signos de más de una letra; si no, «>=» se leería como «mayor que igual a».
  t = t.replace(/→|⇢|=>|->/g, ", ").replace(/…/g, "...").replace(/!==?/g, " distinto de ").replace(/===/g, " triple igual ").replace(/==/g, " doble igual ").replace(/>=|≥/g, " mayor o igual que ").replace(/<=|≤/g, " menor o igual que ").replace(/&&/g, " y ").replace(/\|\|/g, " o ").replace(/\+=/g, " más igual ").replace(/≈/g, " más o menos ").replace(/≠/g, " distinto de ");
  t = t.replace(/(\d)\s*[×x*·]\s*(?=\d)/g, "$1 por ").replace(/×/g, " por ").replace(/\s\*\s/g, " por ").replace(/\s\+\s/g, " más ").replace(/(\d)\+(?=\d)/g, "$1 más ").replace(/\s[-−–]\s(?=[\d(])/g, " menos ").replace(/(^|[\s(=])[-−](?=\d)/g, "$1menos ").replace(/÷/g, " entre ").replace(/(\d)\s+\/\s+(?=\d)/g, "$1 entre ").replace(/\s=\s/g, " igual a ").replace(/\s>\s/g, " mayor que ").replace(/\s<\s/g, " menor que ").replace(/(\d)\s?%/g, "$1 por ciento").replace(/²/g, " al cuadrado").replace(/³/g, " al cubo").replace(/\bn\.º\s?/gi, "número ");
  t = t.replace(/\bkm\/h\b/g, "kilómetros por hora");
  for (const [r, one, many] of units) t = t.replace(r, (_, n: string) => `${n} ${n === "1" ? one : many}`);
  t = t.replace(/\bMon IA\b/g, "Mon i a").replace(/\bIA\b/g, "inteligencia artificial").replace(/\ba\. ?m\./g, "de la mañana").replace(/\bp\. ?m\./g, "de la tarde").replace(/\betc\./g, "etcétera.");
  t = t.replace(/(\p{L}{2,})\/(?=\p{L}{2,})/gu, "$1 o ");
  // Los signos sueltos se dicen por su nombre.
  t = t.replace(/√\s?/g, "raíz cuadrada de ").replace(/\$\s?(\d+(?:[.,]\d+)?)/g, "$1 pesos").replace(/(\d)\s?€/g, "$1 euros").replace(/(\d)\s?°/g, "$1 grados").replace(/(\d)\s?[–−]\s?(?=\d)/g, "$1 a ").replace(/±\s?/g, "más o menos ").replace(/\s?·\s?/g, " por ").replace(/\/\//g, " doble barra ").replace(/<<|>>/g, m => (m === "<<" ? " doble menor que " : " doble mayor que ")).replace(/~=/g, " virgulilla igual ").replace(/[⎓€°®™©•¦]/g, " ").replace(/‑/g, "-");
  t = t.replace(/[@$&^~/=+<>−Ω]/g, m => ` ${({ "@": "arroba", $: "signo de dólar", "&": "y comercial", "^": "elevado a", "~": "virgulilla", "/": "barra", "=": "igual", "+": "más", "<": "menor que", ">": "mayor que", "−": "menos", "Ω": "ohmios" } as Record<string, string>)[m]} `).replace(/–/g, ", ");
  // digitalWrite → digital write; mi_edad → mi edad.
  t = t.replace(/([a-záéíóúñ])([A-Z])(?=[a-z])/g, (m, a: string, b: string, i: number, all: string) => (/^(JavaScript|TypeScript|GitHub|WiFi)/.test(all.slice(Math.max(0, all.slice(0, i + 1).search(/[\p{L}]*$/u)))) ? m : `${a} ${b}`)).replace(/([\p{L}\p{N}])_+(?=[\p{L}\p{N}])/gu, "$1 ");
  t = t.replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, " ").replace(/[«»*_`#(){}[\]"“”|\\]/g, m => ("({[".includes(m) ? " " : "")).replace(/;(?=\s|$)/g, ",");
  // «¡SÍÍÍ!» y «¡ALÓ!» se leen como palabras, no letra por letra.
  t = t.replace(/(\p{L})\1{2,}/giu, "$1").replace(/[\p{L}-]+/gu, w => { if (w === "HIGH") return "jai"; if (w === "LOW") return "lou"; const low = w.toLowerCase(), s = Object.prototype.hasOwnProperty.call(SOUND, low) ? SOUND[low] : undefined; if (s) return s; return (w.length > 2 || /[ÁÉÍÓÚ]/.test(w)) && w === w.toUpperCase() && !SIGLAS.has(w) && /[AEIOUÁÉÍÓÚ]/.test(w) ? low : w; });
  return t.replace(/\s+([.,;:!?])/g, "$1").replace(/([,;:])(?:\s*[,;:])+/g, "$1").replace(/\s+/g, " ").replace(/^[,;:\s]+/, "").trim();
}
