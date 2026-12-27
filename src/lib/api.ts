import { auth } from "./firebase";
import type { Attachment, DuetRepeat, DuetState, MyUsage, UsageSummary } from "./types";
import { readAiMode } from "./monLocal";
import { LOCAL_CANON_CONTEXT } from "./localCanon";

/** Error del servidor con el mismo formato que usaban las funciones de Firebase (code = "functions/<código>"). */
export class ApiError extends Error {
  constructor(public code: string, message: string, public details?: unknown) { super(message); this.name = "ApiError"; }
}
const toApiError = (e?: { code?: string; message?: string; details?: unknown }) =>
  new ApiError(`functions/${e?.code ?? "internal"}`, e?.message ?? "Ocurrió un error inesperado.", e?.details ?? undefined);

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
/** Falla de red del lado del navegador: distingue «sin internet» de «la solicitud no llegó» (antes ambas decían «revisa tu conexión»). */
const networkError = () => offline()
  ? new ApiError("functions/unavailable", "No hay conexión a internet. Revisa tu Wi-Fi o datos e inténtalo otra vez.", { kind: "offline" })
  : new ApiError("functions/unavailable", "La solicitud no llegó a Mon IA. Inténtalo otra vez; si sigue pasando, recarga la página.", { kind: "network" });

async function headers(stream = false): Promise<Record<string, string>> {
  const h: Record<string, string> = { "Content-Type": "application/json", Accept: stream ? "application/x-ndjson" : "application/json" };
  const user = auth?.currentUser;
  if (user) {
    // Renovar la sesión a veces falla un instante (cambio de red, teléfono que despierta): se reintenta antes de avisar.
    let token = "";
    for (let i = 0; i < 3 && !token; i++) {
      try { token = await user.getIdToken(); }
      catch (e) { if (i === 2) { if ((e as { code?: string }).code === "auth/network-request-failed") throw networkError(); throw e; } await wait(500 * (i + 1)); }
    }
    if (token) h.Authorization = `Bearer ${token}`;
  }
  return h;
}
/**
 * fetch con un reintento si la conexión ni siquiera se pudo abrir (falla rápida: red que cambia, servidor que despierta).
 * No se reintenta si ya pasó tiempo, porque la solicitud pudo haber llegado y se haría dos veces.
 */
async function send(url: string, init: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const t0 = Date.now();
    try { return await fetch(url, init); }
    catch (e) {
      if ((e as Error).name === "AbortError" || init.signal?.aborted) throw e;
      if (attempt === 0 && !offline() && Date.now() - t0 < 4000) { await wait(800); continue; }
      throw networkError();
    }
  }
}
/** Respuesta sin JSON (p. ej. la plataforma cortó una función que tardó demasiado). */
function httpError(status: number): ApiError {
  if (status === 504 || status === 502 || status === 503) return new ApiError("functions/unavailable", "El servidor tardó demasiado en responder. Inténtalo otra vez en un momento.", { kind: "server_busy" });
  if (status === 413) return new ApiError("functions/invalid-argument", "Lo que enviaste es demasiado grande. Prueba con un archivo más pequeño.");
  if (status === 404) return new ApiError("functions/not-found", "No se encontró esa acción. Recarga la página para usar la versión más reciente.");
  return new ApiError("functions/internal", "Ocurrió un error inesperado.");
}

/** Llama a una acción del servidor de Mon IA (carpeta api/ en Vercel). */
/** Acciones que envían contenido a un proveedor de IA en la nube: en modo local no se ejecutan. El resto (cuenta, panel) sí. */
const CLOUD_AI_ACTIONS = new Set(["chat", "monCode", "generatePicture", "transcribe", "appAI", "speak", "judge", "research", "browse", "deviceAI", "monCanvas"]);
export async function post<O>(name: string, data: unknown, signal?: AbortSignal): Promise<O> {
  if (CLOUD_AI_ACTIONS.has(name) && readAiMode() !== "cloud") throw new ApiError("functions/local-not-ready", "Esta acción requiere el modo Nube. No se enviará a un proveedor externo mientras estés en modo local.");
  const res = await send(`/api/${name}`, { method: "POST", headers: await headers(), body: JSON.stringify({ data }), signal });
  let body: { result?: O; error?: { code?: string; message?: string; details?: unknown } } | null = null;
  try { body = await res.json(); }
  catch (e) { if ((e as Error).name === "AbortError" || signal?.aborted) throw e; if (res.ok) throw networkError(); }
  if (body?.error) throw toApiError(body.error);
  if (!res.ok || !body) throw httpError(res.status);
  return body.result as O;
}
/** Compatibilidad con el código anterior: fn(name)(data) devuelve { data }. */
export type AutoZone = "providers" | "models" | "platform" | "monlocal";
function fn<I, O>(name: string) {
  return async (data: I) => ({ data: await post<O>(name, data) });
}

export interface AdItem { id: string; title: string; text: string; imageUrl: string; url: string; cta: string; status?: "pending" | "approved" | "rejected" | "suspended"; createdAtMs?: number; reviewNote?: string; uid?: string; ownerName?: string; ownerEmail?: string; views?: number; clicks?: number }
export interface JudgeResult { opinions: { id: string; name: string; text: string; score: number | null }[]; verdict: string; cost: number; usage?: UsageSummary }
export type MediaKind = "video" | "music";
export type PubKind = "app" | "video" | "pic" | "music";
export type SiteTool = "chat" | "code" | "pics";
export type SiteDisplay = "bubble" | "inline";
export type DeviceBoard = "esp32" | "esp8266" | "unor4wifi" | "usb";
export interface DeviceAi { id: string; name: string; board: DeviceBoard; paused: boolean; dailyCap: number; keyEnd: string; createdAtMs: number; lastUsedMs: number; usedToday: number }
export interface DeviceReply { text: string; actions: { name: string; value: number }[] }
/** Una página web con Mon IA («IA en tu página web»). La clave solo llega cuando el administrador la aprueba. */
export interface SiteAi { id: string; domain: string; name: string; tools: SiteTool[]; toolLabels: string[]; status: "pending" | "approved" | "rejected" | "revoked"; paused: boolean; display: SiteDisplay; dailyCap: number; note: string; reviewNote: string; createdAtMs: number; key: string; usedToday: number; /** Respuestas al día para cada persona. */ perVisitor?: number; /** Ese tope es aparte en cada parte de la página. */ perArea?: boolean; owner?: string; ownerName?: string; ownerEmail?: string }
export type AppCategory = "juego" | "app" | "web";
/** Una publicación de la galería (sin datos de quien la publicó, salvo su nombre). */
export interface PubItem { id: string; title: string; ownerName: string; at: number; cat?: AppCategory; v?: boolean; size?: number; mime?: string; mine: boolean; owner?: string; reports?: number; hidden?: boolean }
export type Score = { title: string; bpm: number; bars: number; tracks: { instrument: string; volume: number; loop: number; notes: number[][] }[] };
export interface ConnectorInfo { id: string; name: string; category: string; auth: "oauth" | "token" | "none"; description: string; tokenUrl: string | null; tokenSteps: string[];
  fields: { key: string; label: string; placeholder: string; secret: boolean }[]; actions: { id: string; label: string; write: boolean; params: { key: string; label: string; required: boolean }[] }[] }
