// Grandes sistemas de Mon IA (v1.7): permisos de las funciones y llamadas al servidor.
// Memoria, mapa de conocimiento, flujos, rutinas, espacios, extensiones, Pulse, Open Lab y estadísticas del panel.
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { post, streamCall } from "./api";

export const FEATURE_IDS = ["artifacts", "background", "memory", "steps", "spaces", "flow", "graph", "extensions", "codeEvolution", "multiverse", "routines", "sources", "pulse", "openLab", "voice", "voiceCloud", "games", "minimons"] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];
export type PlanName = "free" | "pro" | "coding" | "max";
export interface FeatureRule { on: boolean; plan: PlanName; adminOnly: boolean }
export interface Features { rules: Record<FeatureId, FeatureRule>; searchModel: string; searchPerDay: number; commands: { name: string; prompt: string }[] }
export const FEATURE_LABEL: Record<FeatureId, string> = {
  artifacts: "Artefactos en el chat", background: "Trabajo en segundo plano", memory: "Mon Memoria", steps: "Historial de pasos",
  spaces: "Espacios compartidos", flow: "Mon Flow", graph: "Mon Knowledge Graph", extensions: "Extensiones y tienda",
  codeEvolution: "Mon Code Evolution", multiverse: "Herramientas unificadas", routines: "Rutinas de Mon Duet",
  sources: "Mon Sources (búsqueda con fuentes)", pulse: "Mon Pulse (actualidad)", openLab: "Mon Open Lab (comparar modelos)",
  voice: "Modo voz", voiceCloud: "Voz natural de la nube", games: "Mon Games", minimons: "Mínimons de Mon Duet"
};
export const FEATURE_HELP: Record<FeatureId, string> = {
  artifacts: "Editar, versionar y publicar las apps y juegos que Mon crea en el chat.",
  background: "La respuesta sigue aunque cierres la pestaña o cambies de apartado.",
  memory: "Mon recuerda datos útiles de cada persona; ella los ve y borra en Configuración.",
  steps: "Debajo de cada respuesta se ve qué hizo Mon y en qué orden.",
  spaces: "Chats con varias personas y Mon al mismo tiempo.",
  flow: "Cadenas visuales de pasos con modelos y herramientas. Cada paso con IA gasta 1 mensaje.",
  graph: "Notas conectadas que Mon usa en el chat cuando vienen al caso.",
  extensions: "Tienda de comandos y paneles que cada persona instala.",
  codeEvolution: "Buscar en todo el proyecto, problemas, pendientes y comparar versiones en Mon Code.",
  multiverse: "Botón de herramientas en el chat que junta todo en un solo lugar.",
  routines: "Mon Duet hace tareas sola a una hora fija.",
  sources: "Busca en la web y cita sus fuentes. Usa la búsqueda de Google en Gemini: puede cobrar en tu cuenta de Google.",
  pulse: "Temas que la persona sigue, con un resumen de lo más reciente. Usa la misma búsqueda (puede cobrar).",
  openLab: "Compara 2 o 3 modelos con la misma pregunta. Cada comparación gasta un mensaje por modelo.",
  voice: "Hablar con Mon IA por micrófono. Usa la voz del navegador (gratis).",
  voiceCloud: "Voz más natural creada en el servidor (Cloudflare o Gemini). Gasta la cuota diaria del servidor y puede cobrar si pasas de la gratuita.",
  games: "Mon juega los juegos publicados en Apps y juegos, paso a paso. Cada jugada gasta 1 mensaje.",
  minimons: "Conejitos ayudantes de Mon Duet que hacen encargos solos, en segundo plano y al mismo tiempo. Cada encargo gasta 1 mensaje."
};
export const COSTLY: FeatureId[] = ["sources", "pulse", "openLab", "voiceCloud"];
const PLAN_ORDER: PlanName[] = ["free", "pro", "coding", "max"];
const DEFAULT_PLAN: Partial<Record<FeatureId, PlanName>> = { routines: "pro", minimons: "pro", sources: "pro", pulse: "pro", openLab: "max" };
export const DEFAULT_FEATURES: Features = {
  rules: Object.fromEntries(FEATURE_IDS.map(id => [id, { on: !COSTLY.includes(id), plan: DEFAULT_PLAN[id] ?? "free", adminOnly: false }])) as Record<FeatureId, FeatureRule>,
  searchModel: "gemini-3.8-flash", searchPerDay: 100, commands: []
};
export function mergeFeatures(raw: unknown): Features {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Features> & { rules?: Record<string, Partial<FeatureRule>> };
  const rules = {} as Record<FeatureId, FeatureRule>;
  for (const id of FEATURE_IDS) {
    const x: Partial<FeatureRule> = r.rules?.[id] ?? {}; const d = DEFAULT_FEATURES.rules[id];
    rules[id] = { on: typeof x.on === "boolean" ? x.on : d.on, plan: PLAN_ORDER.includes(x.plan as PlanName) ? x.plan as PlanName : d.plan, adminOnly: x.adminOnly === true };
  }
  const requestedSearchModel = typeof r.searchModel === "string" && r.searchModel ? r.searchModel : DEFAULT_FEATURES.searchModel;
  const searchModel = /^gemini-2\.(?:0|5)-(?:flash|pro)(?:$|-)/i.test(requestedSearchModel) ? DEFAULT_FEATURES.searchModel : requestedSearchModel;
  return { rules, searchModel,
    searchPerDay: Number.isFinite(Number(r.searchPerDay)) ? Number(r.searchPerDay) : DEFAULT_FEATURES.searchPerDay,
    commands: Array.isArray(r.commands) ? r.commands.filter(c => c && typeof c.name === "string" && typeof c.prompt === "string").slice(0, 20) : [] };
}
/** Permisos de las funciones (config/public.features), en vivo. */
export function useFeatures(): Features {
  const [f, setF] = useState(DEFAULT_FEATURES);
  useEffect(() => { if (!db) return; return onSnapshot(doc(db, "config", "public"), s => setF(mergeFeatures(s.data()?.features)), () => undefined); }, []);
  return f;
}
/** ¿Se muestra esta función a esta persona? (el servidor vuelve a revisarlo siempre). */
export function featureOn(f: Features, id: FeatureId, plan: string, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  const r = f.rules[id];
  return r.on && !r.adminOnly && PLAN_ORDER.indexOf((plan as PlanName) ?? "free") >= PLAN_ORDER.indexOf(r.plan);
}
export const planLabel = (p: string) => ({ free: "Gratis", pro: "Pro", coding: "Coding", max: "Max" } as Record<string, string>)[p] ?? p;

