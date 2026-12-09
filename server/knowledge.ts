// Enciclopedia de Clan Peluche: modelo de datos, búsqueda y contexto para la IA.
// Lógica pura (sin Firebase) para poder probarla. La autoridad del canon es SOLO el propietario.

export const KNOWLEDGE_STATUSES = ["canon", "teoria", "pendiente", "archivado"] as const;
export type KnowledgeStatus = (typeof KNOWLEDGE_STATUSES)[number];
export const STATUS_LABEL: Record<KnowledgeStatus, string> = { canon: "CANON", teoria: "TEORÍA", pendiente: "PENDIENTE", archivado: "ARCHIVADO" };

export const DEFAULT_CATEGORIES = [
  "Personajes", "Familias", "Relaciones", "Poderes", "Habilidades", "Transformaciones", "Clanes", "Organizaciones", "Maestros",
  "Especies", "Monstruos", "Rangos y jerarquías", "Historia", "Temporadas", "Acontecimientos", "Lugares", "Artefactos",
  "Cosmología", "Universos", "Multiversos", "Cosmoversos", "Reglas", "Otros"
];

export interface Relation { targetId: string; type: string; note?: string }
export interface KnowledgeEntry {
  id: string; name: string; aliases: string[]; description: string; category: string; status: KnowledgeStatus;
  tags: string[]; relations: Relation[]; sources: string; imageIds: string[];
}

const STOP = new Set(("a al algo algun alguna como con cual cuales cuando de del el ella ellas ello ellos en entre era es esa ese eso esta este esto fue ha hay la las le les lo los mas me mi mis muy no nos o para pero por que se si sin sobre su sus te tiene tienen tu tus un una uno unos unas y ya yo dime cuentame quien quienes que hace sabes sabe conoces " +
  "son las explicame hablame funciona funcionan todos todas cuales cual como dame quiero saber explica the and of is are what who").split(" "));