export interface ConnectorsInfo { catalog: ConnectorInfo[]; oauthReady: Record<string, boolean>; connected: { id: string; account: string; connectedAtMs: number; needsReconnect: boolean; always?: boolean }[]; redirectUri?: string; setup?: Record<string, OAuthSetupField[]> }
export interface OAuthSetupField { name: string; label: string; url: string; steps: string[] }
export interface MediaJob { id: string; kind: MediaKind; mode?: "create" | "edit" | "image" | "remix"; status: "running" | "done" | "failed"; url: string | null; error: string | null; prompt: string; createdAtMs?: number }
export type VideoProvider = "veo" | "fal" | "runway";
export interface MediaStep { provider: VideoProvider; model: string }
export interface GeminiModel { id: string; name: string; methods: string[]; video: boolean; image: boolean; audio: boolean }
export interface MediaSettings { video: { enabled: boolean; provider: VideoProvider; veoModel: string; falModel: string; runwayModel: string; real?: boolean }; music: { enabled: boolean; falModel: string }; perDay: { guest: number; free: number; paid: number };
  videoChain: MediaStep[]; editChain: string[]; editEnabled: boolean; musicChain: string[]; imageChain: string[]; remixChain: string[]; tools: { model3d: string[]; judge: string[]; research: string[] } }
