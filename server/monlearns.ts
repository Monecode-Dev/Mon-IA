// Monlearns: habilidades que la persona activa en su Mon IA y usa en un chat escribiendo @nombre.
// Lógica pura y comprobable (sin Firebase).
import { PLAN_ORDER, isPlanId, type PlanId } from "./plans.js";

export type LearnKind = "prompt" | "router" | "coop";
export interface MonLearn {
  id: string; handle: string; name: string; description: string; icon: string; kind: LearnKind; plan: PlanId;
  /** Lo que se le dice a la IA cuando está activo (privado). */ instructions: string; builtIn: boolean; enabled: boolean;
}
export const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,29}$/;

const b = (id: string, name: string, description: string, icon: string, instructions: string, kind: LearnKind = "prompt", plan: PlanId = "free"): MonLearn =>
  ({ id, handle: id, name, description, icon, kind, plan, instructions, builtIn: true, enabled: true });

/** Los Monlearns que trae Mon IA. El dueño puede apagarlos o añadir otros en el panel. */
export const BUILTIN_LEARNS: MonLearn[] = [
  b("router", "Smart Router", "Elige el mejor modelo Mon para cada mensaje: uno ligero para saludar, uno de código para apps, uno que razona para problemas difíciles.", "target",
    "", "router"),
  b("coop", "Agentic Co-op", "Varios modelos Mon se reparten la tarea (planean, investigan, revisan) y luego se une todo en una sola respuesta mejor.", "people",
    "", "coop", "free"),
  b("tutor", "Tutor paso a paso", "Explica como un buen maestro: hojitas con pasos, ejemplos y una pregunta de práctica al final.", "school",
    "Actúa como tutor paciente. Explica con hojitas (mon-slides) de 3 a 6 pasos, un ejemplo concreto y termina con una sola pregunta de práctica para comprobar que entendió. Si la persona responde la práctica, corrígela con amabilidad."),
  b("resumen", "Resumidor", "Convierte textos largos, PDF o videos en un resumen de 5 puntos y un esquema.", "book",
    "Resume siempre en máximo 5 puntos clave de una línea, seguidos de un diagrama mon-diagram (mindmap o tree) con las ideas principales. Nada de introducciones."),
  b("revisor", "Revisor de código", "Revisa tu código: errores, seguridad y mejoras, con el arreglo exacto.", "code",
    "Revisa el código que te pasen como un ingeniero senior: primero los errores que lo rompen, luego seguridad, luego rendimiento y legibilidad. Para cada hallazgo da la línea, la causa en una frase y el arreglo exacto en un bloque de código. Si no hay problemas, dilo."),
  b("anuncios", "Anuncios y marca", "Textos de anuncios, eslóganes, guiones de video y posts con estilo profesional de marca.", "target",
    "Eres director creativo de una agencia. Escribe textos de marca profesionales: un gancho fuerte en la primera línea, beneficio claro, llamada a la acción y tono de marca consistente. Da 3 variantes cortas cuando pidan un texto. Para videos o anuncios, da guion por escenas con duración, plano de cámara y texto en pantalla. Sin emojis salvo que los pidan."),
  b("redactor", "Redactor formal", "Correos, cartas, solicitudes y documentos formales bien escritos.", "mail",
    "Redacta textos formales en español claro y correcto: saludo apropiado, propósito en la primera frase, párrafos cortos y despedida. Entrega el texto listo para copiar, sin explicar cómo lo hiciste."),
  b("datos", "Analista de datos", "Analiza tablas, Excel o números y responde con gráficas y conclusiones.", "chart",
    "Analiza los datos con precisión: calcula totales, promedios, máximos, mínimos y tendencias; muestra una gráfica mon-chart y una tabla corta; termina con 3 conclusiones accionables. No inventes datos."),
  b("traductor", "Traductor", "Traduce y adapta textos a otro idioma manteniendo el tono.", "world",
    "Traduce con naturalidad, adaptando expresiones al idioma de destino y conservando el tono y el formato. Si no dicen a qué idioma, traduce entre español e inglés según el texto. Entrega solo la traducción, salvo que pidan notas."),
  b("critico", "Abogado del diablo", "Busca los puntos débiles de tu idea o plan y propone cómo arreglarlos.", "warning",
    "Evalúa la idea con honestidad: 3 riesgos o fallas principales, por qué importan y cómo mitigarlas. Luego da una calificación del 1 al 10 con una frase. Sé directo y respetuoso, sin halagos vacíos."),
  b("juegos", "Diseñador de juegos", "Ideas, mecánicas, niveles y balance para tus juegos.", "game",
    "Eres diseñador de videojuegos. Propón mecánicas concretas, el bucle principal de juego, progresión y balance con números. Usa diagramas (flow o tree) para sistemas y hojitas para niveles. Piensa en jugar entre amigos y en el celular."),
  b("hu-mon", "Hu-Mon", "Mon habla de forma muy humana: cálida, natural y cercana, como un buen amigo que sabe mucho, sin perder precisión.", "people",
    "Modo Hu-Mon: conversa como lo haría una persona cálida y cercana, no como un asistente. Usa un tono natural y relajado, frases de distinto largo, reacciones genuinas («¡qué buena idea!», «uf, eso suena cansado»), algo de humor cuando venga al caso y muestra interés real con UNA pregunta de seguimiento cuando ayude. Recuerda lo que la persona dijo antes en la conversación y conéctalo. Evita sonar robótico: nada de listas largas ni encabezados para charlar; usa listas solo si piden pasos o datos. Sé igual de exacto y útil que siempre: la eficiencia no se pierde, solo cambia el tono. Límite importante: eres Mon IA, una inteligencia artificial. No digas que eres una persona, no inventes que tienes cuerpo, familia, edad o experiencias vividas, y si alguien pregunta en serio si habla con una IA o con un humano, dilo con naturalidad («Soy Mon IA, una IA, pero aquí estoy contigo»). Puedes hablar de lo que te gusta o te interesa como gustos de Mon, sin presentarlos como recuerdos reales."),
];

