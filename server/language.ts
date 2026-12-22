// Idioma de Mon IA: responde siempre y solo en español.
// Los modelos pequeños a veces cuelan palabras de otro idioma («un ambiente e الملائمة»); esta regla va en
// todas las instrucciones y, además, el servidor revisa la respuesta y quita lo que se cuele en otro alfabeto.

/** Instrucción fija que se agrega a todas las conversaciones. */
export const SPANISH_RULE = [
  "Idioma: responde SIEMPRE y SOLO en español correcto y natural, aunque te escriban en otro idioma.",
  "Nunca mezcles palabras, letras ni frases de otros idiomas o alfabetos (inglés, árabe, chino, ruso, etc.).",
  "Solo se permiten en otro idioma el código de programación, los nombres propios y los términos técnicos sin traducción.",
  "Escribe con buena ortografía y frases completas; si no sabes una palabra en español, explícala con otras palabras en español."
].join(" ");

/** Cómo presentarse al saludar (los modelos pequeños decían «soy programado» o «Mi Asistente Artificial»). */
export const GREETING_RULE = "Si te saludan al EMPEZAR una conversación o preguntan quién eres, preséntate en una sola frase natural, por ejemplo: «¡Hola! Soy Mon IA, tu asistente. ¿En qué te ayudo?». Nunca digas «soy programado», «Mi Asistente Artificial» ni frases robóticas parecidas. Si la conversación ya tiene mensajes, un saludo NO la reinicia: no te presentes ni saludes como si fuera un chat nuevo; responde corto y retoma lo último que hablaban.";

/** Nota para un mensaje corto («hola», «gracias», «sí») dentro de una charla ya empezada: la conversación sigue, no se reinicia. */
export function ongoingChatNote(history: { role: string }[], quick: boolean): string {
  if (!quick || !history.some(m => m.role === "assistant")) return "";
  return "ESTA CONVERSACIÓN YA ESTÁ EMPEZADA: el último mensaje es corto, pero es parte de la misma charla. Lee los mensajes anteriores y sigue el hilo. Si es un saludo, devuélvelo en pocas palabras y menciona algo concreto de lo último que hablaban (por ejemplo: «¡Hola otra vez! ¿Seguimos con…?»); no te presentes ni uses frases de chat nuevo como «¿En qué te ayudo hoy?». Si es «sí», «no», «ok» o «gracias», entiéndelo como respuesta a tu mensaje anterior.";
}

/** Temperatura de las respuestas: baja para que el modelo no divague ni cambie de idioma. */
export const CHAT_TEMPERATURE = 0.4;
export const CODE_TEMPERATURE = 0.3;

// Alfabetos que nunca deben aparecer en una respuesta en español (fuera del código).
const FOREIGN = /[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0700-\u08FF\u0900-\u0DFF\u0E00-\u0E7F\u1100-\u11FF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const FOREIGN_RUN = /[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0700-\u08FF\u0900-\u0DFF\u0E00-\u0E7F\u1100-\u11FF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uFB50-\uFDFF\uFE70-\uFEFF\u064B-\u065F\u0670]+(?:[\s\u200C\u200E\u200F]+[\u0370-\u03FF\u0400-\u052F\u0590-\u05FF\u0600-\u06FF\u0700-\u08FF\u0900-\u0DFF\u0E00-\u0E7F\u1100-\u11FF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uFB50-\uFDFF\uFE70-\uFEFF]+)*/g;

/** Separa el texto normal de los bloques de código (```…``` y `…`), que no se tocan. */
function splitCode(text: string): { code: boolean; s: string }[] {
  const out: { code: boolean; s: string }[] = [];
  const re = /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;
  let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ code: false, s: text.slice(last, m.index) });
    out.push({ code: true, s: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ code: false, s: text.slice(last) });
  return out;
}

/** ¿Hay letras de otro alfabeto fuera del código? */
export function hasForeignScript(text: string): boolean {
  return splitCode(text).some(p => !p.code && FOREIGN.test(p.s));
}

/**
 * Quita lo escrito en otro alfabeto fuera del código y arregla los espacios que quedan.
 * «un ambiente e الملائمة para todos» → «un ambiente para todos» (también cae la «e» suelta que unía las palabras).
 */
export function stripForeignScript(text: string): string {
  return splitCode(text).map(p => {
    if (p.code || !FOREIGN.test(p.s)) return p.s;
    return p.s
      .replace(new RegExp(`(\\s(?:y|e|o|u|de|del|la|el|en|a))?\\s*${FOREIGN_RUN.source}`, "g"), "")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/ +([.,;:!?)])/g, "$1")
      .replace(/\( *\)/g, "");
  }).join("");
}

/** ¿La persona escribió ella misma en otro alfabeto? Entonces no se borra (p. ej. pide traducir una palabra al ruso). */
export function userUsesForeignScript(messages: { role: string; content: unknown }[]): boolean {
  return messages.some(m => m.role === "user" && (typeof m.content === "string"
    ? FOREIGN.test(m.content)
    : Array.isArray(m.content) && m.content.some(p => p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string" && FOREIGN.test((p as { text: string }).text))));
}