/** Cuenta bancaria donde el creador recibe las transferencias. */
export interface PayAccount { bank: string; kind: string; name: string; number: string; note: string }
export const call = {
  updateProfile: (d: { displayName?: string; username?: string; personal?: { on: boolean; nickname: string; work: string; about: string; style: string } }) => fn<typeof d, { ok: true }>("updateProfile")(d),
  deleteChat: (chatId: string) => fn<{ chatId: string }, { ok: true }>("deleteChat")({ chatId }),
  redeemPromoCode: (code: string) => fn<{ code: string }, { ok: true }>("redeemPromoCode")({ code }),
  getMyUsage: async () => (await fn<Record<string, never>, MyUsage>("getMyUsage")({})).data,
  githubRepos: () => post<{ repos: GithubRepo[]; account: string }>("codeGithub", { op: "repos" }),
  githubOpen: (repo: string, branch?: string) => post<{ repo: string; branch: string; sha: string; files: Record<string, string>; skipped: string[] }>("codeGithub", { op: "open", repo, ...(branch ? { branch } : {}) }),
  githubSave: (repo: string, branch: string, message: string, upserts: Record<string, string>, deletes: string[], expectSha?: string) => post<{ sha: string; url: string; branch: string }>("codeGithub", { op: "save", repo, branch, message, upserts, deletes, ...(expectSha ? { expectSha } : {}) }),
  githubCreate: (name: string, isPrivate: boolean, description: string, files?: Record<string, string>) => post<{ repo: GithubRepo; sha: string }>("codeGithub", { op: "create", name, private: isPrivate, description, ...(files ? { files } : {}) }),
  moncomProjects: () => post<{ projects: { name: string; url: string; production: string | null; createdAt: number }[]; account: string }>("codeMoncom", { op: "projects" }),
  moncomPublish: (project: string, files: Record<string, string>, production = true) => post<{ id: string; url: string; projectUrl: string; files: number }>("codeMoncom", { op: "publish", project, files, production }),
  mediaStart: (kind: MediaKind, prompt: string, vertical = false, extra?: { mode?: "edit" | "image" | "remix"; sourceId?: string; video?: string; image?: string; audio?: string }) => post<{ id: string; kind: MediaKind }>("mediaStart", { kind, prompt, vertical, ...(extra ?? {}) }),
  mediaStatus: (id: string) => post<MediaJob>("mediaStatus", { id }),
  myMedia: () => post<{ items: MediaJob[] }>("myMedia", {}),
  connectorsList: () => post<ConnectorsInfo>("connectorsList", {}),
  connectorConnect: (id: string, fields?: Record<string, string>) => post<{ id: string; account: string }>("connectorConnect", { id, fields }),
  connectorStart: (id: string) => post<{ url: string }>("connectorStart", { id }),
  connectorDisconnect: (id: string) => post<{ ok: boolean }>("connectorDisconnect", { id }),
  connectorRun: (data: { id?: string; action?: string; params?: Record<string, string>; from?: { chatId: string; messageId: string; index: number } }) => post<{ result: string }>("connectorRun", { ...data, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  adminMedia: () => post<{ settings: MediaSettings; keys: Record<string, { name: string; set: boolean }>; chat: Record<string, string[]>; images: Record<string, string[]>; gemini?: GeminiModel[] }>("adminMedia", {}),
  chatEdit: (chatId: string, op: "fix" | "learns", extra: { messageId?: string; text?: string; learns?: string[] }) => post<{ ok: true }>("chatEdit", { chatId, op, ...extra }),
  monlearnsList: (all = false) => post<{ learns: import("./monlearns").MonLearnInfo[] }>("monlearnsList", all ? { all: true } : {}),
  adminGeminiModels: () => post<{ models: GeminiModel[] }>("adminGeminiModels", {}),
  mediaOptions: () => post<{ realVideo: boolean; perDay: { guest: number; free: number; paid: number } }>("mediaOptions", {}),
  adminSetMedia: (settings: MediaSettings) => post<{ settings: MediaSettings }>("adminSetMedia", { settings }),
  studioCompose: (kind: "video" | "music", prompt: string, opts: { previous?: string; vertical?: boolean; scene?: string; images?: string[]; imageCount?: number; fileText?: string; fileName?: string; repairError?: string; voice?: boolean; seconds?: number } = {}) => post<{ code?: string; seconds?: number; score?: Score; sound?: { music?: Score | null; sfx?: { t: number; d: number; type: string; vol: number }[] } | null; voice?: { t: number; text: string; voice: string; audio: string; type: string }[]; voiceError?: string; usage?: UsageSummary }>("studioCompose", { kind, prompt, ...opts }),
  model3d: (prompt: string, previous?: string, image?: string) => post<{ code: string; usage?: UsageSummary }>("model3d", { prompt, previous, ...(image ? { image } : {}) }),
  judge: (question: string, model?: string) => post<JudgeResult>("judge", { question, model }),
  research: (question: string) => post<ResearchResult>("research", { question }),
  requestAd: (d: { title: string; text: string; imageUrl: string; url: string; cta: string }) => post<{ id: string }>("requestAd", d),
  myAds: () => post<{ ads: AdItem[] }>("myAds", {}),
  deleteMyAd: (id: string) => post<{ ok: true }>("deleteMyAd", { id }),
  adminAds: () => post<{ ads: AdItem[] }>("adminAds", {}),
  reviewAd: (id: string, status: AdItem["status"], note = "") => post<{ ok: true }>("reviewAd", { id, status, note }),
  publicAds: () => post<{ ads: AdItem[] }>("publicAds", {}),
  adEvent: (id: string, kind: "view" | "click") => post<{ ok: boolean }>("adEvent", { id, kind }),
  payInfo: () => post<{ account: PayAccount | null; amountQ?: number; code?: string; reference?: string }>("payInfo", {}),
  setPayReference: (reference: string) => post<{ ok: boolean }>("setPayReference", { reference }),
  adminSetPayAccount: (d: PayAccount) => post<{ ok: boolean }>("adminSetPayAccount", d),
  requestFamilyPlan: (d: { plan: string; memberAccounts: string[]; paymentReference: string }) => post<{ id: string }>("requestFamilyPlan", d),
  grantAdminRole: (uid: string) => fn<{ uid: string }, { ok: true }>("grantAdminRole")({ uid }),
  setAdmin: (d: { uid: string; admin: boolean }) => fn<typeof d, { ok: true }>("adminSetAdmin")(d),
  knowledge: {
    save: (d: { entry: unknown; isNew?: boolean; expectedVersion?: number; adminNotes?: string }) => post<{ id: string; version: number }>("adminKnowledgeSave", d),
    remove: (id: string) => post<{ ok: true }>("adminKnowledgeDelete", { id }),
    restoreVersion: (id: string, version: number) => post<{ id: string; version: number }>("adminKnowledgeRestore", { id, version }),
    restoreTrash: (trashId: string) => post<{ id: string; version: number }>("adminKnowledgeRestore", { trashId }),
    importEntries: (entries: unknown[], mode: "skip" | "overwrite") => post<{ created: number; updated: number; skipped: number; errors: string[] }>("adminKnowledgeImport", { entries, mode }),
    seed: () => post<{ created: number; updated: number; unchanged: number; review: string[]; reindexed: number; total: number }>("adminKnowledgeSeed", {}),
    categories: (extra: string[]) => post<{ ok: true }>("adminKnowledgeCategories", { extra }),
    addImage: (d: { entryId: string; data: string; caption?: string; replaceId?: string }) => post<{ imageId: string }>("adminKnowledgeImage", d),
    deleteImage: (imageId: string) => post<{ ok: true }>("adminKnowledgeImageDelete", { imageId }),
    decide: (d: { proposalId: string; decision: "approve" | "reject"; status?: string; entries?: unknown[] }) => post<{ ok: true; saved: string[] }>("adminKnowledgeDecide", d)
  },
  adminStatus: () => post<AdminStatus>("adminStatus", {}),
  adminSetSecret: (name: string, value: string) => post<{ ok: true }>("adminSetSecret", { name, value }),
  saveAgent: (d: { id?: string; agent: unknown }) => post<{ id: string }>("saveAgent", d),
  deleteAgent: (id: string) => post<{ ok: true }>("deleteAgent", { id }),
  speak: async (text: string, lang = "es") => post<{ audio: string; type: string }>("speak", { text, lang }),
  transcribe: async (audio: string, lang?: string) => (await fn<{ audio: string; lang?: string }, { text: string }>("transcribe")({ audio, ...(lang ? { lang } : {}) })).data,
  /** extra: formato de la imagen nueva y fotos de referencia (mismo personaje) al crear. */
  generatePicture: async (prompt: string, kind?: "sticker", photo?: { image: string; strength: number; mask?: string }, model?: string, chatId?: string, attachToChat = false, extra?: { aspect?: "square" | "vertical" | "horizontal"; refs?: string[] }) => (await fn<{ prompt: string; kind?: string; image?: string; strength?: number; mask?: string; model?: string; chatId?: string; attachToChat?: boolean; aspect?: string; refs?: string[] }, { id: string; chatId?: string }>("generatePicture")({ prompt, kind, model, ...(chatId ? { chatId } : {}), ...(attachToChat ? { attachToChat: true } : {}), ...(photo ?? {}), ...(extra?.aspect && extra.aspect !== "square" ? { aspect: extra.aspect } : {}), ...(extra?.refs?.length ? { refs: extra.refs.slice(0, 3) } : {}) })).data,
  savePicture: (image: string, prompt: string) => post<{ id: string }>("savePicture", { image, prompt }),
  publishApp: (d: { html: string; name: string; color?: string; display?: "standalone" | "fullscreen"; source?: string; icon192?: string; icon512?: string; iconMask?: string; aiModel?: string; aiDailyCap?: number; slug?: string; listed?: boolean; category?: AppCategory }) => post<{ id: string; url: string }>("publishApp", d),
  checkAppSlug: (slug: string, source?: string) => post<{ ok: boolean; reason?: "bad" | "taken"; suggestion?: string }>("checkAppSlug", { slug, ...(source ? { source } : {}) }),
  listPublications: (kind?: PubKind) => post<{ items: Partial<Record<PubKind, PubItem[]>> }>("listPublications", kind ? { kind } : {}),
  publishMedia: (d: { kind: "video"; title: string; size: number; mime: string; vertical?: boolean; thumb?: string } | { kind: "pic"; title: string; picId: string; thumb?: string } | { kind: "music"; title: string; score: Score }) => post<{ id: string; chunk?: number; chunks?: number }>("publishMedia", d),
  uploadPubChunk: (id: string, n: number, data: string) => post<{ ok: true }>("uploadPubChunk", { id, n, data }),
  finishPublish: (id: string) => post<{ id: string }>("finishPublish", { id }),
  getPubScore: (id: string) => post<{ score: Score }>("getPubScore", { id }),
  reportPublication: (kind: PubKind, id: string, reason: string) => post<{ ok: true }>("reportPublication", { kind, id, reason }),
  removePublication: (kind: PubKind, id: string) => post<{ ok: true }>("removePublication", { kind, id }),
  adminSetPubHidden: (kind: PubKind, id: string, hidden: boolean) => post<{ ok: true }>("adminSetPubHidden", { kind, id, hidden }),
  mySiteAi: () => post<{ sites: SiteAi[] }>("mySiteAi", {}),
  deviceAiCreate: (name: string, board: DeviceBoard) => post<{ id: string; key: string }>("deviceAiCreate", { name, board }),
  myDeviceAi: () => post<{ devices: DeviceAi[] }>("myDeviceAi", {}),
  deviceAiUpdate: (id: string, action: "pause" | "resume" | "delete" | "rotate" | "forget" | "settings", extra?: { name?: string; dailyCap?: number }) => post<{ ok: true; key?: string }>("deviceAiUpdate", { id, action, ...(extra ?? {}) }),
  deviceAI: (req: { id: string; text: string; sensors?: string; goal?: string; actions?: string; max?: number; ascii?: boolean }, signal?: AbortSignal) => post<DeviceReply>("deviceAI", req, signal),
  siteAiRequest: (d: { domain: string; name: string; tools: SiteTool[]; display: SiteDisplay; dailyCap: number; note: string }) => post<{ id: string }>("siteAiRequest", d),
  siteAiUpdate: (id: string, action: "pause" | "resume" | "delete" | "rotate" | "settings", extra?: { tools?: SiteTool[]; display?: SiteDisplay; dailyCap?: number }) => post<{ ok: true; key?: string }>("siteAiUpdate", { id, action, ...(extra ?? {}) }),
  adminSiteAi: () => post<{ sites: SiteAi[] }>("adminSiteAi", {}),
  adminReviewSiteAi: (id: string, status: "approved" | "rejected" | "revoked", note = "") => post<{ ok: true }>("adminReviewSiteAi", { id, status, note }),
  /** Modelo de la IA de un proyecto de Mon Code (lo que usa window.MonIA en la vista previa y al publicar). */
  codeAiModel: (projectId: string, model?: string) => post<{ model: string }>("codeAiModel", model === undefined ? { projectId } : { projectId, action: "set", model }),
  unpublishApp: (id: string) => post<{ ok: true }>("unpublishApp", { id }),
  /** Ejecuta un proyecto que no es web (o simula una placa) en el servidor de pruebas. No gasta mensajes del plan. */
  codeRun: (d: { lang: string; main: string; files: { path: string; content: string }[]; stdin: string }, signal?: AbortSignal) =>
    post<{ ok: boolean; stage: "compile" | "run"; exitCode: number | null; signal: string; timedOut: boolean; compileOutput: string; stdout: string; stderr: string; truncated: boolean; compiler: string; simulated: boolean }>("codeRun", d, signal),
  getPicsUsage: async () => (await fn<Record<string, never>, { perDay: number; used: number; enabled: boolean }>("getPicsUsage")({})).data,
  unlockAdmin: (phrase: string) => fn<{ phrase: string }, { ok: true }>("unlockAdmin")({ phrase }),
  seedProviders: () => fn<Record<string, never>, { ok: true }>("adminSeedProviders")({}),
  /** «Configurar todo por mí» del panel. undo vuelve a lo que había antes (Modelos Mon y Plataforma). */
  autoConfig: async (zone: AutoZone, undo = false) => (await fn<{ zone: AutoZone; undo: boolean }, { lines: string[] }>("adminAutoConfig")({ zone, undo })).data,
  verifyProvider: async (providerId: string) => (await fn<{ providerId: string }, { models: string[]; billingRecheck?: boolean }>("adminVerifyProvider")({ providerId })).data,
  setUserPlan: (d: { uid: string; plan: string; days: number }) => fn<typeof d, { ok: true }>("adminSetUserPlan")(d),
  setFamilyPlan: (d: { uid: string; plan: string; days: number }) => fn<typeof d, { ok: true }>("adminSetFamilyPlan")(d),
  setSuspended: (d: { uid: string; suspended: boolean }) => fn<typeof d, { ok: true }>("adminSetSuspended")(d),
  setUnlimited: (d: { uid: string; unlimited: boolean }) => fn<typeof d, { ok: true }>("adminSetUnlimited")(d),
  takeover: async (d: { uid: string; chatId: string; action: "start" | "heartbeat" | "end"; answerPending?: boolean }) =>
    (await fn<typeof d, { active: boolean; answered?: boolean; error?: string }>("adminTakeover")(d)).data,
  adminAddLibraryImage: (d: { name: string; data: string }) => fn<typeof d, { id: string }>("adminAddLibraryImage")(d),
  adminImageModels: async () => (await fn<Record<string, never>, ImageModelsInfo>("adminImageModels")({})).data,
  adminSetImageModels: async (d: { chains?: Record<ImageTask, string[]>; fluxSteps?: number; editSteps?: number; reset?: boolean }) =>
    (await fn<typeof d, { settings: ImageModelSettings }>("adminSetImageModels")(d)).data,
  adminTestImageModel: async (d: { model: string; task: ImageTask; prompt?: string; image?: string; mask?: string }) =>
    (await fn<typeof d, ImageTestResult>("adminTestImageModel")(d)).data,
  adminReply: (d: { uid: string; chatId: string; text: string; attachments?: Attachment[] }) => fn<typeof d, { messageId: string }>("adminReply")(d),
  supportRequest: (d: { area: string; chatId?: string; errorCode?: string; errorMessage?: string; note?: string }) => post<{ ok: true; id: string; repeat: boolean }>("supportRequest", d),
  supportPending: () => post<{ open: number; tickets: { id: string; name: string; area: string; errorMessage: string; note: string; lastAtMs: number; repeats: number }[] }>("supportPending", {}),
  supportUpdate: (d: { id: string; status: "open" | "resolved" }) => post<{ ok: true }>("supportUpdate", d),
  supportCompensate: (d: { ticketId?: string; uid?: string; plan: string; minutes: number }) => post<{ ok: true; untilMs: number }>("supportCompensate", d),
  duetState: () => post<DuetState>("duetState", {}),
  duetUpdate: (d: { op: "add" | "toggle" | "star" | "snooze" | "moveTask" | "deleteTask" | "deleteFact" | "clearDone" | "forgetAll" | "addChannel" | "renameChannel" | "deleteChannel"; id?: string; text?: string; dueMs?: number; channelId?: string; emoji?: string; important?: boolean; repeat?: DuetRepeat }) =>
    post<DuetState & { createdId?: string }>("duetUpdate", { ...d, tz: localTz() }),
  reviewPayment: (d: { requestId: string; decision: "confirmed" | "rejected"; approvedPlan?: string; amountReceivedQ?: number; note?: string }) =>
    fn<typeof d, { ok: true }>("reviewManualPayment")(d)
};

/** Canal de Mon Duet elegido para la conversación nueva (el servidor solo lo usa al crearla). */
function duetChannelFor(name: string, req: unknown): { duetChannel?: string } {
  const r = req as { agentId?: string; newChat?: boolean };
  if (name !== "chat" || r?.agentId !== "monDuet" || !r.newChat) return {};
  try { const c = localStorage.getItem("mon-duet-channel"); return c ? { duetChannel: c } : {}; } catch { return {}; }
}
/** Zona horaria del dispositivo (Mon Duet la usa para fechas y recordatorios). */
const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Guatemala"; } catch { return "America/Guatemala"; } };

export interface ChatRequest { action: "send" | "regenerate" | "edit" | "continue"; chatId: string; newChat?: boolean; /** Chat temporal (solo al crearlo). */ temporary?: boolean; text?: string; image?: string; messageId?: string; model: string; effort?: string; agentId?: string; messages?: { role: "user" | "assistant" | "system"; content: string }[]; /** Mon Sources: buscar en la web con fuentes. */ sources?: boolean; /** Mon Ligero: respuestas cortas. */ lite?: boolean; /** false = sin emojis. */ emojis?: boolean; /** Agente integrado en el chat; no ejecuta herramientas locales por sí mismo. */ workMode?: "app" | "tools" | "auto"; /** Proyecto de Mon Code activo; el servidor verifica propiedad. */ projectId?: string | null; /** Resultado de Mon Navegador que el chat debe usar. */ browseId?: string }

/**
 * «Respaldo en la nube» de los modos locales (solo si la persona lo activó en Configuración): cuando ningún motor
 * del dispositivo puede responder, contesta un modelo Mon en la nube con el mismo historial. Gasta un mensaje del plan.
 */
async function cloudBackup(chatId: string, system: string, history: { role: string; content: string }[], onDelta: (d: string) => void, signal?: AbortSignal, onStatus?: (s: string) => void) {
  if (!auth?.currentUser || auth.currentUser.isAnonymous) throw new ApiError("local/unavailable", "Lo local no pudo responder y el respaldo en la nube necesita que inicies sesión.");
  onStatus?.("Lo local no pudo: respondo con la nube (respaldo activado)");
  const messages = history.filter(m => m.role === "user" || m.role === "assistant").slice(-20).map(m => ({ role: m.role, content: String(m.content).slice(0, 8000) }));
  const res = await send("/api/appAI", { method: "POST", headers: await headers(true), body: JSON.stringify({ data: { model: "Mon-5.5", appName: "Mon IA", system: system.slice(0, 3000), messages, maxTokens: 1024 } }), signal });
  if (!res.ok || !res.body) { const body = await res.json().catch(() => null) as { error?: { code?: string; message?: string; details?: unknown } } | null; throw body?.error ? toApiError(body.error) : httpError(res.status); }
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ""; let answer = ""; let err: ApiError | null = null;
  const handle = (line: string) => { if (!line.trim()) return; let o: { chunk?: { delta?: string }; result?: { text?: string }; error?: { code?: string; message?: string; details?: unknown } }; try { o = JSON.parse(line); } catch { return; } if (o.chunk?.delta) { answer += o.chunk.delta; onDelta(o.chunk.delta); } if (o.error) err = toApiError(o.error); if (o.result?.text && !answer) { answer = o.result.text; onDelta(answer); } };
  for (;;) { const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i: number; while ((i = buf.indexOf("\n")) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); } }
  handle(buf);
  if (err) throw err;
  if (!answer.trim()) throw new ApiError("local/empty-response", "El respaldo en la nube no devolvió texto.");
  return { chatId, messageId: `backup-${Date.now()}`, provider: "Nube (respaldo)", model: "Mon-5.5", localAnswer: answer };
}

/** Llama al chat con streaming: el servidor envía líneas JSON { chunk: { delta } } y al final { result } o { error }. */
export async function streamChat(req: ChatRequest, onDelta: (d: string) => void, signal?: AbortSignal, onStatus?: (s: string) => void) {
  const mode = readAiMode();
  if (mode === "computer") {
    if (req.image) throw new ApiError("local/vision-unavailable", "Este modelo local no tiene una capacidad de visión verificada. Quita la imagen o cambia de modo manualmente.");
    const history = req.messages?.length ? req.messages : (req.text ? [{ role: "user" as const, content: req.text }] : []);
    if (!history.length) throw new ApiError("local/empty-message", "No hay mensajes para enviar al modelo local.");
    const question = [...history].reverse().find(m => m.role === "user")?.content ?? "";
    const localSystem = (canon: string) => `Eres Mon IA, asistente de Clan Peluche. Estás ejecutándote localmente en el dispositivo. No afirmes que has consultado Firestore, la enciclopedia remota ni proveedores externos. No cambies automáticamente a servicios en la nube. Responde en español por defecto.\n\n${canon}\n\nEste extracto es una copia offline limitada; si preguntan por información de Clan Peluche que no aparece aquí, di que no está disponible en el contexto local. No inventes ni extrapoles.`;
    const system = localSystem(LOCAL_CANON_CONTEXT);
    const messages = [{ role: "system" as const, content: system }, ...history.filter(m => m.role !== "system")];
    const [{ computerChat, readCloudBackup, ENGINE_NAMES }, { canonFor }] = await Promise.all([import("./localEngines"), import("./phoneLocal")]);
    try {
      const r = await computerChat(messages, onDelta, signal, onStatus, localSystem(canonFor(LOCAL_CANON_CONTEXT, question, 800)));
      return { chatId: req.chatId, messageId: `local-${Date.now()}`, provider: `${ENGINE_NAMES[r.engine]} (local)`, model: r.model, localAnswer: r.answer };
    } catch (e) {
      if ((e as Error).name === "AbortError" || signal?.aborted) throw e;
      if (readCloudBackup()) return cloudBackup(req.chatId, system, history, onDelta, signal, onStatus);
      throw new ApiError("local/unavailable", `${(e as Error).message}\n\nAbre MonLocal, Ollama o LM Studio, o descarga un modelo en el navegador en Configuración → Modos de IA. La conversación no se envió a la nube.`);
    }
  }
  if (mode === "phone") {
    if (req.image) throw new ApiError("local/vision-unavailable", "El modelo del teléfono no puede ver imágenes. Quita la imagen o cambia a modo Nube.");
    const { readPhoneModel, phoneModelById, phoneChat, canonFor } = await import("./phoneLocal");
    const pm = phoneModelById(readPhoneModel());
    const history = req.messages?.length ? req.messages : (req.text ? [{ role: "user" as const, content: req.text }] : []);
    if (!pm) {
      const { readCloudBackup } = await import("./localEngines");
      if (readCloudBackup() && history.length) return cloudBackup(req.chatId, "Eres Mon IA, asistente de Clan Peluche. Responde en español, claro y breve.", history, onDelta, signal, onStatus);
      throw new ApiError("local/model-not-selected", "Descarga y elige un modelo en Configuración → Modos de IA → Local Teléfono.");
    }
    if (!history.length) throw new ApiError("local/empty-message", "No hay mensajes para enviar al modelo del teléfono.");
    const question = [...history].reverse().find(m => m.role === "user")?.content ?? "";
    const system = `Eres Mon IA, asistente de Clan Peluche, funcionando sin Internet dentro de este teléfono. Responde en español, claro y breve. No digas que consultaste Internet ni la enciclopedia completa.\n\n${canonFor(LOCAL_CANON_CONTEXT, question)}\n\nEste es un extracto offline; si preguntan algo de Clan Peluche que no aparece aquí, di que no lo tienes en el modo local. No inventes.`;
    let answer: string;
    try { answer = await phoneChat(system, history.filter(m => m.role !== "system") as { role: "user" | "assistant"; content: string }[], onDelta, signal, onStatus); }
    catch (e) {
      if ((e as Error).name === "AbortError" || signal?.aborted) throw e;
      const { readCloudBackup } = await import("./localEngines");
      if (readCloudBackup()) return cloudBackup(req.chatId, system, history, onDelta, signal, onStatus);
      throw new ApiError("local/inference-failed", (e as Error).message?.startsWith("Primero") || (e as Error).message?.startsWith("Elige") ? (e as Error).message : "El modelo del teléfono no pudo responder (puede faltar memoria). Prueba un modelo más pequeño o cierra otras apps.");
    }
    if (!answer.trim()) throw new ApiError("local/empty-response", "El modelo del teléfono terminó sin devolver texto.");
    return { chatId: req.chatId, messageId: `phone-${Date.now()}`, provider: "Teléfono (sin Internet)", model: pm.name, localAnswer: answer };
  }
  if (mode !== "cloud") throw new ApiError("local/mode-unavailable", "Arduino Local es un laboratorio de desarrollo, no un proveedor de chat. Cambia de modo manualmente para conversar.");
  // Mon Navegador: si la persona lo activó para este mensaje, primero navega y luego el chat responde con lo que vio.
  if ((req.action === "send" || req.action === "edit") && req.text) {
    const { takeBrowseNext, browseForChat } = await import("./monBrowser");
    if (takeBrowseNext()) {
      const id = await browseForChat(req.text, req.model, signal, onStatus);
      if (id) req = { ...req, browseId: id };
    }
  }
  return streamCall<{ chatId: string; messageId: string; provider: string; model: string; pending?: boolean; guestLeft?: number; proposalId?: string; usage?: UsageSummary }>("chat", req, onDelta, signal, onStatus);
}

/** Acción con streaming que entrega cada trozo tal cual (Mon Navegador manda pasos y capturas, no solo texto). */
export async function streamEvents<Final>(name: string, req: unknown, onChunk: (chunk: Record<string, unknown>) => void, signal?: AbortSignal): Promise<Final> {
  if (CLOUD_AI_ACTIONS.has(name) && readAiMode() !== "cloud") throw new ApiError("functions/local-not-ready", "Esta acción requiere el modo Nube. No se enviará a un proveedor externo mientras estés en modo local.");
  const res = await send(`/api/${name}`, { method: "POST", headers: await headers(true), body: JSON.stringify({ data: { ...(req as object), tz: localTz() } }), signal });
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null) as { error?: { code?: string; message?: string; details?: unknown } } | null;
    throw body?.error ? toApiError(body.error) : httpError(res.status);
  }
  const reader = res.body.getReader(); const decoder = new TextDecoder(); let buffer = ""; let final: Final | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    let msg: { chunk?: Record<string, unknown>; result?: Final; error?: { code?: string; message?: string; details?: unknown } };
    try { msg = JSON.parse(line); } catch { return; }
    if (msg.chunk) onChunk(msg.chunk);
    if (msg.error) throw toApiError(msg.error);
    if (msg.result) final = msg.result;
  };
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try { chunk = await reader.read(); }
    catch (e) { if ((e as Error).name === "AbortError" || signal?.aborted) throw e; throw new ApiError("functions/unavailable", "Se cortó la conexión con el navegador de Mon.", { kind: "partial" }); }
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    let i: number;
    while ((i = buffer.indexOf("\n")) >= 0) { const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); handle(line); }
  }
  handle(buffer);
  if (!final) throw new ApiError("functions/unavailable", "El navegador de Mon no terminó. Inténtalo otra vez.", { kind: "partial" });
  return final;
}