// ───── Tipos ─────
export interface MemoryItem { id: string; text: string; createdMs: number; by: "mon" | "persona" }
export interface MemoryState { enabled: boolean; items: MemoryItem[] }
export interface ProjectMemoryItem { id: string; text: string; createdMs: number; updatedMs: number }
export interface ProjectMemoryState { items: ProjectMemoryItem[] }
export const GRAPH_KINDS = ["nota", "idea", "proyecto", "persona", "enlace", "dato"] as const;
export type GraphKind = (typeof GRAPH_KINDS)[number];
export interface GraphNode { id: string; title: string; text: string; kind: GraphKind; x: number; y: number; tags: string[] }
export interface GraphEdge { id: string; a: string; b: string; label: string }
export interface Graph { nodes: GraphNode[]; edges: GraphEdge[]; useInChat: boolean }
export const FLOW_TOOLS = ["resumir", "traducir", "lista", "mejorar", "ideas", "revisar", "extraer", "formato"] as const;
export type FlowTool = (typeof FLOW_TOOLS)[number];
export type FlowNodeType = "entrada" | "modelo" | "herramienta" | "conocimiento" | "salida";
export interface FlowNode { id: string; type: FlowNodeType; x: number; y: number; label: string; model: string; tool: FlowTool; instruction: string; nodeRef: string; text: string }
export interface Flow { id: string; name: string; nodes: FlowNode[]; edges: { from: string; to: string }[]; updatedMs: number }
export interface FlowRunLog { flowId: string; name: string; atMs: number; input: string; result: string; steps: { t: string; ms: number }[] }
export interface Routine { id: string; text: string; time: string; repeat: "daily" | "weekdays" | "weekly" | "monthly"; tz: string; enabled: boolean; nextMs: number; lastRunMs?: number; lastChatId?: string }
export interface SpaceMember { uid: string; name: string; role: "dueño" | "miembro" }
export interface Space { id: string; name: string; owner: string; code: string; members: SpaceMember[]; monOn: boolean; updatedMs: number }
export interface SpaceMessage { id: string; role: "user" | "assistant" | "system"; uid: string; name: string; content: string; monModel?: string; atMs: number }
export interface Extension { id: string; name: string; description: string; kind: "comando" | "panel"; command: string; template: string; html: string; author: string; plan: PlanName; enabled: boolean }
export interface PulseEntry { atMs: number; text: string; sources: { n: number; title: string; url: string }[] }
export interface LabResult { model: string; text: string; ms: number; ok: boolean }
export interface PlatformStats { users: number; spaces: number; apps: number; activeToday: number; messagesToday: number; searchesToday: number; features: { day: string; counts: Record<string, number> }[] }

