// Hojitas (```mon-slides) y diagramas (```mon-diagram) dentro del chat: la IA escribe JSON y el chat lo dibuja.
// Lógica pura y comprobable: valida todo lo que viene del modelo (nunca HTML ni URLs inventadas).
import { looseJson } from "./chartSpec";

const txt = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);

/** Iconos que la IA puede pedir para ilustrar (se dibujan con la app, sin descargar nada). */
export const ICONS = ["idea", "steps", "check", "warning", "info", "book", "code", "computer", "phone", "game", "music", "image", "video", "chart", "money", "time", "calendar", "map", "home", "school", "science", "health", "food", "plant", "nature", "tools", "rocket", "star", "heart", "people", "chat", "lock", "cloud", "world", "target", "trophy", "question", "settings", "car", "camera", "paint", "sport", "shop", "mail", "search", "flag", "puzzle", "battery", "fire", "water", "sun", "moon", "leaf", "bug", "brain", "dna", "atom"] as const;
export type IconName = (typeof ICONS)[number];
const ALIAS: Record<string, IconName> = { bulb: "idea", lightbulb: "idea", list: "steps", ok: "check", done: "check", alert: "warning", danger: "warning", libro: "book", laptop: "computer", pc: "computer", mobile: "phone", celular: "phone", gamepad: "game", juego: "game", photo: "image", foto: "image", film: "video", graph: "chart", dinero: "money", clock: "time", reloj: "time", tiempo: "time", casa: "home", escuela: "school", ciencia: "science", salud: "health", comida: "food", planta: "plant", arbol: "plant", tree: "plant", herramientas: "tools", wrench: "tools", cohete: "rocket", personas: "people", users: "people", team: "people", candado: "lock", security: "lock", nube: "cloud", globe: "world", mundo: "world", meta: "target", goal: "target", premio: "trophy", pregunta: "question", gear: "settings", ajustes: "settings", auto: "car", carro: "car", pintura: "paint", art: "paint", deporte: "sport", tienda: "shop", correo: "mail", buscar: "search", bandera: "flag", energia: "battery", fuego: "fire", agua: "water", sol: "sun", luna: "moon", hoja: "leaf", cerebro: "brain" };
export function iconOf(v: unknown): IconName | "" {
  const k = txt(v, 30).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
  if (!k) return "";
  return (ICONS as readonly string[]).includes(k) ? k as IconName : ALIAS[k] ?? "";
}
/** Solo imágenes reales y seguras: https o las de la biblioteca/enciclopedia de Mon IA. */
export function safeImage(v: unknown): string {
  const u = txt(v, 1000);
  if (/^\/api\/(?:knowledgeImage|libraryImage)\?id=[A-Za-z0-9_-]+$/.test(u)) return u;
  try { const x = new URL(u); return x.protocol === "https:" ? x.href : ""; } catch { return ""; }
}

// ───────── Hojitas ─────────
export interface Slide { title: string; text: string; steps: string[]; icon: IconName | ""; image: string; tip: string; code: string; visual: string }
export interface SlidesSpec { title: string; slides: Slide[] }
export const MAX_SLIDES = 12;

export function parseSlides(raw: string): SlidesSpec | null {
  const x = looseJson(raw);
  if (!x) return null;
  const items = Array.isArray(x.slides) ? x.slides : Array.isArray(x.pages) ? x.pages : Array.isArray(x.cards) ? x.cards : null;
  if (!items) return null;
  const slides = items.slice(0, MAX_SLIDES).map(v => {
    const s = typeof v === "string" ? { text: v } : obj(v);
    const steps = list(s.steps ?? s.bullets ?? s.points ?? s.items, 8).map(p => txt(typeof p === "object" ? obj(p).text ?? obj(p).label : p, 220)).filter(Boolean);
    // Una gráfica o un diagrama pequeño dentro de la hojita.
    const vis = obj(s.chart ?? s.diagram ?? s.visual);
    return {
      title: txt(s.title ?? s.heading, 90), text: txt(s.text ?? s.body ?? s.content ?? s.description, 600), steps,
      icon: iconOf(s.icon), image: safeImage(s.image ?? s.imageUrl), tip: txt(s.tip ?? s.note, 220),
      code: typeof s.code === "string" ? s.code.slice(0, 1200) : "",
      visual: Object.keys(vis).length && typeof vis.type === "string" ? JSON.stringify(vis).slice(0, 6000) : ""
    };
  }).filter(s => s.title || s.text || s.steps.length || s.image || s.visual);
  if (!slides.length) return null;
  return { title: txt(x.title, 90), slides };
}

/** Las hojitas como Markdown (para copiar o exportar a PowerPoint). */
export function slidesToMarkdown(s: SlidesSpec): string {
  return s.slides.map((h, i) => [`## ${h.title || `Hojita ${i + 1}`}`, h.text, ...h.steps.map(p => `- ${p}`), h.tip ? `> ${h.tip}` : "", h.code ? "```\n" + h.code + "\n```" : ""].filter(Boolean).join("\n\n")).join("\n\n");
}

