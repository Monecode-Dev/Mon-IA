// Mon Duet proactivo: pendientes, recordatorios y lo que recuerda de la persona.
// Vive en users/{uid}/duet/state (solo el servidor lo lee y escribe; el cliente usa duetState / duetUpdate).
// La IA propone cambios con marcas al final de su respuesta: [[pendiente: …]], [[recordar: …]], [[hecho: …]],
// [[olvidar: …]] y [[siguiente: …]]. El servidor las aplica y las quita del texto guardado.
import { getFirestore, FieldValue } from "firebase-admin/firestore";

export interface DuetTask { id: string; text: string; dueMs?: number; done: boolean; createdMs: number; doneMs?: number; channelId?: string; important?: boolean; repeat?: DuetRepeat }
export type DuetRepeat = "daily" | "weekdays" | "weekly" | "monthly";
export interface DuetFact { id: string; text: string; createdMs: number; channelId?: string }
/** Canal: un espacio por tema (un proyecto, un evento) con sus conversaciones, pendientes y memoria. */
export interface DuetChannel { id: string; name: string; emoji: string; createdMs: number }
export interface DuetState { tasks: DuetTask[]; facts: DuetFact[]; channels: DuetChannel[] }
export interface DuetChanges { added: string[]; done: string[]; remembered: string[]; forgotten: string[] }

export const DUET_MAX_TASKS = 60;
export const DUET_MAX_FACTS = 40;
export const DUET_MAX_CHANNELS = 20;
const TAG = /\[\[\s*(pendiente|recordar|hecho|olvidar|siguiente|canal)\s*:([^\]\n]{0,400})\]\]/gi;

