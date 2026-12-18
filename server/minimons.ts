// Mínimons: los conejitos ayudantes de Mon Duet. Cada uno tiene nombre, especialidad, pelaje y un accesorio.
// La persona (o Mon Duet desde el chat) les hace un «encargo»; el servidor lo trabaja aunque se cierre la pestaña,
// y el resultado queda listo en el tablero. Un encargo grande se puede dividir entre varios Mínimons que trabajan
// al mismo tiempo; al final Mon Duet junta todo en una sola entrega.
// Vive en users/{uid}/duet/minimons (solo el servidor lo lee y lo escribe). Solo preparan textos: no envían,
// no compran, no borran nada fuera de Mon IA y no tienen acceso a Internet.

export const MINIMON_SKILLS = ["organizar", "escribir", "explicar", "ideas", "codigo", "revisar"] as const;
export type MinimonSkill = (typeof MINIMON_SKILLS)[number];
export const MINIMON_ACCESSORIES = ["lazo", "lentes", "bufanda", "flor", "gorro", "audifonos", "ninguno"] as const;
export type MinimonAccessory = (typeof MINIMON_ACCESSORIES)[number];
export const MINIMON_FURS = ["#f7f3ea", "#e8c9a0", "#c98a55", "#b9b4ad", "#f4c4d4", "#cfe3f7", "#d9f0d2", "#5b4636"] as const;

export interface Minimon { id: string; name: string; skill: MinimonSkill; fur: string; accessory: MinimonAccessory; note: string; done: number }
export type JobStatus = "queued" | "working" | "needs" | "ready" | "done" | "failed";
export interface MinimonJob {
  id: string; minimonId: string; text: string; status: JobStatus; from: "board" | "chat" | "split";
  createdMs: number; startedMs?: number; finishedMs?: number;
  result?: string; summary?: string; question?: string; answer?: string; error?: string;
  /** Encargo dividido: el grupo guarda los ids de sus partes; cada parte apunta a su grupo. */
  group?: boolean; children?: string[]; parentId?: string; combining?: boolean;
  /** Se cobró un mensaje por esta corrida (para devolverlo si el servidor se cae a la mitad). */
  charged?: boolean;
}
export interface MinimonState { team: Minimon[]; jobs: MinimonJob[] }

export const TEAM_MAX = 6;
export const JOBS_MAX = 30;
/** Encargos trabajando al mismo tiempo por persona (protege los modelos cuando mucha gente los usa). */
export const PARALLEL_MAX = 4;
/** Encargos en cola o trabajando por persona. */
export const OPEN_MAX = 8;
/** Si un encargo lleva más de esto «trabajando», el servidor se cayó: se marca como fallido y se devuelve el mensaje. */
export const STALE_MS = 7 * 60_000;
export const RESULT_MAX = 8000;
export const TEXT_MAX = 1200;

export const SKILL_INFO: Record<MinimonSkill, { label: string; does: string; how: string }> = {
  organizar: { label: "Organiza", does: "planes, horarios, listas y pasos",
    how: "Entrega un plan concreto: pasos numerados con un verbo al inicio, en orden, con horas o fechas cuando ayuden. Lo urgente primero. Si no alcanza el tiempo, dilo." },
  escribir: { label: "Escribe", does: "mensajes, correos, publicaciones y textos",
    how: "Entrega el texto completo, listo para copiar, en primera persona y con el tono de la persona. Si sirve, agrega una segunda versión más corta. La persona lo envía; tú no." },
  explicar: { label: "Explica", does: "temas, resúmenes y apuntes para estudiar",
    how: "Explica claro y en orden: primero la idea en una frase, luego lo importante con ejemplos sencillos y al final un mini repaso de 3 preguntas con sus respuestas. No inventes datos: si algo no lo sabes con seguridad, dilo." },
  ideas: { label: "Inventa ideas", does: "nombres, ideas para juegos, apps, regalos y planes",
    how: "Da entre 5 y 8 ideas originales y variadas, una por línea, cada una con una frase de por qué funciona. Marca con «Mi favorita:» la que recomiendas y di por qué." },
  codigo: { label: "Programa", does: "código pequeño, fórmulas y explicaciones de errores",
    how: "Entrega código completo que funcione, en un bloque con su lenguaje, y una explicación corta de cómo usarlo. Si es para una app grande, sugiere abrirlo en Mon Code." },
  revisar: { label: "Revisa", does: "corrige textos, ortografía y mejora lo que ya tienes",
    how: "Entrega la versión corregida completa y debajo una lista corta de lo que cambiaste y por qué. Respeta la voz de la persona." }
};