// ───────── Diagramas ─────────
export const DIAGRAM_TYPES = ["tree", "mindmap", "flow", "timeline", "cycle", "compare", "pyramid", "venn"] as const;
export type DiagramType = (typeof DIAGRAM_TYPES)[number];
const DIAGRAM_ALIAS: Record<string, DiagramType> = { arbol: "tree", hierarchy: "tree", jerarquia: "tree", org: "tree", orgchart: "tree", organigrama: "tree", mapa: "mindmap", mindmap: "mindmap", "mind-map": "mindmap", mapamental: "mindmap", conceptmap: "mindmap", esquema: "mindmap", flujo: "flow", flowchart: "flow", process: "flow", proceso: "flow", steps: "flow", pasos: "flow", linea: "timeline", lineadetiempo: "timeline", cronologia: "timeline", ciclo: "cycle", loop: "cycle", comparar: "compare", comparison: "compare", comparacion: "compare", versus: "compare", vs: "compare", piramide: "pyramid", conjuntos: "venn" };
export interface DNode { label: string; note: string; icon: IconName | ""; children: DNode[] }
export interface DItem { label: string; text: string; date: string; icon: IconName | "" }
export interface DColumn { title: string; items: string[]; icon: IconName | "" }
export interface DiagramSpec { type: DiagramType; title: string; root?: DNode; items: DItem[]; columns: DColumn[]; overlap: string }

function node(v: unknown, depth: number, budget: { n: number }): DNode | null {
  if (budget.n <= 0) return null;
  const o = typeof v === "string" ? { label: v } : obj(v);
  const label = txt(o.label ?? o.name ?? o.title ?? o.text, 60);
  if (!label) return null;
  budget.n--;
  const kids = depth >= 4 ? [] : list(o.children ?? o.items ?? o.branches ?? o.nodes, 8).map(c => node(c, depth + 1, budget)).filter((c): c is DNode => !!c);
  return { label, note: txt(o.note ?? o.description ?? o.detail, 120), icon: iconOf(o.icon), children: kids };
}
const item = (v: unknown): DItem | null => {
  const o = typeof v === "string" ? { label: v } : obj(v);
  const label = txt(o.label ?? o.title ?? o.name ?? o.step, 70);
  const text = txt(o.text ?? o.description ?? o.note ?? o.detail, 220);
  return label || text ? { label: label || text.slice(0, 70), text: label ? text : "", date: txt(o.date ?? o.when ?? o.year, 30), icon: iconOf(o.icon) } : null;
};

export function parseDiagram(raw: string): DiagramSpec | null {
  const x = looseJson(raw);
  if (!x) return null;
  const t = txt(x.type ?? x.kind, 30).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s_]/g, "");
  const type: DiagramType | undefined = (DIAGRAM_TYPES as readonly string[]).includes(t) ? t as DiagramType : DIAGRAM_ALIAS[t] ?? DIAGRAM_ALIAS[t.replace(/-/g, "")];
  if (!type) return null;
  const title = txt(x.title, 90);
  if (type === "tree" || type === "mindmap") {
    const rootRaw = x.root ?? x.center ?? x.tree ?? (x.label || x.name ? { label: x.label ?? x.name, children: x.children ?? x.branches } : Array.isArray(x.children) || Array.isArray(x.branches) ? { label: title || "Tema", children: x.children ?? x.branches } : null);
    const root = node(rootRaw, 0, { n: 60 });
    return root && root.children.length ? { type, title, root, items: [], columns: [], overlap: "" } : null;
  }
  if (type === "compare" || type === "venn") {
    const columns = list(x.columns ?? x.groups ?? x.sets ?? x.options, type === "venn" ? 3 : 4).map(c => {
      const o = obj(c); return { title: txt(o.title ?? o.name ?? o.label, 50), items: list(o.items ?? o.points ?? o.features, 10).map(i => txt(i, 120)).filter(Boolean), icon: iconOf(o.icon) };
    }).filter(c => c.title);
    if (columns.length < 2) return null;
    return { type, title, items: [], columns, overlap: type === "venn" ? list(x.overlap ?? x.both ?? x.common, 8).map(i => txt(i, 60)).filter(Boolean).join(" · ") : "" };
  }
  const items = list(x.items ?? x.steps ?? x.events ?? x.levels ?? x.stages ?? x.nodes, type === "cycle" ? 8 : 12).map(item).filter((i): i is DItem => !!i);
  return items.length >= 2 ? { type, title, items, columns: [], overlap: "" } : null;
}

/** Medidas del árbol para elegir dibujo: de arriba abajo si cabe, o como esquema con sangría si es grande. */
export function treeShape(n: DNode): { leaves: number; depth: number } {
  if (!n.children.length) return { leaves: 1, depth: 1 };
  const k = n.children.map(treeShape);
  return { leaves: k.reduce((a, b) => a + b.leaves, 0), depth: 1 + Math.max(...k.map(x => x.depth)) };
}