/** Igual que streamChat, para cualquier acción con streaming (p. ej. Mon Code). */
export async function streamCall<Final>(name: string, req: unknown, onDelta: (d: string) => void, signal?: AbortSignal, onStatus?: (s: string) => void): Promise<Final> {
  if (CLOUD_AI_ACTIONS.has(name) && readAiMode() !== "cloud") throw new ApiError("functions/local-not-ready", "Esta acción requiere el modo Nube. No se enviará a un proveedor externo mientras estés en modo local.");
  const res = await send(`/api/${name}`, { method: "POST", headers: await headers(true), body: JSON.stringify({ data: { ...(req as object), tz: localTz(), ...duetChannelFor(name, req) } }), signal });
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null) as { error?: { code?: string; message?: string; details?: unknown } } | null;
    throw body?.error ? toApiError(body.error) : httpError(res.status);
  }
  const reader = res.body.getReader(); const decoder = new TextDecoder();
  let buffer = ""; let final: Final | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    let parsed: unknown;
    try { parsed = JSON.parse(line); } catch { return; } // una línea rota (corte de la plataforma) no debe tumbar la respuesta
    const msg = parsed as { chunk?: { delta?: string; status?: string }; result?: Final; error?: { code?: string; message?: string; details?: unknown } };
    if (msg.chunk?.status) onStatus?.(msg.chunk.status);
    if (msg.chunk?.delta) onDelta(msg.chunk.delta);
    if (msg.error) throw toApiError(msg.error);
    if (msg.result) final = msg.result;
  };
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try { chunk = await reader.read(); }
    catch (e) {
      if ((e as Error).name === "AbortError" || signal?.aborted) throw e;
      throw new ApiError("functions/unavailable", offline() ? "Se perdió la conexión a internet mientras Mon IA respondía. Puedes regenerar la respuesta." : "La respuesta se cortó en el camino. Puedes regenerarla.", { kind: "partial" });
    }
    const { done, value } = chunk;
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let i: number;
    while ((i = buffer.indexOf("\n")) >= 0) { const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); handle(line); }
  }
  handle(buffer);
  if (!final) throw new ApiError("functions/unavailable", "La respuesta se cortó. Puedes regenerarla.", { kind: "partial" });
  return final as Final;
}

