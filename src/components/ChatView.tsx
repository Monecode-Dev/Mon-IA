import { useCompose } from "../lib/compose";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { readTableFile } from "../lib/tabular";
import { ArrowDown, ArrowUp, AudioLines, AtSign, Plus, BookmarkPlus, Brain, Camera, Check, ChevronDown, Copy, Gauge, Globe, EyeOff, ImagePlus, Lock, Smartphone, Pencil, Play, RefreshCw, Share2, Square, UserRound, Volume2, X, WandSparkles } from "lucide-react";
import { enterSends } from "../lib/device";
import { mentionAt, useMonlearns } from "../lib/monlearns";
import Markdown from "./Markdown";
import { call } from "../lib/api";
import { ALL_MODELS, DEFAULT_MODEL, EFFORTS, MODEL_INFO, PLANS, effortsForPlan, modelsForPlan, type EffortId } from "../lib/plans";
import { OTHER_MODELS, otherModelsForPlan } from "../lib/otherModels";
import ConnectorLogo from "./ConnectorLogo";
import ModelLogo from "./ModelLogo";
import { videoLinkHint } from "../lib/videoLink";
import ToTasks from "./ToTasks";
import ErrorCard from "./ErrorCard";
import Mascot from "./Mascot";
import { COMMANDS, parseCommand, suggest } from "../lib/commands";
import { countText, expandModCommand, useMods } from "../lib/mods";
import LearnCard from "./LearnCard";
import { ExportMenu, FileCards } from "./FileCards";
import type { ChatMessage, ConnectorAction, UsageSummary } from "../lib/types";
import type { SpecialInteraction } from "../lib/publicConfig";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import InteractionCard, { findInteractions } from "./InteractionCard";
import Attachments from "./Attachments";
import VoiceButton from "./VoiceButton";
import DuetBoard from "./DuetBoard";
import { MinimonJobsChip } from "./Minimons";
import UsageOrb from "./UsageOrb";

/** Pantallas de teléfono: textos de ejemplo más cortos para que no se corten. */
const narrowScreen = () => typeof window !== "undefined" && !!window.matchMedia?.("(max-width: 480px)").matches;
import JudgePanel from "./JudgePanel";
import ResearchPanel from "./ResearchPanel";
import { AdSlot } from "./Ads";
import { duetAction, hideDuetTags, setDuetChannel } from "../lib/duetBoard";
import { ExtensionPanel, MemoryChip, RoutinesChip, SourcesList, StepsTrail, ToolsMenu, WorkModeMenu, WorkingBubble, isWorking, type ToolId } from "./ChatExtras";
import ProjectMemoryPanel from "./ProjectMemoryPanel";
import { setBrowseNext, useBrowser } from "../lib/monBrowser";
import type { ActiveProjectContext, WorkMode } from "../lib/workMode";
import { featureOn, sys, type Extension, type Features } from "../lib/systems";
import { useExtensions } from "../lib/extensions";
import type { ChatMeta } from "../lib/types";

const SUGGESTIONS: [string, string][] = [
  ["🎮 Recomiéndame un juego del clan", "Recomiéndame un juego del clan. Pregúntame lo que necesites para acertar."],
  ["📋 ¿Qué juegos han creado?", "¿Qué juegos ha creado Clan Peluche x Codemon Studios? Dame la lista con una línea de cada uno."],
  ["💡 Ayúdame con una idea", "Ayúdame a desarrollar una idea. Primero pregúntame de qué se trata."],
  ["✍️ Escribe algo divertido", "Escríbeme un mensaje corto y divertido para animar al clan."]
];

/** Reduce la foto en el navegador (máx. 1024 px, JPEG) para que viaje rápido y quepa en la base de datos. */
async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Elige un archivo de imagen.");
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("No se pudo leer la imagen."); });
  for (const [max, q] of [[1024, 0.8], [800, 0.7], [640, 0.6]] as const) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 650_000) return url;
  }
  throw new Error("La imagen es demasiado grande.");
}

interface Props {
  uid: string | null; onGenerateImage: (prompt: string) => Promise<boolean>;
  signedIn: boolean; guest: boolean; guestLeft: number | null; canChat: boolean; localMode: boolean; localLabel?: string; /** Abre «Mon Local»: instalar y activar el modo sin Internet. */ onLocalSetup?: () => void; onLeaveLocal?: () => void; plan: string; model: string; setModel: (m: string) => void;
  messages: ChatMessage[]; streaming: string; sending: boolean; error: unknown; clearError: () => void;
  effort: EffortId; setEffort: (e: EffortId) => void;
  /** Estado real del trabajo de la IA (Consultando enciclopedia, Escribiendo respuesta…). */
  status: string; isAdmin: boolean; usage: UsageSummary | null; imageUsage?: { used?: number; limit?: number }; onOpenUsage?: () => void;
  /** Ejecuta un comando con «/» en la app (no se envía a la IA). */
  onCommand: (name: string, arg: string) => string;
  /** IA personalizada del Sandbox con la que se habla (o null). */
  agent: { id: string; name: string; emoji: string; color: string; description: string; starters: string[] } | null; onClearAgent: () => void;
  /** Mon Duet: canal de la conversación abierta y cómo abrir una conversación nueva con Duet. */
  duetChannel?: string; onOpenDuet?: () => void;
  /** Abre en Mon Code los archivos de un artefacto. */
  onOpenInCode: (files: Record<string, string>, name: string) => void;
  /** Sugerencias del panel (si hay); si no, las de siempre. */
  suggestions: { label: string; prompt: string }[]; interactions: SpecialInteraction[];
  /** Comando secreto //adminMon//: devuelve true si se encargó (solo administradores). */
  onAdminMon: () => boolean;
  onSend: (t: string, forceNew?: boolean, image?: string) => Promise<boolean>; onRegenerate: () => void; onEdit: (id: string, t: string) => void; onStop: () => void;
  /** Seguir una respuesta que se cortó, y corregir un mensaje sin reenviarlo. */
  onContinue?: () => void; onFix?: (id: string, t: string) => void;
  /** Monlearns activos en esta conversación (se activan escribiendo @nombre). */
  chatLearns?: string[];
  /** Una persona del equipo está atendiendo esta conversación (modo operador). */
  humanActive: boolean;
  /** Conversación abierta (para que el soporte la vea si la persona pide ayuda). */
  chatId?: string | null;
  onLogin: () => void; onUpgrade: () => void; initial: string;
  /** Cuenta donde se guardan los mods (null = en este dispositivo). */
  modsUid?: string | null;
  /** Grandes sistemas: permisos, trabajo en segundo plano, búsqueda con fuentes, Mon Ligero y abrir otros apartados. */
  features?: Features; working?: ChatMeta["working"]; onStopBackground?: () => void;
  sourcesOn?: boolean; setSourcesOn?: (on: boolean) => void; lite?: boolean; onOpenTab?: (tab: string) => void;
  /** Chat temporal: no se guarda en el historial ni en la memoria; se borra al salir. */ tempOn?: boolean; setTempOn?: (on: boolean) => void;
  /** Abre el modo voz (hablar con Mon IA por micrófono). */
  onVoice?: () => void;
  /** Muestra el código QR para seguir esta conversación en otro dispositivo. */
  onHandoff?: () => void;
  /** Agente central integrado al chat: solo app, herramientas o selección automática. */
  workMode: WorkMode; setWorkMode: (mode: WorkMode) => void; projectContext: ActiveProjectContext | null;
}

