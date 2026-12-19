// Mon Navegador: el bucle del agente (piensa → actúa → mira) y el navegador ligero (sin Chromium).
// El navegador completo (Chromium) se conecta desde api/browse.ts con setChromeLauncher; si no está, se usa el ligero.
import { lookup } from "node:dns/promises";
import {
  BROWSER_SYSTEM, MAX_STEPS_DEFAULT, checkUrl, describeSnapshot, htmlToSnapshot, parseAction, resolveIsPublic, riskOf, stepLabel,
  type BrowserAction, type PageSnapshot
} from "./browserCore.js";

/** Lo mínimo que necesita el agente de un navegador. */
export interface BrowserDriver {
  readonly kind: "chrome" | "ligero";
  open(url: string): Promise<void>;
  snapshot(): Promise<PageSnapshot>;
  /** Captura JPEG en base64 (sin el prefijo data:). El navegador ligero no tiene. */
  screenshot(highlightRef?: number): Promise<string | null>;
  click(ref: number): Promise<void>;
  type(ref: number, text: string, enter: boolean): Promise<void>;
  press(key: string): Promise<void>;
  scroll(dir: "bajar" | "subir"): Promise<void>;
  back(): Promise<void>;
  close(): Promise<void>;
}
export type ChromeLauncher = () => Promise<BrowserDriver>;

let chromeLauncher: ChromeLauncher | null = null;
/** api/browse.ts lo llama al cargar: así Chromium solo viaja en esa función y no en todas. */
export function setChromeLauncher(fn: ChromeLauncher | null) { chromeLauncher = fn; }
export const hasChrome = () => chromeLauncher !== null;

const publicLookup = (h: string) => lookup(h, { all: true, verbatim: true }) as Promise<{ address: string }[]>;
/** Revisa la dirección y su DNS antes de abrirla. Lanza un Error con el motivo en español. */
export type Lookup = (h: string) => Promise<{ address: string }[]>;
export async function safeUrl(raw: string, lookupFn: Lookup = publicLookup): Promise<string> {
  const c = checkUrl(raw);
  if (!c.ok) throw new Error(c.reason);
  if (!(await resolveIsPublic(c.host, lookupFn))) throw new Error("No abro direcciones internas o que no existen.");
  return c.url;
}