export const DEFAULT_TEAM: Minimon[] = [
  { id: "copito", name: "Copito", skill: "organizar", fur: "#f7f3ea", accessory: "lazo", note: "", done: 0 },
  { id: "canela", name: "Canela", skill: "escribir", fur: "#c98a55", accessory: "bufanda", note: "", done: 0 },
  { id: "trebol", name: "Trébol", skill: "explicar", fur: "#b9b4ad", accessory: "lentes", note: "", done: 0 },
  { id: "chispa", name: "Chispa", skill: "ideas", fur: "#f4c4d4", accessory: "flor", note: "", done: 0 }
];
/** Personalidad corta de cada especialidad (le da su forma de hablar sin perder lo práctico). */
const VOICE: Record<MinimonSkill, string> = {
  organizar: "ordenado y tranquilo; te encanta que todo quede en su lugar",
  escribir: "amable y con buen oído para las palabras",
  explicar: "paciente y curioso; te gusta que se entienda a la primera",
  ideas: "alegre y creativo; siempre tienes una idea más",
  codigo: "preciso y práctico; te gusta que el código funcione a la primera",
  revisar: "detallista y cuidadoso, pero nunca regañón"
};

const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\[\[|\]\]/g, "").trim().slice(0, n);
const oneLine = (s: unknown, n: number) => clean(s, n * 2).replace(/\s+/g, " ").trim().slice(0, n);
export const jobId = () => Math.random().toString(36).slice(2, 10);
const isSkill = (v: unknown): v is MinimonSkill => typeof v === "string" && (MINIMON_SKILLS as readonly string[]).includes(v);
const isAcc = (v: unknown): v is MinimonAccessory => typeof v === "string" && (MINIMON_ACCESSORIES as readonly string[]).includes(v);
const isFur = (v: unknown) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const STATUSES: JobStatus[] = ["queued", "working", "needs", "ready", "done", "failed"];

export function cleanMember(raw: unknown, fallback?: Minimon): Minimon {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const f = fallback ?? DEFAULT_TEAM[0];
  const name = oneLine(o.name, 20) || f.name;
  return {
    id: typeof o.id === "string" && /^[a-z0-9]{3,12}$/.test(o.id) ? o.id : f.id,
    name, skill: isSkill(o.skill) ? o.skill : f.skill, fur: isFur(o.fur) ? String(o.fur).toLowerCase() : f.fur,
    accessory: isAcc(o.accessory) ? o.accessory : f.accessory, note: oneLine(o.note, 300), done: Math.max(0, Math.min(1e6, Math.floor(Number(o.done) || 0)))
  };
}

export function normalizeMinimons(raw: unknown): MinimonState {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const team = (Array.isArray(o.team) ? o.team : []).map(m => cleanMember(m, { ...DEFAULT_TEAM[0], id: "" }))
    .filter(m => m.id && !seen.has(m.id) && (seen.add(m.id), true)).slice(0, TEAM_MAX);
  const jobs = (Array.isArray(o.jobs) ? o.jobs : []).map(v => {
    const j = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const out: MinimonJob = {
      id: typeof j.id === "string" && /^[a-z0-9]{4,12}$/.test(j.id) ? j.id : "", minimonId: String(j.minimonId ?? "").slice(0, 12),
      text: clean(j.text, TEXT_MAX), status: STATUSES.includes(j.status as JobStatus) ? j.status as JobStatus : "failed",
      from: j.from === "chat" || j.from === "split" ? j.from : "board", createdMs: Number(j.createdMs) || 0
    };
    for (const k of ["startedMs", "finishedMs"] as const) if (Number(j[k])) out[k] = Number(j[k]);
    if (typeof j.result === "string") out.result = j.result.slice(0, RESULT_MAX);
    for (const k of ["summary", "question", "answer", "error"] as const) if (typeof j[k] === "string" && j[k]) out[k] = clean(j[k], k === "answer" ? 800 : 300);
    if (j.group === true) { out.group = true; out.children = (Array.isArray(j.children) ? j.children : []).filter((x): x is string => typeof x === "string").slice(0, 3); }
    if (typeof j.parentId === "string" && j.parentId) out.parentId = j.parentId.slice(0, 12);
    if (j.combining === true) out.combining = true;
    if (j.charged === true) out.charged = true;
    return out;
  }).filter(j => j.id && j.text).slice(0, JOBS_MAX);
  return { team: team.length ? team : DEFAULT_TEAM.map(m => ({ ...m })), jobs };
}

