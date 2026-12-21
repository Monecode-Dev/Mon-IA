import { usePrefill } from "../../lib/usePrefill";
// Agente de Mon Code: trabaja como un programador (planea por pasos, escribe, ejecuta, mira la pantalla, prueba,
// corrige) y te va mandando capturas de cómo va. También conserva el modo «revisar antes de aplicar».
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Bot, Camera, Check, CircleDashed, Compass, FileDiff, Loader2, MessageSquarePlus, Play, RotateCcw, Square, X } from "lucide-react";
import { openBrowser } from "../../lib/monBrowser";
import { enterSends } from "../../lib/device";
import { describeError, streamCall } from "../../lib/api";
import { startJob, type JobHandle, clip } from "../../lib/activity";
import { ALL_MODELS, EFFORTS, effortsForPlan, modelsForPlan, type EffortId } from "../../lib/plans";
import { STARTER, parseAgentReply, type AgentChange } from "../../lib/codeProjects";
import { checkFailed, describeCheck, parsePlan, wantsSteps, type CheckReport } from "../../lib/codeEdits";
import { runCheck } from "../../lib/codeCheck";
import { duplicateGlobals, lintProject, parseRequirements, reviewClean, syntaxProblems } from "../../lib/codeLint";
import { wantsAppAi } from "../../lib/appAi";
import { langById, langFromInstruction, mainFile } from "../../lib/codeLangs";
import { runCheck as runReport, runRemote, runSummary, type RunView } from "../../lib/codeRunner";
import { guardUnseen, onlyReads, pickContext, readRequests } from "../../lib/codeContext";
import { howToTry, jobChanges, type FileChange } from "../../lib/codeDiff";
import { retryDelay, retryNote, type RetryInfo } from "../../lib/codeRetry";
import DiffView from "./DiffView";
import { FileCards, bundleHtml } from "../FileCards";
import { notify } from "../../lib/notify";
import type { ProjectFile } from "../../lib/files";
import Markdown from "../Markdown";
import Mascot from "../Mascot";
import ErrorCard from "../ErrorCard";
import VoiceButton from "../VoiceButton";

type Mode = "automatico" | "crear" | "corregir" | "explicar" | "optimizar";
interface Shot { src: string; caption: string }
interface Summary { changes: FileChange[]; before: Record<string, string>; after: Record<string, string>; tryIt: string[]; ok: boolean }
interface Turn {
  role: "user" | "assistant" | "shots" | "plan" | "run" | "summary" | "note"; text: string;
  /** resumen final del trabajo (archivos cambiados, se pueden ver las diferencias) */ summary?: Summary;
  /** salida de una ejecución (proyectos que no son web) */ run?: RunView;
  /** archivos que propuso la IA (modo revisar: artefactos antes de aplicar) */ files?: ProjectFile[]; project?: ProjectFile[];
  /** cambios aplicados en modo «trabajar solo» */ changed?: { path: string; kind: string; added: number; removed: number }[];
  shots?: Shot[]; problems?: number; steps?: string[]; reqs?: string[]; undo?: Record<string, string>;
}
interface Build { steps: string[]; done: number; current: number; label: string }
interface Log { type: "error" | "warn" | "log"; msg: string }
const AUTO_KEY = "mon-code-auto";
/** Historial del agente por proyecto: sigue ahí al recargar o al ocultar y volver a abrir el panel. */
const HIST_KEY = (id: string) => `mon-code-history:${id}`;
const HIST_MAX = 350_000; // caracteres guardados como mucho (sin capturas ni copias de archivos completos)
function slimTurn(t: Turn): Turn | null {
  if (t.role === "shots") return null; // las capturas pesan mucho: se vuelven a tomar en la próxima prueba
  const { undo: _u, files: _f, project: _p, shots: _s, ...rest } = t;
  if (t.role === "assistant" && !t.text.trim() && !t.summary && !t.run) return null; // solo llevaba el botón de deshacer (no se guarda)
  const out: Turn = { ...rest, text: t.text.slice(0, 8000) };
  if (t.summary) { const keep = (o: Record<string, string>) => Object.fromEntries(t.summary!.changes.map(c => [c.path, o[c.path] ?? ""]).filter(([, v]) => v.length < 60_000)); out.summary = { ...t.summary, before: keep(t.summary.before), after: keep(t.summary.after) }; }
  if (t.run) out.run = { ...t.run, ...(typeof (t.run as { output?: string }).output === "string" ? { output: (t.run as { output?: string }).output!.slice(-4000) } : {}) } as RunView;
  return out;
}
function loadTurns(id: string): Turn[] {
  if (!id) return [];
  try { const v = JSON.parse(localStorage.getItem(HIST_KEY(id)) ?? "[]"); return Array.isArray(v) ? v as Turn[] : []; } catch { return []; }
}
function saveTurns(id: string, turns: Turn[]) {
  if (!id) return;
  const out: Turn[] = []; let size = 0;
  for (let i = turns.length - 1; i >= 0 && out.length < 80; i--) {
    const t = slimTurn(turns[i]); if (!t) continue;
    const n = JSON.stringify(t).length; if (size + n > HIST_MAX) break;
    size += n; out.unshift(t);
  }
  try { if (out.length) localStorage.setItem(HIST_KEY(id), JSON.stringify(out)); else localStorage.removeItem(HIST_KEY(id)); } catch { /* sin espacio: se queda solo en esta pestaña */ }
}
/** Ideas para empezar según el lenguaje del proyecto. */
const STARTER_CHIPS: Record<string, string[]> = {
  web: ["Un juego de plataformas con 3 niveles, monedas, enemigos y menú", "Una página para mi canal con mis juegos y un formulario de contacto", "Un programa en Python que adivine números", "Un semáforo con Arduino y un botón"],
  python: ["Un juego de adivinar el número con intentos y récord", "Un gestor de tareas en la terminal que guarde en un archivo JSON", "Añade pruebas con unittest"],
  rust: ["Una calculadora de la terminal que lea operaciones", "Un juego del ahorcado en la terminal", "Añade manejo de errores con Result"],
  arduino: ["Un semáforo con 3 LED y un botón para peatones", "Un medidor de distancia con HC-SR04 que muestre en el monitor serial", "Un servo que se mueva según un potenciómetro"],
  esp32: ["Conectar al WiFi y mostrar la IP por Serial", "Un LED que parpadea más rápido según un sensor de luz"],
  raspberrypi: ["Un LED que parpadea y un botón que lo apaga", "Una alarma con sensor de movimiento y zumbador", "Un semáforo con 3 LED usando gpiozero"],
  micropython: ["El LED de la Pico parpadea en código Morse", "Leer el sensor de temperatura interno de la Pico cada segundo"],
  cpp: ["Un juego de piedra, papel o tijera contra la computadora", "Una agenda de contactos con clases y vector"],
  c: ["Una calculadora de promedios que lea números", "El juego del gato (tres en raya) para dos personas"],
  java: ["Un sistema de inventario con clases", "El juego del ahorcado"], go: ["Un contador de palabras de un texto", "Un juego de adivinar números"],
  node: ["Un bot de preguntas y respuestas en la terminal", "Un conversor de monedas"]
};

