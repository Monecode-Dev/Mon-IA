// Mínimons en el cliente: estado compartido, llamadas al servidor, sondeo mientras trabajan y aviso en la campana
// cuando un encargo queda listo o cuando un Mínimon pregunta algo.
import { useEffect, useState } from "react";
import { post } from "./api";
import { notify } from "./notify";
import { syncJobs, tagOf, clip } from "./activity";

export type MinimonSkill = "organizar" | "escribir" | "explicar" | "ideas" | "codigo" | "revisar";
export type MinimonAccessory = "lazo" | "lentes" | "bufanda" | "flor" | "gorro" | "audifonos" | "ninguno";
export interface Minimon { id: string; name: string; skill: MinimonSkill; fur: string; accessory: MinimonAccessory; note: string; done: number }
export type JobStatus = "queued" | "working" | "needs" | "ready" | "done" | "failed";
export interface MinimonJob {
  id: string; minimonId: string; text: string; status: JobStatus; from: "board" | "chat" | "split"; createdMs: number; startedMs?: number; finishedMs?: number;
  result?: string; summary?: string; question?: string; answer?: string; error?: string; group?: boolean; children?: string[]; parentId?: string; combining?: boolean;
}
export interface MinimonsState { team: Minimon[]; jobs: MinimonJob[]; limits: { team: number; open: number; parallel: number } }

export const SKILLS: Record<MinimonSkill, { label: string; does: string }> = {
  organizar: { label: "Organiza", does: "Planes, horarios y listas" },
  escribir: { label: "Escribe", does: "Mensajes, correos y textos" },
  explicar: { label: "Explica", does: "Temas, resúmenes y apuntes" },
  ideas: { label: "Inventa ideas", does: "Nombres, ideas y planes" },
  codigo: { label: "Programa", does: "Código pequeño y errores" },
  revisar: { label: "Revisa", does: "Corrige y mejora textos" }
};
export const ACCESSORIES: Record<MinimonAccessory, string> = { lazo: "Lazo", lentes: "Lentes", bufanda: "Bufanda", flor: "Flor", gorro: "Gorro", audifonos: "Audífonos", ninguno: "Nada" };
export const FURS: { color: string; name: string }[] = [
  { color: "#f7f3ea", name: "Blanco" }, { color: "#e8c9a0", name: "Beige" }, { color: "#c98a55", name: "Canela" }, { color: "#b9b4ad", name: "Gris" },
  { color: "#f4c4d4", name: "Rosa" }, { color: "#cfe3f7", name: "Celeste" }, { color: "#d9f0d2", name: "Menta" }, { color: "#5b4636", name: "Chocolate" }
];
export const STATUS_TEXT: Record<JobStatus, string> = { queued: "En cola", working: "Trabajando", needs: "Te pregunta algo", ready: "Listo para ti", done: "Terminado", failed: "No salió" };

let state: MinimonsState | null = null;
let blocked = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Guatemala"; } catch { return "America/Guatemala"; } };
/** Lo que ya se avisó (id:estado) para no repetir avisos. */
const SEEN = "mon-minimons-seen";
const readSeen = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEEN) || "{}") as Record<string, string>; } catch { return {}; } };

function announce(prev: MinimonsState | null, next: MinimonsState) {
  const seen = readSeen(); let changed = false;
  for (const j of next.jobs) {
    if (j.parentId || (j.status !== "ready" && j.status !== "needs" && j.status !== "failed")) continue;
    const key = `${j.status}:${j.finishedMs ?? 0}`;
    if (seen[j.id] === key) continue;
    const before = prev?.jobs.find(x => x.id === j.id);
    // Solo se avisa si se vio cambiar (o si llegó listo mientras la app estaba cerrada y es reciente).
    if ((before && before.status !== j.status) || (!before && prev && Date.now() - (j.finishedMs ?? 0) < 600_000) || (!prev && Date.now() - (j.finishedMs ?? 0) < 600_000)) {
      const name = j.group ? "Tus Mínimons" : next.team.find(m => m.id === j.minimonId)?.name ?? "Tu Mínimon";
      const tag = tagOf(`mm-${j.id}`);
      if (j.status === "ready") notify({ kind: "duet", cat: "done", tab: "duet", tag, title: `${name} ${j.group ? "terminaron" : "terminó"} tu encargo`, body: (j.summary || j.text).slice(0, 140) });
      else if (j.status === "needs") notify({ kind: "duet", cat: "needs", tab: "duet", tag, title: `${name} te ${j.group ? "preguntan" : "pregunta"} algo`, body: (j.question ?? "").slice(0, 140) });
      else notify({ kind: "duet", cat: "error", tab: "duet", tag, title: `${name} no ${j.group ? "pudieron" : "pudo"} terminar tu encargo`, body: (j.error || j.text).slice(0, 140) });
    }
    seen[j.id] = key; changed = true;
  }
  if (changed) { const keep = new Set(next.jobs.map(j => j.id)); try { localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(Object.entries(seen).filter(([k]) => keep.has(k))))); } catch { /* sin espacio */ } }
}
/** Los encargos en curso salen en el indicador «Trabajando» de arriba. */
function syncActivity(next: MinimonsState) {
  const now = Date.now();
  syncJobs("mm-", next.jobs.filter(j => !j.parentId && (j.status === "queued" || j.status === "working") && now - (j.startedMs ?? j.createdMs) < 30 * 60_000).map(j => {
    const name = j.group ? "Tus Mínimons" : next.team.find(m => m.id === j.minimonId)?.name ?? "Tu Mínimon";
    return { id: `mm-${j.id}`, kind: "duet" as const, tab: "duet", title: `${name}: ${clip(j.text, 50)}`, startMs: j.startedMs ?? j.createdMs,
      step: j.status === "queued" ? "En cola" : j.group ? `Repartido entre ${j.children?.length ?? 2} Mínimons` : "Trabajando en tu encargo" };
  }), false);
}
function set(next: MinimonsState) { const prev = state; state = next; announce(prev, next); syncActivity(next); emit(); schedule(); }

