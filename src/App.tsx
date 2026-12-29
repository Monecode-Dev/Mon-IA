import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Command, Maximize, Menu, Minimize, Moon, Shield, Sun, WifiOff, Terminal } from "lucide-react";
import { firebaseConfigured } from "./lib/firebase";
import { call, describeError, setAdminView } from "./lib/api";
import { DEFAULT_MODEL, effortsForPlan, modelsForPlan, type EffortId } from "./lib/plans";
import { otherModelsForPlan } from "./lib/otherModels";
import type { MyUsage } from "./lib/types";
import { readAiMode, saveAiMode, type AiMode } from "./lib/monLocal";
import { planActive, useAuth } from "./hooks/useAuth";
import { useChats } from "./hooks/useChats";
import { readWorkMode, saveWorkMode, readActiveProject, subscribeActiveProject, publishActiveProject, type WorkMode, type ActiveProjectContext } from "./lib/workMode";
import Sidebar, { STUDIO_ON, type Tab } from "./components/Sidebar";
import ChatView from "./components/ChatView";
import { isTakeoverActive, useNow } from "./lib/operator";
import GamesView from "./components/GamesView";
import { videoLinkHint } from "./lib/videoLink";
const PublicationsView = lazy(() => import("./components/PublicationsView"));
import { PlansView, SettingsView, pendingLinkCode } from "./components/Pages";
import ErrorCard from "./components/ErrorCard";
import { adminRemembered, rememberAdmin, usePublicConfig } from "./lib/publicConfig";
import { Megaphone, QrCode, Sparkles, Wrench } from "lucide-react";
import { demoOn, usePresentation } from "./lib/presentation";
import { useNotices } from "./lib/notices";
import { notify, setCurrentTab } from "./lib/notify";
import { startJob, clip } from "./lib/activity";
import { useSupportAlerts } from "./lib/supportAlerts";
import { useDuetReminders } from "./lib/duetBoard";
import type { AdminTab } from "./components/AdminPanel";
import { MON_DUET_AGENT, MON_DUET_ID } from "./lib/monDuet";
import { ActivityPill, NoticeBanners, NotificationBell, Toasts, useNoticeAlerts } from "./components/Notices";
import ModsLayer from "./components/ModsLayer";
import { PresentationBand, PresentationScreen } from "./components/Presentation";
import UsageOrb from "./components/UsageOrb";
import UsagePanel from "./components/UsagePanel";
import { AdsView } from "./components/Ads";
import { usePaymentAlerts, useRandomReminders } from "./lib/planAlerts";
const MonCode = lazy(() => import("./components/MonCode"));
const MonTerminal = lazy(() => import("./components/MonTerminal"));
const MonPics = lazy(() => import("./components/MonPics"));
const MonStickys = lazy(() => import("./components/MonStickys"));
const MonStudio = lazy(() => import("./components/MonCreate"));
const Mon3D = lazy(() => import("./components/Mon3D"));
const CodemonMirror = lazy(() => import("./components/mirror/CodemonMirror"));
const SiteAI = lazy(() => import("./components/SiteAI"));
const Connectors = lazy(() => import("./components/Connectors"));
const MonlearnsView = lazy(() => import("./components/Monlearns"));
const ModsView = lazy(() => import("./components/Mods"));
const Sandbox = lazy(() => import("./components/Sandbox"));
const ArduinoLab = lazy(() => import("./components/ArduinoLab"));
const MonFlow = lazy(() => import("./components/MonFlow"));
const SpacesView = lazy(() => import("./components/Spaces"));
const StoreView = lazy(() => import("./components/StoreView"));
const PulseView = lazy(() => import("./components/Pulse"));
const OpenLab = lazy(() => import("./components/OpenLab"));
const MonGames = lazy(() => import("./components/MonGames"));
const PhoneLink = lazy(() => import("./components/PhoneLink"));
const VoiceMode = lazy(() => import("./components/VoiceMode"));
const MonDiveView = lazy(() => import("./components/MonDiveView"));
const MonStudy = lazy(() => import("./components/MonStudy"));
const MonNotes = lazy(() => import("./components/MonNotes"));
import type { VoiceCmdResult } from "./components/VoiceMode";
import { bestChatMatch, matchModel, requestPrefill, type VoiceCmd } from "./lib/voiceCommands";
import { useWakeWord, wakeOn } from "./lib/wakeWord";
import { readShared, requestCompose } from "./lib/compose";
import { handoffLink, useHandoff } from "./lib/handoff";
import { qrSvg } from "./lib/qr";
const SecretVault = lazy(() => import("./components/SecretVault"));
const MonBoard = lazy(() => import("./components/MonBoard"));
const MonDashboards = lazy(() => import("./components/MonDashboards"));
const MonMeet = lazy(() => import("./components/MonMeet"));
const LocalSetupDialog = lazy(() => import("./components/LocalSetupDialog"));
const MonDesk = lazy(() => import("./components/MonDesk"));
import MonFloat, { openFloatWindow } from "./components/MonFloat";
import "./lib/installPrompt";
import CommandPalette from "./components/CommandPalette";
import MonBrowserWindow from "./components/MonBrowserWindow";
import { openBrowser } from "./lib/monBrowser";
import { detectSecretIntent, matchSecret, vault as secretVault, type SecretIntent } from "./lib/secretVault";
import { featureOn, sys, useFeatures, useLite, type FeatureId } from "./lib/systems";
import type { AgentDoc } from "./components/Sandbox";
const AdminPanel = lazy(() => import("./components/AdminPanel"));
const AdminGate = lazy(() => import("./components/AdminPanel").then(m => ({ default: m.AdminGate })));

const TITLES: Record<Tab, string> = { study: "Mon Estudio", notes: "Notas de voz", flow: "Mon Flow", spaces: "Espacios compartidos", store: "Tienda Mon", pulse: "Mon Pulse", lab: "Mon Open Lab", monGames: "Mon Games", board: "Mon Pizarra", dash: "Mon Paneles", meet: "Mon en reuniones", desk: "Mon en tu escritorio", dive: "Mon Dive y Mon Chrome", arduino: "Arduino Local", terminal: "Terminal local", chat: "Chat", code: "Mon Code", pics: "Mon Pics", sandbox: "Sandbox de IA", stickys: "Mon Stickys", videos: "Mon Videos", music: "Mon Música", model3d: "Mon 3D", mirror: "Codemon Mirror", siteai: "IA en tu página web", connectors: "Conectores", monlearns: "Monlearns", mods: "Mods", games: "Juegos del clan", pubs: "Publicaciones", plans: "Planes", ads: "Anuncios", settings: "Configuración" };

/** Apartados que se quedan abiertos al cambiar de pestaña: lo que estaban haciendo no se interrumpe (Mon Background). */
const KEEP: Tab[] = ["terminal", "code", "pics", "stickys", "videos", "music", "model3d", "mirror", "flow", "spaces", "lab", "monGames", "study", "notes", "board", "dash", "meet"];