export interface AdminStatus {
  isOwner: boolean; time: string;
  env: { FIREBASE_SERVICE_ACCOUNT: boolean; MON_ADMIN_BOOTSTRAP_UID: number; MON_ADMIN_PHRASE: "vercel" | "panel" | "none" };
  secrets: { name: string; label: string; help: string; url: string; steps?: string[]; source: "vercel" | "panel" | "none"; masked: string }[];
  providers: { id: string; name: string; enabled: boolean; status: string; models: number; hasKey: boolean }[];
  models: { total: number; missing: string[] }; images: boolean; counts: { users: number; apps: number };
}
export type ErrorAction = "login" | "plans" | "retry" | "settings";
export interface ErrorInfo { title: string; message: string; detail: string; action?: ErrorAction; tone: "warn" | "error" | "info" }

/**
 * Error para mostrar a clientes: título y mensaje sencillos, y los datos técnicos aparte (en letra pequeña).
 * Acepta también un texto simple.
 */
let adminView = false;
/** El administrador ve los datos técnicos completos (proveedores y modelos reales); el público solo «modelos Mon». */
export function setAdminView(v: boolean) { adminView = v; }
/** Palabras de configuración interna: si un mensaje del servidor las trae, el público ve un texto amable en su lugar. */
const TECH_TXT = /\b(alias|proveedor(es)?|secreto|panel|administrador|admin|firebase|firestore|api|http|endpoint|token|multimodal|cuota global|DISABLED)\b/i;
const friendly = (msg: string | undefined, fallback: string) => (msg && !(!adminView && (TECH_TXT.test(msg) || VENDOR_TXT.test(msg))) ? msg : fallback);
const VENDOR_TXT = /\b(google veo|veo ?\d|runway|fal(\.ai)?|gemini|omni flash|lyria|openai|chatgpt|anthropic|claude|groq|whisper|cerebras|openrouter|mistral|cloudflare|workers ai|hugging ?face|pollinations|llama|qwen|deepseek|flux)\b|\b[A-Z][A-Z0-9_]{2,}_(KEY|TOKEN|ID|SECRET)\b/i;