type Op = "list" | "tick" | "run" | "assign" | "split" | "answer" | "retry" | "archive" | "delete" | "clearDone" | "member" | "addMember" | "removeMember" | "resetTeam";
export async function minimonsCall(op: Op, extra: { id?: string; text?: string; minimonId?: string; member?: Partial<Minimon> } = {}): Promise<MinimonsState & { splitFailed?: boolean }> {
  const r = await post<MinimonsState & { splitFailed?: boolean }>("minimons", { op, ...extra, tz: tz() });
  set(r); return r;
}
/** Para encargos que tardan: se manda la orden sin esperar y el tablero se actualiza solo. Marca el encargo como «trabajando» al instante. */
export function minimonsFire(op: Op, extra: Parameters<typeof minimonsCall>[1] = {}): Promise<void> {
  busy++; schedule();
  return minimonsCall(op, extra).then(() => undefined).finally(() => { busy--; void refresh(); });
}
let busy = 0;
let timer: number | undefined;
let polling = false;
function schedule() {
  if (typeof window === "undefined") return;
  const active = busy > 0 || !!state?.jobs.some(j => j.status === "queued" || j.status === "working");
  if (!active || !listeners.size) { if (timer) { window.clearTimeout(timer); timer = undefined; } return; }
  if (timer) return;
  timer = window.setTimeout(() => { timer = undefined; void refresh().finally(schedule); }, document.hidden ? 15_000 : 4_000);
}
/** Por qué no se ven los Mínimons: plan sin ellos o función pausada. */
let blockedWhy: "plan" | "off" | "" = "";
export async function refresh(): Promise<void> {
  if (polling || blocked) return; polling = true;
  try { set(await post<MinimonsState>("minimons", { op: "list", tz: tz() })); }
  catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (/permission|unauthenticated/.test(code)) { blocked = true; blockedWhy = "plan"; emit(); }
    else if (/failed-precondition/.test(code)) { blocked = true; blockedWhy = "off"; emit(); }
  }
  finally { polling = false; }
}
let ticked = 0;
/** Al abrir el tablero de Mon Duet: carga el equipo y retoma lo que se quedó en la cola (como mucho cada 2 minutos). */
export function useMinimons(uid: string | null): { st: MinimonsState | null; blocked: boolean; working: boolean; why: "plan" | "off" | "" } {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); listeners.add(f); schedule(); return () => { listeners.delete(f); schedule(); }; }, []);
  useEffect(() => {
    if (!uid) return;
    blocked = false;
    if (Date.now() - ticked > 120_000) { ticked = Date.now(); void refresh().then(() => { if (!blocked && state?.jobs.some(j => j.status === "queued" || (j.status === "working" && Date.now() - (j.startedMs ?? 0) > 420_000))) void minimonsCall("tick").catch(() => undefined); }); }
    else void refresh();
  }, [uid]);
  return { st: state, blocked, working: busy > 0, why: blockedWhy };
}
/** Encargos que Mon Duet hizo desde el chat: se ponen a trabajar una sola vez por dispositivo. */
const KICKED = new Set<string>();
export function kickChatJobs(ids: string[]) {
  const fresh = ids.filter(id => !KICKED.has(id)); if (!fresh.length) return;
  fresh.forEach(id => KICKED.add(id));
  void refresh().then(() => {
    for (const id of fresh) if (state?.jobs.find(j => j.id === id)?.status === "queued") void minimonsFire("run", { id }).catch(() => undefined);
  });
}
export const jobOf = (id: string) => state?.jobs.find(j => j.id === id);
export const ago = (ms?: number) => { if (!ms) return ""; const m = Math.round((Date.now() - ms) / 60_000); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