/** Minúsculas, sin acentos ni signos. */
export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9#\s-]/g, " ").replace(/\s+/g, " ").trim();
}
export function slugify(s: string): string {
  return normalize(s).replace(/#/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "entrada";
}
function words(s: string): string[] { return normalize(s).split(" ").filter(w => w.length >= 3 && !STOP.has(w)); }

/** Singular aproximado del español («dominios» → «dominio», «maldiciones» → «maldicion», «rangos» → «rango»). */
export function stem(w: string): string {
  if (w.length > 6 && w.endsWith("ones")) return w.slice(0, -2);
  if (w.length > 5 && /[^aeiou]es$/.test(w)) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** Tokens para buscar una entrada: nombre completo, alias, palabras importantes (y su singular) y etiquetas. */
export const MAX_SEARCH_TOKENS = 100;
export function searchTokensFor(e: Pick<KnowledgeEntry, "name" | "aliases" | "tags">): string[] {
  const out = new Set<string>();
  const addWords = (s: string) => words(s).forEach(w => { out.add(w); out.add(stem(w)); });
  for (const n of [e.name, ...e.aliases]) { const full = normalize(n); if (full) out.add(full); addWords(n); }
  e.tags.forEach(t => { const n = normalize(t); if (n) { out.add(n); out.add(stem(n)); } });
  return [...out].slice(0, MAX_SEARCH_TOKENS);
}

/**
 * Temas amplios: cuando alguien pregunta por un sistema completo («explícame todos los rangos»), se traen TODAS las
 * entradas de esas categorías y las que llevan esas etiquetas, no solo las que coinciden palabra por palabra.
 * Depende de las categorías/etiquetas de la enciclopedia, así que lo que el propietario añada después también entra.
 */
export interface Topic { id: string; match: RegExp; categories: string[]; tokens: string[] }
export const TOPICS: Topic[] = [
  { id: "rangos", match: /\b(rangos?|grados?|jerarquias?|clasificacion|escala|calamidad|subniveles?|trabajador)\b/, categories: ["Rangos y jerarquías"],
    tokens: ["rango", "rangos", "grado", "grados", "rangos kunan", "subniveles", "estadisticas", "trabajador", "calamidad"] },
  { id: "dominios", match: /\b(dominios?|expansion(es)? de dominio|domain|velos?)\b/, categories: [],
    tokens: ["dominio", "dominios", "expansion de dominio", "dominio simple", "dominio ofensivo", "dominio tactico", "choque de dominios", "velos", "velo", "tecnicas v"] },
  { id: "black-flash", match: /\b(black flash|destello negro|flash negro)\b/, categories: [],
    tokens: ["black flash", "destello negro", "kunan"] },
  { id: "tecnicas-v", match: /\b(tecnicas? v|tki|kunan inverso|tecnica de kunan inverso)\b/, categories: [],
    tokens: ["tecnicas v", "tecnica v", "tki", "kunan inverso", "dominio simple", "velos"] },
  { id: "kunan", match: /\b(kunan|energia del alma)\b/, categories: [],
    tokens: ["kunan", "energia del alma", "tecnicas v", "black flash", "tki", "estadisticas"] },
  { id: "maldiciones", match: /\b(maldicion(es)?|maldito|malditos)\b/, categories: [],
    tokens: ["maldicion", "maldiciones", "bosque de maldiciones", "tki"] },
  { id: "monstruos", match: /\b(monstruos?)\b/, categories: ["Monstruos"], tokens: ["monstruo", "monstruos", "nucleo"] },
  { id: "maestros", match: /\b(maestros?|discipulos?)\b/, categories: ["Maestros"], tokens: ["maestro", "maestros", "ocho maestros", "los ocho maestros"] },
  { id: "cosmologia", match: /\b(cosmologia|universos?|multiversos?|cosmoversos?|jujit|puente de universos)\b/, categories: ["Cosmología", "Universos", "Multiversos", "Cosmoversos"],
    tokens: ["cosmologia", "universo", "universos", "multiverso", "cosmoverso"] },
  { id: "combate", match: /\b(combates?|peleas?|luchas?|torneos?|arbitros?)\b/, categories: [], tokens: ["combate", "torneo", "torneos", "reglas de combate"] },
  { id: "transferencias", match: /\b(transferencias?|transferir|esferas? de poder)\b/, categories: [], tokens: ["transferencia", "transferencia de poderes", "esferas de poder"] },
  { id: "clanes", match: /\b(clanes|divisiones)\b/, categories: ["Clanes"], tokens: ["clan", "clanes", "divisiones"] },
  { id: "historia", match: /\b(historia|temporadas?|libros?)\b/, categories: ["Historia", "Temporadas"], tokens: ["temporada", "temporadas", "historia", "libros"] }
];
export function topicsFor(text: string): Topic[] {
  const n = normalize(text);
  return TOPICS.filter(t => t.match.test(n));
}

/** Tokens de una pregunta. Primero los de la persona (nombres compuestos y palabras), después los del tema. Máx. 30 (límite de Firestore). */
export function queryTokens(text: string): string[] {
  const all = normalize(text).split(" ").filter(Boolean);
  const own = new Set<string>();
  for (let i = 0; i < all.length; i++) {
    for (const n of [3, 2]) if (i + n <= all.length) {
      const g = all.slice(i, i + n); if (!STOP.has(g[0]) && !STOP.has(g[n - 1])) own.add(g.join(" "));
    }
  }
  const single = all.filter(w => w.length >= 3 && !STOP.has(w));
  // Las palabras sueltas van antes que los pares/tríos: así nunca se pierde un nombre por el límite de 30.
  const ordered = [...new Set([...single, ...single.map(stem), ...[...own].sort((a, b) => b.split(" ").length - a.split(" ").length)])];
  const extra = topicsFor(text).flatMap(t => t.tokens);
  return [...new Set([...ordered, ...extra])].slice(0, 30);
}

const STATUS_WEIGHT: Record<KnowledgeStatus, number> = { canon: 3, teoria: 1, pendiente: 1, archivado: 0 };
type Rankable = Pick<KnowledgeEntry, "name" | "aliases" | "tags" | "status"> & { category?: string };
/**
 * Puntuación de cada entrada: nombre/alias exacto en el texto, palabras en común, tema y categoría (también las
 * personalizadas) y, si se pasa, la puntuación de sus fragmentos de descripción. El estado solo suma si hubo coincidencia.
 */
export function scoreEntries<T extends Rankable & { id?: string }>(text: string, entries: T[], opts: { categories?: string[]; contentScore?: Map<string, number> } = {}): { e: T; s: number }[] {
  const q = ` ${normalize(text)} `;
  const qWords = new Set(words(text).flatMap(w => [w, stem(w)]));
  const topics = topicsFor(text);
  const topicCats = new Set([...topics.flatMap(t => t.categories), ...(opts.categories ?? [])]);
  const topicTokens = new Set(topics.flatMap(t => t.tokens));
  const score = (e: T) => {
    if (e.status === "archivado") return -1;
    let s = 0;
    for (const n of [e.name, ...e.aliases]) { const f = normalize(n); if (f && q.includes(` ${f} `)) s += 10 + f.split(" ").length; }
    const toks = searchTokensFor(e);
    for (const t of toks) if (qWords.has(t)) s += 2;
    if (e.category && topicCats.has(e.category)) s += 3;
    if (toks.some(t => topicTokens.has(t))) s += 2;
    s += (e.id && opts.contentScore?.get(e.id)) || 0;
    return s === 0 ? 0 : s + STATUS_WEIGHT[e.status];
  };
  return entries.map(e => ({ e, s: score(e) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
}
/** Ordena entradas por relevancia: nombre/alias exacto en el texto, luego palabras en común, luego el tema; el canon va primero. */
export function rankEntries<T extends Rankable & { id?: string }>(text: string, entries: T[], opts: { categories?: string[]; contentScore?: Map<string, number> } = {}): T[] {
  return scoreEntries(text, entries, opts).map(x => x.e);
}

// ───────── Descripciones largas: fragmentos (chunking) ─────────
/** Máximo de una descripción (un capítulo entero cabe de sobra; el documento de Firestore admite ~1 MB). */
export const MAX_DESCRIPTION = 100_000;
/** Cambia este número si cambia la forma de fragmentar: el servidor vuelve a fragmentar todo él solo. */
export const CHUNK_VERSION = 1;
export const CHUNK_SIZE = 1400;
export const CHUNK_OVERLAP = 200;
export const MAX_CHUNK_TOKENS = 400;
export interface KnowledgeChunk { id: string; entryId: string; entryName: string; category: string; status: KnowledgeStatus; seq: number; total: number; text: string; tokens: string[]; head: string[] }
export const chunkId = (entryId: string, seq: number) => `${entryId}__${seq}`;

/**
 * Parte una descripción en fragmentos de ~CHUNK_SIZE caracteres respetando párrafos y frases. Cada fragmento empieza con
 * el final del anterior (solape) para no perder el hilo entre fragmentos. Determinista: el mismo texto da los mismos fragmentos.
 */
export function splitDescription(text: string, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP): string[] {
  const clean = text.replace(/\r\n?/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= size) return [clean];
  // Piezas: párrafos; los párrafos enormes, en frases; las frases enormes, a trozos por palabras.
  const pieces: string[] = [];
  for (const para of clean.split(/\n\s*\n/)) {
    const p = para.trim(); if (!p) continue;
    if (p.length <= size) { pieces.push(p); continue; }
    for (const sent of p.split(/(?<=[.!?…»"])\s+/)) {
      if (sent.length <= size) { pieces.push(sent); continue; }
      let rest = sent;
      while (rest.length > size) { const cut = rest.lastIndexOf(" ", size) > size / 2 ? rest.lastIndexOf(" ", size) : size; pieces.push(rest.slice(0, cut)); rest = rest.slice(cut).trim(); }
      if (rest) pieces.push(rest);
    }
  }
  const out: string[] = [];
  let cur = "";
  for (const piece of pieces) {
    const sep = cur ? (piece.length > 0 && cur.endsWith("\n") ? "" : "\n\n") : "";
    if (cur && cur.length + sep.length + piece.length > size) {
      out.push(cur.trim());
      const tail = cur.slice(-overlap); const start = tail.search(/[.!?…]\s+\S/);
      cur = `…${(start >= 0 ? tail.slice(start + 1) : tail.replace(/^\S*\s/, "")).trim()}\n\n${piece}`;
    } else cur = `${cur}${sep}${piece}`;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Fragmentos de una entrada listos para guardar: cada uno lleva el nombre y la categoría para no perder el contexto. */
export function buildChunks(e: Pick<KnowledgeEntry, "id" | "name" | "aliases" | "category" | "status" | "description">): KnowledgeChunk[] {
  const parts = splitDescription(e.description);
  const head = new Set<string>();
  for (const n of [e.name, ...e.aliases]) { const f = normalize(n); if (f) head.add(f); words(n).forEach(w => { head.add(w); head.add(stem(w)); }); }
  words(e.category).forEach(w => { head.add(w); head.add(stem(w)); });
  return parts.map((text, seq) => {
    const toks = new Set(head);
    for (const w of words(text)) { if (toks.size >= MAX_CHUNK_TOKENS) break; toks.add(w); toks.add(stem(w)); }
    const headList = [...head].slice(0, 60);
    return { id: chunkId(e.id, seq), entryId: e.id, entryName: e.name, category: e.category, status: e.status, seq, total: parts.length, text, tokens: [...toks].slice(0, MAX_CHUNK_TOKENS), head: headList };
  });
}

/** Palabras de contenido de una pregunta (sin las de tema): para buscar dentro de las descripciones. Máx. 30. */
export function contentTokens(text: string): string[] {
  const ws = words(text);
  return [...new Set([...ws, ...ws.map(stem)])].slice(0, 30);
}

const END_RE = /\b(final|termina|terminan|termino|acaba|acabo|desenlace|ultim[oa]s?|conclusion|al final)\b/;
const START_RE = /\b(principio|empieza|empezo|comienza|comienzo|inicio|inicia|primer[oa]?|al principio|arranca)\b/;
export interface ChunkHit { entryId: string; seq: number; total: number; score: number; content: boolean }
type ScorableChunk = Pick<KnowledgeChunk, "entryId" | "seq" | "total" | "tokens" | "status"> & { head?: string[] };
/**
 * Puntúa fragmentos frente a la pregunta: palabras del CONTENIDO en común ponderadas por rareza (una palabra que sale en
 * pocos fragmentos pesa más). Coincidir solo con el título/categoría suma poco y no señala un fragmento concreto.
 * Bonificación si la pregunta habla del principio o del final.
 */
export function scoreChunks(text: string, chunks: ScorableChunk[]): ChunkHit[] {
  const q = new Set(contentTokens(text));
  if (!q.size) return [];
  const live = chunks.filter(c => c.status !== "archivado");
  const df = new Map<string, number>();
  for (const c of live) { const h = new Set(c.head ?? []); for (const t of c.tokens) if (q.has(t) && !h.has(t)) df.set(t, (df.get(t) ?? 0) + 1); }
  const n = live.length || 1;
  const nq = normalize(text);
  const wantEnd = END_RE.test(nq), wantStart = START_RE.test(nq);
  return live.map(c => {
    const own = new Set(c.tokens); const head = new Set(c.head ?? []);
    let s = 0; let matched = 0; let headHit = false;
    for (const t of q) if (own.has(t)) { if (head.has(t)) headHit = true; else { s += Math.log(1 + n / (df.get(t) ?? 1)); matched++; } }
    if (!matched && !headHit) return null;
    if (matched === 1) s *= 0.6;
    if (headHit) s += 0.5;
    if (wantEnd && c.seq === c.total - 1) s += 2;
    if (wantStart && c.seq === 0) s += 2;
    return { entryId: c.entryId, seq: c.seq, total: c.total, score: s, content: matched > 0 };
  }).filter((h): h is ChunkHit => !!h && h.score > 0).sort((a, b) => b.score - a.score || a.seq - b.seq);
}

/** Categorías nombradas en la pregunta (sirve para las personalizadas: «¿qué capítulos hay?» → «Series y capítulos»). */
export function categoriesFor(text: string, categories: string[]): string[] {
  const q = new Set(words(text).flatMap(w => [w, stem(w)]));
  return categories.filter(c => c !== "Otros" && words(c).some(w => q.has(w) || q.has(stem(w))));
}

/**
 * Texto de una ficha larga que cabe en «room» caracteres: los fragmentos relevantes (y el comienzo, que sitúa la
 * historia), en el orden original y marcados [fragmento i/N]. Si no hay fragmentos señalados, empieza por el principio
 * (o por el final si se pregunta por el final).
 */
export function excerptFor(description: string, focus: number[], room: number, preferEnd = false): string {
  const parts = splitDescription(description);
  if (!parts.length) return "";
  const N = parts.length;
  const order: number[] = [];
  const push = (i: number) => { if (i >= 0 && i < N && !order.includes(i)) order.push(i); };
  focus.forEach(push);
  if (preferEnd) push(N - 1);
  push(0);
  // Vecinos de los fragmentos señalados (para no cortar una escena), luego el resto en orden.
  focus.forEach(i => { push(i + 1); push(i - 1); });
  for (let i = 0; i < N; i++) push(preferEnd ? N - 1 - i : i);
  const chosen: number[] = []; let used = 0;
  for (const i of order) {
    const cost = parts[i].length + 24;
    if (used + cost > room) { if (chosen.length) continue; return `[fragmento ${i + 1}/${N}] ${parts[i].slice(0, Math.max(0, room - 30)).replace(/\s+\S*$/, "")}…`; }
    chosen.push(i); used += cost;
  }
  chosen.sort((a, b) => a - b);
  const missing = N - chosen.length;
  const body = chosen.map(i => `[fragmento ${i + 1}/${N}] ${parts[i]}`).join("\n");
  return missing ? `${body}\n(Faltan ${missing} de ${N} fragmentos de esta ficha: si preguntan por otra parte, se recuperará esa parte.)` : body;
}

type ContextEntry = Pick<KnowledgeEntry, "id" | "name" | "category" | "status" | "description" | "relations" | "aliases">;
/**
 * Bloque de contexto para el sistema: fichas relevantes con su estado. Una ficha que no cabe entera llega en
 * fragmentos (los relevantes para la pregunta, en orden); las últimas, si ya no queda sitio, van resumidas.
 */
export function buildKnowledgeContext(entries: ContextEntry[], names: Record<string, string> = {}, maxChars = 6000, focus: Record<string, number[]> = {}, preferEnd = false): string {
  const lines: string[] = [];
  let used = 0;
  const live = entries.filter(e => e.status !== "archivado");
  live.forEach((e, i) => {
    const rel = e.relations.slice(0, 10).map(r => `${r.type} → ${names[r.targetId] ?? r.targetId}${r.note ? ` (${r.note})` : ""}`).join("; ");
    const alias = e.aliases.length ? ` (también: ${e.aliases.join(", ")})` : "";
    const body = e.status === "pendiente" && !e.description.trim() ? "Pendiente de información del propietario." : e.description.trim();
    const head = `- [${STATUS_LABEL[e.status]}] ${e.name}${alias} · ${e.category}: `;
    const relLine = rel ? `\n  Relaciones: ${rel}` : "";
    const full = `${head}${body}${relLine}`;
    // Reserva espacio para que las entradas que faltan quepan al menos resumidas (~260 caracteres cada una).
    const reserve = (live.length - i - 1) * 260;
    if (used + full.length + reserve <= maxChars) { lines.push(full); used += full.length + 1; return; }
    const free = maxChars - used - reserve - head.length - relLine.length;
    const hasFocus = (focus[e.id]?.length ?? 0) > 0;
    // Ficha larga: fragmentos relevantes si es de las primeras o si la pregunta apunta a su contenido.
    if (free >= 900 && (i < 3 || hasFocus)) {
      const ex = excerptFor(body, focus[e.id] ?? [], free, preferEnd);
      const line = `${head}\n${ex}${relLine}`;
      if (used + line.length <= maxChars) { lines.push(line); used += line.length + 1; return; }
    }
    const room = Math.max(0, Math.min(maxChars - used - reserve, 600));
    if (room < 120 && used + head.length + 80 > maxChars) return;
    const short = `${head}${body.slice(0, Math.max(80, room - head.length)).replace(/\s+\S*$/, "")}… (resumen; pide más detalle sobre «${e.name}»)`;
    if (used + short.length > maxChars) return;
    lines.push(short); used += short.length + 1;
  });
  return lines.join("\n");
}

/** Índice compacto de la enciclopedia (nombres por categoría): la IA sabe qué existe aunque no reciba cada ficha. */
export function buildCanonIndex(entries: Pick<KnowledgeEntry, "name" | "category" | "status">[], maxChars = 4000): string {
  const byCat = new Map<string, string[]>();
  for (const e of entries) if (e.status !== "archivado") byCat.set(e.category, [...(byCat.get(e.category) ?? []), e.status === "canon" ? e.name : `${e.name} (${STATUS_LABEL[e.status].toLowerCase()})`]);
  let out = "";
  for (const [cat, list] of [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const line = `- ${cat}: ${list.sort((a, b) => a.localeCompare(b)).join(", ")}\n`;
    if (out.length + line.length > maxChars) { out += `- (y más entradas)\n`; break; }
    out += line;
  }
  return out.trim();
}

/** Acceso a la base de datos que necesita la recuperación (en el servidor es Firestore; en las pruebas, memoria). */
export interface KnowledgeStore {
  byTokens(tokens: string[], limit: number): Promise<KnowledgeEntry[]>;
  byCategory(category: string, limit: number): Promise<KnowledgeEntry[]>;
  byIds(ids: string[]): Promise<KnowledgeEntry[]>;
  /** Fragmentos de descripción que contienen alguna de estas palabras (búsqueda dentro del contenido). */
  chunksByTokens?(tokens: string[], limit: number): Promise<ScorableChunk[]>;
  /** Todas las categorías, incluidas las personalizadas. */
  categories?(): Promise<string[]>;
}
export interface RetrievalResult { entries: KnowledgeEntry[]; ranked: KnowledgeEntry[]; names: Record<string, string>; broad: boolean; context: string; chunkHits: ChunkHit[] }

/** Presupuesto del contexto: alcanza para un sistema completo o un capítulo largo sin pasarse de los límites gratuitos de tokens. */
export const RETRIEVAL_LIMITS = { tokenQuery: 60, perCategory: 40, broadEntries: 32, normalEntries: 10, relationsFrom: 6, maxRelations: 16, broadChars: 14_000, normalChars: 10_000, chunkQuery: 80, chunkEntries: 6 };

/**
 * Recupera lo relevante: coincidencias por nombre/alias/etiquetas, búsqueda dentro de las descripciones (fragmentos),
 * el tema o la categoría completa si la pregunta es amplia y una capa de relaciones.
 */
export async function retrieveFrom(store: KnowledgeStore, text: string): Promise<RetrievalResult> {
  const empty = { entries: [], ranked: [], names: {}, broad: false, context: "", chunkHits: [] };
  const tokens = queryTokens(text);
  const topics = topicsFor(text);
  const cTokens = contentTokens(text);
  if (!tokens.length && !topics.length) return empty;
  const L = RETRIEVAL_LIMITS;
  const allCats = store.categories ? await store.categories() : [];
  const namedCats = categoriesFor(text, allCats);
  const cats = [...new Set([...topics.flatMap(t => t.categories), ...namedCats])].slice(0, 5);
  const [byTok, chunks, ...byCat] = await Promise.all([
    tokens.length ? store.byTokens(tokens, L.tokenQuery) : Promise.resolve([]),
    store.chunksByTokens && cTokens.length ? store.chunksByTokens(cTokens, L.chunkQuery) : Promise.resolve([]),
    ...cats.map(c => store.byCategory(c, L.perCategory))
  ]);
  const pool = new Map<string, KnowledgeEntry>();
  [...byTok, ...byCat.flat()].forEach(e => { if (e && e.id && !pool.has(e.id)) pool.set(e.id, e); });
  // Búsqueda en el contenido: la mejor puntuación de fragmento de cada ficha suma a su relevancia.
  const chunkHits = scoreChunks(text, chunks);
  const contentScore = new Map<string, number>();
  for (const h of chunkHits) contentScore.set(h.entryId, Math.max(contentScore.get(h.entryId) ?? 0, h.score * 1.5));
  const missing = [...contentScore.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter(id => !pool.has(id)).slice(0, L.chunkEntries);
  if (missing.length) (await store.byIds(missing)).forEach(e => { if (e && e.id) pool.set(e.id, e); });
  const broad = topics.length > 0 || namedCats.length > 0;
  const ranked = rankEntries<KnowledgeEntry>(text, [...pool.values()], { categories: namedCats, contentScore }).slice(0, broad ? L.broadEntries : L.normalEntries);
  if (!ranked.length) return { ...empty, chunkHits };
  const have = new Set(ranked.map(e => e.id));
  const relIds = [...new Set(ranked.slice(0, L.relationsFrom).flatMap(e => e.relations.map(r => r.targetId)))].filter(id => id && !have.has(id)).slice(0, L.maxRelations);
  const related = relIds.length ? (await store.byIds(relIds)).filter(e => e && e.status !== "archivado") : [];
  const entries = [...ranked, ...related];
  const names = Object.fromEntries(entries.map(e => [e.id, e.name]));
  // Fragmentos señalados por ficha (los 4 mejores de cada una).
  const focus: Record<string, number[]> = {};
  for (const h of chunkHits) { if (!h.content) continue; const f = (focus[h.entryId] ??= []); if (f.length < 4) f.push(h.seq); }
  const preferEnd = END_RE.test(normalize(text));
  return { entries, ranked, names, broad, chunkHits, context: buildKnowledgeContext(entries, names, broad ? L.broadChars : L.normalChars, focus, preferEnd) };
}

/** Detecta //learn// y ///Learn-New/// al inicio del mensaje. Devuelve el contenido o null. */
export function parseLearnCommand(text: string): string | null {
  const m = /^\s*\/{2,3}\s*learn(?:-new)?\s*\/{2,3}\s*/i.exec(text);
  if (!m) return null;
  return text.slice(m[0].length).trim();
}

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const list = (v: unknown, n: number, each: number) => (Array.isArray(v) ? v.map(x => clip(x, each)).filter(Boolean).slice(0, n) : []);

/** Valida y limpia una entrada que viene del panel, de una importación o de //learn//. Lanza Error con mensaje claro. */
export function sanitizeEntry(raw: unknown, categories: string[] = DEFAULT_CATEGORIES): KnowledgeEntry {
  const d = (raw ?? {}) as Record<string, unknown>;
  const name = clip(d.name, 100);
  if (!name) throw new Error("La entrada necesita un nombre.");
  const id = clip(d.id, 60) ? slugify(clip(d.id, 60)) : slugify(name);
  const status = KNOWLEDGE_STATUSES.includes(d.status as KnowledgeStatus) ? (d.status as KnowledgeStatus) : "pendiente";
  const category = clip(d.category, 60);
  if (!categories.includes(category)) throw new Error(`Categoría desconocida: «${category || "vacía"}».`);
  const relations = (Array.isArray(d.relations) ? d.relations : []).slice(0, 40).map(r => {
    const x = (r ?? {}) as Record<string, unknown>;
    return { targetId: slugify(clip(x.targetId, 60)), type: clip(x.type, 60), ...(clip(x.note, 200) ? { note: clip(x.note, 200) } : {}) };
  }).filter(r => r.targetId && r.type && r.targetId !== id);
  return {
    id, name, status, category, relations,
    aliases: list(d.aliases, 20, 80), tags: list(d.tags, 40, 40).map(t => t.toLowerCase()),
    description: clip(d.description, MAX_DESCRIPTION), sources: clip(d.sources, 1000), imageIds: list(d.imageIds, 12, 40)
  };
}

/** Diferencias de texto simples para señalar posibles contradicciones al aprender algo nuevo. */
export function changedFields(before: Partial<KnowledgeEntry> | null, after: KnowledgeEntry): string[] {
  if (!before) return ["nueva entrada"];
  const keys: (keyof KnowledgeEntry)[] = ["name", "description", "category", "status", "aliases", "tags", "relations", "sources"];
  return keys.filter(k => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null)) as string[];
}

// ───────── Imágenes: cuáles corresponden a la pregunta ─────────
/** Fichas nombradas en el texto (por nombre o alias completos). Así «Pingüi» trae las fotos de Pingüi y no las de otra ficha. */
export function namedIn<T extends Pick<KnowledgeEntry, "id" | "name" | "aliases">>(text: string, entries: T[]): T[] {
  const q = ` ${normalize(text)} `;
  // Todas las apariciones (inicio, fin) de cada nombre/alias completo en el texto.
  const spansOf = (e: T) => [e.name, ...e.aliases].map(normalize).filter(f => f.length >= 3).flatMap(f => {
    const out: [number, number][] = []; let i = q.indexOf(` ${f} `);
    while (i >= 0) { out.push([i, i + f.length + 1]); i = q.indexOf(` ${f} `, i + 1); }
    return out;
  });
  const found = entries.map(e => ({ e, spans: spansOf(e) })).filter(x => x.spans.length);
  // «Mone Chocolate» contiene «Mone»: si todas las apariciones de una ficha están dentro de un nombre más largo, no cuenta.
  const inside = (s: [number, number], other: [number, number]) => other[0] <= s[0] && other[1] >= s[1] && other[1] - other[0] > s[1] - s[0];
  return found.filter(x => !x.spans.every(sp => found.some(y => y !== x && y.spans.some(o => inside(sp, o)))))
    .sort((a, b) => Math.min(...a.spans.map(s => s[0])) - Math.min(...b.spans.map(s => s[0]))).map(x => x.e);
}

export interface LibraryImageInfo { id: string; name: string; url: string; description?: string; subject?: string }
/**
 * Imágenes de la biblioteca pertinentes para la pregunta (máx. `max`): primero las cuyo «quién/qué aparece» es una
 * ficha nombrada o aparece en el texto; después las que comparten palabras con su nombre/descripción. Nunca todas.
 */
export function pickLibraryImages<T extends LibraryImageInfo>(text: string, library: T[], namedNames: string[] = [], max = 8): T[] {
  const q = ` ${normalize(text)} `;
  const qWords = new Set(words(text).flatMap(w => [w, stem(w)]));
  const named = new Set(namedNames.map(normalize));
  const scored = library.map(img => {
    let s = 0;
    const subject = normalize(img.subject ?? "");
    if (subject && (named.has(subject) || q.includes(` ${subject} `))) s += 10;
    for (const w of words(`${img.subject ?? ""} ${img.name} ${img.description ?? ""}`)) if (qWords.has(w) || qWords.has(stem(w))) s += 1;
    return { img, s };
  });
  return scored.filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.img);
}