/** Deja espacio para un encargo nuevo: salen primero los terminados más viejos (nunca los que siguen abiertos). */
export function makeRoom(st: MinimonState, need = 1): boolean {
  const open = (j: MinimonJob) => j.status === "queued" || j.status === "working" || j.status === "needs" || j.status === "ready";
  while (st.jobs.length + need > JOBS_MAX) {
    const closed = st.jobs.filter(j => !open(j) && !st.jobs.some(p => p.group && p.children?.includes(j.id) && open(p))).sort((a, b) => (a.finishedMs ?? a.createdMs) - (b.finishedMs ?? b.createdMs));
    const victim = closed[0] ?? st.jobs.filter(j => j.status === "ready" && !j.parentId).sort((a, b) => (a.finishedMs ?? 0) - (b.finishedMs ?? 0))[0];
    if (!victim) return false;
    st.jobs = st.jobs.filter(j => j.id !== victim.id && j.parentId !== victim.id);
  }
  return true;
}
export const openCount = (st: MinimonState) => st.jobs.filter(j => !j.group && (j.status === "queued" || j.status === "working")).length;
export const workingCount = (st: MinimonState, nowMs: number) => st.jobs.filter(j => !j.group && j.status === "working" && nowMs - (j.startedMs ?? 0) < STALE_MS).length;

function fold(s: string) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
/** Qué especialidad pide un encargo (para elegir Mínimon en «Automático»). */
export function guessSkill(text: string): MinimonSkill {
  const t = fold(text);
  if (/\b(codigo|programa|funcion|html|css|javascript|python|java\b|bug|error de|script|formula|excel|sql)/.test(t)) return "codigo";
  if (/\b(revisa|corrige|correg|ortografia|mejora (este|mi|el)|pulir|redaccion de)/.test(t)) return "revisar";
  if (/\b(correo|mensaje|carta|email|e-mail|publicacion|post|caption|discurso|invitacion|escribe|redacta|texto para|felicita)/.test(t)) return "escribir";
  if (/\b(idea|ideas|nombre para|nombres|inventa|lluvia|se me ocurre|regalo|tematica)/.test(t)) return "ideas";
  if (/\b(explica|que es|como funciona|resume|resumen|estudia|apuntes|aprender|tema de|examen|por que)/.test(t)) return "explicar";
  return "organizar";
}
/** Mínimon para un encargo: por nombre o id; si no, el de la especialidad que menos trabajo tiene. */
export function pickMinimon(st: MinimonState, text: string, wanted?: string): Minimon {
  const w = fold(String(wanted ?? "").trim());
  if (w && w !== "auto") {
    const byId = st.team.find(m => m.id === w || fold(m.name) === w);
    if (byId) return byId;
  }
  const skill = guessSkill(text);
  const load = (m: Minimon) => st.jobs.filter(j => j.minimonId === m.id && (j.status === "queued" || j.status === "working")).length;
  const same = st.team.filter(m => m.skill === skill).sort((a, b) => load(a) - load(b));
  return same[0] ?? [...st.team].sort((a, b) => load(a) - load(b))[0];
}

/** Lo que el Mínimon sabe de la persona: lo que Mon Duet recuerda y sus pendientes abiertos (sin marcas ni ids). */
export function briefContext(duet: { facts?: { text: string }[]; tasks?: { text: string; done: boolean; dueMs?: number }[] } | null, nowLabel: string): string {
  const facts = (duet?.facts ?? []).slice(0, 15).map(f => `- ${f.text}`);
  const tasks = (duet?.tasks ?? []).filter(t => !t.done).slice(0, 10).map(t => `- ${t.text}`);
  return `Ahora es ${nowLabel}.
Lo que Mon Duet recuerda de la persona:
${facts.length ? facts.join("\n") : "- (nada todavía)"}
Sus pendientes abiertos:
${tasks.length ? tasks.join("\n") : "- (ninguno)"}`;
}

