// Mon Navegador (lado de la app): estado compartido entre el chat, Mon Code y la ventana del navegador.
// Sin React: cualquier parte de la app se suscribe con useBrowser() y la ventana muestra lo que Mon hace en vivo.
import { useSyncExternalStore } from "react";
import { streamEvents } from "./api";

export interface BrowseStep { n: number; label: string; note: string; url?: string; blocked?: string; error?: string }
export interface BrowseOutcome { id: string; mode: "chrome" | "ligero"; summary: string; steps: { label: string; note: string; url?: string }[]; pages: { url: string; title: string; excerpt: string }[]; finished: boolean }
export interface BrowserState {
  /** El próximo mensaje del chat usará el navegador. */
  next: boolean;
  open: boolean; minimized: boolean;
  running: boolean; source: "chat" | "code" | "panel";
  goal: string; url: string; title: string; status: string;
  shot: string; steps: BrowseStep[]; result: BrowseOutcome | null; error: string;
}
let state: BrowserState = { next: false, open: false, minimized: false, running: false, source: "panel", goal: "", url: "", title: "", status: "", shot: "", steps: [], result: null, error: "" };
const subs = new Set<() => void>();
const set = (p: Partial<BrowserState>) => { state = { ...state, ...p }; subs.forEach(f => f()); };
export const browserState = () => state;
export function useBrowser(): BrowserState {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

export function setBrowseNext(on: boolean) { set({ next: on }); }
/** El chat lo consume una sola vez (como «Buscar con fuentes»). */
export function takeBrowseNext(): boolean { const on = state.next; if (on) set({ next: false }); return on; }
export function openBrowser(source: BrowserState["source"] = "panel") { set({ open: true, minimized: false, source: state.running ? state.source : source }); }
export function closeBrowser() { if (!state.running) set({ open: false }); else set({ minimized: true }); }
export function toggleMinimize() { set({ minimized: !state.minimized }); }

let abort: AbortController | null = null;
export function stopBrowsing() { abort?.abort(); }

const errText = (e: unknown) => (e as Error)?.name === "AbortError" ? "Detuviste el navegador." : (e as Error)?.message || "El navegador no pudo terminar.";

/** Navega en el servidor de Mon y muestra cada paso en la ventana. Devuelve el resultado o null si falló. */
export async function runBrowse(goal: string, opts: { url?: string; model?: string; source?: BrowserState["source"]; signal?: AbortSignal; onStatus?: (s: string) => void } = {}): Promise<BrowseOutcome | null> {
  if (state.running) stopBrowsing();
  abort = new AbortController();
  const outer = opts.signal; const onOuter = () => abort?.abort();
  outer?.addEventListener("abort", onOuter);
  set({ open: true, minimized: opts.source === "chat" && narrow(), running: true, source: opts.source ?? "panel", goal, url: opts.url ?? "", title: "", status: "Abriendo el navegador", shot: "", steps: [], result: null, error: "" });
  try {
    const r = await streamEvents<BrowseOutcome>("browse", { goal, url: opts.url ?? "", model: opts.model ?? "", source: opts.source ?? "panel" }, chunk => {
      const b = chunk.browser as { step?: BrowseStep; page?: { url: string; title: string }; shot?: string; status?: string } | undefined;
      const st = typeof chunk.status === "string" ? chunk.status : b?.status;
      if (st) { set({ status: st }); opts.onStatus?.(`Navegador: ${st}`); }
      if (b?.page) set({ url: b.page.url, title: b.page.title });
      if (b?.shot) set({ shot: `data:image/jpeg;base64,${b.shot}` });
      if (b?.step) set({ steps: [...state.steps, b.step].slice(-30) });
    }, abort.signal);
    set({ running: false, result: r, status: r.finished ? "Listo" : "Terminó" });
    return r;
  } catch (e) {
    set({ running: false, error: errText(e), status: "" });
    return null;
  } finally { outer?.removeEventListener("abort", onOuter); abort = null; }
}

/** Para el chat: navega antes de responder. Si el navegador falla, el chat responde igual (sin lo que no se pudo ver). */
export async function browseForChat(goal: string, model: string, signal?: AbortSignal, onStatus?: (s: string) => void): Promise<string | null> {
  const r = await runBrowse(goal, { model, source: "chat", signal, onStatus });
  if (!r) onStatus?.("El navegador no pudo terminar: respondo sin él");
  return r?.id ?? null;
}

/** Texto listo para pegar en Mon Code o en el chat. */
export function outcomeText(r: BrowseOutcome): string {
  const pages = r.pages.slice(0, 5).map((p, i) => `[${i + 1}] ${p.title || p.url} — ${p.url}`).join("\n");
  return `Lo que vio Mon Navegador:\n${r.summary}${pages ? `\n\nPáginas:\n${pages}` : ""}`;
}
const narrow = () => typeof window !== "undefined" && window.matchMedia?.("(max-width: 700px)").matches;