export type ThemeMode = "system" | "dark" | "light";
/** Tema: el del sistema (por defecto), claro u oscuro. */
function useTheme(): [ThemeMode, (t: ThemeMode) => void, "dark" | "light"] {
  const [mode, set] = useState<ThemeMode>(() => { const v = localStorage.getItem("mon-theme"); return v === "dark" || v === "light" ? v : "system"; });
  const [sysLight, setSysLight] = useState(() => window.matchMedia("(prefers-color-scheme: light)").matches);
  useEffect(() => { const mq = window.matchMedia("(prefers-color-scheme: light)"); const f = () => setSysLight(mq.matches); mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); }, []);
  const resolved = mode === "system" ? (sysLight ? "light" : "dark") : mode;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved; localStorage.setItem("mon-theme", mode);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute("content", resolved === "light" ? "#f3f7ff" : "#060a18"));
  }, [mode, resolved]);
  return [mode, set, resolved];
}
function greeting() { const h = new Date().getHours(); return h < 5 ? "Buenas noches" : h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"; }

export interface Prefs { accent: string; fx: "on" | "off" | "neon" | "grid-neon"; design?: "clasico" | "moderno" | "suave" | "aurora" | "terminal"; size: "normal" | "grande"; fur: "blanco" | "beige" | "chocolate"; emojis?: boolean }
/** Personalización guardada en este dispositivo: color de acento, fondo futurista y tamaño de letra. */
function usePrefs(): [Prefs, (p: Partial<Prefs>) => void] {
  const [prefs, set] = useState<Prefs>(() => {
    try { return { accent: "mon", fx: "on", size: "normal", fur: "blanco", ...JSON.parse(localStorage.getItem("mon-prefs") || "{}") }; } catch { return { accent: "mon", fx: "on", size: "normal", fur: "blanco" }; }
  });
  useEffect(() => {
    const d = document.documentElement.dataset; d.accent = prefs.accent; d.fx = prefs.fx; d.design = prefs.design ?? "clasico"; d.size = prefs.size; d.fur = prefs.fur;
    localStorage.setItem("mon-prefs", JSON.stringify(prefs));
  }, [prefs]);
  return [prefs, p => set(o => ({ ...o, ...p }))];
}
function useOnline() {
  const [on, set] = useState(navigator.onLine);
  useEffect(() => { const a = () => set(true), b = () => set(false); window.addEventListener("online", a); window.addEventListener("offline", b); return () => { window.removeEventListener("online", a); window.removeEventListener("offline", b); }; }, []);
  return on;
}

/** Pantalla completa en el navegador (en la app instalada ya se abre a pantalla completa). */
function useFullscreen(): [boolean, boolean, () => void] {
  const supported = typeof document !== "undefined" && !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;
  const [on, set] = useState(!!document.fullscreenElement);
  useEffect(() => { const f = () => set(!!document.fullscreenElement); document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, []);
  const toggle = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); else void document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined); };
  return [supported, on, toggle];
}
const installed = typeof window !== "undefined" && window.matchMedia?.("(display-mode: fullscreen), (display-mode: standalone)").matches;