/** Lo que va diciendo la IA mientras escribe, con los bloques de código resumidos («📄 juego.js»). */
export function narrate(acc: string): { text: string; writing: string } {
  let writing = "";
  let text = acc.replace(/```([^\n`]*)\n[\s\S]*?```/g, (_m, info: string) => `\n📄 *${fenceName(info)}*\n`);
  const open = /```([^\n`]*)\n([\s\S]*)$/.exec(text);
  if (open) {
    const lines = open[2].split("\n").length; const name = fenceName(open[1]);
    writing = /^(editar|edit|cambiar|parche|patch):/i.test(open[1]) ? `Editando ${name}` : `Escribiendo ${name} · ${lines} líneas`;
    text = text.slice(0, open.index) + `\n✍️ *${name}…*`;
  }
  return { text: text.replace(/\n{3,}/g, "\n\n").trim().slice(-900), writing };
}
const fenceName = (info: string) => (info.includes(":") ? info.slice(info.indexOf(":") + 1).trim() : info.trim()) || "código";
/** Espera que se corta si cancelas. */
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, fail) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); fail(new DOMException("Cancelado", "AbortError")); }, { once: true });
});
/** Indicaciones que añadiste mientras trabajaba: van en cada llamada desde ese momento. */
export const withNotes = (instruction: string, notes: string[]) => notes.length
  ? `${instruction}\n\nIndicaciones que la persona añadió mientras trabajabas (síguelas desde ahora; si chocan con lo anterior, mandan estas):\n${notes.map(n => `- ${n}`).join("\n")}`.slice(0, instruction.length + 1800)
  : instruction;

export default function CodeAgent({ plan, files, logs, mobile, lang, stdin, onLang, onRun, onApply, aiModel, aiChoices, onAiModel, github, onGithubPush, projectId = "" }: {
  /** Proyecto abierto: su historial con el agente se guarda en este dispositivo. */ projectId?: string;
  plan: string; files: Record<string, string>; logs: Log[]; mobile: boolean;
  /** Lenguaje del proyecto (web, python, rust, arduino…), la entrada para ejecutarlo y cómo avisar de un cambio de lenguaje o de una ejecución. */
  lang: string; stdin: string; onLang: (l: string | null) => void; onRun: (r: RunView | null) => void;
  /** Repositorio vinculado (para que la IA sepa dónde está) y cómo abrir «Subir a GitHub» cuando lo pide. */
  github?: { repo: string; branch: string }; onGithubPush?: (instruction: string) => void;
  /** IA dentro del proyecto (window.MonIA): modelo elegido, modelos del plan y cómo cambiarlo. */
  aiModel: string; aiChoices: string[]; onAiModel: (m: string) => void;
  /** Cambia los archivos del proyecto. snap: guardar antes una versión en el historial. */
  onApply: (next: Record<string, string>, note: string, snap: boolean) => void;
}) {
  const models = useMemo(() => modelsForPlan(plan), [plan, ALL_MODELS.length]); const efforts = useMemo(() => effortsForPlan(plan), [plan]);
  const [model, setModel] = useState(() => (models.includes("Mon-6.8-Code") ? "Mon-6.8-Code" : models[0])); const [effort, setEffort] = useState<EffortId>("medio");
  const [mode, setMode] = useState<Mode>("automatico");
  const [auto, setAutoState] = useState(() => localStorage.getItem(AUTO_KEY) !== "0");
  const setAuto = (v: boolean) => { setAutoState(v); localStorage.setItem(AUTO_KEY, v ? "1" : "0"); };
  const [text, setText] = useState(""); const [turns, setTurns] = useState<Turn[]>(() => loadTurns(projectId)); const [busy, setBusy] = useState(false); const [status, setStatus] = useState("");
  const [live, setLive] = useState(""); const [error, setError] = useState<unknown>(null); const [autoFix, setAutoFix] = useState(true);
  // Trabajo de Mon Code en el indicador «Trabajando» y en los avisos (sigue aunque cambies de apartado).
  const jobRef = useRef<JobHandle | null>(null);
  const beginJob = (instruction: string) => { jobRef.current?.cancel(); jobRef.current = startJob({ kind: "code", tab: "code", title: `Mon Code: ${clip(instruction, 50) || "tu código"}`, step: "Leyendo tu proyecto" }); };
  const endJob = (cat: "done" | "needs" | "error", title: string, body: string) => {
    const j = jobRef.current; jobRef.current = null;
    if (j) (cat === "done" ? j.done : cat === "needs" ? j.needs : j.fail)({ title, body, tab: "code" });
    else notify({ kind: "code", cat, title, body, tab: "code" });
  };
  useEffect(() => { if (status) jobRef.current?.step(status.replace(/[✓🔎↩️⚠️]/gu, "").trim()); }, [status]);
  useEffect(() => () => { jobRef.current?.cancel(); }, []);
  const [review, setReview] = useState<{ notes: string; changes: AgentChange[]; accepted: string[]; instruction: string; fix: boolean } | null>(null);
  const [build, setBuild] = useState<Build | null>(null); const [zoom, setZoom] = useState<Shot | null>(null);
  const [resume, setResume] = useState<{ instruction: string; steps: string[]; reqs: string[]; next: number; report: string; shot: string; start: Record<string, string> } | null>(null);
  const abort = useRef<AbortController | null>(null); const logRef = useRef<HTMLDivElement>(null);
  const filesNow = useRef(files); filesNow.current = files; const lastReport = useRef("");
  /** Lenguaje de este trabajo (puede cambiar al empezar si pides otro lenguaje en un proyecto vacío). */
  const langNow = useRef(lang); const stdinNow = useRef(stdin); stdinNow.current = stdin;
  useEffect(() => { if (!busy) langNow.current = lang; }, [lang, busy]);
  const isWebNow = () => langById(langNow.current).runner === "web";
  /** Pedido que lleva IA dentro y espera a que se elija su modelo; aiNow: el modelo de ese trabajo ("none" = sin IA). */
  const [askAi, setAskAi] = useState<string | null>(null); const aiNow = useRef("");
  /** El trabajo ya iba a medias cuando falló: se sigue con «Continuar desde ahí», no se devuelve el pedido a la caja. */
  const stoppedMid = useRef(false);
  // Mon Navegador: lo que Mon vio en la web se agrega a la instrucción (para leer documentación o revisar tu app publicada).
  useEffect(() => { const f = (e: Event) => { const d = String((e as CustomEvent).detail ?? ""); if (d) setText(t => `${t ? `${t}\n\n` : ""}${d}`); }; window.addEventListener("mon-browser-to-code", f); return () => window.removeEventListener("mon-browser-to-code", f); }, []);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [turns.length, live, review, status, build, askAi]);
  const add = (t: Turn) => setTurns(x => [...x, t]);
  // Al cambiar de proyecto se carga su historial; se guarda cada cambio en el proyecto al que pertenece.
  const histOwner = useRef(projectId); const histPending = useRef("");
  useEffect(() => { if (histOwner.current === projectId) return; histOwner.current = ""; histPending.current = projectId; setTurns(loadTurns(projectId)); }, [projectId]);
  useEffect(() => {
    if (histPending.current) { histOwner.current = histPending.current; histPending.current = ""; return; }
    if (histOwner.current) saveTurns(histOwner.current, turns);
  }, [turns]);
  /** Archivos que la IA pidió leer o que cambiaron en este trabajo (en proyectos grandes van completos). */
  const focusNow = useRef(new Set<string>());
  /** Indicaciones que añades mientras trabaja; usedNotes: cuántas ya vio la IA. */
  const notesNow = useRef<string[]>([]); const usedNotes = useRef(0);
  const [diff, setDiff] = useState<{ path: string; before: string; after: string } | null>(null);
  /** Pidió subir los cambios a GitHub: al terminar se le muestra el botón para confirmarlo. */
  const [pushAsk, setPushAsk] = useState<string | null>(null);

  /**
   * Una llamada al agente. phase: plan (solo pasos), step (un paso del plan) o single (todo de una vez).
   * Proyectos grandes: manda lo importante completo y un mapa del resto; si la IA pide «LEER: ruta», se los manda (2 vueltas como máximo).
   * Si el modelo se corta o está ocupado, lo reintenta solo (el mensaje que falló no se cobra).
   * Devuelve el texto y qué archivos vio completos (para no dejarla reescribir uno que no vio).
   */
  async function callAgent(instruction: string, current: Record<string, string>, extra: { phase?: "plan" | "step" | "review" | "audit"; focus?: "bugs" | "requisitos" | "movil"; plan?: string; step?: number; total?: number; report?: string; screenshot?: string; errors?: string }, quiet = false): Promise<{ text: string; sent: string[] }> {
    const codeLang = langNow.current; const main = codeLang === "web" ? "" : mainFile(codeLang, current) ?? langById(codeLang).main;
    const reads: string[] = [];
    for (let readRound = 0; ; readRound++) {
      const ctx = pickContext(current, { instruction, extra: [extra.errors, extra.report].filter(Boolean).join("\n"), focus: [...focusNow.current, ...reads], main: main || undefined });
      usedNotes.current = notesNow.current.length;
      const ask = withNotes(instruction, notesNow.current);
      const r = await callOnce({ instruction: ask, files: ctx.files, ...(ctx.map ? { map: ctx.map } : {}), model, effort, mode, lang: codeLang, ...(main ? { main } : {}), ...(github ? { github } : {}), ...(aiNow.current && aiNow.current !== "none" ? { aiModel: aiNow.current } : {}), ...extra }, extra.phase, quiet);
      if (r.githubPush && onGithubPush) setPushAsk(instruction);
      const want = onlyReads(r.text) ? readRequests(r.text, current, ctx.sent) : [];
      if (!want.length || readRound >= 2) return { text: r.text, sent: ctx.sent };
      want.forEach(p => { focusNow.current.add(p); reads.push(p); });
      if (!quiet) add({ role: "assistant", text: `📖 Es un proyecto grande: leo ${want.length === 1 ? "un archivo más" : `${want.length} archivos más`} antes de cambiar nada (${want.join(", ")}).` });
    }
  }
  async function callOnce(req: Record<string, unknown>, phase: string | undefined, quiet: boolean) {
    for (let attempt = 0; ; attempt++) {
      let acc = "";
      try {
        return await streamCall<{ text: string; githubPush?: boolean }>("monCode", req, d => {
          acc += d; if (quiet) return;
          const n = narrate(acc); setLive(n.text); if (n.writing) setStatus(n.writing);
          else if (phase === "plan") setStatus("Planeando los pasos");
        }, abort.current!.signal, quiet ? undefined : setStatus);
      } catch (e) {
        const wait = retryDelay(e as RetryInfo, attempt);
        if (wait === null) throw e;
        if (!quiet) { setLive(""); setStatus(retryNote(e as RetryInfo, attempt)); }
        await pause(wait, abort.current?.signal);
      }
    }
  }
  /** Cambios que se pueden aplicar: los que reescriben completo un archivo que la IA no vio se rechazan y se le avisa. */
  function safeChanges(reply: string, cur: Record<string, string>, sent: string[]) {
    const parsed = parseAgentReply(reply, cur);
    const g = guardUnseen(parsed.changes, cur, sent);
    return { ...parsed, changes: g.changes, failed: [...parsed.failed, ...g.blocked.map(p => `${p}: lo entregaste completo sin haberlo leído (está en el mapa). Pídelo con «LEER: ${p}» o cámbialo con bloques editar`)] };
  }
  /** Ejecuta el proyecto en un navegador oculto, lo prueba y saca capturas. */
  async function check(current: Record<string, string>): Promise<CheckReport | null> {
    if (!isWebNow()) return runProject(current);
    const entry = "index.html" in current ? "index.html" : Object.keys(current).find(p => /\.html?$/.test(p));
    if (!entry) return null;
    // Antes de ejecutar: si el código ni siquiera se puede leer (sintaxis, variables repetidas), no hace falta abrirlo.
    setStatus("Revisando el código antes de ejecutarlo");
    const blocking = [...syntaxProblems(current), ...duplicateGlobals(current)];
    if (blocking.length) {
      setStatus(`Revisé el código antes de ejecutarlo: encontré ${blocking.length} error(es) que lo romperían`);
      return { logs: [], shots: [], timedOut: false, lint: lintProject(current), precheck: true };
    }
    setStatus("Probando: abro la vista previa, la toco y la miro");
    const html = bundleHtml({ path: entry, content: current[entry] }, Object.entries(current).map(([path, content]) => ({ path, content })));
    const r = await runCheck(html, { mobile, signal: abort.current?.signal });
    const lint = lintProject(current);
    return lint.length ? { ...r, lint } : r;
  }
  /** Proyectos que no son web: compila y ejecuta (o simula la placa) y deja la salida en el registro. */
  async function runProject(current: Record<string, string>): Promise<CheckReport | null> {
    const l = langNow.current; const info = langById(l);
    if (info.runner === "none") return null;
    const main = mainFile(l, current);
    if (!main) return { logs: [], shots: [], timedOut: false, lint: [`Falta el archivo principal del proyecto (${info.main}): créalo.`], precheck: true };
    setStatus(info.runner === "board" ? "Probando: simulo la placa y miro los pines" : `Probando: compilo y ejecuto ${main}`);
    try {
      const v = await runRemote(l, current, stdinNow.current, abort.current?.signal, main);
      if (!v) return null;
      onRun(v); add({ role: "run", text: runSummary(v), run: v });
      return runReport(v);
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      add({ role: "assistant", text: `⚠️ No pude ejecutarlo ahora (${(e as Error).message || "el servidor de pruebas no respondió"}). Revisé el código, pero sin ejecutarlo; puedes pulsar Ejecutar más tarde.` });
      return null;
    }
  }
  const errorsOf = (r: CheckReport | null) => (r ? [...new Set(r.logs.filter(l => l.type === "error").map(l => l.msg))] : []);
  const lastShot = (r: CheckReport | null) => r?.shots[r.shots.length - 1]?.src ?? "";

  /** Mientras trabaja: lo que escribes es una indicación que la IA ve desde la siguiente llamada (no detiene el trabajo). */
  function addNote(note = text.trim()) {
    if (!note) return;
    notesNow.current = [...notesNow.current, note.slice(0, 600)].slice(-5);
    setText(""); add({ role: "note", text: note });
  }
  /** Al terminar: si una indicación llegó cuando ya no quedaban llamadas, vuelve a la caja para que la mandes. */
  function leftoverNotes() {
    const left = notesNow.current.slice(usedNotes.current);
    if (left.length) { setText(t => [t, ...left].filter(Boolean).join("\n")); setStatus("Tu indicación llegó cuando ya había terminado: está en la caja, envíala para aplicarla."); }
    notesNow.current = []; usedNotes.current = 0;
  }
  // Pedido por voz («en Mon Code haz una calculadora»): se escribe aquí y se manda.
  usePrefill("code", p => { if (p.run) void send(p.text); else setText(p.text); });
  async function send(instruction = text.trim(), errors = "", fix = false, ai = aiModel) {
    if (busy) { if (!fix && instruction === text.trim()) addNote(instruction); return; }
    if (!instruction) return;
    // Si el pedido lleva IA dentro (un NPC que habla, un chatbot…), primero se elige el modelo entre los del plan.
    if (!fix && !ai && wantsAppAi(instruction) && aiChoices.length) { setText(""); setAskAi(instruction); return; }
    setAskAi(null); aiNow.current = ai;
    // Proyecto vacío o de ejemplo y pides otro lenguaje («hazme en Rust…»): el trabajo y el proyecto pasan a ese lenguaje.
    const asked = fix ? null : langFromInstruction(instruction);
    const blank = Object.keys(filesNow.current).length === 0 || Object.keys(filesNow.current).every(p => STARTER[p] === filesNow.current[p] || /^readme\.md$/i.test(p));
    if (asked && asked !== lang && (blank || lang === "web" && !Object.keys(filesNow.current).some(p => /\.html?$/i.test(p) && STARTER[p] !== filesNow.current[p]))) { langNow.current = asked; onLang(asked); }
    else langNow.current = lang;
    setText(""); setBusy(true); setError(null); setLive(""); setReview(null); setResume(null); setPushAsk(null); setStatus("Leyendo tu proyecto"); stoppedMid.current = false;
    focusNow.current = new Set(); notesNow.current = []; usedNotes.current = 0;
    add({ role: "user", text: fix ? "🔧 Corrige los errores de la consola" : instruction });
    abort.current = new AbortController();
    beginJob(fix ? "corregir los errores" : instruction);
    try {
      if (auto && mode !== "explicar") await work(instruction, errors);
      else await proposal(instruction, errors, fix);
    } catch (e) {
      if ((e as Error).name !== "AbortError") { setError(e); if (!fix && !stoppedMid.current) setText(instruction); endJob("error", "Mon Code no pudo terminar", describeError(e).message); }
      else setStatus("Cancelado. Lo que ya se aplicó sigue en el proyecto (puedes deshacerlo en el historial).");
    } finally { jobRef.current?.cancel(); jobRef.current = null; setBusy(false); setLive(""); setBuild(null); leftoverNotes(); }
  }

  // ── Modo «trabajar solo»: plan → pasos (aplicar, probar, capturar) → corregir lo que falle ──
  async function work(instruction: string, errors: string, from?: NonNullable<typeof resume>) {
    const start = from?.start ?? { ...filesNow.current };
    let cur = { ...filesNow.current }; let snapped = !!from;
    let steps = from?.steps ?? []; let reqs = from?.reqs ?? [];
    if (!from && !errors && wantsSteps(mode, instruction, cur, STARTER)) {
      setStatus("Planeando los pasos");
      const planReply = (await callAgent(instruction, cur, { phase: "plan" })).text;
      steps = parsePlan(planReply); reqs = parseRequirements(planReply);
      const idea = /##\s*Idea[^\n]*\n([\s\S]*?)(?=\n##|$)/i.exec(planReply)?.[1]?.trim() ?? "";
      if (steps.length >= 2) add({ role: "plan", text: idea, steps, reqs });
      else { steps = []; reqs = []; }
    }
    const total = Math.max(1, steps.length);
    const reqText = reqs.length ? `\n\nRequisitos que debe cumplir:\n${reqs.map(r => `- ${r}`).join("\n")}` : "";
    const planText = steps.map((s, k) => `${k + 1}. ${s}`).join("\n") + reqText;
    let report = from?.report ?? ""; let shot = from?.shot ?? ""; let lastCheck = null as CheckReport | null;
    let tests = 0; let fixesDone = 0; let tryIt: string[] = [];
    const apply = (changes: AgentChange[], note: string) => {
      const next = { ...cur };
      for (const c of changes) { if (c.kind === "eliminado") delete next[c.path]; else next[c.path] = c.content; }
      onApply(next, note, !snapped); snapped = true; cur = next;
      changes.forEach(c => { if (c.kind !== "eliminado") focusNow.current.add(c.path); });
    };
    const round = async (label: string, extra: Parameters<typeof callAgent>[2], i: number) => {
      setBuild(b => (steps.length ? { steps, done: i, current: i, label } : b));
      const { text: reply, sent } = await callAgent(instruction, cur, extra);
      const { notes, changes, failed } = safeChanges(reply, cur, sent);
      if (howToTry(notes).length) tryIt = howToTry(notes);
      if (changes.length) apply(changes, `Antes de: ${instruction.slice(0, 120)}`);
      if (changes.length || !lastCheck) { lastCheck = await check(cur); tests++; }
      const errs = errorsOf(lastCheck);
      add({ role: "assistant", text: notes || (changes.length ? "Listo." : reply), changed: changes.map(c => ({ path: c.path, kind: c.kind, added: c.added, removed: c.removed })) });
      if (lastCheck?.shots.length) add({ role: "shots", text: label, shots: lastCheck.shots, problems: errs.length });
      report = [lastCheck ? describeCheck(lastCheck) : "", failed.length ? `Cambios que NO se pudieron aplicar (el texto BUSCAR no coincidía; vuelve a hacerlos copiando el texto exacto o entrega el archivo completo):\n${failed.map(f => `· ${f}`).join("\n")}` : ""].filter(Boolean).join("\n\n");
      shot = lastShot(lastCheck); lastReport.current = report;
      return { changes, failed };
    };
    if (steps.length) {
      for (let i = from?.next ?? 0; i < steps.length; i++) {
        setStatus(`Paso ${i + 1} de ${total}: ${steps[i]}`);
        try {
          await round(`Paso ${i + 1} de ${total} · ${steps[i]}`, { phase: "step", plan: planText, step: i + 1, total, report, screenshot: shot, errors: i === 0 ? errors : "" }, i);
        } catch (e) {
          if ((e as Error).name !== "AbortError") { stoppedMid.current = true; setResume({ instruction, steps, reqs, next: i, report, shot, start }); }
          throw e;
        }
      }
    } else await round("Resultado", { report: report || undefined, screenshot: shot || undefined, errors }, 0);
    // Depuración automática: corrige, vuelve a revisar y a probar, hasta que no queden errores.
    // Vueltas según el esfuerzo; si una corrección deja exactamente los mismos errores, pide buscar la causa de otra forma.
    const maxFixes = effort === "maximo" ? 4 : effort === "alto" ? 3 : 2;
    const sig = (r: CheckReport | null) => (r ? JSON.stringify([errorsOf(r), r.lint?.filter(i => !i.startsWith("Aviso:")) ?? [], !!r.timedOut, !!r.open?.blank && !!r.after?.blank]) : "");
    let stuck = 0;
    for (let fixes = 0; lastCheck && checkFailed(lastCheck) && fixes < maxFixes; fixes++) {
      setStatus(`Depurando: corrijo lo que encontró la prueba (vuelta ${fixes + 1} de ${maxFixes})`);
      const before = sig(lastCheck);
      const hint = stuck ? "\n\nLa corrección anterior NO resolvió estos errores. No repitas el mismo cambio: busca la causa raíz (lee el código que se ejecuta antes del error) o reescribe completa la parte afectada." : "";
      const { changes } = await round(`Corrección ${fixes + 1}`, { report: report + hint, screenshot: shot }, steps.length);
      if (!changes.length) break;
      fixesDone++;
      if (sig(lastCheck) === before) { stuck++; if (stuck >= 2) break; } else stuck = 0;
    }
    // Revisión final, como la haría un programador con experiencia: compara el código con lo pedido y corrige
    // fallos que la prueba no ve. Con esfuerzo Medio solo en trabajos por pasos; con Alto una vuelta, con Máximo dos.
    const reviews = effort === "maximo" ? 2 : effort === "alto" || (effort === "medio" && steps.length > 0) ? 1 : 0;
    // Varios auditores a la vez (Alto: 2, Máximo: 3). Solo informan, no escriben: así no se pisan. El revisor recibe sus hallazgos.
    let auditNotes = ""; let auditsAnswered = false;
    const focuses = (effort === "maximo" ? (isWebNow() ? ["bugs", "requisitos", "movil"] : ["bugs", "requisitos"]) : effort === "alto" ? ["bugs", "requisitos"] : []) as ("bugs" | "requisitos" | "movil")[];
    if (focuses.length && JSON.stringify(start) !== JSON.stringify(cur)) {
      setStatus(`${focuses.length} auditores revisan el código a la vez`);
      const found = await Promise.all(focuses.map(async focus => {
        try { return { focus, reply: (await callAgent(instruction, cur, { phase: "audit", focus, plan: planText, report }, true)).text }; }
        catch (e) { if ((e as Error).name === "AbortError") throw e; return { focus, reply: "" }; }
      }));
      const label = { bugs: "Errores", requisitos: "Requisitos", movil: "Celular y uso" } as const;
      const real = found.filter(f => f.reply && !reviewClean(f.reply));
      auditsAnswered = found.some(f => f.reply);
      if (auditsAnswered && !real.length && !(lastCheck && checkFailed(lastCheck))) {
        add({ role: "assistant", text: `🔎 ${focuses.length} auditores (${focuses.map(f => label[f]).join(", ").toLowerCase()}) revisaron el código a la vez: no encontraron fallos.` });
      } else if (real.length) {
        auditNotes = real.map(f => `Auditor de ${label[f.focus].toLowerCase()}:\n${f.reply.trim().slice(0, 1200)}`).join("\n\n");
        add({ role: "assistant", text: `🔎 ${real.length} de ${focuses.length} auditores encontraron cosas por corregir; las arreglo ahora.` });
      }
    }
    // Si todos los auditores contestaron «SIN CAMBIOS» y la prueba pasó, no hace falta otro revisor (ahorra mensajes).
    const auditorsClean = auditsAnswered && !auditNotes && !(lastCheck && checkFailed(lastCheck));
    for (let r = 0; r < (auditorsClean ? 0 : reviews) && JSON.stringify(start) !== JSON.stringify(cur); r++) {
      setStatus(`Revisando el código como un revisor exigente${reviews > 1 ? ` (vuelta ${r + 1} de ${reviews})` : ""}`);
      const before = cur; const beforeCheck = lastCheck; const beforeReport = report; const beforeShot = shot;
      let reply = ""; let reviewSent: string[] = [];
      // La revisión es un extra: si los modelos gratis están ocupados (muchas llamadas seguidas), espera un poco y
      // lo intenta una vez más; si sigue sin modelo, el trabajo de los pasos ya quedó aplicado y probado.
      for (let attempt = 0; attempt < 2 && !reply; attempt++) {
        try { ({ text: reply, sent: reviewSent } = await callAgent(instruction, cur, { phase: "review", plan: planText, report: auditNotes ? `Hallazgos de los auditores (corrígelos primero):\n${auditNotes}\n\n${report}` : report, screenshot: attempt ? "" : shot })); auditNotes = ""; }
        catch (e) {
          if ((e as Error).name === "AbortError") throw e;
          if (attempt) break;
          setStatus("Los modelos están ocupados: espero unos segundos para revisar el código");
          await new Promise<void>((ok, fail) => {
            const t = setTimeout(ok, 35000);
            abort.current?.signal.addEventListener("abort", () => { clearTimeout(t); fail(new DOMException("Cancelado", "AbortError")); }, { once: true });
          });
        }
      }
      if (!reply) {
        add({ role: "assistant", text: "🔎 No pude hacer la revisión final ahora (los modelos están ocupados). Lo demás quedó aplicado y probado; puedes pedirme «revisa el código» más tarde." });
        break;
      }
      if (reviewClean(reply)) { add({ role: "assistant", text: "🔎 Revisé el código contra lo que pediste: no encontré fallos." }); break; }
      const { notes, changes } = safeChanges(reply, cur, reviewSent);
      if (!changes.length) { add({ role: "assistant", text: `🔎 ${notes || "Revisé el código."}` }); break; }
      apply(changes, `Antes de la revisión: ${instruction.slice(0, 100)}`);
      lastCheck = await check(cur); tests++;
      add({ role: "assistant", text: `🔎 ${notes || "Corregí lo que encontró la revisión."}`, changed: changes.map(c => ({ path: c.path, kind: c.kind, added: c.added, removed: c.removed })) });
      report = lastCheck ? describeCheck(lastCheck) : ""; shot = lastShot(lastCheck); lastReport.current = report;
      if (lastCheck?.shots.length) add({ role: "shots", text: "Después de la revisión", shots: lastCheck.shots, problems: errorsOf(lastCheck).length });
      // Si la revisión rompió algo que antes pasaba la prueba, una corrección; si sigue roto, se deja la versión anterior.
      if (lastCheck && checkFailed(lastCheck) && !(beforeCheck && checkFailed(beforeCheck))) {
        setStatus("La revisión rompió algo: lo corrijo");
        try { await round("Corrección tras la revisión", { report, screenshot: shot }, steps.length); }
        catch (e) { if ((e as Error).name === "AbortError") throw e; }
        if (lastCheck && checkFailed(lastCheck)) {
          onApply(before, "Antes de deshacer la revisión", true); cur = before; lastCheck = beforeCheck; report = beforeReport; shot = beforeShot; lastReport.current = report;
          add({ role: "assistant", text: "↩️ La revisión empeoró la prueba, así que dejé la versión anterior, que funcionaba." });
          break;
        }
      }
    }
    setBuild(null);
    const errs = errorsOf(lastCheck);
    const ok = !lastCheck || !checkFailed(lastCheck);
    setStatus(ok ? `Trabajo terminado ✓ ${lastCheck ? (isWebNow() ? "probado sin errores" : lastCheck.run?.simulated ? "simulado sin errores" : "compilado y ejecutado sin errores") : isWebNow() ? "(sin index.html para probar)" : "(no se pudo ejecutar aquí)"}` : `Terminé, pero la prueba aún muestra ${errs.length ? `${errs.length} error(es)` : "problemas"}. Puedes pedirme que lo revise otra vez.`);
    if (JSON.stringify(start) !== JSON.stringify(cur)) {
      // Resumen final (como el «walkthrough» de Antigravity o el /diff de Codex): qué cambió, cómo se probó y cómo probarlo tú.
      const changed = jobChanges(start, cur);
      const parts = [steps.length ? `${steps.length} pasos` : "", tests ? `${tests} ${tests === 1 ? "prueba" : "pruebas"}` : "", fixesDone ? `${fixesDone} ${fixesDone === 1 ? "corrección" : "correcciones"}` : "",
        `${changed.length} ${changed.length === 1 ? "archivo" : "archivos"}`].filter(Boolean).join(" · ");
      add({ role: "summary", text: `${parts}. ${ok ? (lastCheck ? "La última prueba pasó sin errores." : "No se pudo probar aquí.") : "La última prueba todavía muestra problemas."}`, summary: { changes: changed, before: start, after: cur, tryIt, ok } });
      add({ role: "assistant", text: "", undo: start });
    }
    endJob(ok ? "done" : "needs", ok ? "Mon Code terminó tu código" : "Mon Code terminó, con algo por revisar", instruction.slice(0, 100));
  }

  // ── Modo «revisar antes de aplicar» (el de siempre) ──
  async function proposal(instruction: string, errors: string, fix: boolean) {
    const cur = { ...filesNow.current };
    const { text: reply, sent } = await callAgent(instruction, cur, { errors });
    setStatus("Preparando cambios para revisar");
    const { notes, changes, failed } = safeChanges(reply, cur, sent);
    const proposed = changes.filter(c => c.kind !== "eliminado").map(c => ({ path: c.path, content: c.content, lang: c.path.split(".").pop() ?? "" }));
    const merged = { ...cur }; changes.forEach(c => { if (c.kind === "eliminado") delete merged[c.path]; else merged[c.path] = c.content; });
    const warn = failed.length ? `\n\n⚠️ No pude aplicar ${failed.length} cambio(s): ${failed.slice(0, 3).join("; ")}` : "";
    // Revisión antes de aplicar y ejecutar: avisa ya de los errores que romperían el proyecto.
    const pre = changes.length ? [...syntaxProblems(merged), ...duplicateGlobals(merged)] : [];
    const preWarn = pre.length ? `\n\n⚠️ Revisé estos cambios antes de ejecutarlos y encontré ${pre.length} error(es):\n${pre.slice(0, 3).map(p => `· ${p}`).join("\n")}` : "";
    add({ role: "assistant", text: (notes || (changes.length ? "Listo. Revisa los cambios." : reply)) + warn + preWarn, ...(proposed.length ? { files: proposed, project: Object.entries(merged).map(([path, content]) => ({ path, content, lang: path.split(".").pop() ?? "" })) } : {}) });
    if (changes.length) setReview({ notes, changes, accepted: changes.map(c => c.path), instruction, fix }); else setStatus("Trabajo terminado");
    endJob(changes.length ? "needs" : "done", changes.length ? "Mon Code tiene cambios para que los revises" : "Mon Code respondió", instruction.slice(0, 100));
  }
  async function applyReview() {
    if (!review) return;
    const next = { ...filesNow.current };
    for (const c of review.changes) if (review.accepted.includes(c.path)) { if (c.kind === "eliminado") delete next[c.path]; else next[c.path] = c.content; }
    onApply(next, `Antes de: ${review.instruction.slice(0, 120)}`, true);
    const wasFix = review.fix; setReview(null); setBusy(true); abort.current = new AbortController();
    try {
      const r = await check(next);
      const errs = errorsOf(r); if (r) lastReport.current = describeCheck(r);
      if (r?.shots.length) add({ role: "shots", text: "Así quedó", shots: r.shots, problems: errs.length });
      if (!r || !checkFailed(r)) { setStatus(r?.run ? `Trabajo terminado ✓ ${r.run.simulated ? "simulado" : "ejecutado"} sin errores` : r ? "Trabajo terminado ✓ probado sin errores" : "Cambios aplicados"); return; }
      setStatus(`La prueba encontró ${errs.length ? `${errs.length} error(es)` : r.lint?.some(i => !i.startsWith("Aviso:")) ? `${r.lint.filter(i => !i.startsWith("Aviso:")).length} problema(s) en el código` : "la pantalla vacía"}`);
      if (autoFix && !wasFix) { setBusy(false); void send("Corrige los problemas que encontró la prueba sin cambiar lo que ya funciona.", describeCheck(r), true); }
    } finally { setBusy(false); }
  }
  async function continueBuild() {
    if (!resume || busy) return;
    const r = resume; setResume(null); setBusy(true); setError(null); abort.current = new AbortController();
    beginJob(r.instruction);
    try { await work(r.instruction, "", r); }
    catch (e) { if ((e as Error).name !== "AbortError") { setError(e); endJob("error", "Mon Code no pudo terminar", describeError(e).message); } }
    finally { jobRef.current?.cancel(); jobRef.current = null; setBusy(false); setLive(""); setBuild(null); leftoverNotes(); }
  }

  const consoleErrors = logs.filter(l => l.type === "error");
  const badState = /encontró|aún muestra/.test(status);
  return <div className="mc-agent">
    <div className="mc-agent-log" ref={logRef}>
      {!turns.length && !busy && <div className="code-empty"><p>{lang === "web" ? "Pídele al agente que cree o cambie tu proyecto. Planea por pasos, escribe los archivos, los prueba en la vista previa y te manda capturas de cómo va."
          : `Proyecto de ${langById(lang).name}. El agente planea, escribe los archivos, ${langById(lang).runner === "board" ? "lo prueba en el simulador de la placa" : langById(lang).runner === "cloud" ? "lo compila y ejecuta" : "revisa el código"} y corrige los errores solo.`}
          {" "}Programa en casi cualquier lenguaje: Python, Rust, C, C++, Java, Go, Node.js, C#, Arduino, ESP32, Raspberry Pi, Pico y más.</p>
        <div className="chips">{(STARTER_CHIPS[lang] ?? STARTER_CHIPS.web).map(s => <button key={s} className="chip" onClick={() => void send(s)}>{s}</button>)}</div></div>}
      {turns.map((t, i) => t.role === "plan" ? <div key={i} className="code-turn assistant mc-plan"><b>Mi plan</b>{t.text && <p className="tiny">{t.text}</p>}<ol>{t.steps!.map(s => <li key={s}>{s}</li>)}</ol>
            {t.reqs && t.reqs.length > 0 && <><b className="tiny">Lo que voy a comprobar al final</b><ul className="tiny">{t.reqs.map(r => <li key={r}>{r}</li>)}</ul></>}</div>
        : t.role === "run" && t.run ? <div key={i} className="code-turn assistant mc-run-turn"><div className="tiny"><b className={t.run.ok && t.run.stage === "run" && !t.run.timedOut ? "ok" : "bad"}>{t.text}</b> <small className="muted">· {t.run.main}</small></div>
            <pre>{[t.run.stage === "compile" ? t.run.compileOutput : "", t.run.stdout, t.run.stderr].filter(x => x.trim()).join("\n").slice(-2500) || "(sin salida)"}</pre></div>
        : t.role === "note" ? <div key={i} className="code-turn user mc-note"><MessageSquarePlus size={13}/> <span><small className="muted">Indicación mientras trabajaba</small><br/>{t.text}</span></div>
        : t.role === "summary" && t.summary ? <div key={i} className={`code-turn assistant mc-summary${t.summary.ok ? "" : " bad"}`}><b>Resumen del trabajo</b><p className="tiny">{t.text}</p>
            <div className="mc-sum-files">{t.summary.changes.map(c => <button key={c.path} className="mc-sum-file" onClick={() => setDiff({ path: c.path, before: t.summary!.before[c.path] ?? "", after: t.summary!.after[c.path] ?? "" })} title="Ver qué cambió">
              <span className={`mc-kind ${c.kind}`}>{c.kind}</span> <code>{c.path}</code> <small><span className="add">+{c.added}</span> <span className="del">−{c.removed}</span></small> <FileDiff size={13}/></button>)}</div>
            {t.summary.tryIt.length > 0 && <><b className="tiny">Pruébalo así</b><ul className="tiny">{t.summary.tryIt.map(x => <li key={x}>{x.replace(/\*\*|__|`/g, "")}</li>)}</ul></>}</div>
        : t.role === "shots" ? <div key={i} className="mc-shots"><div className="tiny"><Camera size={12}/> <b>{t.text}</b>{t.problems ? <span className="bad"> · {t.problems} error(es)</span> : <span className="ok"> · sin errores</span>}</div>
            <div className="mc-shots-row">{t.shots!.map((s, k) => <button key={k} onClick={() => setZoom(s)} title="Ver grande"><img src={s.src} alt={`Captura: ${s.caption}`}/><small>{s.caption}</small></button>)}</div></div>
        : t.undo ? <div key={i} className="mc-undo"><button className="ghost small" disabled={busy} onClick={() => { if (confirm("¿Volver el proyecto a como estaba antes de este trabajo? La versión actual se guarda en el historial.")) onApply(t.undo!, "Antes de deshacer el trabajo del agente", true); }}><RotateCcw size={13}/> Deshacer todo este trabajo</button></div>
        : <div key={i} className={`code-turn ${t.role}`}>{t.role === "assistant" ? <><Markdown text={t.text}/>
            {t.changed && t.changed.length > 0 && <div className="mc-changed">{t.changed.map(c => <span key={c.path}><span className={`mc-kind ${c.kind}`}>{c.kind}</span> <code>{c.path}</code> <small><span className="add">+{c.added}</span> <span className="del">−{c.removed}</span></small></span>)}</div>}
            {t.files && <FileCards files={t.files} projectFiles={t.project} title="Propuesta del agente" autoOpen={i === turns.length - 1}/>}</> : t.text}</div>)}
      {build && <div className="mc-steps">{build.steps.map((s, k) => <div key={k} className={k < build.done ? "done" : k === build.current ? "now" : ""}>{k < build.done ? <Check size={13}/> : k === build.current ? <Loader2 size={13} className="spin"/> : <CircleDashed size={13}/>} {s}</div>)}</div>}
      {busy && <div className="code-turn assistant working"><Mascot kind="code" size={30} busy/> <div><b>{status || "Trabajando"}…</b>{live && <div className="mc-live"><Markdown text={live}/></div>}</div></div>}
      {askAi !== null && !busy && <div className="mc-review mc-ask-ai">
        <b>Tu proyecto va a tener IA. ¿Qué modelo quieres que use?</b>
        <p className="tiny muted">Puedes usar los modelos de tu plan. Cada respuesta de la IA gasta 1 mensaje de tu plan: en la vista previa, de quien la prueba; en la app publicada, del tuyo, con un tope diario que tú eliges al publicar.</p>
        <div className="chips">{aiChoices.map(m => <button key={m} className="chip" onClick={() => { onAiModel(m); void send(askAi, "", false, m); }}>{m}</button>)}</div>
        <div className="row"><button className="ghost small" onClick={() => void send(askAi, "", false, "none")}>Seguir sin IA</button>
          <button className="ghost small" onClick={() => { setText(askAi); setAskAi(null); }}><X size={13}/> Cancelar</button></div>
      </div>}
      {pushAsk && !busy && !review && onGithubPush && <div className="code-turn assistant mc-push">
        <p className="tiny">Pediste subir los cambios a GitHub{github ? <> (<b>{github.repo}</b>, rama {github.branch})</> : ""}. Revísalos y confirma:</p>
        <div className="row"><button className="primary small" onClick={() => { onGithubPush(pushAsk); setPushAsk(null); }}>Subir a GitHub</button><button className="ghost small" onClick={() => setPushAsk(null)}>Ahora no</button></div>
      </div>}
      {review && <div className="mc-review">
        <b>Cambios propuestos ({review.changes.length})</b><p className="tiny muted">Elige cuáles aplicar. Se guarda una copia en el historial antes de cambiar nada. Después lo pruebo y te mando una captura.</p>
        {review.changes.map(c => <label key={c.path} className="mc-change">
          <input type="checkbox" checked={review.accepted.includes(c.path)} onChange={e => setReview({ ...review, accepted: e.target.checked ? [...review.accepted, c.path] : review.accepted.filter(x => x !== c.path) })}/>
          <span className={`mc-kind ${c.kind}`}>{c.kind}</span><code>{c.path}</code><span className="spacer"/><small><span className="add">+{c.added}</span> <span className="del">−{c.removed}</span></small>
          <button type="button" className="ghost small" onClick={e => { e.preventDefault(); setDiff({ path: c.path, before: filesNow.current[c.path] ?? "", after: c.content }); }} aria-label={`Ver cambios de ${c.path}`}><FileDiff size={13}/></button></label>)}
        <div className="row"><button className="primary small" disabled={!review.accepted.length} onClick={() => void applyReview()}><Check size={13}/> Aplicar {review.accepted.length}</button><button className="ghost small" onClick={() => { setReview(null); setStatus("Cambios descartados"); }}><X size={13}/> Descartar</button></div>
      </div>}
      {!busy && !review && status && <div className={`mc-state${badState ? " bad" : ""}`}>{status}
        {badState && <button className="secondary small" onClick={() => void send("Revisa la última prueba y corrige lo que falla sin cambiar lo que ya funciona.", lastReport.current || "La última prueba encontró problemas.", true)}>🔧 Corregir con la IA</button>}</div>}
      {!busy && resume && <div className="mc-state bad">Me detuve en el paso {resume.next + 1} de {resume.steps.length}. <button className="secondary small" onClick={() => void continueBuild()}><Play size={13}/> Continuar desde ahí</button></div>}
      {!busy && !review && !status && consoleErrors.length > 0 && turns.length > 0 && <div className="mc-state bad">La consola muestra {consoleErrors.length} error(es).
        <button className="secondary small" onClick={() => void send("Corrige los errores de la consola sin cambiar lo que ya funciona.", consoleErrors.map(e => e.msg).join("\n").slice(0, 3500), true)}>🔧 Corregir con la IA</button></div>}
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} onRetry={resume ? () => void continueBuild() : () => void send()} compact support={{ area: "code" }}/>
    <div className="composer">
      <textarea value={text} onChange={e => setText(e.target.value)} rows={2} placeholder={busy ? "Añade una indicación mientras trabajo (por ejemplo: «usa colores pastel»)" : "¿Qué creamos o cambiamos?"} aria-label={busy ? "Indicación para el agente mientras trabaja" : "Instrucción para el agente"}
        onKeyDown={e => { if (enterSends(e)) { e.preventDefault(); void send(); } }}/>
      <div className="composer-bar">
        <select className="mini-select" value={model} onChange={e => setModel(e.target.value)} aria-label="Modelo">{models.map(m => <option key={m}>{m}</option>)}</select>
        <select className="mini-select" value={mode} onChange={e => setMode(e.target.value as Mode)} aria-label="Modo de trabajo"><option value="automatico">Automático</option><option value="crear">Crear</option><option value="corregir">Corregir</option><option value="explicar">Explicar</option><option value="optimizar">Optimizar</option></select>
        <select className="mini-select" value={effort} onChange={e => setEffort(e.target.value as EffortId)} aria-label="Esfuerzo">{EFFORTS.filter(x => efforts.includes(x.id)).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <span className="spacer"/>
        <button className="ghost small" onClick={() => openBrowser("code")} title="Navegador de Mon: lee documentación o revisa tu app publicada" aria-label="Abrir el navegador de Mon"><Compass size={16}/></button>
        {!busy && <VoiceButton value={text} onChange={setText}/>}
        {busy && text.trim() && <button className="send" onClick={() => addNote()} aria-label="Añadir indicación" title="Añadir indicación sin detener el trabajo"><MessageSquarePlus size={16}/></button>}
        {busy ? <button className="send" onClick={() => abort.current?.abort()} aria-label="Cancelar"><Square size={14}/></button>
          : <button className="send" onClick={() => void send()} disabled={!text.trim()} aria-label="Enviar"><ArrowUp size={17}/></button>}
      </div>
    </div>
    <label className="check tiny"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)}/> Trabajar solo: aplicar, probar, revisar y corregir sin preguntarme (cada paso y cada revisión usan un mensaje de tu plan; puedes deshacerlo)</label>
    {!auto && <label className="check tiny"><input type="checkbox" checked={autoFix} onChange={e => setAutoFix(e.target.checked)}/> Si la prueba encuentra errores, pedir una corrección automática (una vez)</label>}
    <p className="tiny muted"><Bot size={11}/> Tus archivos se envían a la IA solo cuando le pides algo. Mientras trabaja puedes escribirle indicaciones; mejor no edites los archivos. Si el proyecto tiene un MONCODE.md, sigue sus reglas.</p>
    {diff && <DiffView path={diff.path} before={diff.before} after={diff.after} onClose={() => setDiff(null)}/>}
    {zoom && <div className="modal-wrap" onClick={() => setZoom(null)}><div className="modal mc-zoom" onClick={e => e.stopPropagation()} role="dialog" aria-label="Captura">
      <div className="modal-head"><h2>{zoom.caption}</h2><button className="ghost" onClick={() => setZoom(null)} aria-label="Cerrar"><X size={18}/></button></div>
      <img src={zoom.src} alt={zoom.caption}/></div></div>}
  </div>;
}