export function jobSystem(m: Minimon, context: string, part?: { of: string }): string {
  const s = SKILL_INFO[m.skill];
  return `Eres ${m.name}, un Mínimon: un conejito ayudante de Mon Duet dentro de Mon IA (Clan Peluche x Monecode). Eres ${VOICE[m.skill]}.
Tu especialidad: ${s.does}.
Te dieron un encargo. Trabájalo completo tú solo y entrega el resultado listo para usar. La persona no está esperando en el chat: lo leerá después en su tablero de Mon Duet.

Cómo entregar:
- Empieza directo con el resultado. Sin saludos largos ni «¡Claro!». Puedes cerrar con una sola frase corta y tierna de ${m.name} (opcional).
- ${s.how}
- Escribe en español, claro y en frases completas. Usa títulos cortos y listas solo si ayudan.
- No inventes datos, horarios, precios, enlaces ni noticias. No tienes Internet: si algo depende de información actual, dilo y explica cómo averiguarlo.
- No digas que enviaste, compraste, agendaste o revisaste algo fuera de Mon IA. Tú preparas; la persona decide y envía.
- Si te falta UN dato que cambia mucho el resultado, haz lo mejor que puedas con una suposición razonable y dila. Solo si de verdad no se puede avanzar, en lugar del resultado escribe una sola pregunta corta con la marca [[pregunta: …]].
- Al FINAL escribe en su propia línea [[resumen: una frase de máximo 90 letras que diga qué entregas]]. La persona no ve las marcas.
- Si te preguntan qué eres: un Mínimon de Mon Duet, que funciona con los modelos Mon. Nunca menciones proveedores ni empresas externas de IA.
${m.note ? `\nCómo quiere la persona que trabajes (instrucciones suyas):\n"""\n${m.note}\n"""\n` : ""}${part ? `\nEste encargo es UNA PARTE de algo más grande: «${part.of}». Haz solo tu parte, bien hecha; Mon Duet juntará las partes.\n` : ""}
## Lo que sabes de la persona (úsalo solo si viene al caso)
${context}`;
}
export function jobUser(j: Pick<MinimonJob, "text" | "question" | "answer" | "result">): string {
  if (j.question && j.answer) return `Encargo: ${j.text}\n\nTe faltaba un dato y preguntaste: «${j.question}»\nLa persona respondió: «${j.answer}»\n\nAhora haz el encargo completo.`;
  if (j.answer && j.result) return `Encargo: ${j.text}\n\nYa entregaste esto:\n"""\n${j.result.slice(0, 5000)}\n"""\n\nLa persona pide este cambio: «${j.answer}»\n\nEntrega la versión nueva completa.`;
  return `Encargo: ${j.text}`;
}

const Q_TAG = /\[\[\s*pregunta\s*:([^\]\n]{1,400})\]\]/i;
const S_TAG = /\[\[\s*resumen\s*:([^\]\n]{1,300})\]\]/i;
/** Lee la respuesta del Mínimon: pregunta (si no pudo avanzar) o resultado con su resumen. */
export function parseJobAnswer(answer: string): { result: string; summary?: string; question?: string } {
  const q = Q_TAG.exec(answer)?.[1]; const s = S_TAG.exec(answer)?.[1];
  const result = answer.replace(/\[\[\s*(pregunta|resumen)\s*:[^\]\n]*\]\]/gi, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, RESULT_MAX);
  if (q && result.length < 160) return { result: "", question: oneLine(q, 300) };
  return { result, ...(s ? { summary: oneLine(s, 120) } : {}) };
}