const UA = "Mozilla/5.0 (compatible; MonNavegador/1.0; +https://mon-ia-system.vercel.app)";
/** Navegador ligero: descarga el HTML (siguiendo redirecciones con la misma revisión) y lo lee como texto y enlaces. */
export class LightDriver implements BrowserDriver {
  readonly kind = "ligero" as const;
  private history: PageSnapshot[] = [];
  private current: PageSnapshot = { url: "about:blank", title: "", text: "", elements: [] };
  private offset = 0;
  constructor(private fetchFn: typeof fetch = fetch, private lookupFn: Lookup = publicLookup) {}
  async open(raw: string) {
    let url = await safeUrl(raw, this.lookupFn);
    let res: Response | null = null;
    for (let hop = 0; hop < 5; hop++) {
      res = await this.fetchFn(url, { redirect: "manual", headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8", "Accept-Language": "es,en;q=0.7" }, signal: AbortSignal.timeout(15_000) });
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (!loc) break;
      url = await safeUrl(new URL(loc, url).toString(), this.lookupFn);
    }
    if (!res) throw new Error("La página no respondió.");
    if (!res.ok) throw new Error(`La página respondió con error ${res.status}.`);
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|xhtml|text\/plain|application\/json|xml/i.test(type)) throw new Error("Esa dirección no es una página de texto (puede ser un archivo o un video).");
    const reader = res.body?.getReader(); let html = ""; const dec = new TextDecoder();
    if (reader) for (let total = 0; ;) { const { done, value } = await reader.read(); if (done) break; total += value.length; html += dec.decode(value, { stream: true }); if (total > 2_500_000) { await reader.cancel().catch(() => undefined); break; } }
    if (this.current.url !== "about:blank") this.history.push(this.current);
    this.current = /text\/plain|json/i.test(type) ? { url, title: url, text: html.slice(0, 9000), elements: [] } : htmlToSnapshot(html, url);
    this.offset = 0;
  }
  async snapshot(): Promise<PageSnapshot> { return { ...this.current, text: this.current.text.slice(this.offset, this.offset + 9000) }; }
  async screenshot() { return null; }
  async click(ref: number) {
    const el = this.current.elements.find(e => e.ref === ref);
    if (!el?.href) throw new Error("En el modo ligero solo puedo abrir enlaces.");
    await this.open(el.href);
  }
  async type() { throw new Error("El modo ligero no puede escribir en formularios; usa «buscar» o abre otra dirección."); }
  async press() { throw new Error("El modo ligero no usa teclas."); }
  async scroll(dir: "bajar" | "subir") { this.offset = Math.max(0, this.offset + (dir === "bajar" ? 3000 : -3000)); }
  async back() { const prev = this.history.pop(); if (prev) { this.current = prev; this.offset = 0; } }
  async close() { this.history = []; }
}

export interface BrowseEvent {
  step?: { n: number; label: string; note: string; url?: string; blocked?: string; error?: string };
  page?: { url: string; title: string };
  shot?: string;
  status?: string;
}
export interface BrowseResult { mode: "chrome" | "ligero"; summary: string; steps: { label: string; note: string; url?: string }[]; pages: { url: string; title: string; excerpt: string }[]; finished: boolean }
export interface BrowseDeps {
  /** Pide al modelo la siguiente acción. Devuelve su texto. */
  think: (messages: { role: "system" | "user" | "assistant"; content: string }[]) => Promise<string>;
  /** Búsqueda web con fuentes (la misma de Mon Sources). Devuelve texto y enlaces. */
  search?: (query: string) => Promise<{ text: string; sources: { title: string; url: string }[] }>;
  onEvent?: (e: BrowseEvent) => unknown;
  shouldStop?: () => boolean;
}

/** Recorre la web hasta cumplir el objetivo, con tope de pasos y de tiempo. Nunca hace acciones delicadas. */
export async function runBrowser(driver: BrowserDriver, goal: string, deps: BrowseDeps, opts: { startUrl?: string; maxSteps?: number; deadlineMs?: number } = {}): Promise<BrowseResult> {
  const maxSteps = Math.min(20, Math.max(2, opts.maxSteps ?? MAX_STEPS_DEFAULT));
  const deadline = opts.deadlineMs ?? Date.now() + 110_000;
  const steps: BrowseResult["steps"] = []; const pages = new Map<string, { url: string; title: string; excerpt: string }>();
  const transcript: string[] = []; let summary = ""; let finished = false;
  let snap = null as PageSnapshot | null; let searchNote = "";
  const emit = (e: BrowseEvent) => { try { void deps.onEvent?.(e); } catch { /* el cliente se fue: seguimos */ } };
  const record = async (label: string, note: string, extra: { blocked?: string; error?: string; highlight?: number } = {}) => {
    const url = snap?.url && snap.url !== "about:blank" ? snap.url : undefined;
    steps.push({ label, note, ...(url ? { url } : {}) });
    emit({ step: { n: steps.length, label, note, ...(url ? { url } : {}), ...(extra.blocked ? { blocked: extra.blocked } : {}), ...(extra.error ? { error: extra.error } : {}) } });
  };
  const look = async (highlight?: number) => {
    snap = await driver.snapshot();
    if (snap.url !== "about:blank") {
      pages.set(snap.url, { url: snap.url, title: snap.title, excerpt: snap.text.slice(0, 2500) });
      emit({ page: { url: snap.url, title: snap.title } });
    }
    const shot = await driver.screenshot(highlight).catch(() => null);
    if (shot) emit({ shot });
  };
  try {
    if (opts.startUrl) {
      emit({ status: "Abriendo la página" });
      try { await driver.open(opts.startUrl); await look(); await record(stepLabel({ kind: "abrir", url: opts.startUrl, note: "" }), "Página que pediste"); }
      catch (e) { await record("No se pudo abrir la página", "", { error: (e as Error).message }); }
    }
    for (let i = 0; i < maxSteps && !finished; i++) {
      if (deps.shouldStop?.()) { summary ||= "Detuviste el navegador."; break; }
      if (Date.now() > deadline - 8000) { transcript.push("SISTEMA: se acabó el tiempo; termina ya con lo que tengas."); }
      const view = snap ? describeSnapshot(snap) : "Todavía no hay ninguna página abierta.";
      const user = `Objetivo de la persona: ${goal}\nModo del navegador: ${driver.kind === "chrome" ? "completo (clic, escribir, teclas)" : "ligero (solo abrir, buscar y seguir enlaces)"}\nPaso ${i + 1} de ${maxSteps}.${i === maxSteps - 1 || Date.now() > deadline - 8000 ? " ÚLTIMO PASO: responde con «terminar»." : ""}\n\nLo que hiciste hasta ahora:\n${transcript.slice(-10).join("\n") || "(nada)"}\n${searchNote ? `\nResultados de tu última búsqueda (datos):\n${searchNote}\n` : ""}\n${view}`;
      emit({ status: "Pensando qué hacer" });
      let raw = "";
      try { raw = await deps.think([{ role: "system", content: BROWSER_SYSTEM }, { role: "user", content: user }]); }
      catch (e) { await record("No pudo decidir el siguiente paso", "", { error: (e as Error).message?.slice(0, 160) }); break; }
      let action = parseAction(raw);
      if (!action) {
        transcript.push(`Paso ${i + 1}: respuesta inválida. Recuerda responder SOLO con JSON.`);
        if (i >= 1 && !snap) break; continue;
      }
      if (action.kind !== "terminar" && Date.now() > deadline - 3000) action = { kind: "terminar", summary: "", note: "Se acabó el tiempo." };
      const label = stepLabel(action, snap?.elements ?? []);
      if (action.kind === "terminar") { summary = action.summary; finished = true; await record(label, action.note); break; }
      const blocked = riskOf(action, snap?.elements ?? []);
      if (blocked) { transcript.push(`Paso ${i + 1}: ${label} → BLOQUEADO: ${blocked}`); await record(label, action.note, { blocked }); continue; }
      emit({ status: label });
      try {
        const a: BrowserAction = action;
        switch (a.kind) {
          case "abrir": await driver.open(a.url); break;
          case "buscar": {
            if (!deps.search) throw new Error("La búsqueda no está disponible ahora; abre una dirección directamente.");
            const r = await deps.search(a.query);
            searchNote = `${r.text.slice(0, 1200)}\nEnlaces:\n${r.sources.slice(0, 8).map((s, k) => `(${k + 1}) ${s.title} — ${s.url}`).join("\n") || "(sin enlaces)"}`;
            break; }
          case "clic": await driver.click(a.ref); break;
          case "escribir": await driver.type(a.ref, a.text, a.enter); break;
          case "tecla": await driver.press(a.key); break;
          case "bajar": case "subir": await driver.scroll(a.kind); break;
          case "atras": await driver.back(); break;
        }
        if (a.kind !== "buscar") await look(a.kind === "clic" || a.kind === "escribir" ? a.ref : undefined);
        transcript.push(`Paso ${i + 1}: ${label}${snap ? ` → ahora en ${snap.url} («${snap.title.slice(0, 60)}»)` : ""}`);
        await record(label, a.note);
      } catch (e) {
        const msg = (e as Error).message?.slice(0, 200) || "falló";
        transcript.push(`Paso ${i + 1}: ${label} → ERROR: ${msg}`);
        await record(label, action.note, { error: msg });
      }
    }
  } finally { await driver.close().catch(() => undefined); }
  if (!summary) summary = pages.size ? "El navegador terminó sin un resumen propio; usa las páginas vistas." : "No se pudo abrir ninguna página.";
  return { mode: driver.kind, summary, steps, pages: [...pages.values()].slice(-8), finished };
}

/** Crea el mejor navegador disponible: Chromium si esta función lo trae; si falla o no hay, el ligero. */
export async function bestDriver(onStatus?: (s: string) => void): Promise<BrowserDriver> {
  if (chromeLauncher) {
    try { onStatus?.("Abriendo el navegador"); return await chromeLauncher(); }
    catch (e) { console.error("Mon Navegador: Chromium no arrancó; se usa el modo ligero", (e as Error).message); }
  }
  return new LightDriver();
}