const db = () => getFirestore();
const ref = (uid: string) => db().doc(`users/${uid}/duet/state`);
const newId = () => Math.random().toString(36).slice(2, 8);
/** Un emoji (o un símbolo corto) para el canal; si no hay, 💬. */
const cleanEmoji = (e: unknown) => { const s = String(e ?? "").replace(/[\sA-Za-z0-9<>\[\]"'`]/g, "").slice(0, 8); return s || "💬"; };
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

const REPEAT_LABEL: Record<DuetRepeat, string> = { daily: "cada día", weekdays: "de lunes a viernes", weekly: "cada semana", monthly: "cada mes" };
export const isRepeat = (r: unknown): r is DuetRepeat => r === "daily" || r === "weekdays" || r === "weekly" || r === "monthly";
function parseRepeat(s: string): DuetRepeat | undefined {
  const t = s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/lunes a viernes|dias habiles|entre semana/.test(t)) return "weekdays";
  if (/cada dia|diari|todos los dias/.test(t)) return "daily";
  if (/cada semana|semanal|todas las semanas/.test(t)) return "weekly";
  if (/cada mes|mensual|todos los meses/.test(t)) return "monthly";
  return undefined;
}
/** Siguiente fecha de un pendiente que se repite (en la hora local de la persona), siempre en el futuro. */
export function nextDue(dueMs: number, repeat: DuetRepeat, tz: string, nowMs: number): number | undefined {
  const [d, hm] = isoLocal(dueMs, tz).split(" ");
  let [y, mo, da] = d.split("-").map(Number);
  for (let i = 0; i < 800; i++) {
    const base = new Date(Date.UTC(y, mo - 1, da));
    if (repeat === "monthly") base.setUTCMonth(base.getUTCMonth() + 1);
    else base.setUTCDate(base.getUTCDate() + (repeat === "weekly" ? 7 : 1));
    if (repeat === "weekdays") while ([0, 6].includes(base.getUTCDay())) base.setUTCDate(base.getUTCDate() + 1);
    y = base.getUTCFullYear(); mo = base.getUTCMonth() + 1; da = base.getUTCDate();
    const ms = parseLocal(`${y}-${mo}-${da} ${hm}`, tz);
    if (ms === undefined) return undefined;
    if (ms > nowMs) return ms;
  }
  return undefined;
}
/** Marca un pendiente como hecho. Si se repite, deja listo el siguiente. */
function completeTask(st: DuetState, t: DuetTask, nowMs: number, tz: string) {
  t.done = true; t.doneMs = nowMs;
  if (t.repeat && t.dueMs) {
    const due = nextDue(t.dueMs, t.repeat, tz, nowMs);
    if (due) {
      st.tasks.unshift({ id: newId(), text: t.text, done: false, dueMs: due, createdMs: nowMs, repeat: t.repeat, ...(t.important ? { important: true } : {}), ...(t.channelId ? { channelId: t.channelId } : {}) });
      delete t.repeat;
    }
  }
}

function normalize(raw: FirebaseFirestore.DocumentData | undefined): DuetState {
  const tasks = Array.isArray(raw?.tasks) ? raw!.tasks : [];
  const facts = Array.isArray(raw?.facts) ? raw!.facts : [];
  const channels = Array.isArray(raw?.channels) ? raw!.channels : [];
  return {
    channels: channels.filter((c: DuetChannel) => c && typeof c.id === "string" && typeof c.name === "string").slice(0, DUET_MAX_CHANNELS),
    tasks: tasks.filter((t: DuetTask) => t && typeof t.id === "string" && typeof t.text === "string").slice(0, DUET_MAX_TASKS),
    facts: facts.filter((f: DuetFact) => f && typeof f.id === "string" && typeof f.text === "string").slice(0, DUET_MAX_FACTS)
  };
}
export async function loadDuet(uid: string): Promise<DuetState> {
  return normalize((await ref(uid).get()).data());
}

/** Texto que se agrega a las instrucciones de Mon Duet: fecha y hora, lo que recuerda y los pendientes. */
export function duetContext(state: DuetState, nowMs: number, tz: string, channelId?: string): string {
  const channel = channelId ? state.channels.find(c => c.id === channelId) : undefined;
  const chName = (id?: string) => { const c = id ? state.channels.find(x => x.id === id) : undefined; return c ? ` #${c.name}` : ""; };
  // En un canal: primero lo del canal; de lo demás, solo lo vencido o de hoy.
  const today0 = isoLocal(nowMs, tz).slice(0, 10);
  const inScope = (t: DuetTask) => !channel || t.channelId === channel.id || (!!t.dueMs && (t.dueMs < nowMs || isoLocal(t.dueMs, tz).startsWith(today0)));
  const open = state.tasks.filter(t => !t.done && inScope(t)).sort((a, b) => (a.dueMs ?? Infinity) - (b.dueMs ?? Infinity));
  const today = isoLocal(nowMs, tz).slice(0, 10);
  const line = (t: DuetTask) => {
    const due = t.dueMs ? isoLocal(t.dueMs, tz) : "";
    const flag = t.dueMs && t.dueMs < nowMs ? " (VENCIDO)" : due.startsWith(today) ? " (HOY)" : "";
    return `- [${t.id}] ${t.important ? "⭐ " : ""}${t.text}${due ? ` · para ${due}${flag}` : ""}${t.repeat ? ` · se repite ${REPEAT_LABEL[t.repeat]}` : ""}${channel ? "" : chName(t.channelId)}`;
  };
  return `## Memoria y pendientes de Mon Duet
Ahora es ${fmtLocal(nowMs, tz)} (zona ${tz}).

${channel ? `Estás en el canal «${channel.name}» ${channel.emoji}. Todo lo que anotes o recuerdes aquí queda en este canal. Concéntrate en ese tema.\n` : "Estás en la conversación general (sin canal).\n"}
Canales de la persona: ${state.channels.length ? state.channels.map(c => `${c.emoji} ${c.name}`).join(", ") : "(ninguno)"}

Lo que recuerdas de la persona (ella lo puede ver y borrar):
${state.facts.length ? state.facts.filter(f => !channel || !f.channelId || f.channelId === channel.id).slice(0, 30).map(f => `- ${f.text}${channel ? "" : chName(f.channelId)}`).join("\n") : "- (nada todavía)"}

Pendientes abiertos:
${open.length ? open.slice(0, 25).map(line).join("\n") : "- (ninguno)"}

## Cómo ser proactivo
- Al empezar una conversación nueva, si hay pendientes VENCIDOS o de HOY que tengan que ver con lo que te piden, menciónalos en una línea y ofrece ayuda concreta. No repitas la lista completa si no te la piden.
- Si la persona menciona algo que tiene que hacer (con o sin fecha), guárdalo como pendiente. Si menciona una fecha u hora, inclúyela.
- Si la persona cuenta algo estable sobre sí misma que te sirva después (su trabajo, sus horarios, cómo le gusta que le escribas, nombres de personas importantes), guárdalo. Nunca guardes contraseñas, números de tarjeta, datos de salud, dinero ni datos de otras personas que no sean necesarios.
- Si la persona dice que ya hizo algo de la lista, márcalo como hecho.
- Si la persona pide organizar su día o su semana, arma un plan por bloques de hora con los pendientes (primero lo ⭐ importante y lo VENCIDO), deja huecos para descansar y avisa si no alcanza el tiempo.
- Si algo se repite («todos los lunes», «cada día»), guárdalo con su repetición; cuando se marque hecho, Mon IA deja listo el siguiente.
- Adelántate: si ves un riesgo (dos cosas a la misma hora, un pendiente sin tiempo suficiente), dilo en una frase y propone cómo resolverlo.

## Marcas (van al FINAL de tu respuesta, cada una en su propia línea; la persona no las ve)
[[pendiente: texto corto del pendiente | AAAA-MM-DD HH:MM | importante | cada semana]]   (fecha, «importante» y la repetición son opcionales; la fecha va en la hora local de la persona; repeticiones: cada día, de lunes a viernes, cada semana, cada mes)
[[hecho: id o texto del pendiente]]
[[recordar: dato corto sobre la persona]]
[[olvidar: dato que la persona pide que olvides]]
[[siguiente: siguiente paso que la persona podría pedirte, escrito como si ella lo dijera]]
[[canal: nombre corto del canal | emoji]]   (propone crear un canal; la persona decide con un botón)
- Termina SIEMPRE con 2 o 3 marcas [[siguiente: …]] cortas (máximo 60 letras) y útiles para continuar.
- Propón un canal (máximo uno por respuesta) cuando la persona hable de un tema que va a durar (un proyecto, un evento, un viaje, una materia) y todavía no tenga canal para él. Dilo en una frase («Te propongo un canal para esto»). No lo propongas si ya están en ese canal o si ya existe uno parecido.
- Usa las demás marcas solo cuando de verdad corresponda. Nunca expliques las marcas ni las menciones en el texto.
- Cuando guardes un pendiente, dilo en el texto con naturalidad (por ejemplo: «Te lo anoto para el viernes a las 9»), porque Mon IA le avisará en la campana a esa hora.`;
}

/** Quita las marcas del texto visible. */
export function stripDuetTags(text: string): string {
  return text.replace(TAG, "").replace(/\n{3,}/g, "\n\n").trimEnd();
}

/** Aplica las marcas de una respuesta de Mon Duet. Devuelve los «siguientes pasos» y un resumen de cambios. */
export async function applyDuetTags(uid: string, answer: string, nowMs: number, tz: string, channelId?: string): Promise<{ next: string[]; changes: DuetChanges; proposeChannel?: { name: string; emoji: string } }> {
  const next: string[] = [];
  let proposeChannel: { name: string; emoji: string } | undefined;
  const ops: { kind: string; value: string }[] = [];
  for (const m of answer.matchAll(TAG)) {
    const kind = m[1].toLowerCase(); const value = m[2].trim();
    if (!value) continue;
    if (kind === "siguiente") { const s = clean(value, 80); if (s && next.length < 3 && !next.includes(s)) next.push(s); }
    else if (kind === "canal") { if (!proposeChannel) { const [n, e] = value.split("|"); const name = clean(n, 40); if (name) proposeChannel = { name, emoji: cleanEmoji(e) }; } }
    else ops.push({ kind, value });
  }
  const changes: DuetChanges = { added: [], done: [], remembered: [], forgotten: [] };
  if (!ops.length && !proposeChannel) return { next, changes };
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref(uid));
    const st = normalize(snap.data());
    const ch = channelId && st.channels.some(c => c.id === channelId) ? { channelId } : {};
    if (proposeChannel && st.channels.some(c => c.name.toLowerCase() === proposeChannel!.name.toLowerCase())) proposeChannel = undefined;
    const find = (v: string) => {
      const key = v.toLowerCase();
      return st.tasks.find(t => !t.done && t.id === v.trim()) ?? st.tasks.find(t => !t.done && (t.text.toLowerCase().includes(key) || key.includes(t.text.toLowerCase())));
    };
    for (const op of ops.slice(0, 12)) {
      if (op.kind === "pendiente") {
        const [rawText, ...extra] = op.value.split("|");
        const text = clean(rawText, 160);
        if (!text || st.tasks.some(t => !t.done && t.text.toLowerCase() === text.toLowerCase())) continue;
        let dueMs: number | undefined; let important = false; let repeat: DuetRepeat | undefined;
        for (const x of extra) {
          dueMs ??= parseLocal(x, tz);
          if (/importante|urgente|prioridad/i.test(x)) important = true;
          repeat ??= parseRepeat(x);
        }
        st.tasks.unshift({ id: newId(), text, createdMs: nowMs, done: false, ...(dueMs ? { dueMs } : {}), ...(important ? { important } : {}), ...(repeat && dueMs ? { repeat } : {}), ...ch });
        changes.added.push(text);
      } else if (op.kind === "hecho") {
        const t = find(op.value);
        if (t) { completeTask(st, t, nowMs, tz); changes.done.push(t.text); }
      } else if (op.kind === "recordar") {
        const text = clean(op.value, 160);
        if (!text || st.facts.some(f => f.text.toLowerCase() === text.toLowerCase())) continue;
        st.facts.unshift({ id: newId(), text, createdMs: nowMs, ...ch });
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
    if (ops.length) tx.set(ref(uid), { tasks: st.tasks, facts: st.facts, channels: st.channels, updatedAt: FieldValue.serverTimestamp() });
  });
  return { next, changes, ...(proposeChannel ? { proposeChannel } : {}) };
}

/** Cambios que hace la persona desde su tablero. */
export async function updateDuet(uid: string, op: string, data: { id?: unknown; text?: unknown; dueMs?: unknown; channelId?: unknown; emoji?: unknown; important?: unknown; repeat?: unknown; tz?: unknown }, nowMs: number): Promise<DuetState & { createdId?: string }> {
  let out: DuetState & { createdId?: string } = { tasks: [], facts: [], channels: [] };
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref(uid));
    const st = normalize(snap.data());
    const id = typeof data.id === "string" ? data.id : "";
    const chId = typeof data.channelId === "string" && st.channels.some(c => c.id === data.channelId) ? data.channelId : "";
    let createdId: string | undefined;
    if (op === "addChannel") {
      const name = clean(data.text, 40);
      if (!name) throw new Error("empty");
      const same = st.channels.find(c => c.name.toLowerCase() === name.toLowerCase());
      if (same) createdId = same.id;
      else {
        if (st.channels.length >= DUET_MAX_CHANNELS) throw new Error("full");
        createdId = newId();
        st.channels.push({ id: createdId, name, emoji: cleanEmoji(data.emoji), createdMs: nowMs });
      }
    } else if (op === "renameChannel") {
      const c = st.channels.find(x => x.id === id); const name = clean(data.text, 40);
      if (c && name) { c.name = name; if (data.emoji) c.emoji = cleanEmoji(data.emoji); }
    } else if (op === "deleteChannel") {
      // Lo del canal no se pierde: pasa a la parte general.
      st.channels = st.channels.filter(c => c.id !== id);
      st.tasks.forEach(t => { if (t.channelId === id) delete t.channelId; });
      st.facts.forEach(f => { if (f.channelId === id) delete f.channelId; });
    } else if (op === "add") {
      const text = clean(data.text, 160);
      if (!text) throw new Error("empty");
      const dueMs = typeof data.dueMs === "number" && Number.isFinite(data.dueMs) && data.dueMs > 0 ? data.dueMs : undefined;
      st.tasks.unshift({ id: newId(), text, createdMs: nowMs, done: false, ...(dueMs ? { dueMs } : {}), ...(chId ? { channelId: chId } : {}), ...(data.important === true ? { important: true } : {}), ...(dueMs && isRepeat(data.repeat) ? { repeat: data.repeat } : {}) });
    } else if (op === "toggle") {
      const t = st.tasks.find(x => x.id === id);
      if (t) { if (t.done) { t.done = false; delete t.doneMs; } else completeTask(st, t, nowMs, validTz(data.tz)); }
    } else if (op === "star") {
      const t = st.tasks.find(x => x.id === id);
      if (t) { if (t.important) delete t.important; else t.important = true; }
    } else if (op === "snooze") {
      // Posponer: nueva hora en el futuro (o quitar la hora con 0).
      const t = st.tasks.find(x => x.id === id);
      const ms = typeof data.dueMs === "number" && Number.isFinite(data.dueMs) ? data.dueMs : NaN;
      if (t && ms === 0) { delete t.dueMs; delete t.repeat; }
      else if (t && ms > nowMs) t.dueMs = ms;
    } else if (op === "moveTask") {
      const t = st.tasks.find(x => x.id === id);
      if (t) { if (chId) t.channelId = chId; else delete t.channelId; }
    } else if (op === "deleteTask") st.tasks = st.tasks.filter(t => t.id !== id);
    else if (op === "deleteFact") st.facts = st.facts.filter(f => f.id !== id);
    else if (op === "clearDone") st.tasks = st.tasks.filter(t => !t.done);
    else if (op === "forgetAll") st.facts = [];
    st.tasks = st.tasks.slice(0, DUET_MAX_TASKS);
    tx.set(ref(uid), { tasks: st.tasks, facts: st.facts, channels: st.channels, updatedAt: FieldValue.serverTimestamp() });
    out = { ...st, ...(createdId ? { createdId } : {}) };
  });
  return out;
}