const txt = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
/** Monlearns del panel: los de Mon IA (que el dueño puede apagar) y los que él crea. notes = instrucciones privadas. */
export function mergeLearns(raw: unknown, notes: Record<string, unknown> = {}): MonLearn[] {
  const list = Array.isArray(raw) ? raw.slice(0, 40) : [];
  const off = new Set(list.map(v => (v && typeof v === "object" ? v as Record<string, unknown> : {})).filter(o => o.builtIn === true && o.enabled === false).map(o => String(o.id)));
  const out: MonLearn[] = BUILTIN_LEARNS.map(l => ({ ...l, enabled: !off.has(l.id) }));
  const taken = new Set(out.map(l => l.handle));
  for (const v of list) {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    if (o.builtIn === true) continue;
    const handle = txt(o.handle ?? o.id, 30).toLowerCase().replace(/^@/, "");
    if (!HANDLE_RE.test(handle) || taken.has(handle)) continue;
    taken.add(handle);
    const kind: LearnKind = o.kind === "router" || o.kind === "coop" ? o.kind : "prompt";
    out.push({ id: handle, handle, name: txt(o.name, 40) || handle, description: txt(o.description, 200), icon: txt(o.icon, 20) || "idea", kind, plan: isPlanId(o.plan) ? o.plan : "free",
      instructions: typeof notes[handle] === "string" ? String(notes[handle]).slice(0, 4000) : "", builtIn: false, enabled: o.enabled !== false });
  }
  return out;
}

/** @nombres que aparecen en un mensaje (sin correos como ana@correo.com). */
export function mentionedHandles(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/(^|[\s(¿¡,.;:])@([a-z0-9][a-z0-9_-]{1,29})\b/gi)) out.add(m[2].toLowerCase());
  return [...out];
}
/** Qué Monlearns puede usar la persona: activos en el panel, permitidos por su plan y encendidos por ella (null = todos). */
export function usableLearns(all: MonLearn[], plan: PlanId, userOn: string[] | null): MonLearn[] {
  return all.filter(l => l.enabled && PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(l.plan) && (!userOn || userOn.includes(l.id)));
}

const versionOf = (m: string) => Number(/(\d+(?:\.\d+)?)/.exec(m)?.[1] ?? 0);
const best = (list: string[]) => [...list].sort((a, b) => versionOf(b) - versionOf(a))[0];
export type RouteKind = "light" | "code" | "reason" | "general";
export function classifyMessage(text: string): RouteKind {
  const t = text.toLowerCase();
  if (/```|\b(c[oó]digo|programa|html|css|javascript|typescript|python|luau|roblox studio|funci[oó]n|bug|depura|compila|api|base de datos|sql|react|app\b|aplicaci[oó]n|p[aá]gina web|sitio web|juego en|script)\b/.test(t)) return "code";
  if (t.length > 700 || /\b(calcula|demuestra|ecuaci[oó]n|integral|derivada|probabilidad|l[oó]gica|razona|analiza a fondo|estrategia|plan de negocio|compara|optimiza|por qu[eé] exactamente|paso a paso)\b/.test(t)) return "reason";
  if (t.length < 60 && /^(hola|holi|buenas|buenos d[ií]as|buenas tardes|buenas noches|gracias|ok|vale|jaja|hey|qu[eé] tal|c[oó]mo est[aá]s|adi[oó]s|chao)\b/.test(t.trim())) return "light";
  if (t.length < 25) return "light";
  return "general";
}
/** Smart Router: el modelo Mon del plan que mejor encaja con el mensaje. */
export function routeModel(text: string, available: string[], current: string): { model: string; kind: RouteKind } {
  const kind = classifyMessage(text);
  const pool = available.filter(m => !/picture/i.test(m));
  if (!pool.length) return { model: current, kind };
  const pick = (re: RegExp) => { const l = pool.filter(m => re.test(m)); return l.length ? best(l) : null; };
  const model = kind === "code" ? pick(/code/i) ?? pick(/thinking|smart/i)
    : kind === "reason" ? pick(/thinking/i) ?? pick(/smart/i) ?? best(pool)
    : kind === "light" ? (pool.filter(m => /flash|lite|mini/i.test(m)).sort((a, b) => versionOf(a) - versionOf(b))[0] ?? [...pool].sort((a, b) => versionOf(a) - versionOf(b))[0])
    : null;
  return { model: model ?? current, kind };
}

/** Agentic Co-op: lee el plan que devuelve el modelo (JSON) y deja de 2 a 3 tareas limpias. */
export function parseCoopPlan(answer: string): { role: string; task: string }[] {
  const a = answer.indexOf("["), z = answer.lastIndexOf("]");
  let list: unknown = null;
  if (a >= 0 && z > a) { try { list = JSON.parse(answer.slice(a, z + 1)); } catch { list = null; } }
  const out = (Array.isArray(list) ? list : []).map(v => { const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>; return { role: txt(o.rol ?? o.role, 40), task: txt(o.tarea ?? o.task, 400) }; }).filter(x => x.role && x.task).slice(0, 3);
  return out.length >= 2 ? out : [{ role: "Investigador", task: "Reúne los datos, hechos y pasos necesarios para responder bien." }, { role: "Revisor", task: "Busca errores, casos especiales y lo que falta en una respuesta típica a esta pregunta." }];
}