export default function App() {
  const { user: rawUser, profile, isAdmin, ready, login, logout, ensureUser } = useAuth();
  setAdminView(isAdmin);
  // Invitado (sesión anónima): puede chatear, pero para todo lo demás cuenta como «sin cuenta».
  const guest = !!rawUser?.isAnonymous;
  const user = guest ? null : rawUser;
  const [fsSupported, fsOn, toggleFs] = useFullscreen();
  const [tab, setTab] = useState<Tab>("chat");
  useEffect(() => { setCurrentTab(tab); }, [tab]);
  useEffect(() => { if (!STUDIO_ON && (tab === "videos" || tab === "music")) setTab("chat"); }, [tab]);
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set());
  useEffect(() => { if (KEEP.includes(tab) && !visited.has(tab)) setVisited(v => new Set(v).add(tab)); }, [tab, visited]);
  const [drawer, setDrawer] = useState(false);
  const [theme, setTheme, resolvedTheme] = useTheme();
  const [prefs, setPrefs] = usePrefs();
  const pub = usePublicConfig(); const pres = usePresentation(); const [presOpen, setPresOpen] = useState(() => new URLSearchParams(window.location.search).has("presentacion")); const [hiddenNote, setHiddenNote] = useState(() => localStorage.getItem("mon-hide-note") ?? "");
  const online = useOnline();
  const [authError, setAuthError] = useState<unknown>(null);
  const [model, setModel] = useState(() => localStorage.getItem("mon-model") || DEFAULT_MODEL);
  const [aiMode, setAiModeState] = useState<AiMode>(() => readAiMode());
  const setAiMode = (mode: AiMode) => { saveAiMode(mode); setAiModeState(mode); };
  const [localSetup, setLocalSetup] = useState(false);
  useEffect(() => { const f = () => setLocalSetup(true); window.addEventListener("mon-local-setup", f); return () => window.removeEventListener("mon-local-setup", f); }, []);
  const [usage, setUsage] = useState<MyUsage | null>(null);
  const [usageOpen, setUsageOpen] = useState(false);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState("");
  const [gate, setGate] = useState<"closed" | "phrase" | "panel">("closed");
  // Modo demostración (lo activa el administrador en Presentación): quien entra sin cuenta puede usar todo, con límites del servidor.
  const demo = demoOn(pres);
  const demoGuest = guest && demo;
  /** Quien usa las funciones: la cuenta real o, en la demostración, la sesión de invitado. */
  const actor = demoGuest ? rawUser : user;
  const notices = useNotices();
  useNoticeAlerts(notices.notices, notices.loaded);
  // «Ayuda y soporte»: tocar el aviso abre el panel en esa pestaña (solo el administrador).
  const [adminTab, setAdminTab] = useState<AdminTab | undefined>(undefined);
  const openSupportRef = useRef<() => void>(() => undefined);
  const openDuetRef = useRef<() => void>(() => undefined);
  openSupportRef.current = () => { if (!isAdmin) return; setAdminTab("support"); setGate(adminRemembered(user?.uid) ? "panel" : "phrase"); };
  // Abrir la pestaña indicada al tocar una notificación (en la página o desde el sistema).
  useEffect(() => {
    const open = (t: unknown) => { if (t === "support") openSupportRef.current(); else if (t === "duet") openDuetRef.current(); else if (typeof t === "string" && t in TITLES) setTab(t as Tab); };
    const onEv = (e: Event) => open((e as CustomEvent).detail);
    const onSw = (e: MessageEvent) => { if (e.data && e.data.type === "mon-open-tab") open(e.data.tab); };
    window.addEventListener("mon-open-tab", onEv);
    navigator.serviceWorker?.addEventListener("message", onSw);
    const sp = new URLSearchParams(window.location.search); const q = sp.get("tab");
    if (q) open(q); else if (sp.get("codigo") || pendingLinkCode()) open("plans");
    return () => { window.removeEventListener("mon-open-tab", onEv); navigator.serviceWorker?.removeEventListener("message", onSw); };
  }, []);
  const openTab = (t: string) => { if (t === "support") openSupportRef.current(); else if (t === "duet") openDuetRef.current(); else if (t in TITLES) setTab(t as Tab); };
  const openTabRef = useRef(openTab); openTabRef.current = openTab;
  useEffect(() => { const f = (e: Event) => openTabRef.current(String((e as CustomEvent).detail ?? "")); window.addEventListener("mon:open-tab", f); return () => window.removeEventListener("mon:open-tab", f); }, []);

  const plan = isAdmin ? "max" : demoGuest ? pres.guestPlan : (planActive(profile) ?? "free"); // el administrador usa todos los modelos
  const now = useNow();
  const cloud = aiMode === "cloud";
  const can = (id: FeatureId) => cloud && !!actor && featureOn(features, id, plan, isAdmin);
  // Ctrl+K: paleta de comandos globales.
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen(o => !o); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  const allowed = actor ? [...modelsForPlan(plan), ...otherModelsForPlan(plan)] : [DEFAULT_MODEL];
  const activeModel = allowed.includes(model) ? model : DEFAULT_MODEL;
  useEffect(() => { localStorage.setItem("mon-model", activeModel); }, [activeModel]);
  useEffect(() => { const t = profile?.settings?.theme; if (t) setTheme(t); }, [profile?.settings?.theme, setTheme]);

  const [effortPick, setEffort] = useState<EffortId>(() => (localStorage.getItem("mon-effort") as EffortId) || "medio");
  const allowedEfforts = effortsForPlan(actor ? plan : "free");
  const effort: EffortId = allowedEfforts.includes(effortPick) ? effortPick : "medio";
  useEffect(() => { localStorage.setItem("mon-effort", effortPick); }, [effortPick]);
  // Sandbox: IA personalizada activa para la próxima conversación (las conversaciones guardan con qué IA se crearon).
  const [agent, setAgent] = useState<Pick<AgentDoc, "id" | "name" | "emoji" | "color" | "description" | "starters"> | null>(null);
  // Grandes sistemas: permisos del panel, Mon Ligero (apagado por defecto) y búsqueda con fuentes para el próximo mensaje.
  const features = useFeatures();
  const [lite, setLite] = useLite();
  const [sourcesOn, setSourcesOn] = useState(false);
  // Chat temporal (como en Gemini): la próxima conversación no se guarda en el historial ni usa la memoria.
  const [tempChat, setTempChat] = useState(false);
  const [workMode, setWorkModeState] = useState<WorkMode>(() => readWorkMode());
  const [projectContext, setProjectContext] = useState<ActiveProjectContext | null>(() => readActiveProject(user?.uid));
  const setWorkMode = (mode: WorkMode) => { saveWorkMode(mode); setWorkModeState(mode); };
  useEffect(() => {
    setProjectContext(readActiveProject(user?.uid));
    return subscribeActiveProject(project => setProjectContext(project?.ownerUid === user?.uid ? project : null));
  }, [user?.uid]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [floatWin, setFloatWin] = useState<Window | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceStart, setVoiceStart] = useState<{ mini?: boolean; camera?: boolean }>({});
  const openVoice = (o: { mini?: boolean; camera?: boolean } = {}) => { setVoiceStart(o); setVoiceOpen(true); };
  // Chat temporal: las conversaciones nuevas no quedan en el historial ni en la memoria y se borran al salir.
  // Mon Secretos: si escribes «guárdame un secreto» o «dime mi secreto», se abre el cuadro seguro y el mensaje NO va a la IA.
  const [secretBox, setSecretBox] = useState<{ intent: SecretIntent | null; fromVoice?: boolean } | null>(null);
  async function catchSecret(t: string, img?: string, fromVoice = false): Promise<boolean> {
    if (img) return false;
    const intent = detectSecretIntent(t);
    if (!intent) return false;
    // «dime el secreto de la felicidad» solo se queda aquí si tienes un secreto guardado con ese nombre.
    if (intent.kind === "open" && intent.onlyIfSaved) {
      if (!actor || guest) return false;
      try { if (!matchSecret((await secretVault.list()).items, intent.hint)) return false; } catch { return false; }
    }
    setSecretBox({ intent, fromVoice }); return true;
  }
  const chats = useChats(rawUser?.uid, activeModel, ensureUser, effort, agent?.id, aiMode, { lite, sources: sourcesOn, emojis: prefs.emojis !== false, workMode, projectId: user?.uid ? projectContext?.id : undefined, temporary: tempChat });
  const activeChat = chats.chats.find(c => c.id === chats.activeId);
  const chatAgent = activeChat?.agentId ? { id: activeChat.agentId, name: activeChat.agentName ?? "IA personalizada", emoji: activeChat.agentEmoji ?? "🤖", color: "", description: "", starters: [] } : chats.activeId ? null : agent;
  // Uso de mensajes: se carga al entrar para avisar antes de llegar al límite.
  const [supportMember, setSupportMember] = useState(false);
  useEffect(() => { setSupportMember(false); if (user) call.getMyUsage().then(u => { setUsage(u); if (u.usage) chats.setUsage(u.usage); setSupportMember(u.supportMember === true); }).catch(() => undefined); else { setUsage(null); chats.setUsage(null); } }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useSupportAlerts({ isAdmin, member: supportMember, uid: user?.uid ?? null });
  useEffect(() => { if (guest && (chats.guestLeft === null || demo)) call.getMyUsage().then(u => { if (typeof u.guestLeft === "number") chats.setGuestLeft(u.guestLeft); }).catch(() => undefined); }, [guest, demo]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadUsage = useCallback(async () => {
    if (!actor) { setUsage(null); return; }
    setUsageLoading(true); setUsageError("");
    try { const u = await call.getMyUsage(); setUsage(u); if (u.usage) chats.setUsage(u.usage); }
    catch (e) { setUsageError((e as Error).message || "No se pudo actualizar el uso."); }
    finally { setUsageLoading(false); }
  }, [actor, chats.setUsage]);
  const loadUsageRef = useRef(loadUsage); loadUsageRef.current = loadUsage;
  usePaymentAlerts(user && !guest ? user.uid : null, () => void loadUsageRef.current());
  useRandomReminders(ready);
  // Mon Rutinas: mientras Mon IA está abierta, el servidor corre las rutinas que ya tocan (también hay un cron diario).
  const routinesOn = can("routines") && (isAdmin || plan !== "free");
  useEffect(() => {
    if (!routinesOn || !user) return;
    const tick = () => void sys.routinesTick().then(r => r.ran.forEach(x => notify({ kind: "reply", title: "Mon Duet terminó una rutina", body: x.text.slice(0, 100), tab: "chat" }))).catch(() => undefined);
    const first = setTimeout(tick, 8000); const t = setInterval(tick, 5 * 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [routinesOn, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const openUsage = useCallback(() => { setUsageOpen(true); void loadUsage(); }, [loadUsage]);
  useEffect(() => { if (tab === "settings" || tab === "plans" || tab === "chat") loadUsage(); }, [tab, loadUsage]);

  /** Comandos con «/»: cambian la app en este dispositivo; nada se envía a la IA. Devuelve el texto del aviso. */
  function runCommand(name: string, arg: string): string {
    const a = arg.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const pick = <T extends string>(opts: readonly T[], label: string): T => { const v = opts.find(o => o === a); if (!v) throw new Error(`Escribe /${name} seguido de: ${opts.join(", ")}${label}.`); return v; };
    switch (name) {
      case "nuevo": chats.setActiveId(null); setAgent(null); setTab("chat"); return "Conversación nueva.";
      case "sandbox": setTab("sandbox"); return "";
      case "secreto": setSecretBox({ intent: { kind: "save", text: "", name: arg.trim().slice(0, 60) } }); return "";
      case "secretos": setSecretBox({ intent: arg.trim() ? { kind: "open", hint: arg.trim(), onlyIfSaved: false } : null }); return "";
      case "modelo": {
        const m = allowed.find(x => x.toLowerCase() === a) ?? allowed.find(x => x.toLowerCase().startsWith(a));
        if (!a || !m) throw new Error(`Modelos disponibles en tu plan: ${allowed.join(", ")}.`);
        setModel(m); return `Modelo: ${m}.`;
      }
      case "esfuerzo": { const e = pick(["bajo", "medio", "alto", "maximo"] as const, ""); if (!allowedEfforts.includes(e)) throw new Error(`El esfuerzo ${e} no está en tu plan. Puedes usar: ${allowedEfforts.join(", ")}.`); setEffort(e); return `Esfuerzo: ${e === "maximo" ? "máximo" : e}.`; }
      case "tema": { const t = pick(["claro", "oscuro", "auto"] as const, ""); setTheme(t === "claro" ? "light" : t === "oscuro" ? "dark" : "system"); return `Tema: ${t}.`; }
      case "color": { const c = pick(["mon", "cian", "violeta", "verde", "rosa", "naranja"] as const, ""); setPrefs({ accent: c }); return `Color: ${c}.`; }
      case "pelaje": { const f = pick(["blanco", "beige", "chocolate"] as const, ""); setPrefs({ fur: f }); return `Pelaje de los conejitos: ${f}.`; }
      case "letra": { const l = pick(["normal", "grande"] as const, ""); setPrefs({ size: l }); return `Letra ${l}.`; }
      case "diseno": { const f = pick(["clasico", "moderno", "suave", "aurora", "terminal"] as const, ""); setPrefs({ design: f }); return `Diseño ${f}.`; }
      case "fondo": { const f = pick(["futurista", "liso"] as const, ""); setPrefs({ fx: f === "liso" ? "off" : "on" }); return `Fondo ${f}.`; }
      case "pantalla": if (!fsSupported) throw new Error("Tu navegador no permite pantalla completa aquí."); toggleFs(); return fsOn ? "Saliste de pantalla completa." : "Pantalla completa.";
      case "navegador": openBrowser("panel"); return "";
      case "terminal": setTab("terminal"); return ""; case "code": setTab("code"); return ""; case "pics": setTab("pics"); return ""; case "stickys": setTab("stickys"); return "";
      case "juegos": setTab("games"); return ""; case "publicaciones": setTab("pubs"); return ""; case "planes": setTab("plans"); return ""; case "config": setTab("settings"); return "";
      case "uso": {
        const u = chats.usage;
        if (!user) return chats.guestLeft !== null ? `Sin cuenta te quedan ${chats.guestLeft} mensajes.` : "Sin cuenta tienes 15 mensajes. Inicia sesión para tener más.";
        if (!u) return "Aún no hay datos de uso. Envía un mensaje e inténtalo de nuevo.";
        return u.unlimited ? `Tu plan no tiene límite de mensajes. Hoy llevas ${u.day}.` : `Hoy: ${u.day} de ${u.perDay} · Esta semana: ${u.week} de ${u.perWeek} · Te quedan ${u.left}.`;
      }
      case "renombrar": if (!chats.activeId) throw new Error("Primero abre una conversación."); if (!arg) throw new Error("Escribe /renombrar seguido del título."); void chats.rename(chats.activeId, arg); return "Conversación renombrada.";
      case "borrar": if (!chats.activeId) throw new Error("No hay una conversación abierta."); if (confirm("¿Borrar esta conversación? No se puede deshacer.")) { void chats.remove(chats.activeId); return "Conversación borrada."; } return "";
    }
    throw new Error("Comando desconocido. Escribe /ayuda para ver la lista.");
  }

  async function doLogin() { try { setAuthError(null); await login(); } catch (e) { setAuthError(e); } }
  /** Demostración: entra sin cuenta (sesión de invitado) para probar todo. */
  async function startDemo() { try { setAuthError(null); await ensureUser(); } catch (e) { setAuthError(e); } }
  /** En las funciones: si la demostración está activa y aún no hay sesión, entra como invitado; si no, inicia sesión. */
  const loginOrDemo = () => { if (demo && !rawUser) void startDemo(); else void doLogin(); };
  const duetLocked = !isAdmin && plan === "free";
  const openDuet = () => {
    if (duetLocked) { setTab("plans"); notify({ kind: "info", title: "Mon Duet está en los planes Pro, Coding y Max", body: "Elige uno de esos planes para usar a tu asistente personal." }); return; }
    setAgent(MON_DUET_AGENT); chats.setActiveId(null); setTab("chat"); if (allowedEfforts.includes("alto")) setEffort("alto");
  };
  openDuetRef.current = openDuet;
  // Mon Duet proactivo: avisa en la campana cuando llega la hora de un pendiente (mientras Mon IA está abierta).
  useDuetReminders(actor?.uid ?? null, !duetLocked && aiMode === "cloud");
  const firstName = (user?.displayName ?? "").split(" ")[0];

  // ───── Mon Voz Total: lo que se dice en el modo voz maneja la app ─────
  const tabVisible = (t: Tab) => t === "flow" ? can("flow") || can("graph") : t === "spaces" ? can("spaces") : t === "store" ? can("extensions") : t === "pulse" ? can("pulse") : t === "lab" ? can("openLab") : t === "monGames" ? can("games") : (t === "videos" || t === "music") ? STUDIO_ON : true;
  const voiceCmdRef = useRef<(c: VoiceCmd) => Promise<VoiceCmdResult | null>>(async () => null);
  voiceCmdRef.current = async (c: VoiceCmd): Promise<VoiceCmdResult | null> => {
    const go = (t: Tab) => { setTab(t); setDrawer(false); };
    const tryCmd = (name: string, arg = ""): string => { try { return runCommand(name, arg); } catch (e) { return (e as Error).message; } };
    switch (c.kind) {
      case "tab": {
        const t = c.tab as Tab;
        if (!(t in TITLES)) return null;
        if (!tabVisible(t)) return { say: `${TITLES[t]} no está disponible en tu cuenta ahora.` };
        go(t); return { say: `Listo, abrí ${TITLES[t]}.`, minimize: t !== "chat" };
      }
      case "new": setAgent(null); chats.setActiveId(null); go("chat"); return { say: "Listo, empezamos una conversación nueva." };
      case "temp":
        if (!user) return { say: "Para el chat temporal inicia sesión primero." };
        setTempChat(c.on); if (chats.activeId) chats.setActiveId(null); go("chat");
        return { say: c.on ? "Listo, chat temporal. No se guarda en tu historial ni en tu memoria, y se borra al salir." : "Salimos del chat temporal." };
      case "duet":
        if (duetLocked) return { say: "Mon Duet está en los planes Pro, Coding y Max." };
        openDuet(); return { say: "Ahora hablas con Mon Duet, tu asistente personal." };
      case "routine":
        if (duetLocked || !can("routines")) return { say: "Las acciones programadas viven en Mon Duet, con los planes Pro, Coding y Max. Si quieres, te digo cómo activarlo." };
        openDuet(); return { say: "", send: c.text };
      case "theme": setTheme(c.value); return { say: c.value === "dark" ? "Listo, modo oscuro." : c.value === "light" ? "Listo, modo claro." : "Listo, uso el tema de tu dispositivo." };
      case "model": { const m = matchModel(allowed, c.name); if (!m) return { say: `No encontré ese modelo en tu plan. Tienes: ${allowed.join(", ")}.` }; setModel(m); return { say: `Listo, ahora uso ${m}.` }; }
      case "effort": return { say: tryCmd("esfuerzo", c.value) };
      case "font": setPrefs({ size: c.value }); return { say: c.value === "grande" ? "Listo, letra grande." : "Listo, letra normal." };
      case "fullscreen": return { say: tryCmd("pantalla") || "Listo." };
      case "lite": setLite(c.on); return { say: c.on ? "Activé Mon Ligero: respuestas cortas para internet lento." : "Apagué Mon Ligero." };
      case "usage": return { say: tryCmd("uso") };
      case "rename": return { say: tryCmd("renombrar", c.title) };
      case "delete": return { say: tryCmd("borrar") || "No la borré." };
      case "openChat": {
        const hit = bestChatMatch(chats.chats.filter(x => !x.temporary), c.query);
        if (!hit) return { say: `No encontré una conversación sobre ${c.query}.` };
        chats.setActiveId(hit.id); go("chat"); return { say: `Abrí «${hit.title}».` };
      }
      case "continue": if (!chats.activeId) return { say: "No hay una respuesta que continuar." }; void chats.cont(); return { say: "Sigo." };
      case "memory": go("settings"); return { say: can("memory") ? "Abrí Configuración: ahí está todo lo que recuerdo de ti y puedes borrar lo que quieras." : "La memoria no está activa en tu cuenta ahora.", minimize: true };
      case "palette": setPaletteOpen(true); return { say: "Abrí los comandos.", minimize: true };
      case "handoff": if (!user || !chats.activeId || activeChat?.temporary) return { say: "Primero abre una conversación guardada y te doy el código para seguirla en otro dispositivo." }; setHandoffQr(true); return { say: "Escanea el código con tu otro dispositivo y sigues ahí mismo.", minimize: true };
      case "wake": wakeOn(c.on); return { say: c.on ? "Listo. Con Mon IA abierta, di «Oye Mon» y te escucho." : "Apagué «Oye Mon»." };
      case "youtubeClipboard": {
        let clip = "";
        try { clip = await navigator.clipboard.readText(); } catch { return { say: "No pude leer lo que copiaste. Pega el enlace del video en el chat y te lo resumo." }; }
        const link = videoLinkHint(clip)?.url;
        if (!link) return { say: "No encontré un enlace de video copiado. Copia el enlace del video y vuelve a pedírmelo." };
        return { say: "", send: `${c.ask}: ${link}` };
      }
      case "create": {
        const t = c.tab as Tab;
        if (!tabVisible(t)) return { say: `${TITLES[t]} no está disponible en tu cuenta ahora.` };
        if (!actor) { loginOrDemo(); return { say: "Primero inicia sesión y lo hago." }; }
        // Crear imágenes, stickers y apps usa tu cuota normal; videos, música y 3D quedan escritos para que tú los confirmes.
        const run = t === "pics" || t === "stickys" || t === "code";
        requestPrefill(c.tab, c.text, run); go(t);
        const say = t === "pics" ? "Listo, ya estoy pintando la imagen en Mon Pics." : t === "stickys" ? "Listo, ya estoy haciendo tu sticker." : t === "code" ? "Abrí Mon Code. Si tienes un proyecto abierto, ya empecé; si no, crea uno y lo hago."
          : `Te dejé la idea escrita en ${TITLES[t]}. Toca Crear cuando quieras.`;
        return { say, minimize: true };
      }
      default: return null;
    }
  };
  // Atajos: Ctrl+Mayús+Espacio abre el modo voz; ?voz=1 o ?camara=1 (accesos directos del teléfono) lo abren al entrar.
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "Space") { e.preventDefault(); if (cloud) openVoice(); } };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  }, [cloud]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("voz") || sp.has("camara")) { openVoice({ camera: sp.has("camara") }); sp.delete("voz"); sp.delete("camara"); window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}${window.location.hash}`); }
    if (sp.has("compartido")) {
      sp.delete("compartido"); window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`);
      void readShared().then(r => { if (!r || (!r.text && !r.file)) return; chats.setActiveId(null); setTab("chat"); setTimeout(() => requestCompose(r.text, r.file), 50); notify({ kind: "info", title: "Listo para enviar", body: "Revisa lo que compartiste y mándalo a Mon IA." }); });
    }
    if (sp.has("nuevo")) { chats.setActiveId(null); setTab("chat"); sp.delete("nuevo"); window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // La app de Android abre ?vincular=<reto>: se quita de la dirección y se pide permiso a la persona.
  const [linkChallenge, setLinkChallenge] = useState(() => new URLSearchParams(window.location.search).get("vincular") ?? "");
  useEffect(() => { const sp = new URLSearchParams(window.location.search); if (sp.has("vincular")) { sp.delete("vincular"); window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`); } }, []);
  // Seguir en otro dispositivo: banner con lo que hacías en el otro, y QR para pasar esta conversación.
  const handoff = useHandoff(!!user && cloud, chats.activeId, activeChat?.title ?? "", !!activeChat?.temporary);
  const [handoffQr, setHandoffQr] = useState(false);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search); const c = sp.get("chat");
    if (c && /^[A-Za-z0-9]{10,30}$/.test(c)) { chats.setActiveId(c); setTab("chat"); sp.delete("chat"); window.history.replaceState(null, "", `${window.location.pathname}${sp.size ? `?${sp}` : ""}`); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // «Oye Mon»: con la app abierta y el modo voz cerrado, escucha la palabra para abrirlo (se activa en Configuración).
  useWakeWord(cloud && !voiceOpen && !!actor, () => openVoice());

  return <div className="app-shell">
    <Sidebar user={user} localMode={(aiMode === "computer" || aiMode === "phone")} tab={tab} setTab={setTab} open={drawer} close={() => setDrawer(false)}
      chats={chats.chats.filter(c => !c.temporary)} activeId={chats.activeId} onSelect={id => { setTempChat(false); chats.setActiveId(id); }} onNew={() => { setTempChat(false); chats.setActiveId(null); }}
      onRename={(id, t) => void chats.rename(id, t)} onDelete={id => void chats.remove(id)} onLogin={() => void doLogin()} onLogout={() => void logout()}
      onDuet={openDuet} duetLocked={duetLocked} duetActive={chatAgent?.id === MON_DUET_ID} onLeaveDuet={() => { setAgent(null); chats.setActiveId(null); setTab("chat"); }}
      extra={{ flow: can("flow") || can("graph"), spaces: can("spaces"), store: can("extensions"), pulse: can("pulse"), lab: can("openLab"), monGames: can("games") }} workingIds={chats.working.map(c => c.id)}/>
    <main className={`main on-${tab}`}>
      <header className="topbar">
        <button className="ghost menu-btn" onClick={() => setDrawer(true)} aria-label="Abrir menú"><Menu size={20}/></button>
        <div className="top-title"><span className={`status-dot${online ? "" : " off"}`}/> <b className="pixel top-brand">Mon IA</b> <span className="muted top-tab"><span className="top-sep">/ </span>{tab === "chat" && chatAgent?.id === MON_DUET_ID ? "Mon Duet" : TITLES[tab]}</span></div>
        <div className="top-actions">{!online && <span className="offline"><WifiOff size={14}/> Sin conexión</span>}
          <ActivityPill onOpenTab={openTab}/>
          <button className="ghost small hide-touch" onClick={() => setTab("terminal")} aria-label="Abrir Terminal local" title="Terminal local (MonLocal)"><Terminal size={16}/></button>
          {cloud && <button className="ghost small hide-touch" onClick={() => setPaletteOpen(true)} aria-label="Comandos (Ctrl+K)" title="Comandos (Ctrl+K)"><Command size={16}/></button>}
          {cloud && (features.rules.voice.on || isAdmin) && <button className={`ghost small top-voice${voiceOpen ? " on" : ""}`} onClick={() => voiceOpen ? setVoiceOpen(false) : openVoice()} aria-label={voiceOpen ? "Cerrar el modo voz" : "Hablar con Mon IA (modo voz)"} title="Hablar con Mon IA · Ctrl+Mayús+Espacio"><AudioLines size={16}/></button>}
          {demoGuest && <span className="demo-chip" title="Estás probando Mon IA sin cuenta">Demostración</span>}
          {actor && <UsageOrb usage={chats.usage} imageUsage={{ used: usage?.imagesToday, limit: usage?.imageLimit }} onClick={openUsage}/>}
          <NotificationBell notices={notices.notices} onOpenTab={openTab}/>
          <button className="ghost small" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} aria-label={resolvedTheme === "dark" ? "Modo claro" : "Modo oscuro"} title={resolvedTheme === "dark" ? "Modo claro" : "Modo oscuro"}>{resolvedTheme === "dark" ? <Sun size={16}/> : <Moon size={16}/>}</button>
          {fsSupported && !installed && <button className="ghost small" onClick={toggleFs} aria-label={fsOn ? "Salir de pantalla completa" : "Pantalla completa"} title={fsOn ? "Salir de pantalla completa" : "Pantalla completa"}>{fsOn ? <Minimize size={16}/> : <Maximize size={16}/>}</button>}</div>
      </header>
      <div id="vm-mini-slot"/>
      {isAdmin && <button className="admin-dot" aria-label="Acceso privado" onClick={() => setGate(adminRemembered(user?.uid) ? "panel" : "phrase")}/>}
      {!firebaseConfigured && <div className="notice"><Shield size={16}/> Firebase todavía no está configurado: sigue los pasos del README (archivo .env).</div>}
      {pub.maintenance.active && <div className="site-banner maint" role="status"><Wrench size={15}/><span>{pub.maintenance.message}{isAdmin ? " (como administrador puedes seguir usando Mon IA)" : ""}</span></div>}
      {pub.announcement.active && pub.announcement.text && hiddenNote !== pub.announcement.text && <div className={`site-banner ${pub.announcement.level}`} role="status"><Megaphone size={15}/><span>{pub.announcement.text}</span>
        <button className="ghost small" onClick={() => { localStorage.setItem("mon-hide-note", pub.announcement.text); setHiddenNote(pub.announcement.text); }} aria-label="Cerrar aviso">✕</button></div>}
      <NoticeBanners notices={notices.notices}/>
      {handoff.offer && handoff.offer.chatId !== chats.activeId && chats.chats.some(c => c.id === handoff.offer!.chatId) && <div className="site-banner info handoff-banner" role="status"><Sparkles size={15}/>
        <span>Ibas en «{handoff.offer.title || "una conversación"}» en {handoff.offer.label || "otro dispositivo"}.</span>
        <button className="primary small" onClick={() => { chats.setActiveId(handoff.offer!.chatId); setTab("chat"); handoff.dismiss(); }}>Seguir aquí</button>
        <button className="ghost small" onClick={handoff.dismiss} aria-label="Cerrar">✕</button></div>}
      {pres.active && pres.showBand && <PresentationBand p={pres} onOpen={() => setPresOpen(true)} onTry={demo && !rawUser ? () => void startDemo() : undefined}/>}
      {demo && !rawUser && ready && firebaseConfigured && !(pres.active && pres.showBand) && <div className="demo-banner" role="status"><Sparkles size={15}/><span>Modo demostración: puedes probar todo Mon IA sin crear una cuenta.</span><button className="primary small" onClick={() => void startDemo()}>Probar sin cuenta</button></div>}
      {authError ? <div className="top-error"><ErrorCard error={authError} onClose={() => setAuthError(null)} onLogin={() => void doLogin()}/></div> : null}
      {ready && KEEP.filter(k => visited.has(k)).map(k => <div key={`keep-${k}`} hidden={tab !== k} className={`view-anim keep-tab${k === "code" ? " code-workspace-view" : ""}`}>
        <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}>
          {k === "terminal" && <MonTerminal onAskMon={(task, workspace, shell) => { setTab("chat"); void chats.startNew(`Ayúdame a completar esta tarea usando mi terminal local.\nCarpeta de trabajo: ${workspace}\nShell disponible: ${shell}\nTarea: ${task}\n\nDame un plan breve y los comandos concretos compatibles con ${shell}. Explica qué hace cada comando, evita acciones destructivas y no afirmes haber ejecutado nada. Yo revisaré y autorizaré cada comando en MonLocal.`); }}/>}
          {k === "code" && <MonCode uid={actor?.uid ?? null} plan={plan} dark={resolvedTheme === "dark"} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "pics" && <MonPics uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "stickys" && <MonStickys uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {STUDIO_ON && k === "videos" && <MonStudio kind="video" uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {STUDIO_ON && k === "music" && <MonStudio kind="music" uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "model3d" && <Mon3D uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "mirror" && <CodemonMirror uid={actor?.uid ?? null} plan={plan} dark={resolvedTheme === "dark"} onLogin={loginOrDemo} onPlans={() => setTab("plans")} onOpenTab={openTab}/>}
          {k === "flow" && <MonFlow plan={plan} isAdmin={isAdmin} features={features} signedIn={!!actor && !guest} onLogin={loginOrDemo}/>}
          {k === "spaces" && <SpacesView uid={actor?.uid ?? null} signedIn={!!actor && !guest} plan={plan} onLogin={loginOrDemo}/>}
          {k === "lab" && <OpenLab plan={plan} signedIn={!!actor && !guest} onLogin={loginOrDemo}/>}
          {k === "board" && <MonBoard uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "dash" && <MonDashboards uid={actor?.uid ?? null} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "meet" && <MonMeet uid={actor && !guest ? actor.uid : null} onLogin={loginOrDemo} onPlans={() => setTab("plans")} onAsk={t => { setTab("chat"); void chats.startNew(t); }}/>}
          {k === "monGames" && <MonGames signedIn={!!actor && !guest} plan={plan} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "study" && <MonStudy signedIn={!!actor} onLogin={loginOrDemo} onPlans={() => setTab("plans")}/>}
          {k === "notes" && <MonNotes signedIn={!!actor} onLogin={loginOrDemo} onPlans={() => setTab("plans")} onAsk={text => { setTab("chat"); void chats.startNew(text); }}/>}
        </Suspense></div>)}
      {!ready ? <div className="content-view"><p className="muted">Cargando…</p></div> : !KEEP.includes(tab) && <div className="view-anim" key={tab}>
        {tab === "chat" && <ChatView uid={actor?.uid ?? null} workMode={workMode} setWorkMode={setWorkMode} projectContext={user?.uid ? projectContext : null} onGenerateImage={async prompt => { if (!actor) { if (demo && !rawUser) await startDemo(); else await doLogin(); return false; } const job = startJob({ kind: "pics", tab: "chat", title: `Imagen: ${clip(prompt, 50)}`, step: "Creando tu imagen" }); try { const result = await call.generatePicture(prompt, undefined, undefined, "Mon-2.4-Picture", chats.activeId ?? undefined, true); if (result.chatId) chats.setActiveId(result.chatId); void loadUsage(); job.done({ title: "Tu imagen está lista", body: prompt.slice(0, 90), onlyWhenAway: true }); return true; } catch (e) { chats.setError(e); job.fail({ title: "No se pudo crear tu imagen", body: describeError(e).message, onlyWhenAway: true }); return false; } finally { job.cancel(); } }} interactions={pub.interactions} suggestions={pub.suggestions} onAdminMon={() => { if (!isAdmin) return false; setGate(adminRemembered(user?.uid) ? "panel" : "phrase"); return true; }} onOpenInCode={(files, name) => { if (!actor) { loginOrDemo(); return; } void import("./lib/codeProjects").then(m => m.createProject(actor.uid, name || "Artefacto", files)).then(id => { publishActiveProject({ id, name: name || "Artefacto" }, actor.uid); setTab("code"); }).catch(e => setAuthError(e)); }} agent={chatAgent} onClearAgent={() => { setAgent(null); chats.setActiveId(null); }} duetChannel={activeChat?.duetChannelName} onOpenDuet={openDuet} onCommand={runCommand} usage={chats.usage} imageUsage={{ used: usage?.imagesToday, limit: usage?.imageLimit }}         onOpenUsage={openUsage} status={chats.status} isAdmin={isAdmin} signedIn={!!actor} guest={!actor && !(aiMode === "computer" || aiMode === "phone")} guestLeft={chats.guestLeft} canChat={firebaseConfigured || (aiMode === "computer" || aiMode === "phone")} localMode={(aiMode === "computer" || aiMode === "phone")} onLocalSetup={() => setLocalSetup(true)} onLeaveLocal={() => setAiMode("cloud")} localLabel={aiMode === "phone" ? "Modelo del teléfono" : "Modelo local"} plan={plan} effort={effort} setEffort={setEffort} model={activeModel} setModel={setModel} messages={chats.messages} streaming={chats.streaming}
          sending={chats.sending} error={chats.error} clearError={() => chats.setError(null)} onSend={async (t, f, img) => { if (await catchSecret(t, img)) return true; const ok = await chats.send(t, f, img); if (ok && sourcesOn) setSourcesOn(false); return ok; }} onRegenerate={() => void chats.regenerate()}
          onEdit={(id, t) => void chats.edit(id, t)} onContinue={() => void chats.cont()} onFix={(aiMode === "computer" || aiMode === "phone") ? undefined : (id, t) => void chats.fix(id, t)} chatLearns={chats.chats.find(c => c.id === chats.activeId)?.learns} humanActive={isTakeoverActive(chats.chats.find(c => c.id === chats.activeId)?.takeover, now)} onStop={chats.stop} chatId={chats.activeId} onLogin={loginOrDemo} onUpgrade={() => setTab("plans")}
          initial={`${greeting()}${firstName ? `, ${firstName}` : ""}`} modsUid={actor && !guest ? actor.uid : null}
          features={features} working={activeChat?.working} onStopBackground={() => chats.stopBackground()} sourcesOn={sourcesOn} setSourcesOn={setSourcesOn} lite={lite} onOpenTab={openTab}
          tempOn={tempChat || activeChat?.temporary === true} setTempOn={on => { setTempChat(on); if (on && chats.activeId) chats.setActiveId(null); }}
          onVoice={cloud && (features.rules.voice.on || isAdmin) ? () => openVoice() : undefined}
          onHandoff={user && cloud && chats.activeId && !activeChat?.temporary ? () => setHandoffQr(true) : undefined}/>}
        {tab === "sandbox" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><Sandbox uid={actor?.uid ?? null} plan={plan} onLogin={loginOrDemo}
          onUse={a => { setAgent(a); if (modelsForPlan(plan).includes(a.model)) setModel(a.model); if (effortsForPlan(plan).includes(a.effort as EffortId)) setEffort(a.effort as EffortId); chats.setActiveId(null); setTab("chat"); }}/></Suspense>}
        {tab === "arduino" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando laboratorio Arduino…</p></div>}><ArduinoLab dark={resolvedTheme === "dark"} aiMode={aiMode} model={activeModel} effort={effort}/></Suspense>}
        {tab === "dive" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><MonDiveView onVoice={cloud && (features.rules.voice.on || isAdmin) ? () => setVoiceOpen(true) : undefined}/></Suspense>}
        {tab === "pubs" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><PublicationsView signedIn={!!actor} isAdmin={isAdmin} onLogin={loginOrDemo}/></Suspense>}
        {tab === "games" && <GamesView signedIn={!!user} onLogin={() => void doLogin()}
          onAsk={prompt => { setTab("chat"); void chats.startNew(prompt); }}/>}
        {tab === "connectors" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><Connectors signedIn={!!actor && !guest} onLogin={loginOrDemo}/></Suspense>}
        {tab === "monlearns" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><MonlearnsView uid={actor?.uid ?? null} signedIn={!!actor && !guest} onLogin={loginOrDemo}/></Suspense>}
        {tab === "mods" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><ModsView uid={actor?.uid ?? null} signedIn={!!actor && !guest}/></Suspense>}
        {tab === "siteai" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><SiteAI signedIn={!!user} onLogin={loginOrDemo}/></Suspense>}
        {tab === "desk" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><MonDesk onOpenTab={openTab} onFloat={async () => { setFloatWin(await openFloatWindow()); }}/></Suspense>}
        {tab === "ads" && <AdsView user={user} guest={guest} onLogin={() => void doLogin()}/>}
        {tab === "store" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><StoreView uid={actor?.uid ?? null} signedIn={!!actor && !guest} onLogin={loginOrDemo} onOpenTab={openTab}/></Suspense>}
        {tab === "pulse" && <Suspense fallback={<div className="content-view"><p className="muted">Cargando…</p></div>}><PulseView signedIn={!!actor && !guest} onLogin={loginOrDemo}/></Suspense>}
        {tab === "plans" && <PlansView user={user} activePlan={plan} expires={profile?.planExpiresAt?.toMillis?.()} onLogin={() => void doLogin()} usage={usage} reloadUsage={loadUsage}/>}
        {tab === "settings" && <SettingsView user={user} profile={profile} theme={theme} setTheme={setTheme} prefs={prefs} setPrefs={setPrefs} usage={usage} reloadUsage={loadUsage} isAdmin={isAdmin} aiMode={aiMode} setAiMode={setAiMode}
          lite={lite} setLite={setLite} memoryOn={can("memory")} voiceOn={cloud && (features.rules.voice.on || isAdmin)} voiceCloud={can("voiceCloud")}/>}
      </div>}
    </main>
    {usageOpen && <UsagePanel usage={usage} summary={chats.usage} messages={chats.messages} streaming={chats.streaming} model={activeChat?.model || activeModel}
      loading={usageLoading} error={usageError} onRefresh={() => void loadUsage()} onClose={() => setUsageOpen(false)} onPlans={() => setTab("plans")}/>}
    <Toasts onOpenTab={openTab}/>
    {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} isAdmin={isAdmin} commands={features.commands} tabs={TITLES} visible={t => tabVisible(t as Tab)}
      onTab={t => openTab(t)} onNew={() => { setAgent(null); chats.setActiveId(null); setTab("chat"); }} onPrompt={t => { setTab("chat"); void chats.startNew(t); }}
      lite={lite} setLite={setLite} theme={resolvedTheme} toggleTheme={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} onDuet={openDuet} onVoice={cloud ? () => openVoice() : undefined}
      onAdmin={isAdmin ? () => setGate(adminRemembered(user?.uid) ? "panel" : "phrase") : undefined} onHandoff={user && chats.activeId && !activeChat?.temporary ? () => setHandoffQr(true) : undefined}/>}
    {handoffQr && chats.activeId && <div className="modal-wrap" onClick={() => setHandoffQr(false)}><div className="modal handoff-modal" role="dialog" aria-label="Seguir en otro dispositivo" onClick={e => e.stopPropagation()}>
      <b>Seguir en otro dispositivo</b>
      <p className="muted tiny">Escanea el código con tu otro teléfono o computadora (con la misma cuenta) y se abre esta conversación justo donde vas.</p>
      <img className="handoff-qr" alt="Código QR de esta conversación" src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg(handoffLink(chats.activeId), "M"))}`}/>
      <div className="row" style={{ gap: 8, justifyContent: "center" }}><button className="secondary small" onClick={() => void navigator.clipboard?.writeText(handoffLink(chats.activeId!))}>Copiar enlace</button><button className="ghost small" onClick={() => setHandoffQr(false)}>Cerrar</button></div>
    </div></div>}
    <MonBrowserWindow signedIn={!!actor && !guest} onLogin={loginOrDemo} onToChat={t => { setTab("chat"); setTimeout(() => window.dispatchEvent(new CustomEvent("mon-chat-prefill", { detail: t })), 60); }}/>
    {localSetup && <Suspense fallback={null}><LocalSetupDialog aiMode={aiMode} setAiMode={setAiMode} onClose={() => setLocalSetup(false)} onChat={() => { setLocalSetup(false); setTab("chat"); }} onOpenTab={t => { setLocalSetup(false); openTab(t); }}/></Suspense>}
    {secretBox && <Suspense fallback={null}><SecretVault intent={secretBox.intent} fromVoice={secretBox.fromVoice} signedIn={!!actor && !guest} onLogin={() => { setSecretBox(null); loginOrDemo(); }} onClose={() => setSecretBox(null)}/></Suspense>}
    {linkChallenge && <Suspense fallback={null}><PhoneLink challenge={linkChallenge} account={guest ? "" : user?.email ?? user?.displayName ?? (user ? "tu cuenta" : "")} onLogin={() => void doLogin()} onClose={() => setLinkChallenge("")}/></Suspense>}
    {voiceOpen && <Suspense fallback={null}><VoiceMode onClose={() => setVoiceOpen(false)} send={async (t, img) => { if (await catchSecret(t, img, true)) { setVoiceOpen(false); return true; } return chats.send(t, false, img); }} messages={chats.messages} sending={chats.sending} streaming={chats.streaming} status={chats.status} onStop={chats.stop} signedIn={!!actor} onLogin={loginOrDemo} cloudAllowed={can("voiceCloud")}
      onCommand={c => voiceCmdRef.current(c)} startMini={voiceStart.mini} startCamera={voiceStart.camera}/></Suspense>}
    <ModsLayer uid={actor && !guest ? actor.uid : null}/>
    {floatWin && <MonFloat win={floatWin} messages={chats.messages} streaming={chats.streaming} sending={chats.sending} onSend={t => chats.send(t)} onClose={() => setFloatWin(null)}/>}
    {pres.active && pres.showQrButton && !pres.showBand && !presOpen && <button className="pres-fab" onClick={() => setPresOpen(true)} aria-label="Mostrar el código QR para probar Mon IA"><QrCode size={18}/> Pruébalo</button>}
    {pres.active && presOpen && <PresentationScreen p={pres} onClose={() => setPresOpen(false)}/>}
    <Suspense fallback={null}>
      {gate === "phrase" && <AdminGate onOpen={() => { rememberAdmin(user?.uid); setGate("panel"); }} onClose={() => setGate("closed")}/>}
      {gate === "panel" && <AdminPanel initialTab={adminTab} onClose={() => { setGate("closed"); setAdminTab(undefined); }}/>}
    </Suspense>
  </div>;
}
