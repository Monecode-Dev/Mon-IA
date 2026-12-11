// Mon Duet proactivo: pendientes, recordatorios y lo que recuerda de la persona.
// Vive en users/{uid}/duet/state (solo el servidor lo lee y escribe; el cliente usa duetState / duetUpdate).
// La IA propone cambios con marcas al final de su respuesta: [[pendiente: …]], [[recordar: …]], [[hecho: …]],
// [[olvidar: …]] y [[siguiente: …]]. El servidor las aplica y las quita del texto guardado.
import { getFirestore, FieldValue } from "firebase-admin/firestore";

export interface DuetTask { id: string; text: string; dueMs?: number; done: boolean; createdMs: number; doneMs?: number }
export interface DuetFact { id: string; text: string; createdMs: number }
export interface DuetState { tasks: DuetTask[]; facts: DuetFact[] }
export interface DuetChanges { added: string[]; done: string[]; remembered: string[]; forgotten: string[] }

export const DUET_MAX_TASKS = 60;
export const DUET_MAX_FACTS = 40;
const TAG = /\[\[\s*(pendiente|recordar|hecho|olvidar|siguiente)\s*:([^\]\n]{0,400})\]\]/gi;

const db = () => getFirestore();
const ref = (uid: string) => db().doc(`users/${uid}/duet/state`);
const newId = () => Math.random().toString(36).slice(2, 8);
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\r\n\[\]<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

export function validTz(tz: unknown): string {
  const s = typeof tz === "string" ? tz.slice(0, 60) : "";
  try { if (s) { new Intl.DateTimeFormat("es", { timeZone: s }); return s; } } catch { /* zona inválida */ }
  return "America/Guatemala";
}

/** Diferencia (ms) entre la hora local de `tz` y UTC en el instante `ms`. */
function tzOffset(tz: string, ms: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(ms)).filter(x => x.type !== "literal").map(x => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}
/** «2026-12-12 09:00» (hora local de la persona) → milisegundos UTC. Sin hora: 9:00. */
export function parseLocal(s: string, tz: string): number | undefined {
  const m = /(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(s);
  if (!m) return undefined;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 9, m[5] ? +m[5] : 0);
  if (!Number.isFinite(guess)) return undefined;
  const ms = guess - tzOffset(tz, guess);
  return Number.isFinite(ms) ? ms : undefined;
}
export function fmtLocal(ms: number, tz: string): string {
  return new Intl.DateTimeFormat("es-GT", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}
const isoLocal = (ms: number, tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(ms)).filter(x => x.type !== "literal").map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};

function normalize(raw: FirebaseFirestore.DocumentData | undefined): DuetState {
  const tasks = Array.isArray(raw?.tasks) ? raw!.tasks : [];
  const facts = Array.isArray(raw?.facts) ? raw!.facts : [];
  return {
    tasks: tasks.filter((t: DuetTask) => t && typeof t.id === "string" && typeof t.text === "string").slice(0, DUET_MAX_TASKS),
    facts: facts.filter((f: DuetFact) => f && typeof f.id === "string" && typeof f.text === "string").slice(0, DUET_MAX_FACTS)
  };
}
export async function loadDuet(uid: string): Promise<DuetState> {
  return normalize((await ref(uid).get()).data());
}

/** Texto que se agrega a las instrucciones de Mon Duet: fecha y hora, lo que recuerda y los pendientes. */
export function duetContext(state: DuetState, nowMs: number, tz: string): string {
  const open = state.tasks.filter(t => !t.done).sort((a, b) => (a.dueMs ?? Infinity) - (b.dueMs ?? Infinity));
  const today = isoLocal(nowMs, tz).slice(0, 10);
  const line = (t: DuetTask) => {
    const due = t.dueMs ? isoLocal(t.dueMs, tz) : "";
    const flag = t.dueMs && t.dueMs < nowMs ? " (VENCIDO)" : due.startsWith(today) ? " (HOY)" : "";
    return `- [${t.id}] ${t.text}${due ? ` · para ${due}${flag}` : ""}`;
  };
  return `## Memoria y pendientes de Mon Duet
Ahora es ${fmtLocal(nowMs, tz)} (zona ${tz}).

Lo que recuerdas de la persona (ella lo puede ver y borrar):
${state.facts.length ? state.facts.map(f => `- ${f.text}`).join("\n") : "- (nada todavía)"}

Pendientes abiertos:
${open.length ? open.slice(0, 25).map(line).join("\n") : "- (ninguno)"}

## Cómo ser proactivo
- Al empezar una conversación nueva, si hay pendientes VENCIDOS o de HOY que tengan que ver con lo que te piden, menciónalos en una línea y ofrece ayuda concreta. No repitas la lista completa si no te la piden.
- Si la persona menciona algo que tiene que hacer (con o sin fecha), guárdalo como pendiente. Si menciona una fecha u hora, inclúyela.
- Si la persona cuenta algo estable sobre sí misma que te sirva después (su trabajo, sus horarios, cómo le gusta que le escribas, nombres de personas importantes), guárdalo. Nunca guardes contraseñas, números de tarjeta, datos de salud, dinero ni datos de otras personas que no sean necesarios.
- Si la persona dice que ya hizo algo de la lista, márcalo como hecho.
- Adelántate: si ves un riesgo (dos cosas a la misma hora, un pendiente sin tiempo suficiente), dilo en una frase y propone cómo resolverlo.

## Marcas (van al FINAL de tu respuesta, cada una en su propia línea; la persona no las ve)
[[pendiente: texto corto del pendiente | AAAA-MM-DD HH:MM]]   (la fecha es opcional y va en la hora local de la persona)
[[hecho: id o texto del pendiente]]
[[recordar: dato corto sobre la persona]]
[[olvidar: dato que la persona pide que olvides]]
[[siguiente: siguiente paso que la persona podría pedirte, escrito como si ella lo dijera]]
- Termina SIEMPRE con 2 o 3 marcas [[siguiente: …]] cortas (máximo 60 letras) y útiles para continuar.
- Usa las demás marcas solo cuando de verdad corresponda. Nunca expliques las marcas ni las menciones en el texto.
- Cuando guardes un pendiente, dilo en el texto con naturalidad (por ejemplo: «Te lo anoto para el viernes a las 9»), porque Mon IA le avisará en la campana a esa hora.`;
}

