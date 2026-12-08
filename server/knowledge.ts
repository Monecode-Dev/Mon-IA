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
/** Ordena entradas por relevancia: nombre/alias exacto en el texto, luego palabras en común, luego el tema; el canon va primero. */
export function rankEntries<T extends Pick<KnowledgeEntry, "name" | "aliases" | "tags" | "status"> & { category?: string }>(text: string, entries: T[]): T[] {
  const q = ` ${normalize(text)} `;
  const qWords = new Set(words(text).flatMap(w => [w, stem(w)]));
  const topics = topicsFor(text);
  const topicCats = new Set(topics.flatMap(t => t.categories));
  const topicTokens = new Set(topics.flatMap(t => t.tokens));
  const score = (e: T) => {
    if (e.status === "archivado") return -1;
    let s = 0;
    for (const n of [e.name, ...e.aliases]) { const f = normalize(n); if (f && q.includes(` ${f} `)) s += 10 + f.split(" ").length; }
    const toks = searchTokensFor(e);
    for (const t of toks) if (qWords.has(t)) s += 2;
    if (e.category && topicCats.has(e.category)) s += 3;
    if (toks.some(t => topicTokens.has(t))) s += 2;
    return s === 0 ? 0 : s + STATUS_WEIGHT[e.status]; // solo cuenta el estado si hubo coincidencia real
  };
  return entries.map(e => ({ e, s: score(e) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.e);
}

type ContextEntry = Pick<KnowledgeEntry, "id" | "name" | "category" | "status" | "description" | "relations" | "aliases">;
/**
 * Bloque de contexto para el sistema: fragmentos relevantes con su estado. Si no caben completos, los últimos van
 * resumidos (inicio de la descripción) en vez de desaparecer: así un sistema completo llega entero a la IA.
 */
export function buildKnowledgeContext(entries: ContextEntry[], names: Record<string, string> = {}, maxChars = 6000): string {
  const lines: string[] = [];
  let used = 0;
  const live = entries.filter(e => e.status !== "archivado");
  live.forEach((e, i) => {
    const rel = e.relations.slice(0, 10).map(r => `${r.type} → ${names[r.targetId] ?? r.targetId}${r.note ? ` (${r.note})` : ""}`).join("; ");
    const alias = e.aliases.length ? ` (también: ${e.aliases.join(", ")})` : "";
    const body = e.status === "pendiente" && !e.description.trim() ? "Pendiente de información del propietario." : e.description.trim();
    const head = `- [${STATUS_LABEL[e.status]}] ${e.name}${alias} · ${e.category}: `;
    const full = `${head}${body}${rel ? `\n  Relaciones: ${rel}` : ""}`;
    // Reserva espacio para que las entradas que faltan quepan al menos resumidas (~260 caracteres cada una).
    const reserve = (live.length - i - 1) * 260;
    if (used + full.length + reserve <= maxChars) { lines.push(full); used += full.length + 1; return; }
    const room = Math.max(0, Math.min(maxChars - used - reserve, 600));
    if (room < 120) {
      if (used + head.length + 80 > maxChars) return;
    }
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
}
export interface RetrievalResult { entries: KnowledgeEntry[]; ranked: KnowledgeEntry[]; names: Record<string, string>; broad: boolean; context: string }

/** Presupuesto del contexto: alcanza para un sistema completo sin pasarse de los límites gratuitos de tokens. */
export const RETRIEVAL_LIMITS = { tokenQuery: 60, perCategory: 40, broadEntries: 32, normalEntries: 10, relationsFrom: 6, maxRelations: 16, broadChars: 13_000, normalChars: 7_000 };

/** Recupera lo relevante: coincidencias por palabras, el tema completo si la pregunta es amplia y una capa de relaciones. */
export async function retrieveFrom(store: KnowledgeStore, text: string): Promise<RetrievalResult> {
  const empty = { entries: [], ranked: [], names: {}, broad: false, context: "" };
  const tokens = queryTokens(text);
  const topics = topicsFor(text);
  if (!tokens.length && !topics.length) return empty;
  const L = RETRIEVAL_LIMITS;
  const cats = [...new Set(topics.flatMap(t => t.categories))].slice(0, 4);
  const lists = await Promise.all([tokens.length ? store.byTokens(tokens, L.tokenQuery) : Promise.resolve([]), ...cats.map(c => store.byCategory(c, L.perCategory))]);
  const pool = new Map<string, KnowledgeEntry>();
  lists.flat().forEach(e => { if (e && e.id && !pool.has(e.id)) pool.set(e.id, e); });
  const broad = topics.length > 0;
  const ranked = rankEntries<KnowledgeEntry>(text, [...pool.values()]).slice(0, broad ? L.broadEntries : L.normalEntries);
  if (!ranked.length) return empty;
  const have = new Set(ranked.map(e => e.id));
  const relIds = [...new Set(ranked.slice(0, L.relationsFrom).flatMap(e => e.relations.map(r => r.targetId)))].filter(id => id && !have.has(id)).slice(0, L.maxRelations);
  const related = relIds.length ? (await store.byIds(relIds)).filter(e => e && e.status !== "archivado") : [];
  const entries = [...ranked, ...related];
  const names = Object.fromEntries(entries.map(e => [e.id, e.name]));
  return { entries, ranked, names, broad, context: buildKnowledgeContext(entries, names, broad ? L.broadChars : L.normalChars) };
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
    description: clip(d.description, 8000), sources: clip(d.sources, 1000), imageIds: list(d.imageIds, 12, 40)
  };
}

/** Diferencias de texto simples para señalar posibles contradicciones al aprender algo nuevo. */
export function changedFields(before: Partial<KnowledgeEntry> | null, after: KnowledgeEntry): string[] {
  if (!before) return ["nueva entrada"];
  const keys: (keyof KnowledgeEntry)[] = ["name", "description", "category", "status", "aliases", "tags", "relations", "sources"];
  return keys.filter(k => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null)) as string[];
}