export function GeneratedPic({ uid, picId }: { uid: string | null; picId: string }) {
  const [src, setSrc] = useState(""); const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!uid || !db) { setError(true); return; }
    void getDoc(doc(db, "users", uid, "pics", picId)).then(s => {
      if (!alive) return; const image = s.exists() ? s.data().image : "";
      if (typeof image === "string" && image.startsWith("data:image/")) setSrc(image); else setError(true);
    }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [uid, picId]);
  return src ? <img className="msg-img generated-pic" src={src} alt="Imagen creada con Mon Pics" loading="lazy"/> : error ? <small className="muted">No se pudo cargar esta imagen de Mon Pics.</small> : <small className="muted">Cargando imagen de Mon Pics…</small>;
}

export default function ChatView(p: Props) {
  const [text, setText] = useState("");
  const browser = useBrowser();
  // «Llevar al chat» desde la ventana de Mon Navegador.
  useEffect(() => { const f = (e: Event) => { const d = String((e as CustomEvent).detail ?? ""); if (d) { setText(t => (t ? `${t}\n\n` : "") + d); setTimeout(() => inputRef.current?.focus(), 0); } }; window.addEventListener("mon-chat-prefill", f); return () => window.removeEventListener("mon-chat-prefill", f); }, []);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [copied, setCopied] = useState("");
  const [image, setImage] = useState(""); const [imgErr, setImgErr] = useState(""); const [generatingImage, setGeneratingImage] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [mediaName, setMediaName] = useState("");
  const can = (id: Parameters<typeof featureOn>[1]) => !!p.features && !p.localMode && featureOn(p.features, id, p.guest ? "free" : p.plan, p.isAdmin);
  const ext = useExtensions(p.signedIn ? p.uid : null, can("extensions"));
  const [panelExt, setPanelExt] = useState<Extension | null>(null);
  const [projectMemoryOpen, setProjectMemoryOpen] = useState(false);
  // Acciones de un toque bajo cada respuesta.
  const camRef = useRef<HTMLInputElement>(null);
  const [speaking, setSpeaking] = useState("");
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* sin voz */ } }, []);
  const plain = (t: string) => t.replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[#*_`>~|]/g, "").replace(/\s+/g, " ").trim();
  function speak(m: ChatMessage) {
    const ss = window.speechSynthesis;
    if (!ss) { setToast({ text: "Tu navegador no puede leer en voz alta.", bad: true }); return; }
    if (speaking === m.id) { ss.cancel(); setSpeaking(""); return; }
    ss.cancel();
    const u = new SpeechSynthesisUtterance(plain(m.content).slice(0, 3000)); u.lang = "es-419";
    u.onend = u.onerror = () => setSpeaking(s => (s === m.id ? "" : s));
    setSpeaking(m.id); ss.speak(u);
  }
  async function share(m: ChatMessage) {
    const t = `${plain(m.content).slice(0, 1500)}\n\n— Mon IA`;
    try { if (navigator.share) await navigator.share({ text: t }); else window.open(`https://wa.me/?text=${encodeURIComponent(t)}`, "_blank", "noopener"); } catch { /* la persona canceló */ }
  }
  async function keep(m: ChatMessage) {
    try { await sys.memory("add", { text: plain(m.content).slice(0, 200) }); setToast({ text: "Guardado en tu memoria." }); }
    catch { setToast({ text: "No se pudo guardar. Prueba con algo más corto o activa Mon Memoria en Configuración.", bad: true }); }
  }
  function verify() {
    p.setSourcesOn?.(true);
    setTimeout(() => { void Promise.resolve(p.onSend("Verifica tu respuesta anterior buscando en la web y cita las fuentes.")).finally(() => p.setSourcesOn?.(false)); }, 150);
  }
  // Foto a respuesta: se toma la foto y Mon IA la responde sin más pasos.
  async function photoAnswer(f?: File | null) {
    if (!f || p.sending) return; setImgErr("");
    try {
      const data = await compressImage(f);
      const q = text.trim() || "Mira esta foto y respóndeme: si es una tarea, resuélvela paso a paso; si es un texto o cartel, tradúcelo o resúmelo; si es un error, un objeto o un producto, explícame qué es y qué hago.";
      setText("");
      const ok = await p.onSend(q, false, data); if (!ok) setText(text);
    } catch (e) { setImgErr((e as Error).message || "No pude leer la foto."); }
  }
  // Algo que llegó de otra app o de otro dispositivo: se deja listo en la caja para que lo revises y lo mandes.
  useCompose(r => { if (r.text) setText(t => t.trim() ? `${t}\n${r.text}` : r.text); if (r.file) void pick(r.file); });
  async function pick(f?: File | null) {
    setImgErr(""); if (!f) return;
    try {
      if (f.type.startsWith("image/")) { setImage(await compressImage(f)); setMediaName(""); return; }
      // Audio, video y PDF: Mon IA los revisa (máx. 3 MB).
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      const mime = f.type || ({ mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", pdf: "application/pdf" } as Record<string, string>)[ext] || "";
      if (/^(audio|video)\//.test(mime) || mime === "application/pdf") {
        if (f.size > 3 * 1024 * 1024) throw new Error("El archivo pesa más de 3 MB. Usa uno más corto o de menor calidad.");
        const data = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("No pude leer el archivo.")); r.readAsDataURL(f); });
        setImage(data.replace(/^data:[^;]*;/, `data:${mime === "audio/mp3" ? "audio/mpeg" : mime};`)); setMediaName(f.name);
        setTimeout(() => inputRef.current?.focus(), 0); return;
      }
      const data = await readTableFile(f, 3200);
      setText(t => `${data}\n\n${t || "Analiza este archivo: dame un resumen, las tendencias más importantes, una gráfica y un informe breve con recomendaciones."}`);
      setTimeout(() => inputRef.current?.focus(), 0);
    } catch (e) { setImgErr((e as Error).message); }
  }
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // La caja de texto crece con el contenido (hasta el máximo del CSS).
  useEffect(() => { const el = inputRef.current; if (!el) return; el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; }, [text]);
  const allowed = useMemo(() => (p.guest ? [DEFAULT_MODEL] : [...modelsForPlan(p.plan), ...otherModelsForPlan(p.plan)]), [p.plan, p.guest, ALL_MODELS.length]);
  const allowedEfforts = useMemo(() => effortsForPlan(p.guest ? "free" : p.plan), [p.plan, p.guest]);
  // Bajar solo si la persona ya estaba al final: si subió a leer mientras Mon escribe, no la jalamos hacia abajo.
  const logRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [awayFromEnd, setAwayFromEnd] = useState(false);
  const onLogScroll = useCallback(() => {
    const el = logRef.current; if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    stick.current = near; setAwayFromEnd(!near);
  }, []);
  const toEnd = useCallback((smooth = true) => { const el = logRef.current; if (!el) return; stick.current = true; setAwayFromEnd(false); el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" }); }, []);
  // Mensaje nuevo (enviado o recibido): siempre al final.
  useEffect(() => { toEnd(); }, [p.messages.length, toEnd]);
  // Mientras escribe: seguir el texto sin animación (en teléfonos la animación por cada palabra se ve a saltos).
  useEffect(() => { if (stick.current) { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; } }, [p.streaming]);
  useEffect(() => { stick.current = true; setAwayFromEnd(false); const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [p.chatId]);

  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [judgeQ, setJudgeQ] = useState("");
  const [researchQ, setResearchQ] = useState("");
  const [help, setHelp] = useState(false); const [sel, setSel] = useState(0);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4500); return () => clearTimeout(t); }, [toast]);
  // Monlearns: al escribir @ se sugieren los que tienes encendidos.
  const learnsHook = useMonlearns(p.signedIn && !p.localMode ? p.uid : null);
  const at = mentionAt(text);
  // Mods: comandos con / que añaden (mandan un pedido preparado a la IA) y la barra de estado.
  const mods = useMods(p.modsUid ?? null);
  const barOn = mods.active.some(m => m.kind === "barra");
  const sugg = useMemo(() => {
    if (at && p.signedIn && !p.localMode) return learnsHook.usable.filter(l => l.handle.startsWith(at.q) || l.name.toLowerCase().includes(at.q)).map(l => ({ insert: `${text.slice(0, at.start)}@${l.handle} `, label: `@${l.handle}`, desc: `${l.name} · ${l.description}` }));
    const head = /^\/([a-zñ]*)$/i.exec(text)?.[1]?.toLowerCase();
    const fromMods = head !== undefined ? mods.commands.filter(c => c.name.startsWith(head)).map(c => ({ label: `/${c.name} <texto>`, insert: `/${c.name} `, desc: `${c.desc} (mod: se manda a la IA)` })) : [];
    const fromExt = head !== undefined && can("extensions") ? ext.commands.filter(c => c.command.startsWith(head)).map(c => ({ label: `/${c.command} <texto>`, insert: `/${c.command} `, desc: `${c.description} (extensión: se manda a la IA)` })) : [];
    return [...suggest(text, { modelo: allowed }), ...fromMods, ...fromExt];
  }, [text, allowed, at?.q, at?.start, learnsHook.usable, p.signedIn, p.localMode, mods.commands, ext.commands]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setSel(0), [sugg.length]);
  function download(name: string, content: string, type: string) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  /** Comandos locales: nunca se envían a la IA ni quedan en la conversación. */
  function runCommand(value: string): boolean {
    if (/^\s*\/\/adminmon\/\/\s*$/i.test(value) && p.onAdminMon()) { setText(""); return true; } // nunca llega a la IA
    const c = parseCommand(value);
    if (!c) return false;
    setText("");
    try {
      if (["judge", "jugde", "juez", "juicio"].includes(c.name)) {
        if (!c.arg.trim()) throw new Error("Escribe tu idea después de /judge. Ejemplo: /judge abrir una panadería en Villanueva");
        if (p.localMode) throw new Error("/judge necesita el modo Nube.");
        if (!p.signedIn) { p.onLogin(); return true; }
        setJudgeQ(c.arg.trim()); return true;
      }
      if (["investigar", "investiga", "research", "buscar"].includes(c.name)) {
        if (!c.arg.trim()) throw new Error("Escribe qué investigar después de /investigar. Ejemplo: /investigar precio del café en Guatemala este mes");
        if (p.localMode) throw new Error("/investigar necesita el modo Nube.");
        if (!p.signedIn) { p.onLogin(); return true; }
        setResearchQ(c.arg.trim()); return true;
      }
      const modCmd = !c.def ? mods.commands.find(x => x.name === c.name) : undefined;
      if (modCmd) {
        const lastReply = [...p.messages].reverse().find(m => m.role === "assistant")?.content ?? "";
        const prompt = expandModCommand(modCmd, c.arg, lastReply);
        void p.onSend(prompt).then(ok => { if (!ok) setText(value); });
        return true;
      }
      const extCmd = !c.def && can("extensions") ? ext.commands.find(x => x.command === c.name) : undefined;
      if (extCmd) {
        if (!c.arg.trim()) throw new Error(`Escribe el texto después de /${extCmd.command}.`);
        void sys.extensionFill(extCmd.command, c.arg).then(r => p.onSend(r.text)).then(ok => { if (!ok) setText(value); }).catch(e => { setToast({ text: (e as Error).message, bad: true }); setText(value); });
        return true;
      }
      if (!c.def) throw new Error(`«/${c.name}» no es un comando. Escribe /ayuda para ver la lista.`);
      if (c.name === "ayuda") { setHelp(true); return true; }
      if (c.name === "learn") { setText("//learn// "); inputRef.current?.focus(); return true; }
      if (c.name === "copiar") {
        const last = [...p.messages].reverse().find(m => m.role === "assistant");
        if (!last) throw new Error("Todavía no hay respuestas para copiar.");
        void navigator.clipboard.writeText(last.content); setToast({ text: "Última respuesta copiada." }); return true;
      }
      if (c.name === "exportar") {
        if (!p.messages.length) throw new Error("No hay mensajes para exportar.");
        const md = p.messages.map(m => `### ${m.role === "user" ? "Tú" : m.human ? "Equipo Mon" : "Mon IA"}\n\n${m.content}`).join("\n\n---\n\n");
        download(`mon-ia-conversacion-${new Date().toISOString().slice(0, 10)}.md`, `# Conversación con Mon IA\n\n${md}\n`, "text/markdown"); setToast({ text: "Conversación descargada." }); return true;
      }
      const msg = p.onCommand(c.name, c.arg);
      if (msg) setToast({ text: msg });
    } catch (e) { setToast({ text: (e as Error).message, bad: true }); setText(value); }
    return true;
  }

  async function createImage() {
    const prompt = text.trim();
    if (!prompt || generatingImage || !p.signedIn || p.localMode) return;
    setGeneratingImage(true); setImgErr("");
    try { const ok = await p.onGenerateImage(prompt); if (ok) setText(""); }
    finally { setGeneratingImage(false); }
  }

  async function submit() {
    if (runCommand(text)) return;
    const value = text.trim(); const img = image;
    if (!value && !img || p.sending) return;
    setText(""); setImage(""); setMediaName("");
    const ok = await p.onSend(value, false, img || undefined);
    if (!ok) { setText(value); setImage(img); } // no perder lo escrito si falló
  }
  const lastAssistant = [...p.messages].reverse().find(m => m.role === "assistant")?.id;
  const assistantCount = p.messages.filter(m => m.role === "assistant").length;
  // Anuncios aceptados por el administrador: solo en el plan Gratis y desde la segunda respuesta.
  const showAds = p.plan === "free" && !p.isAdmin && !p.localMode && assistantCount >= 2;
  const isDuet = p.agent?.id === "monDuet";
  const last = p.messages[p.messages.length - 1];
  const waitingHuman = p.humanActive && last?.role === "user" && !p.sending;
  // Mensaje del usuario sin respuesta (p. ej. tras devolver el chat a la IA): se puede pedir la respuesta.
  const unanswered = !p.humanActive && !p.sending && last?.role === "user" ? last.id : null;
  const empty = p.messages.length === 0 && !p.streaming;
  const bgWorking = !p.sending && !p.localMode && isWorking(p.working) ? p.working! : null;
  function pickTool(id: ToolId) {
    const needLogin = () => { if (!p.signedIn) { p.onLogin(); return true; } return false; };
    if (id === "image") { if (needLogin()) return; if (text.trim().length >= 3) void createImage(); else p.onOpenTab?.("pics"); return; }
    if (id === "artifact") { setText(t => t || "Crea una app de un solo archivo que "); setTimeout(() => inputRef.current?.focus(), 0); return; }
    if (id === "sources") { if (needLogin()) return; p.setSourcesOn?.(!p.sourcesOn); setToast({ text: p.sourcesOn ? "Búsqueda con fuentes apagada." : "Tu próximo mensaje buscará en la web y citará sus fuentes." }); return; }
    if (id === "browser") { if (needLogin()) return; setBrowseNext(!browser.next); setToast({ text: browser.next ? "Navegador apagado para tu próximo mensaje." : "Tu próximo mensaje usará el navegador de Mon: abrirá páginas y te contará lo que vio." }); return; }
    if (id === "temporary") { if (needLogin()) return; p.setTempOn?.(!p.tempOn); setToast({ text: p.tempOn ? "Chat temporal apagado: tus próximas conversaciones se guardan." : "Chat temporal: no se guarda en tu historial ni en tu memoria, y se borra al salir." }); return; }
    if (id === "research") { setText("/investigar "); setTimeout(() => inputRef.current?.focus(), 0); return; }
    if (id === "judge") { setText("/judge "); setTimeout(() => inputRef.current?.focus(), 0); return; }
    const tabs: Partial<Record<ToolId, string>> = { flow: "flow", graph: "flow", spaces: "spaces", pulse: "pulse", lab: "lab", code: "code", store: "store" };
    if (id === "graph") localStorage.setItem("mon-flow-view", "graph");
    if (id === "flow") localStorage.setItem("mon-flow-view", "flows");
    const t = tabs[id]; if (t) p.onOpenTab?.(t);
  }

  const videoHint = useMemo(() => videoLinkHint(text), [text]);
  const composer = p.canChat ? <div className={`composer${image ? " has-image" : ""}`}>
      {image && <div className="attach-preview">{image.startsWith("data:image/") ? <img src={image} alt="Imagen para enviar"/> : <span className="attach-file">{image.startsWith("data:audio/") ? "🎵" : image.startsWith("data:video/") ? "🎬" : "📄"} {mediaName || "Archivo"}</span>}<button className="ghost small" onClick={() => { setImage(""); setMediaName(""); }} aria-label="Quitar archivo"><X size={14}/></button></div>}
      {!p.localMode && <input ref={fileRef} type="file" accept="image/*,audio/*,video/mp4,video/webm,video/quicktime,.pdf,.mp3,.wav,.m4a,.csv,.tsv,.xlsx,.txt,.json,.md" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }}/>} 
      <textarea onPaste={e => { if (p.localMode) return; const f = [...e.clipboardData.files].find(x => x.type.startsWith("image/")); if (f) { e.preventDefault(); void pick(f); } }} ref={inputRef} value={text} onChange={e => setText(e.target.value)} rows={1}
        placeholder={empty ? (narrowScreen() ? "¿En qué te ayudo hoy?" : "¿En qué te ayudo hoy? (escribe / para ver comandos)") : "Responde a Mon IA…"} aria-label="Mensaje"
        onKeyDown={e => {
          if (sugg.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setSel(i => (i + (e.key === "ArrowDown" ? 1 : sugg.length - 1)) % sugg.length); return; }
          if (sugg.length && (e.key === "Tab" || (e.key === "Enter" && !parseCommand(text)?.def))) { e.preventDefault(); setText(sugg[sel].insert); return; }
          if (e.key === "Escape" && help) setHelp(false);
          if (enterSends(e)) { e.preventDefault(); void submit(); }
        }}/>
      {sugg.length > 0 && <div className="cmd-pop" role="listbox" aria-label="Comandos">{sugg.slice(0, 8).map((s, i) =>
        <button key={s.insert} role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseDown={e => { e.preventDefault(); setText(s.insert); inputRef.current?.focus(); }}>
          <code>{s.label}</code><span>{s.desc}</span></button>)}
        <small className="cmd-hint">{at ? "↑↓ elegir · Tab o Enter para usar este Monlearn en la conversación" : "↑↓ elegir · Tab completar · Enter ejecutar · no se envía a la IA"}</small></div>}
      {barOn && (() => { const n = countText(text); return <div className={`mod-bar${text ? "" : " empty"}`} aria-live="off"><span>{n.words} palabra{n.words === 1 ? "" : "s"}</span><span>{n.chars} caracteres</span><span>{p.localMode ? (p.localLabel ?? "Modelo local") : p.model}</span><span>{new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}</span></div>; })()}
      {!p.localMode && videoHint && <div className="video-hint" role="status"><Play size={12}/> <span><b>{videoHint.name}</b> · {videoHint.note}</span></div>}
      <div className="composer-bar">
        <div className="cb-left">
        {!p.localMode && <AddMenu disabled={p.sending || p.humanActive} items={[
          { icon: <Camera size={17}/>, label: "Foto a respuesta", desc: "Toma una foto y Mon IA la responde", run: () => camRef.current?.click() },
          { icon: <ImagePlus size={17}/>, label: "Adjuntar archivo", desc: "Imagen, PDF, audio, Excel o CSV", run: () => fileRef.current?.click() },
          { icon: <WandSparkles size={17}/>, label: "Crear imagen con Mon Pics", desc: p.signedIn ? (text.trim().length >= 3 ? "Usa lo que escribiste" : "Escribe primero qué imagen quieres") : "Inicia sesión para crear imágenes", run: () => { if (!p.signedIn) p.onLogin(); else if (text.trim().length >= 3) void createImage(); else inputRef.current?.focus(); }, off: generatingImage }
        ]}/>}
        {!p.localMode && <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={e => { void photoAnswer(e.target.files?.[0]); e.target.value = ""; }}/>}
        {!p.localMode && <button className="tool desk-only" onClick={() => camRef.current?.click()} disabled={p.sending || p.humanActive} aria-label="Foto a respuesta: toma una foto y Mon IA la responde" title="Foto a respuesta"><Camera size={18}/></button>}
        {!p.localMode && <button className="tool desk-only" onClick={() => fileRef.current?.click()} disabled={p.sending} aria-label="Adjuntar imagen o archivo (Excel, CSV)" title="Adjuntar imagen"><ImagePlus size={18}/></button>}
        {!p.localMode && <button className="tool desk-only" onClick={() => void createImage()} disabled={!p.signedIn || p.sending || p.humanActive || generatingImage || text.trim().length < 3} aria-label="Crear imagen con Mon Pics" title={p.signedIn ? "Crear imagen con Mon Pics usando el texto escrito" : "Inicia sesión para crear imágenes"}><WandSparkles size={18}/></button>}
        {!p.localMode && <WorkModeMenu value={p.workMode} onChange={p.setWorkMode}/>}
        {!p.localMode && p.projectContext && p.signedIn && <button className="tool project-memory-trigger" onClick={() => setProjectMemoryOpen(true)} aria-label={`Memoria del proyecto ${p.projectContext.name}`} title={`Memoria de ${p.projectContext.name}`}><Brain size={17}/></button>}
        {!p.localMode && can("multiverse") && <ToolsMenu sourcesOn={!!p.sourcesOn} browseOn={browser.next} tempOn={!!p.tempOn} canTemp={!!p.setTempOn && !p.agent} extensions={can("extensions") ? ext.mine : []}
          available={{ artifact: can("artifacts"), sources: can("sources"), browser: p.signedIn && !p.guest, flow: can("flow"), graph: can("graph"), spaces: can("spaces"), pulse: can("pulse"), lab: can("openLab"), store: can("extensions") }}
          onPick={pickTool} onExtension={e => { if (e.kind === "panel") setPanelExt(e); else { setText(`/${e.command} `); setTimeout(() => inputRef.current?.focus(), 0); } }}/>}
        {p.tempOn && !p.localMode && <span className="sources-on temp-on" title="No se guarda en tu historial ni en tu memoria; se borra al salir"><EyeOff size={11}/> Temporal <button className="ghost small" onClick={() => p.setTempOn?.(false)} aria-label="Salir del chat temporal"><X size={11}/></button></span>}
        {p.sourcesOn && !p.localMode && <span className="sources-on" title="Tu próximo mensaje buscará en la web con fuentes">Con fuentes <button className="ghost small" onClick={() => p.setSourcesOn?.(false)} aria-label="Quitar búsqueda con fuentes"><X size={11}/></button></span>}
        {browser.next && !p.localMode && <span className="sources-on" title="Tu próximo mensaje usará el navegador de Mon">Con navegador <button className="ghost small" onClick={() => setBrowseNext(false)} aria-label="Quitar el navegador"><X size={11}/></button></span>}
        <ModelMenu model={p.model} allowed={allowed} guest={p.guest} local={p.localMode} localLabel={p.localLabel} onLocal={p.onLocalSetup}
          onPick={m => { if (allowed.includes(m)) { p.setModel(m); if (p.localMode) p.onLeaveLocal?.(); } else if (p.guest) p.onLogin(); else p.onUpgrade(); }}/>
        {!p.localMode && <EffortMenu effort={p.effort} allowed={allowedEfforts} onPick={e => { if (allowedEfforts.includes(e)) p.setEffort(e); else if (p.guest) p.onLogin(); else p.onUpgrade(); }}/>}
        </div>
        <div className="cb-right">
        {!p.localMode && p.signedIn && <UsageOrb usage={p.usage} imageUsage={p.imageUsage} onClick={p.onOpenUsage} compact/>}
        {generatingImage ? <span className="tiny muted">Mon Pics…</span> : null}
        {!p.sending && <VoiceButton value={text} onChange={setText}/>}
        {!p.sending && p.onVoice && !text.trim() && <button className="tool voice-mode-btn" onClick={p.onVoice} aria-label="Modo voz: hablar con Mon IA" title="Modo voz: hablar con Mon IA"><AudioLines size={18}/></button>}
        {p.sending || bgWorking ? <button className="send" onClick={() => { if (p.sending) p.onStop(); else p.onStopBackground?.(); }} aria-label="Detener"><Square size={15}/></button>
          : <button className="send" onClick={() => void submit()} disabled={(!text.trim() && !image) || (!p.localMode && p.usage?.level === "out")} aria-label="Enviar"><ArrowUp size={18}/></button>}
        </div>
      </div>
    </div> : <div className="composer locked"><Lock size={16}/> El servicio no está disponible en este momento.</div>;

  const agentBar = p.agent ? <div className="agent-bar"><span>{isDuet ? <Mascot kind="duet" size={18} still/> : p.agent.emoji} Hablando con <b>{p.agent.name}</b>{p.duetChannel ? <> en <b>#{p.duetChannel}</b></> : null}</span>
    <button className="ghost small" onClick={p.onClearAgent} title="Volver a Mon IA normal"><X size={13}/> Salir</button></div> : null;
  const activeLearns = (p.chatLearns ?? []).map(id => learnsHook.all.find(l => l.id === id)).filter((l): l is NonNullable<typeof l> => !!l);
  const learnsBar = activeLearns.length && p.chatId ? <div className="learns-bar"><AtSign size={13}/> {activeLearns.map(l => <span key={l.id} className="learn-chip" title={l.description}>@{l.handle}
    <button className="ghost small" aria-label={`Quitar @${l.handle} de esta conversación`} onClick={() => void call.chatEdit(p.chatId!, "learns", { learns: activeLearns.filter(x => x.id !== l.id).map(x => x.id) }).catch(() => setToast({ text: "No se pudo quitar ahora.", bad: true }))}><X size={11}/></button></span>)}</div> : null;
  const notices = <>{agentBar}{learnsBar}
    {projectMemoryOpen && p.projectContext && p.signedIn && <ProjectMemoryPanel projectId={p.projectContext.id} projectName={p.projectContext.name} onClose={() => setProjectMemoryOpen(false)}/> }
    {researchQ && <ResearchPanel question={researchQ} onClose={() => setResearchQ("")}/>}
    {judgeQ && <JudgePanel question={judgeQ} model={p.model} onClose={() => setJudgeQ("")}/>}
    {p.humanActive && <div className="notice human-notice" role="status"><span><UserRound size={14}/> Una persona del equipo de Mon IA está atendiendo esta conversación. Cuando termine, Mon IA seguirá respondiendo.</span></div>}
    <ErrorCard error={p.error} onClose={p.clearError} onLogin={p.onLogin} onPlans={p.onUpgrade}
      support={p.uid && !p.localMode ? { area: p.agent?.id === "monDuet" ? "duet" : "chat", chatId: p.chatId ?? undefined } : undefined}
      onRetry={() => {
        p.clearError();
        // Si tu mensaje ya quedó en la conversación, se pide otra vez la respuesta (antes se volvía a mandar y salía repetido).
        const lastUser = [...p.messages].reverse().find(m => m.role === "user");
        const same = !!lastUser && !!text.trim() && lastUser.content.trim() === text.trim();
        if (unanswered || same) { if (same) { setText(""); setImage(""); } p.onRegenerate(); } else void submit();
      }}/>
    <ErrorCard error={imgErr} onClose={() => setImgErr("")} compact support={p.uid ? { area: "pics", chatId: p.chatId ?? undefined } : undefined}/>
    {toast && <div className={`cmd-toast${toast.bad ? " bad" : ""}`} role="status" onClick={() => setToast(null)}>{toast.text}</div>}
    {help && <div className="cmd-help" role="dialog" aria-label="Comandos disponibles">
      <div className="row between" style={{ marginTop: 0 }}><b>Comandos con /</b><button className="ghost small" onClick={() => setHelp(false)} aria-label="Cerrar"><X size={14}/></button></div>
      <p className="tiny muted">Se ejecutan en tu dispositivo y no se envían a Mon IA (no cambian lo que recuerda).</p>
      {(["Chat", "Ajustes", "Ir a", "Ayuda"] as const).map(g => <div key={g}><div className="model-group-title">{g}</div>
        {COMMANDS.filter(c => c.group === g).map(c => <button key={c.name} className="cmd-row" onClick={() => { setHelp(false); setText(`/${c.name}${c.args || c.argHint ? " " : ""}`); inputRef.current?.focus(); }}>
          <code>/{c.name}{c.args ? ` ${c.args.join("|")}` : c.argHint ? ` <${c.argHint}>` : ""}</code><span>{c.desc}</span></button>)}</div>)}
      {mods.commands.length > 0 && <div><div className="model-group-title">De tus mods (estos sí se mandan a Mon IA)</div>
        {mods.commands.map(c => <button key={c.name} className="cmd-row" onClick={() => { setHelp(false); setText(`/${c.name} `); inputRef.current?.focus(); }}>
          <code>/{c.name} &lt;texto&gt;</code><span>{c.desc}</span></button>)}</div>}
    </div>}
    {p.usage && p.usage.level !== "ok" && !p.usage.unlimited && !p.error && <UsageNotice usage={p.usage} onPlans={p.onUpgrade}/>}
    {p.canChat && p.guest && !p.humanActive && <div className={`guest-line${p.guestLeft === 0 ? " out" : ""}`}><span>{p.guestLeft === 0 ? "Usaste tus 15 mensajes sin cuenta." : `Te quedan ${p.guestLeft ?? 15} mensajes gratis sin cuenta.`}</span>
      <button className="linkish" onClick={p.onLogin}>Inicia sesión con Google</button><span className="muted"> para chatear sin límite y guardar tus chats.</span></div>}
  </>;

  if (empty) return <section className="chat-view empty">
    <div className="hero">
      {isDuet ? <div className="hero-mascot"><Mascot kind="duet" size={96} title="Conejito oficinista de Mon Duet"/></div>
        : p.agent ? <div className="hero-agent" style={{ ["--agent" as string]: p.agent.color || "var(--accent)" }}><span>{p.agent.emoji}</span></div>
        : <div className="hero-mascot"><Mascot kind="chat" size={92} title="Conejito de Mon IA"/></div>}
      <h1>{p.agent ? p.agent.name : p.initial}</h1>
      {p.agent?.description && <p className="hero-sub">{p.agent.description}</p>}
      {notices}
      {composer}
      {isDuet && !p.localMode && <DuetBoard uid={p.uid} refreshKey={p.messages.length} onSend={t => void p.onSend(t)} disabled={p.sending || p.usage?.level === "out"}/>}
      {p.agent ? <div className="chips center">{p.agent.starters.map(s =>
        <button key={s} className="chip" disabled={p.sending || p.usage?.level === "out"} onClick={() => void p.onSend(s)}>{s}</button>)}</div>
      : p.canChat && <div className="chips center">{(p.suggestions.length ? p.suggestions.map(x => [x.label, x.prompt] as [string, string]) : SUGGESTIONS).map(([label, prompt]) =>
        <button key={label} className="chip" disabled={p.sending || p.usage?.level === "out"} onClick={() => void p.onSend(prompt)}>{label}</button>)}</div>}
    </div>
    <small className="disclaimer">Mon IA puede cometer errores. Verifica la información importante.</small>
  </section>;

  return <section className="chat-view">
    {p.onHandoff && !p.tempOn && <button className="handoff-chip" onClick={p.onHandoff} title="Abrir esta conversación en otro teléfono o computadora"><Smartphone size={13}/> Seguir en otro dispositivo</button>}
    <div className="messages" role="log" aria-live="polite" ref={logRef} onScroll={onLogScroll}>
      {p.messages.map(m => <div key={m.id} className={`message ${m.role}`}>
        {m.role === "assistant" && <div className="avatar">{m.human ? <UserRound size={17}/> : <img src="/brand/mon-ia-mark.webp" alt="" width={30} height={30}/>}</div>}
        <div className="msg-col"><div className="bubble">
          {editing?.id === m.id ? <div className="edit-box">
            <textarea value={editing.text} onChange={e => setEditing({ id: m.id, text: e.target.value })} rows={3} autoFocus/>
            <div className="row">{m.role === "user" && <button className="primary small" onClick={() => { p.onEdit(m.id, editing.text); setEditing(null); }}>Guardar y reenviar</button>}
              {p.onFix && <button className={m.role === "user" ? "secondary small" : "primary small"} disabled={!editing.text.trim()} title="Cambia el texto sin volver a pedir respuesta" onClick={() => { p.onFix!(m.id, editing.text.trim()); setEditing(null); }}>Solo guardar</button>}
              <button className="ghost small" onClick={() => setEditing(null)}>Cancelar</button></div>
          </div> : m.role === "assistant" ? <>{m.images?.map((src, i) => <img key={`${m.id}-img-${i}`} className="msg-img" src={src} alt={`Imagen de la enciclopedia ${i + 1}`} loading="lazy"/>)}{m.generatedPicId && <GeneratedPic uid={p.uid} picId={m.generatedPicId}/>}<Attachments items={m.attachments}/><Markdown text={m.content} onAction={prompt => void p.onSend(prompt)} onGenerateImage={generatingImage || p.sending || p.humanActive || p.localMode ? undefined : prompt => p.onGenerateImage(prompt)}/>{m.kbImages?.filter(k => /^\/api\/knowledgeImage\?id=[A-Za-z0-9_-]+$/.test(k.url)).map(k => <figure key={`${m.id}-${k.url}`} className="kb-figure"><img className="md-image" src={k.url} alt={k.name} loading="lazy"/><figcaption>{k.name}{k.caption ? ` — ${k.caption}` : ""}</figcaption></figure>)}{!m.partial && <FileCards content={m.content} autoOpen={m.id === lastAssistant && !p.lite} title={(p.messages.find(x => x.role === "user")?.content ?? "Mi app").replace(/[`#*_]/g, "").split("\n")[0].slice(0, 40)}
            actions={{ signedIn: p.signedIn, onLogin: p.onLogin, onOpenInCode: p.onOpenInCode, onPlans: p.onUpgrade }}
            edit={p.chatId && can("artifacts") && !p.sending ? { chatId: p.chatId, messageId: m.id, versions: m.artifactVersions ?? [], onAsk: t => void p.onSend(t) } : undefined}/>}{m.kind === "learn" && m.proposalId && <LearnCard proposalId={m.proposalId} canDecide={p.isAdmin}/>}</> : <>{m.image && m.image.startsWith("data:image") && <img className="msg-img" src={m.image} alt="Imagen enviada"/>}{m.content && <p className="plain">{m.content}</p>}</>}
          {m.partial && <div className="cut-note"><small className="warn">La respuesta se cortó aquí. Lo que alcanzó a escribir quedó guardado.</small>
            {m.id === lastAssistant && p.onContinue && !p.sending && <button className="secondary small" onClick={p.onContinue}><Play size={13}/> Continuar</button>}</div>}
          </div>
          {m.role === "assistant" && m.duetChanges && <DuetChanges c={m.duetChanges}/>}
          {m.role === "assistant" && m.memoryChanges && <MemoryChip changes={m.memoryChanges} onUndo={async id => { await sys.memory("delete", { id }); }}/>}
          {m.role === "assistant" && m.routinesAdded?.length ? <RoutinesChip items={m.routinesAdded}/> : null}
          {m.role === "assistant" && isDuet && m.minimonJobs?.length ? <MinimonJobsChip uid={p.uid} items={m.minimonJobs}/> : null}
          {m.role === "assistant" && m.sources?.length ? <SourcesList sources={m.sources}/> : null}
          {m.role === "assistant" && m.steps?.length ? <StepsTrail steps={m.steps}/> : null}
          {m.role === "assistant" && m.connectorActions?.length && p.chatId ? <ConnectorCards chatId={p.chatId} messageId={m.id} actions={m.connectorActions}/> : null}
          {m.role === "assistant" && isDuet && m.duetProposeChannel && <DuetChannelOffer ch={m.duetProposeChannel} onOpen={p.onOpenDuet}/>}
          {m.role === "assistant" && m.id === lastAssistant && isDuet && !!m.duetNext?.length && !p.sending && !p.humanActive && <div className="chips duet-next">{m.duetNext.map(s =>
            <button key={s} className="chip" disabled={p.usage?.level === "out"} onClick={() => void p.onSend(s)}>{s}</button>)}</div>}
          {m.role === "assistant" && m.id === lastAssistant && showAds && !p.sending && <AdSlot seed={assistantCount}/>}
          {m.role === "user" && findInteractions(m.content, p.interactions).map(rule => <InteractionCard key={`${m.id}-${rule.id}`} rule={rule} onSend={prompt => void p.onSend(prompt)}/>)}
          {editing?.id !== m.id && <div className="msg-actions">
            <button className="ghost small" title="Copiar" aria-label="Copiar" onClick={() => { void navigator.clipboard.writeText(m.content); setCopied(m.id); setTimeout(() => setCopied(""), 1200); }}>
              {copied === m.id ? <Check size={14}/> : <Copy size={14}/>}</button>
            {(m.role === "user" || (p.onFix && !m.human && !m.partial && m.kind !== "learn")) && !p.sending && !p.humanActive && <button className="ghost small" title="Editar" aria-label="Editar" onClick={() => setEditing({ id: m.id, text: m.content })}><Pencil size={14}/></button>}
            {m.edited && <span className="via">editado</span>}
            {m.role === "assistant" && m.learns?.length ? <span className="via learn-tag" >{m.learns.map(l => `@${l}`).join(" ")}</span> : null}
            {(m.id === lastAssistant && !m.human || m.id === unanswered) && !p.sending && !p.humanActive && <button className="ghost small" title={m.id === unanswered ? "Obtener respuesta" : "Regenerar"} aria-label="Regenerar" onClick={p.onRegenerate}><RefreshCw size={14}/></button>}
            {m.human && <span className="via human-tag" title="Este mensaje lo escribió una persona del equipo de Mon IA, no la IA">👤 Equipo Mon</span>}
            {m.role === "assistant" && !m.human && m.content.length > 20 && <button className={`ghost small${speaking === m.id ? " on" : ""}`} title={speaking === m.id ? "Detener lectura" : "Leer en voz alta"} aria-label="Leer en voz alta" onClick={() => speak(m)}>{speaking === m.id ? <Square size={14}/> : <Volume2 size={14}/>}</button>}
            {m.role === "assistant" && !m.human && m.content.length > 20 && <button className="ghost small" title="Compartir" aria-label="Compartir" onClick={() => void share(m)}><Share2 size={14}/></button>}
            {m.role === "assistant" && !m.human && p.signedIn && !p.localMode && m.content.length > 20 && <button className="ghost small" title="Guardar en mi memoria" aria-label="Guardar en mi memoria" onClick={() => void keep(m)}><BookmarkPlus size={14}/></button>}
            {m.role === "assistant" && p.signedIn && !p.sending && m.content.length > 80 && <ToTasks text={m.content}/>}
            {m.role === "assistant" && m.content.length > 40 && <ExportMenu content={m.content} title={(p.messages.find(x => x.role === "user")?.content ?? "Respuesta de Mon IA").slice(0, 60)}/>}
            {m.id === lastAssistant && m.role === "assistant" && !m.human && !m.partial && !m.sources?.length && m.content.length > 120 && !p.sending && !p.localMode && can("sources") && p.setSourcesOn && <button className="via honest" title="Esta respuesta viene de lo que Mon IA sabe, sin búsqueda en la web. Toca para verificarla con fuentes." onClick={verify}><Globe size={11}/> Sin fuentes · verificar</button>}
          </div>}
        </div>
      </div>)}
      {p.sending && <div className="message assistant"><div className="avatar"><img src="/brand/mon-ia-mark.webp" alt="" width={30} height={30}/></div>
        <div className="bubble">{p.streaming ? <Markdown text={isDuet ? hideDuetTags(p.streaming) : p.streaming} onAction={prompt => void p.onSend(prompt)} onGenerateImage={generatingImage || p.sending || p.humanActive || p.localMode ? undefined : prompt => p.onGenerateImage(prompt)}/> : <span className="work-status"><Mascot kind={isDuet ? "duet" : "chat"} size={34} busy/>{p.status || "Analizando solicitud"}…</span>}</div></div>}
      {bgWorking && <WorkingBubble working={bgWorking} onStop={() => p.onStopBackground?.()}/>}
      {waitingHuman && <div className="message assistant"><div className="avatar"><UserRound size={17}/></div>
        <div className="bubble"><span className="typing"><i/><i/><i/></span></div></div>}
      <div ref={endRef}/>
    </div>
    {panelExt && <ExtensionPanel ext={panelExt} onClose={() => setPanelExt(null)}/>}
    <div className="dock">{awayFromEnd && p.messages.length > 0 && <button className="to-end" onClick={() => toEnd()} aria-label="Ir al último mensaje" title="Ir al último mensaje"><ArrowDown size={17}/>{p.sending ? <span>Mon está escribiendo</span> : null}</button>}{notices}{composer}
      <small className="disclaimer">Mon IA puede cometer errores. Verifica la información importante.<span className="hide-sm"> El equipo de Mon IA puede revisar y atender conversaciones.</span></small></div>
  </section>;
}

/** Selector de modelo dentro de la caja de texto (como en Claude). */
function ModelMenu({ model, allowed, guest, onPick, local = false, localLabel, onLocal }: { model: string; allowed: string[]; guest: boolean; onPick: (m: string) => void; local?: boolean; localLabel?: string; onLocal?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  // Que la ventana nunca se salga de la pantalla (en el teléfono se cortaba abajo): se ajusta su alto al espacio que hay.
  const popRef = useRef<HTMLDivElement>(null);
  const [fitH, setFitH] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!open) { setFitH(null); return; }
    const el = popRef.current; if (!el) return;
    const r = el.getBoundingClientRect(); const vh = window.innerHeight;
    const room = r.bottom > vh - 8 ? vh - 8 - r.top : r.top < 8 ? r.bottom - 8 : null;
    if (room !== null) setFitH(Math.max(180, Math.floor(room)));
  }, [open]);
  return <div className="model-menu" ref={ref}>
    <button className="model-btn" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} title="Elegir modelo">
      <ModelLogo model={local ? "Mon Local" : model} size={18}/><span>{local ? "Mon Local" : model}</span><ChevronDown size={14}/></button>
    {open && <div ref={popRef} className="model-pop model-select-pop" role="listbox" aria-label="Modelos" style={fitH ? { maxHeight: fitH } : undefined}>
      {onLocal && <div className="model-group">
        <button role="option" aria-selected={local} className={`model-opt${local ? " on" : ""}`} onClick={() => { onLocal(); setOpen(false); }}>
          <ModelLogo model="Mon Local" size={22}/>
          <span className="mo-text"><b>Mon Local</b><small>{local ? localLabel ?? "Funciona en este equipo" : "Sin Internet, en este equipo"}</small></span>
          {local ? <Check size={15}/> : <span className="mo-lock mo-go">Activar</span>}
        </button>
      </div>}
      {PLANS.map(plan => <div key={plan.id} className="model-group">
        <div className="model-group-title">{plan.id === "free" ? "Gratis" : `Plan ${plan.name}`}</div>
        {plan.models.map(m => {
          const ok = allowed.includes(m);
          return <button key={m} role="option" aria-selected={!local && m === model} className={`model-opt${!local && m === model ? " on" : ""}${ok ? "" : " locked"}`} onClick={() => { onPick(m); setOpen(false); }}>
            <ModelLogo model={m} size={22}/>
            <span className="mo-text"><b>{m}</b><small>{MODEL_INFO[m] ?? ""}</small></span>
            {!local && m === model ? <Check size={15}/> : !ok ? <span className="mo-lock"><Lock size={12}/> {guest && plan.id === "free" ? "Con cuenta" : plan.name}</span> : null}
          </button>;
        })}
      </div>)}
      <div className="model-group other-models">
        <div className="model-group-title">Otros Modelos</div>
        {OTHER_MODELS.map(o => {
          const ok = allowed.includes(o.id);
          const planName = PLANS.find(pl => pl.id === o.plan)?.name ?? "";
          return <button key={o.id} role="option" aria-selected={!local && o.id === model} className={`model-opt${!local && o.id === model ? " on" : ""}${ok ? "" : " locked"}`} onClick={() => { onPick(o.id); setOpen(false); }}>
            <ModelLogo model={o.id} size={22}/>
            <span className="mo-text"><b>{o.id}</b><small>{o.info}</small></span>
            {!local && o.id === model ? <Check size={15}/> : !ok ? <span className="mo-lock"><Lock size={12}/> {guest && o.plan === "free" ? "Con cuenta" : planName}</span> : null}
          </button>;
        })}
      </div>
    </div>}
  </div>;
}


/** En el teléfono, la foto, el archivo y Mon Pics van juntos en un botón «+» para que la barra quepa en una línea. */
function AddMenu({ items, disabled }: { items: { icon: React.ReactNode; label: string; desc: string; run: () => void; off?: boolean }[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent | TouchEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("touchstart", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("touchstart", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return <div className="model-menu add-menu mobile-only" ref={ref}>
    <button className={`tool add-btn${open ? " on" : ""}`} onClick={() => setOpen(o => !o)} disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-label="Agregar foto, archivo o imagen" title="Agregar"><Plus size={19}/></button>
    {open && <div className="model-pop add-pop" role="menu" aria-label="Agregar">
      {items.map(it => <button key={it.label} role="menuitem" className="model-opt" disabled={it.off} onClick={() => { setOpen(false); it.run(); }}>
        <span className="add-ic" aria-hidden>{it.icon}</span><span className="mo-text"><b>{it.label}</b><small>{it.desc}</small></span></button>)}
    </div>}
  </div>;
}

/** Selector de esfuerzo (como en Claude): cuánto piensa la IA antes de responder. */
function EffortMenu({ effort, allowed, onPick }: { effort: EffortId; allowed: EffortId[]; onPick: (e: EffortId) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const cur = EFFORTS.find(e => e.id === effort) ?? EFFORTS[1];
  return <div className="model-menu" ref={ref}>
    <button className="model-btn effort-btn" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open} title="Esfuerzo">
      <Gauge size={15}/><span>{cur.name}</span><ChevronDown size={14}/></button>
    {open && <div className="model-pop effort-pop" role="listbox" aria-label="Esfuerzo">
      <div className="model-group-title">Esfuerzo</div>
      {EFFORTS.map(e => { const ok = allowed.includes(e.id);
        return <button key={e.id} role="option" aria-selected={e.id === effort} className={`model-opt${e.id === effort ? " on" : ""}${ok ? "" : " locked"}`} onClick={() => { onPick(e.id); setOpen(false); }}>
          <span className={`effort-bars lvl-${EFFORTS.indexOf(e) + 1}`} aria-hidden><i/><i/><i/><i/></span>
          <span className="mo-text"><b>{e.name}</b><small>{e.desc}</small></span>
          {e.id === effort ? <Check size={15}/> : !ok ? <span className="mo-lock"><Lock size={12}/> {e.plan === "max" ? "Max" : "Pro"}</span> : null}
        </button>; })}
    </div>}
  </div>;
}

const when = (ms: number) => {
  const d = new Date(ms); const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const time = d.toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" });
  return (d.toDateString() === today.toDateString() ? `hoy a las ${time}` : d.toDateString() === tomorrow.toDateString() ? `mañana a las ${time}` : d.toLocaleString("es-GT", { dateStyle: "medium", timeStyle: "short" })).replace(/\.$/, ""); // sin punto doble
};

/** Aviso claro (no técnico) cuando quedan pocos mensajes o se acabaron, con la hora en que se renuevan. */
function UsageNotice({ usage, onPlans }: { usage: UsageSummary; onPlans: () => void }) {
  const [hidden, setHidden] = useState(false);
  if (hidden && usage.level !== "out") return null;
  const weekly = usage.week >= usage.perWeek;
  const text = usage.level === "out"
    ? `Usaste todos tus mensajes ${weekly ? "de esta semana" : "de hoy"}. Se renuevan ${when(usage.resetAtMs)}.`
    : `Te ${usage.left === 1 ? "queda 1 mensaje" : `quedan ${usage.left} mensajes`} ${weekly || usage.perWeek - usage.week < usage.perDay - usage.day ? "esta semana" : "hoy"}. Se renuevan ${when(usage.resetAtMs)}.`;
  return <div className={`usage-notice lvl-${usage.level}`} role="status">
    <span>{text} <span className="muted">Con un plan mayor tienes muchos más.</span></span>
    <button className="linkish" onClick={onPlans}>Ver planes</button>
    {usage.level !== "out" && <button className="ghost small" onClick={() => setHidden(true)} aria-label="Ocultar aviso"><X size={14}/></button>}
  </div>;
}

/** Mon Duet propone un canal: un botón lo crea y abre una conversación nueva en él. */
function DuetChannelOffer({ ch, onOpen }: { ch: { name: string; emoji: string }; onOpen?: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const create = () => {
    setState("busy");
    duetAction({ op: "addChannel", text: ch.name, emoji: ch.emoji })
      .then(id => { if (id) setDuetChannel(id); setState("done"); onOpen?.(); })
      .catch(() => setState("error"));
  };
  return <div className="duet-offer">
    <span>{ch.emoji} Canal propuesto: <b>{ch.name}</b></span>
    {state === "done" ? <span className="muted small">Canal creado</span>
      : <button className="primary small" disabled={state === "busy"} onClick={create}>{state === "error" ? "Reintentar" : `Crear canal ${ch.name}`}</button>}
  </div>;
}

/** Lo que Mon Duet anotó o recordó con una respuesta (se ve debajo del mensaje). */
/** Acciones que la IA preparó con los conectores: no se hacen hasta que la persona pulsa «Confirmar» (una sola vez). */
function ConnectorCards({ chatId, messageId, actions }: { chatId: string; messageId: string; actions: ConnectorAction[] }) {
  const [busy, setBusy] = useState<number | null>(null); const [local, setLocal] = useState<Record<number, { ok: boolean; text: string }>>({});
  const run = async (i: number) => {
    setBusy(i);
    try { const r = await call.connectorRun({ from: { chatId, messageId, index: i } }); setLocal(x => ({ ...x, [i]: { ok: true, text: r.result } })); }
    catch (e) { setLocal(x => ({ ...x, [i]: { ok: false, text: e instanceof Error ? e.message : "No se pudo hacer." } })); }
    finally { setBusy(null); }
  };
  return <div className="connector-cards">{actions.map((a, i) => {
    const l = local[i]; const done = a.status === "done" || l?.ok;
    // Si quedó «en curso» más de 6 min, el servidor se cortó: se puede reintentar, avisando que revise antes.
    const stale = a.status === "running" && !l && Date.now() - (a.runningAt ?? 0) > 6 * 60_000;
    const running = a.status === "running" && !stale && !l;
    const failed = !done && (l ? !l.ok : a.status === "failed" || stale);
    return <div key={i} className={`connector-card${done ? " done" : failed ? " failed" : ""}`}>
      <div className="connector-card-head"><ConnectorLogo id={a.c} name={a.name} size={22}/> <b>{a.name}</b> · {a.label}</div>
      <p>{a.summary}</p>
      {done ? <p className="tiny ok-text">✓ {l?.text ?? a.result ?? "Hecho."}</p>
        : <>{failed && <p className="tiny error-text">{l?.text ?? (stale ? "No terminó. Revisa si se hizo antes de reintentar." : a.error ?? "No se pudo hacer.")}</p>}
          <div className="row"><button className="primary small" disabled={busy !== null || running} onClick={() => void run(i)}>{busy === i || running ? "Haciéndolo…" : failed ? "Reintentar" : "Confirmar"}</button>
          <span className="tiny muted">No se hace nada hasta que confirmes.</span></div></>}
    </div>;
  })}</div>;
}
function DuetChanges({ c }: { c: NonNullable<ChatMessage["duetChanges"]> }) {
  const parts = [
    ...c.added.map(t => `📌 Anoté: ${t}`),
    ...c.done.map(t => `✅ Hecho: ${t}`),
    ...c.remembered.map(t => `🧠 Recordaré: ${t}`),
    ...c.forgotten.map(t => `🗑️ Olvidé: ${t}`)
  ];
  if (!parts.length) return null;
  return <div className="duet-changes">{parts.slice(0, 6).map(x => <span key={x}>{x}</span>)}</div>;
}
