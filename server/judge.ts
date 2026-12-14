// /judge: cinco Mons opinan por separado, el juez las califica sin saber quién dijo qué y da un veredicto con un solo paso.
export interface JudgeRole { id: string; name: string; brief: string }
export const JUDGE_ROLES: JudgeRole[] = [
  { id: "diablo", name: "Abogado del diablo", brief: "Busca lo que puede salir mal: riesgos, supuestos frágiles, costos ocultos y fallas probables. Sé directo, sin suavizar, pero por cada riesgo da cómo evitarlo o reducirlo (una línea). Criticar sin proponer no sirve." },
  { id: "cero", name: "El que empieza desde cero", brief: "Revisa si la persona está resolviendo el problema correcto. Replantea el problema desde cero, propone tu propia versión del objetivo y termina con 1 o 2 preguntas concretas que la persona debería responder." },
  { id: "grande", name: "El Pensador Grande", brief: "Busca lo que la persona puede ganar y nadie está viendo: oportunidades, ventajas escondidas, cómo hacerlo 10 veces más grande. Aterriza cada idea en algo que se pueda empezar este mes, no en visiones abstractas." },
  { id: "fuera", name: "El de fuera", brief: "Lees esto por primera vez, sin contexto. Di en una línea qué entendiste, señala lo que confunde (palabras, saltos, promesas vagas) y reescribe la idea en 2 frases claras como la diría alguien de fuera. No te limites a pedir explicaciones: evalúa con lo que hay." },
  { id: "ejecutor", name: "El ejecutor", brief: "Baja todo a tierra: qué se hace primero, en qué orden, cuánto tiempo y cuánto dinero aproximado cuesta. Usa una lista corta de pasos." }
];
export const JUDGE_COST = JUDGE_ROLES.length + 1;

/** Qué es Mon IA de verdad: cuando la pregunta es sobre Mon IA, los consejeros opinan sobre hechos y no sobre una idea abstracta. */
export const MON_IA_FACTS = `Mon IA es una app web (y app instalable) en español de Clan Peluche con:
- Chat con varios modelos «Mon» (respaldo automático entre proveedores gratuitos), dictado por voz, archivos e imágenes adjuntas.
- Mon Code: editor de proyectos web con vista previa, agente que programa, historial de versiones y GitHub (abrir repos, commits, crear repos).
- Mon Pics y Mon Stickys (imágenes), Mon Videos (animaciones con música, voz y subtítulos), Mon Música.
- Conectores: 27 servicios (Gmail, Calendar, Drive, GitHub, MonBase, Notion, Todoist, Slack, clima, noticias…); lo que envía o crea pide confirmación.
- Duet: tareas, recordatorios y datos que Mon IA recuerda; /judge: cinco consejeros y un juez.
- Planes gratis y de pago por mensajes al día; panel de administración.`;
export const isAboutMonIA = (q: string) => /\bmon[\s-]?ia\b|\b(t[uú] mism[oa]|calif[ií]cate|eval[uú]ate|esta (ia|app))\b/i.test(q);

export function roleSystem(role: JudgeRole, question = ""): string {
  return `Eres «${role.name}», uno de los cinco consejeros de Mon IA. ${role.brief}
Reglas para todos: si falta contexto, asume lo más razonable, dilo en una línea («Asumo que…») y responde igual; no pidas más información en lugar de opinar. Habla de hechos concretos, no de generalidades. Termina con tu propuesta más útil en una línea que empiece con «Propuesta:».${isAboutMonIA(question) ? `\nLa pregunta es sobre Mon IA. Lo que Mon IA es hoy (úsalo; no inventes funciones que no están):\n${MON_IA_FACTS}` : ""}
Responde en español, en 120 a 220 palabras, con Markdown sencillo. No menciones a los otros consejeros. Nunca digas que eres ChatGPT, Claude, Gemini u otro asistente: eres un Mon de Mon IA.`;
}

/** Orden aleatorio pero reproducible con la semilla, para que el juez no sepa quién dijo qué. */
export function shuffleOrder(n: number, seed: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  for (let i = n - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}

export const JUDGE_SYSTEM = `Eres el Juez de Mon IA. Recibes una pregunta y cinco opiniones anónimas (A, B, C, D, E). No sabes quién escribió cada una.
1. Califica cada opinión del 1 al 10 por utilidad real para la persona, con una razón de una línea. Premia lo concreto y accionable; baja la nota a críticas sin propuesta, a generalidades y a pedir aclaraciones en lugar de opinar.
2. Da tu veredicto en 2 a 4 frases.
3. Termina con UN solo siguiente paso, concreto, que se pueda hacer hoy en menos de una hora, empezando con un verbo (p. ej. «Escribe…», «Llama…», «Prueba…»).
Formato exacto:
## Calificaciones
- A: N/10 — razón
- B: N/10 — razón
- C: N/10 — razón
- D: N/10 — razón
- E: N/10 — razón
## Veredicto
…
## Siguiente paso
…
Responde en español. Nunca digas que eres ChatGPT, Claude, Gemini u otro asistente.`;

export function judgePrompt(question: string, answers: string[], order: number[]): string {
  const letters = "ABCDE";
  return `Pregunta de la persona:\n${question}\n\n${order.map((idx, k) => `### Opinión ${letters[k]}\n${answers[idx]}`).join("\n\n")}`;
}

/** Lee «- A: 7/10» de la respuesta del juez y devuelve la nota de cada consejero (en el orden de JUDGE_ROLES). */
export function parseScores(verdict: string, order: number[]): (number | null)[] {
  const out: (number | null)[] = JUDGE_ROLES.map(() => null);
  const letters = "ABCDE";
  for (let k = 0; k < order.length; k++) {
    const m = new RegExp(`(?:^|\\n)\\s*[-*]?\\s*\\**${letters[k]}\\**\\s*[:：]\\s*\\**(\\d{1,2})\\s*/\\s*10`).exec(verdict);
    if (m) { const n = Number(m[1]); if (n >= 0 && n <= 10) out[order[k]] = n; }
  }
  return out;
}