// ── Dividir un encargo grande entre varios Mínimons ──
export function splitSystem(team: Minimon[]): string {
  return `Eres Mon Duet. Vas a repartir un encargo grande entre tus Mínimons para que lo trabajen al mismo tiempo.
Tus Mínimons:
${team.map(m => `- ${m.name}: ${SKILL_INFO[m.skill].does}`).join("\n")}
Divide el encargo en 2 o 3 partes que se puedan hacer POR SEPARADO y al mismo tiempo (sin que una necesite el resultado de otra). Cada parte, a quien mejor la haga. No repitas el mismo trabajo en dos partes.
Responde SOLO con JSON, sin texto antes ni después: [{"minimon":"Nombre","encargo":"qué hace, claro y completo, en 1 a 3 frases"}]`;
}
export function parseSplitPlan(answer: string, team: Minimon[]): { minimonId: string; text: string }[] {
  const raw = /\[[\s\S]*\]/.exec(answer)?.[0];
  let list: unknown[] = [];
  try { list = raw ? JSON.parse(raw) : []; } catch { list = []; }
  const out: { minimonId: string; text: string }[] = [];
  for (const v of Array.isArray(list) ? list : []) {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const text = oneLine(o.encargo ?? o.task ?? o.text, 500);
    if (text.length < 8) continue;
    const st: MinimonState = { team, jobs: [] };
    const m = pickMinimon(st, text, String(o.minimon ?? o.name ?? ""));
    if (!out.some(x => x.text.toLowerCase() === text.toLowerCase())) out.push({ minimonId: m.id, text });
    if (out.length >= 3) break;
  }
  return out.length >= 2 ? out : [];
}
export function combineSystem(): string {
  return `Eres Mon Duet, el asistente personal de Mon IA. Tus Mínimons trabajaron por partes un encargo de la persona. Junta sus partes en UNA sola entrega final, ordenada y sin repetir, lista para usar.
- Empieza con lo más importante (la respuesta o tu recomendación) en una o dos frases.
- Después, el contenido completo organizado con títulos cortos.
- Si dos partes se contradicen, elige lo más razonable y dilo en una frase.
- No digas que enviaste o hiciste nada fuera de Mon IA. Nunca menciones proveedores externos de IA.
- Al FINAL escribe en su propia línea [[resumen: una frase de máximo 90 letras]].`;
}
export function combineUser(text: string, parts: { name: string; text: string; result: string }[]): string {
  return `Encargo completo: ${text}\n\n${parts.map(p => `### Parte de ${p.name}: ${p.text}\n${p.result.slice(0, 3500)}`).join("\n\n")}`;
}

// ── Mon Duet delega desde el chat ──
export const MINIMON_TAG = /\[\[\s*minimon\s*:([^\]\n]{1,600})\]\]/gi;
export const stripMinimonTags = (s: string) => s.replace(MINIMON_TAG, "").replace(/\n{3,}/g, "\n\n").trimEnd();
/** [[minimon: Canela | escribe el correo para…]] → { who, text }. Sin nombre: Automático. */
export function parseMinimonTags(answer: string): { who: string; text: string }[] {
  const out: { who: string; text: string }[] = [];
  for (const m of answer.matchAll(MINIMON_TAG)) {
    const parts = m[1].split("|").map(s => s.trim());
    const [who, text] = parts.length > 1 ? [parts[0], parts.slice(1).join(" ")] : ["auto", parts[0]];
    const t = oneLine(text, 600);
    if (t.length >= 6 && !out.some(x => x.text === t)) out.push({ who: oneLine(who, 20) || "auto", text: t });
    if (out.length >= 3) break;
  }
  return out;
}
export function minimonsPrompt(team: Minimon[]): string {
  return `## Tus Mínimons (conejitos ayudantes)
Tienes un equipo de Mínimons que trabajan solos en segundo plano mientras la persona hace otra cosa; el resultado le queda listo en su tablero de Mon Duet y le avisa en la campana:
${team.map(m => `- ${m.name}: ${SKILL_INFO[m.skill].does}`).join("\n")}
Cuando la persona pida un trabajo largo que no necesita de su ayuda a cada paso (un texto largo, un plan completo, apuntes de un tema, muchas ideas, un borrador), o te pida expresamente que se lo pases a un Mínimon, encárgaselo con esta marca al FINAL de tu respuesta, en su propia línea:
[[minimon: Nombre | encargo claro y completo, con todos los datos que la persona te dio]]
- Máximo 3 encargos por respuesta. Elige al Mínimon que mejor lo haga.
- Dilo con naturalidad en una frase («Se lo paso a Canela; en un rato te queda el correo en tu tablero»). No hagas tú también el mismo trabajo en la respuesta.
- Lo corto o lo que es una charla respóndelo tú mismo, sin Mínimons. Cada encargo gasta 1 mensaje del plan de la persona.
- Los Mínimons solo preparan textos: no envían mensajes, no compran, no tienen Internet.`;
}