// ───── Llamadas ─────
export const sys = {
  memory: (op: "get" | "add" | "edit" | "delete" | "clear" | "enable", extra: { id?: string; text?: string; enabled?: boolean } = {}) => post<MemoryState>("monMemory", { op, ...extra }),
  projectMemory: (projectId: string, op: "get" | "add" | "edit" | "delete" | "clear", extra: { id?: string; text?: string } = {}) => post<ProjectMemoryState>("projectMemory", { projectId, op, ...extra }),
  chatStop: (chatId: string) => post<{ ok: true }>("chatStop", { chatId }),
  artifact: (chatId: string, messageId: string, op: "save" | "restore", extra: { content?: string; index?: number; note?: string }) => post<{ content: string; versions: number }>("chatArtifact", { chatId, messageId, op, ...extra }),
  graph: (graph?: Graph) => post<Graph>("monGraph", graph ? { op: "save", graph } : { op: "get" }),
  flows: (flows?: Flow[]) => post<{ flows: Flow[]; runs?: FlowRunLog[] }>("monFlows", flows ? { op: "save", flows } : { op: "get" }),
  flowRun: (flowId: string, input: string, onStatus: (s: string) => void, signal?: AbortSignal) => streamCall<{ outputs: Record<string, string>; result: string; steps: { t: string; ms: number }[] }>("flowRun", { flowId, input }, () => undefined, signal, onStatus),
  routines: (op: "list" | "add" | "edit" | "toggle" | "delete", extra: Partial<Routine> = {}) => post<{ items: Routine[] }>("duetRoutines", { op, ...extra, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  routineRun: (id: string) => post<{ chatId: string; items: Routine[] }>("duetRoutines", { op: "run", id }),
  routinesTick: () => post<{ ran: { id: string; text: string; chatId: string }[] }>("duetRoutines", { op: "tick" }),
  spaces: <T = { ok: true }>(op: string, extra: Record<string, unknown> = {}) => post<T>("spaces", { op, ...extra }),
  spaceSend: (id: string, text: string, askMon: boolean, onDelta: (d: string) => void, model?: string) => streamCall<{ ok: true; mon: boolean }>("spaceSend", { id, text, askMon, model }, onDelta),
  extensions: (all = false) => post<{ extensions: Extension[] }>("extensionsList", { all }),
  extensionFill: (command: string, text: string) => post<{ text: string }>("extensionFill", { command, text }),
  pulse: (op: "get" | "add" | "remove" | "refresh", extra: { q?: string; id?: string; force?: boolean } = {}) => post<{ topics: { id: string; q: string }[]; cache: Record<string, PulseEntry>; cached?: boolean }>("monPulse", { op, ...extra }),
  labRun: (prompt: string, models: string[]) => post<{ results: LabResult[]; cost: number }>("openLabRun", { prompt, models }),
  labVote: (winner: string, models: string[]) => post<{ wins: Record<string, number>; games: Record<string, number> }>("openLabVote", { winner, models }),
  labBoard: () => post<{ wins: Record<string, number>; games: Record<string, number> }>("openLabBoard", {}),
  stats: () => post<PlatformStats & { labels: Record<string, string> }>("adminPlatformStats", {})
};

/** Mon Ligero: se guarda en este dispositivo (apagado por defecto). */
export function readLite(): boolean {
  try {
    const v = localStorage.getItem("mon-lite");
    if (v === "on" || v === "off") return v === "on";
    // Sin elección guardada: se activa solo con ahorro de datos o conexión muy lenta.
    const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    return !!c && (c.saveData === true || c.effectiveType === "slow-2g" || c.effectiveType === "2g");
  } catch { return false; }
}
export function useLite(): [boolean, (on: boolean) => void] {
  const [on, set] = useState(readLite);
  useEffect(() => {
    document.documentElement.dataset.lite = on ? "on" : "off";
    try { localStorage.setItem("mon-lite", on ? "on" : "off"); } catch { /* sin almacenamiento */ }
    window.dispatchEvent(new CustomEvent("mon-lite", { detail: on }));
  }, [on]);
  useEffect(() => { const f = (e: Event) => set(!!(e as CustomEvent).detail); window.addEventListener("mon-lite", f); return () => window.removeEventListener("mon-lite", f); }, []);
  return [on, set];
}
export const newId = (n = 8) => Math.random().toString(36).slice(2, 2 + n).padEnd(n, "0");
export const fmtTime = (ms: number) => new Date(ms).toLocaleString("es", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const REPEAT_LABEL: Record<Routine["repeat"], string> = { daily: "Cada día", weekdays: "De lunes a viernes", weekly: "Cada semana", monthly: "Cada mes" };