export function describeError(e: unknown): ErrorInfo {
  if (typeof e === "string") return { title: "Algo no salió bien", message: e, detail: "", tone: "error" };
  const err = (e ?? {}) as Partial<ApiError> & { message?: string; code?: string };
  const code = err.code ?? "desconocido";
  const d = (err.details ?? {}) as { label?: string; kind?: string; retryAtMs?: number | null; skipped?: string[]; model?: string; status?: number; area?: string; detail?: string; providerCode?: string };
  const pub = !adminView;
  // Si se puede reintentar hoy, basta la hora («9:42 p. m.»); si es otro día, también la fecha.
  const sameDay = d.retryAtMs ? new Date(d.retryAtMs).toDateString() === new Date().toDateString() : false;
  const at = d.retryAtMs ? new Date(d.retryAtMs).toLocaleString("es-GT", sameDay ? { timeStyle: "short" } : { dateStyle: "short", timeStyle: "short" }) : "";
  const tech = [`Código: ${code.replace(/^functions\//, "")}`, d.kind && `tipo: ${d.kind}`, !pub && d.model && `modelo: ${d.model}`,
    !pub && d.skipped?.length && `proveedores: ${d.skipped.join("; ")}`, !pub && d.providerCode && `proveedor: ${d.providerCode}`, !pub && d.status && `HTTP: ${d.status}`, !pub && d.detail && `detalle: ${d.detail}`, at && `reintento: ${at}`, err.message && !(pub && VENDOR_TXT.test(err.message)) && `mensaje: ${err.message}`,
    new Date().toLocaleTimeString("es-GT")].filter(Boolean).join(" · ");
  const r = (title: string, message: string, tone: ErrorInfo["tone"] = "error", action?: ErrorAction): ErrorInfo => ({ title, message, detail: tech, action, tone });
  switch (d.kind) {
    case "user_limit": return r("Llegaste a tu límite de mensajes", `${at ? `Podrás seguir a partir de ${at}. ` : ""}Con un plan mayor tienes muchos más mensajes.`, "warn", "plans");
    case "guest_limit": return r("Se acabaron tus mensajes gratis", "Inicia sesión con Google (es gratis) para seguir chateando y guardar tus conversaciones.", "info", "login");
    case "image_limit": return r("Ya creaste tus imágenes de hoy", `${at ? `Se renuevan ${at}. ` : ""}Con un plan mayor puedes crear más imágenes al día.`, "warn", "plans");
    case "providers": return d.area === "pics" || d.skipped?.some(x => x.startsWith("cloudflare"))
      ? r("Mon Pics no pudo crear la imagen", `Los modelos de imagen no respondieron ahora. Inténtalo de nuevo ${at ? `después de ${at}` : "en un momento"}.`, "warn", "retry")
      : r("Mon IA está muy ocupada ahora", `Mucha gente está usando Mon IA en este momento y no pudimos responderte. Pulsa «Reintentar» ${at ? `después de ${at}` : "en un minuto"}; tu mensaje sigue escrito.`, "warn", "retry");
    case "other_busy": return r(`${d.label ?? d.model ?? "Este modelo"} no pudo responder ahora`, `Está muy ocupado en este momento. Pulsa «Reintentar» en un rato o elige un modelo Mon, que siempre tiene respaldo.`, "warn", "retry");
    case "other_limit": return r(`${d.label ?? d.model ?? "Este modelo"} ya se usó mucho hoy`, `Vuelve a estar disponible ${at ? `a partir de ${at}` : "mañana"}. Mientras tanto, elige un modelo Mon.`, "warn");
    case "other_user_limit": return r(`Ya usaste mucho ${d.label ?? d.model ?? "este modelo"} hoy`, `Podrás usarlo otra vez ${at ? `a partir de ${at}` : "mañana"}. Mientras tanto, elige un modelo Mon.`, "info");
    case "providers_unconfigured": return r("Este modelo no está disponible ahora", pub ? "Elige otro modelo en el selector y vuelve a intentarlo." : "Sus proveedores no están bien configurados. Elige otro modelo en el selector. (Administrador: revisa la pestaña «Proveedores IA» y «Modelos Mon»; abajo verás el motivo.)", "warn");
    case "images_retired": return r("La edición de fotos no está disponible ahora", pub ? "Estamos actualizando los modelos de Mon Pics. Vuelve a intentarlo más tarde." : "Cloudflare retiró los modelos de imagen que tiene configurados Mon Pics. (Administrador: en la pestaña de Mon Pics pulsa «Restaurar modelos normales» o elige FLUX.2 klein.)", "warn");
    case "images_paid_plan": return r("La edición de fotos no está disponible ahora", pub ? "Estamos actualizando los modelos de Mon Pics. Vuelve a intentarlo más tarde." : "Los modelos de imagen elegidos necesitan el plan de pago de Cloudflare. (Administrador: elige otro modelo en la pestaña de Mon Pics.)", "warn");
    case "images_forbidden": return r("Mon Pics no está disponible ahora", pub ? "Estamos preparando la creación de imágenes. Vuelve a intentarlo más tarde." : "La clave de imágenes no tiene permiso. (Administrador: en Cloudflare la clave debe tener el permiso «Workers AI» y el ID de cuenta debe ser el correcto.)", "warn");
    case "images_quota": return r("Mon Pics llegó a su límite gratis de hoy", `Todas las personas que usan Mon IA comparten las imágenes gratis del día. ${at ? `Vuelven ${at}.` : "Vuelven mañana."}`, "warn");
    case "image_too_big": return r("La imagen salió demasiado grande", err.message ?? "Prueba otra vez o con otro modelo.", "warn", "retry");
    case "vision_unconfigured": return r("Este modelo no puede ver imágenes ahora", "Elige otro modelo en el selector o envía tu mensaje sin la imagen.", "warn");
    case "model_unconfigured": return r("Este modelo no está disponible ahora", "Elige otro modelo en el selector y vuelve a intentarlo.", "warn");
    case "images_unconfigured": return r("Mon Pics no está disponible ahora", "Estamos preparando la creación de imágenes. Vuelve a intentarlo más tarde.", "info");
    case "plan_required": return r("Esto es de un plan superior", err.message ?? "Mejora tu plan para usarlo.", "info", "plans");
    case "login_required": return r("Inicia sesión para continuar", err.message ?? "Necesitas una cuenta para usar esto.", "info", "login");
    case "partial": return r("La respuesta se cortó", err.message && !(pub && VENDOR_TXT.test(err.message)) ? err.message : "La respuesta se interrumpió a la mitad. Puedes volver a pedirla.", "warn", "retry");
    case "offline": return r("Sin conexión a internet", "Revisa tu Wi-Fi o datos móviles e inténtalo otra vez.", "warn", "retry");
    case "network": return r("No se pudo contactar con Mon IA", "Tu internet parece funcionar, pero la solicitud no llegó. Inténtalo otra vez; si sigue pasando, recarga la página.", "warn", "retry");
    case "server_busy": return r("Mon IA tardó demasiado", "El servidor no respondió a tiempo. Inténtalo otra vez en un momento.", "warn", "retry");
    case "maintenance": return r("Mon IA está en mantenimiento", err.message ?? "Vuelve en unos minutos.", "info");
    case "feature_off": return r("Esta función está pausada", err.message ?? "El administrador la desactivó por ahora.", "info");
    case "owner_only": return r("Solo el propietario", err.message ?? "Esto solo lo puede hacer el creador de Mon IA.", "info");
    case "media_balance": case "media_key": return r(pub ? "Esta sección no está disponible ahora" : "Falta saldo o la clave falló", pub ? "Estamos preparando la creación de videos y música. Vuelve a intentarlo más tarde. No se gastó tu intento." : err.message ?? "", "warn");
    case "gemini_key_missing": return r("Mon Pulse necesita configuración", pub ? "La búsqueda de actualidad está temporalmente sin configurar. El administrador debe habilitar el servicio de búsqueda." : "Falta GEMINI_API_KEY. Configúrala en el panel de Proveedores IA o en los secretos del servidor; no la pongas en VITE_* ni en .env.production.", "warn");
    case "gemini_auth": return r("La búsqueda de Gemini no tiene permiso", pub ? "El servicio de búsqueda está temporalmente indisponible. El equipo de Mon IA debe revisar su configuración." : "Google rechazó la clave o la API no está habilitada para el proyecto. Revisa la clave, el acceso a Gemini API y la facturación.", "warn", "retry");
    case "search_quota": return r("Se alcanzó el límite diario de búsquedas", "Mon Pulse podrá volver a buscar cuando se renueve la cuota global.", "warn");
    case "search_provider_rate": return r("Google está limitando las búsquedas", "Espera unos minutos y vuelve a intentarlo. No se gastó tu mensaje.", "warn", "retry");
    case "search_provider": case "search_model_unavailable": return r("Mon Pulse no pudo conectarse a la búsqueda", pub ? "El servicio de actualidad está temporalmente indisponible. Inténtalo más tarde." : "Revisa el modelo de búsqueda configurado en Plataforma y el acceso a Google Gemini.", "warn", "retry");
    case "search_no_results": return r("No encontramos resultados recientes", "Prueba con un tema más específico o con otras palabras.", "info");
    case "image_rejected": return r("No se pudo crear esa imagen", err.message ?? "Prueba describiéndola de otra forma.", "warn");
  }
  if (code.startsWith("auth/")) {
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return r("Se cerró la ventana de Google", "Vuelve a pulsar «Continuar con Google» y elige tu cuenta.", "info", "login");
    if (code === "auth/popup-blocked") return r("El navegador bloqueó la ventana", "Permite las ventanas emergentes para esta página y vuelve a intentarlo.", "warn", "login");
    if (code === "auth/network-request-failed") return r("Sin conexión", "Revisa tu internet e inténtalo otra vez.", "warn", "retry");
    if (code === "auth/admin-restricted-operation" || code === "auth/operation-not-allowed") return r("El chat sin cuenta no está disponible", "Inicia sesión con Google para chatear.", "info", "login");
    return r("No se pudo iniciar sesión", "Inténtalo de nuevo en un momento.", "error", "login");
  }
  switch (code.replace(/^functions\//, "")) {
    case "unauthenticated": return r("Tu sesión terminó", "Vuelve a iniciar sesión para continuar.", "info", "login");
    case "permission-denied": return r("No tienes acceso a esto", friendly(err.message, "Tu cuenta no puede hacer esta acción."), "warn");
    case "invalid-argument": case "failed-precondition": case "already-exists": case "not-found":
      return r("No se pudo completar", friendly(err.message, "Esto no está disponible en este momento. Inténtalo otra vez en un rato."), "warn", "retry");
    // «unavailable» del servidor casi nunca es tu internet: es un modelo o servicio que no respondió a tiempo.
    case "unavailable": return r("Mon IA no pudo responder ahora", err.message && !(pub && VENDOR_TXT.test(err.message)) ? err.message : "Los modelos Mon no respondieron a tiempo. Inténtalo otra vez en un momento.", "warn", "retry");
    case "aborted": return r("No se pudo terminar", err.message ?? "Vuelve a intentarlo en un momento.", "warn", "retry");
    case "resource-exhausted": return r("Se alcanzó un límite", friendly(err.message, "Inténtalo de nuevo en unos minutos."), "warn", "retry");
    case "internal": return r("Algo falló de nuestro lado", "No es tu culpa. Inténtalo otra vez en un momento.", "error", "retry");
  }
  return r("Algo no salió bien", "Inténtalo otra vez en un momento.", "error", "retry");
}

/** Convierte un error del servidor en un mensaje claro en español. */
export function explainError(e: unknown): string {
  const err = e as Partial<ApiError> & { message?: string };
  const d = (err.details ?? {}) as { kind?: string; retryAtMs?: number | null };
  const when = d.retryAtMs ? ` Podrás volver a intentarlo hacia las ${new Date(d.retryAtMs).toLocaleString("es-GT", { dateStyle: "short", timeStyle: "short" })}.` : "";
  if (err.code === "functions/local-not-ready") return "El modo local está seleccionado, pero todavía no está conectado. En Configuración → Modos de IA, selecciona Nube para seguir usando Mon IA.";
  if (err.code === "auth/admin-restricted-operation" || err.code === "auth/operation-not-allowed") return adminView ? "El chat sin cuenta todavía no está activado (Firebase → Authentication → Método de acceso → Anónimo). Mientras, inicia sesión con Google." : "El chat sin cuenta no está disponible ahora. Inicia sesión con Google (es gratis) para seguir.";
  if (err.code === "auth/network-request-failed") return "No hay conexión. Revisa tu internet e inténtalo otra vez.";
  if (err.code === "functions/resource-exhausted") {
    if (d.kind === "user_limit") return `Alcanzaste el límite de mensajes de tu plan.${when}`;
    if (d.kind === "guest_limit") return err.message ?? "Usaste tus mensajes sin cuenta. Inicia sesión con Google para seguir.";
    return `${err.message ?? "Se alcanzó un límite temporal."}${when}`;
  }
  if (err.code === "functions/unauthenticated") return "Inicia sesión para continuar.";
  if (err.code === "functions/permission-denied" || err.code === "functions/failed-precondition" || err.code === "functions/invalid-argument" || err.code === "functions/unavailable") return friendly(err.message, "No se pudo completar ahora. Inténtalo otra vez en un momento.");
  if (err.code === "functions/not-found" || err.code === "functions/internal") return err.code === "functions/not-found" ? (err.message ?? "No encontrado.") : "Ocurrió un error interno. Inténtalo de nuevo.";
  return friendly(err.message, "Algo no salió bien. Inténtalo otra vez en un momento.");
}

// ── Mon Pics: modelos (normal + respaldos) ──
export type ImageTask = "create" | "edit" | "inpaint";
export interface ImageModelSettings { chains: Record<ImageTask, string[]>; fluxSteps: number; editSteps: number }
export interface ImageCatalogModel { id: string; name: string; tasks: ImageTask[]; format: string; note: string }
export interface ImageModelStatus { model: string; ok: number; fail: number; lastStatus: number; lastMs: number; lastError: string; lastOkAtMs: number | null; lastFailAtMs: number | null }
export interface ImageModelsInfo {
  settings: ImageModelSettings; customized: boolean; defaults: ImageModelSettings; catalog: ImageCatalogModel[]; status: ImageModelStatus[];
  usedToday: number; perDayGlobal: number; enabled: boolean; configured: boolean;
}
export type ImageTestResult = { ok: true; ms: number; image: string; chars: number; fits: boolean } | { ok: false; ms: number; status: number; error: string };

/** Resultado de /investigar: informe con fuentes reales de la búsqueda de Google. */
export interface ResearchResult { answer: string; sources: { url: string; title: string }[]; queries: string[]; cost: number }
export interface GithubRepo { full: string; private: boolean; branch: string; description: string; updatedAt: string; canPush: boolean }