/** Quita las marcas del texto visible. */
export function stripDuetTags(text: string): string {
  return text.replace(TAG, "").replace(/\n{3,}/g, "\n\n").trimEnd();
}

/** Aplica las marcas de una respuesta de Mon Duet. Devuelve los «siguientes pasos» y un resumen de cambios. */
export async function applyDuetTags(uid: string, answer: string, nowMs: number, tz: string): Promise<{ next: string[]; changes: DuetChanges }> {
  const next: string[] = [];
  const ops: { kind: string; value: string }[] = [];
  for (const m of answer.matchAll(TAG)) {
    const kind = m[1].toLowerCase(); const value = m[2].trim();
    if (!value) continue;
    if (kind === "siguiente") { const s = clean(value, 80); if (s && next.length < 3 && !next.includes(s)) next.push(s); }
    else ops.push({ kind, value });
  }
  const changes: DuetChanges = { added: [], done: [], remembered: [], forgotten: [] };
  if (!ops.length) return { next, changes };
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref(uid));
    const st = normalize(snap.data());
    const find = (v: string) => {
      const key = v.toLowerCase();
      return st.tasks.find(t => !t.done && t.id === v.trim()) ?? st.tasks.find(t => !t.done && (t.text.toLowerCase().includes(key) || key.includes(t.text.toLowerCase())));
    };
    for (const op of ops.slice(0, 12)) {
      if (op.kind === "pendiente") {
        const [rawText, rawDue] = op.value.split("|");
        const text = clean(rawText, 160);
        if (!text || st.tasks.some(t => !t.done && t.text.toLowerCase() === text.toLowerCase())) continue;
        const dueMs = rawDue ? parseLocal(rawDue, tz) : undefined;
        st.tasks.unshift({ id: newId(), text, createdMs: nowMs, done: false, ...(dueMs ? { dueMs } : {}) });
        changes.added.push(text);
      } else if (op.kind === "hecho") {
        const t = find(op.value);
        if (t) { t.done = true; t.doneMs = nowMs; changes.done.push(t.text); }
      } else if (op.kind === "recordar") {
        const text = clean(op.value, 160);
        if (!text || st.facts.some(f => f.text.toLowerCase() === text.toLowerCase())) continue;
        st.facts.unshift({ id: newId(), text, createdMs: nowMs });
        changes.remembered.push(text);
      } else if (op.kind === "olvidar") {
        const key = op.value.toLowerCase().trim();
        const before = st.facts.length;
        st.facts = st.facts.filter(f => !(f.text.toLowerCase().includes(key) || key.includes(f.text.toLowerCase())));
        if (st.facts.length < before) changes.forgotten.push(clean(op.value, 80));
      }
    }
    // Los hechos más viejos salen primero cuando se llena la lista.
    const open = st.tasks.filter(t => !t.done); const done = st.tasks.filter(t => t.done).sort((a, b) => (b.doneMs ?? 0) - (a.doneMs ?? 0));
    st.tasks = [...open, ...done].slice(0, DUET_MAX_TASKS);
    st.facts = st.facts.slice(0, DUET_MAX_FACTS);
    tx.set(ref(uid), { tasks: st.tasks, facts: st.facts, updatedAt: FieldValue.serverTimestamp() });
  });
  return { next, changes };
}

/** Cambios que hace la persona desde su tablero. */
export async function updateDuet(uid: string, op: string, data: { id?: unknown; text?: unknown; dueMs?: unknown }, nowMs: number): Promise<DuetState> {
  let out: DuetState = { tasks: [], facts: [] };
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref(uid));
    const st = normalize(snap.data());
    const id = typeof data.id === "string" ? data.id : "";
    if (op === "add") {
      const text = clean(data.text, 160);
      if (!text) throw new Error("empty");
      const dueMs = typeof data.dueMs === "number" && Number.isFinite(data.dueMs) && data.dueMs > 0 ? data.dueMs : undefined;
      st.tasks.unshift({ id: newId(), text, createdMs: nowMs, done: false, ...(dueMs ? { dueMs } : {}) });
    } else if (op === "toggle") {
      const t = st.tasks.find(x => x.id === id);
      if (t) { t.done = !t.done; if (t.done) t.doneMs = nowMs; else delete t.doneMs; }
    } else if (op === "deleteTask") st.tasks = st.tasks.filter(t => t.id !== id);
    else if (op === "deleteFact") st.facts = st.facts.filter(f => f.id !== id);
    else if (op === "clearDone") st.tasks = st.tasks.filter(t => !t.done);
    else if (op === "forgetAll") st.facts = [];
    st.tasks = st.tasks.slice(0, DUET_MAX_TASKS);
    tx.set(ref(uid), { tasks: st.tasks, facts: st.facts, updatedAt: FieldValue.serverTimestamp() });
    out = st;
  });
  return out;
}
