import AutoConfigBar from "./admin/AutoConfigBar";
import { useCallback, useEffect, useState } from "react";
import { collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, Timestamp } from "firebase/firestore";
import { Gamepad2, X } from "lucide-react";
import { db } from "../lib/firebase";
import { useModelMap, useProviders } from "../lib/adminData";
import Encyclopedia from "./admin/Encyclopedia";
import Manual from "./admin/Manual";
import AppConfig from "./admin/AppConfig";
import MonLocalAdmin from "./admin/MonLocalAdmin";
import AppsAdmin from "./admin/AppsAdmin";
import PublicationsView from "./PublicationsView";
import SiteAI from "./SiteAI";
import MonPicsAdmin from "./admin/MonPicsAdmin";
import PresentationAdmin from "./admin/PresentationAdmin";
import NoticesAdmin from "./admin/NoticesAdmin";
import SupportAdmin from "./admin/SupportAdmin";
import { forgetAdmin } from "../lib/publicConfig";
import { auth } from "../lib/firebase";
import { AdsAdmin } from "./Ads";
import MediaAdmin from "./admin/MediaAdmin";
import AdminSearch from "./admin/AdminSearch";
import CustomModelsAdmin from "./admin/CustomModelsAdmin";
import MonlearnsAdmin from "./admin/MonlearnsAdmin";
import ModsAdmin from "./admin/ModsAdmin";
import PlatformAdmin from "./admin/PlatformAdmin";
import Operator from "./admin/Operator";
import UsageAdmin from "./admin/Usage";
import { call, explainError, type PayAccount } from "../lib/api";
import { ALL_MODELS, PLANS } from "../lib/plans";
import { STATUS_LABEL, safeUrl, splitList, toGame, useGames } from "../lib/games";
import type { Game, GameStatus, ManualPaymentRequest, ProviderDoc, Route, UserProfile } from "../lib/types";

export type AdminTab = "platform" | "manual" | "config" | "notices" | "support" | "presentation" | "apps" | "pubs" | "siteai" | "search" | "knowledge" | "chats" | "usage" | "providers" | "models" | "pics" | "media" | "monlearns" | "mods" | "monlocal" | "games" | "payments" | "account" | "ads" | "users" | "codes";
const TABS: [AdminTab, string][] = [["platform", "Plataforma"], ["manual", "Manual y instalación"], ["config", "Configuración"], ["notices", "Avisos"], ["support", "Ayuda y soporte"], ["presentation", "Presentación"], ["search", "Buscar"], ["knowledge", "Enciclopedia"], ["chats", "Conversaciones"], ["usage", "Consumo"], ["providers", "Proveedores IA"], ["models", "Modelos Mon"], ["pics", "Mon Pics"], ["media", "Modelos por función"], ["monlearns", "Monlearns"], ["mods", "Mods"], ["monlocal", "MonLocal"], ["games", "Juegos"], ["payments", "Pagos"], ["account", "Mi cuenta"], ["ads", "Anuncios"], ["users", "Usuarios"], ["codes", "Códigos"], ["apps", "Apps publicadas"], ["pubs", "Publicaciones"], ["siteai", "IA en páginas web"]];

export default function AdminPanel({ onClose, initialTab }: { onClose: () => void; initialTab?: AdminTab }) {
  const [tab, setTab] = useState<AdminTab>(initialTab ?? "manual");
  // Conversación abierta en la pestaña «Conversaciones» (y filtro por usuario).
  const [target, setTarget] = useState<{ uid: string; chatId: string } | null>(null);
  const [chatsOf, setChatsOf] = useState("");
  const openChat = (uid: string, chatId: string) => { setChatsOf(""); setTarget({ uid, chatId }); setTab("chats"); };
  const openUserChats = (uid: string) => { setChatsOf(uid); setTarget(null); setTab("chats"); };
  return <div className="modal-wrap" role="dialog" aria-modal="true" aria-label="Red Neuronal Mon">
    <div className="modal admin"><div className="modal-head"><h2>Red Neuronal Mon</h2><span className="row" style={{ margin: 0 }}><button className="ghost small" title="La próxima vez pedirá la frase otra vez" onClick={() => { forgetAdmin(auth?.currentUser?.uid); onClose(); }}>Olvidar este dispositivo</button><button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></span></div>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "tab active" : "tab"} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="modal-body view-anim-soft" key={tab}>
        {tab === "search" && <AdminSearch onOpenChat={openChat} onOpenUserChats={openUserChats} onGo={setTab}/>}
        {tab === "manual" && <Manual/>}{tab === "config" && <AppConfig/>}{tab === "notices" && <NoticesAdmin/>}{tab === "support" && <SupportAdmin onOpenChat={openChat}/>}{tab === "presentation" && <PresentationAdmin/>}{tab === "apps" && <AppsAdmin/>}{tab === "pubs" && <PublicationsView signedIn isAdmin onLogin={() => undefined}/>}{tab === "siteai" && <SiteAI admin signedIn onLogin={() => undefined}/>}
        {tab === "knowledge" && <Encyclopedia/>}
        {tab === "chats" && <Operator target={target} setTarget={setTarget} chatsOf={chatsOf} setChatsOf={setChatsOf}/>}
        {tab === "usage" && <UsageAdmin onOpenUserChats={openUserChats}/>}
        {tab === "providers" && <Providers/>}{tab === "models" && <ModelMap/>}{tab === "pics" && <MonPicsAdmin/>}{tab === "media" && <MediaAdmin onGo={setTab}/>}{tab === "monlearns" && <MonlearnsAdmin/>}{tab === "mods" && <ModsAdmin/>}{tab === "platform" && <PlatformAdmin/>}{tab === "monlocal" && <MonLocalAdmin/>}{tab === "games" && <GamesAdmin/>}{tab === "payments" && <Payments/>}{tab === "account" && <PayAccountAdmin/>}{tab === "ads" && <AdsAdmin/>}{tab === "users" && <Users onOpenUserChats={openUserChats}/>}{tab === "codes" && <Codes/>}
      </div></div></div>;
}

/** Pide la frase y la valida en el servidor (segunda barrera; la protección real es el claim admin). */
export function AdminGate({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) {
  const [phrase, setPhrase] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setErr("");
    try { await call.unlockAdmin(phrase); onOpen(); } catch (e) { setErr(explainError(e)); } finally { setBusy(false); setPhrase(""); }
  }
  return <div className="modal-wrap" role="dialog" aria-modal="true"><div className="modal small-modal">
    <div className="modal-head"><h2>Acceso privado</h2><button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body"><input type="password" autoFocus value={phrase} onChange={e => setPhrase(e.target.value)} placeholder="Frase de acceso" autoComplete="off"
      onKeyDown={e => { if (e.key === "Enter" && phrase) void go(); }}/>
      {err && <div className="error">{err}</div>}
      <div className="row"><button className="primary" disabled={busy || !phrase} onClick={() => void go()}>Entrar</button></div></div></div></div>;
}

function Providers() {
  const items = useProviders(); const [msg, setMsg] = useState("");
  const [seeding, setSeeding] = useState(false);
  async function seed() {
    setSeeding(true); setMsg("");
    try { await call.seedProviders(); setMsg("Catálogo actualizado; se agregaron proveedores que faltaban."); }
    catch (e) { setMsg(explainError(e)); }
    finally { setSeeding(false); }
  }
  return <div>
    <AutoConfigBar zone="providers"/>
    <div className="notice">Regla de oro: Mon IA solo usa un proveedor si <b>tú</b> confirmas que su nivel es gratuito (sin facturación) y declaras sus límites reales, copiados de la consola del proveedor. Sin eso, el enrutador lo ignora. Para Gemini y Mistral, verifica que la clave no active facturación.</div>
    <div className="row"><button className="secondary small" disabled={seeding} onClick={() => void seed()}>{seeding ? "Actualizando…" : "Actualizar catálogo de proveedores"}</button></div>
    {!items.length && <div className="empty-state tiny-pad"><p>No hay proveedores creados todavía.</p></div>}
    {msg && <div className="error">{msg}</div>}
    {items.map(p => <ProviderCard key={p.id} p={p}/>)}
  </div>;
}

function ProviderCard({ p }: { p: ProviderDoc }) {
  const [f, setF] = useState(p); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => setF(p), [p]);
  const num = (v: string) => (v === "" ? undefined : Math.max(0, Number(v) || 0));
  const hasLimit = Boolean(f.limits.rpm || f.limits.rpd || f.limits.tpd || f.limits.rpmo);
  const canEnable = f.freeTierConfirmed && !f.requiresBilling && hasLimit && f.status !== "disabled_billing";

  async function save() {
    if (!db) return;
    setBusy(true); setMsg("");
    const confirmedNow = f.freeTierConfirmed && !p.freeTierConfirmed;
    try {
      await updateDoc(doc(db, "aiProviders", p.id), {
        enabled: canEnable && f.enabled, freeTierConfirmed: f.freeTierConfirmed, requiresBilling: f.requiresBilling,
        limits: Object.fromEntries(Object.entries(f.limits).filter(([, v]) => typeof v === "number" && v > 0)),
        baseUrl: f.baseUrl.trim(), restrictions: f.restrictions.slice(0, 500), freeLimitNote: f.freeLimitNote.slice(0, 500),
        ...(confirmedNow || f.freeTierConfirmed ? { lastFreeTermsCheckAt: p.lastFreeTermsCheckAt && !confirmedNow ? p.lastFreeTermsCheckAt : serverTimestamp() } : {}),
        ...(p.status === "disabled_billing" && f.status === "ok" ? { status: "ok" } : {})
      });
      setMsg("Guardado.");
    } catch { setMsg("No se pudo guardar."); } finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true); setMsg("");
    try { const r = await call.verifyProvider(p.id); setMsg(`Clave válida. ${r.models.length} modelo(s) disponibles.${r.billingRecheck ? " Mon IA lo volverá a probar con el siguiente mensaje: si responde, se activa solo." : ""}`); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  return <div className="panel provider">
    <div className="row between"><h3>{p.name} <span className={`badge ${p.status === "ok" ? "" : "bad"}`}>{p.status === "ok" ? (p.enabled ? "activo" : "inactivo") : "bloqueado por cobro"}</span></h3>
      <small className="muted">Modelos verificados: {p.models.length}{p.lastModelCheckAt ? ` · ${p.lastModelCheckAt.toDate().toLocaleDateString("es-GT")}` : ""}</small></div>
    {p.status === "disabled_billing" && <div className="notice"><div className="tiny">Este proveedor pidió pago (HTTP 402). Mon IA lo vuelve a probar sola cada 30 minutos y en cuanto guardas una clave nueva; si responde, se activa de nuevo sin que hagas nada. Si nunca quieres usarlo, marca «exige activar facturación».</div></div>}
    {p.lastError && <div className="notice"><div className="tiny">Último error ({new Date(p.lastError.atMs).toLocaleString("es-GT", { dateStyle: "short", timeStyle: "short" })}): {p.lastError.status ? `HTTP ${p.lastError.status}` : "sin conexión"} con <code>{p.lastError.modelId}</code> — {p.lastError.status === 401 || p.lastError.status === 403 ? "la clave no es válida o no tiene permiso." : p.lastError.status === 404 ? "ese modelo ya no existe en el proveedor: vuelve a «Verificar» y cambia la asignación." : p.lastError.status === 429 ? "límite gratuito alcanzado; se reintenta solo." : p.lastError.status >= 500 ? "el proveedor tuvo una falla temporal." : p.lastError.message}</div></div>}
    <label className="field">URL base (https)<input value={f.baseUrl} onChange={e => setF({ ...f, baseUrl: e.target.value })}/></label>
    <div className="grid4">
      {(["rpm", "rpd", "tpd", "rpmo"] as const).map(k => <label className="field" key={k}>{k === "rpm" ? "Solicitudes/min" : k === "rpd" ? "Solicitudes/día" : k === "tpd" ? "Tokens/día" : "Solicitudes/mes"}
        <input type="number" min={0} value={f.limits[k] ?? ""} onChange={e => setF({ ...f, limits: { ...f.limits, [k]: num(e.target.value) } })}/></label>)}
    </div>
    <small className="muted tiny">Mon IA se detiene al 90 % de cada límite y pasa al respaldo, para no llegar nunca al tope del proveedor.{p.pooledQuota ? " El límite es de toda la cuenta (todos sus modelos juntos)." : " El límite cuenta por cada modelo."}{p.freeModels?.length ? ` Solo usa sus modelos gratis: ${p.freeModels.join(", ")}.` : ""}</small>
    <label className="field">Nota del límite gratuito (de dónde lo sacaste)<textarea rows={2} value={f.freeLimitNote} onChange={e => setF({ ...f, freeLimitNote: e.target.value })}/></label>
    <label className="field">Restricciones (uso comercial, terceros, datos, regiones)<textarea rows={2} value={f.restrictions} onChange={e => setF({ ...f, restrictions: e.target.value })}/></label>
    <label className="check"><input type="checkbox" checked={f.freeTierConfirmed} onChange={e => setF({ ...f, freeTierConfirmed: e.target.checked })}/> Confirmo que este uso es gratuito, sin tarjeta ni facturación, y que sus condiciones permiten ofrecerlo a terceros</label>
    <label className="check"><input type="checkbox" checked={f.requiresBilling} onChange={e => setF({ ...f, requiresBilling: e.target.checked })}/> Este proveedor exige activar facturación (si se marca, nunca se usa)</label>
    <label className="check"><input type="checkbox" disabled={!canEnable} checked={f.enabled && canEnable} onChange={e => setF({ ...f, enabled: e.target.checked })}/> Activado {!canEnable && <small className="muted">(requiere confirmación gratuita y al menos un límite)</small>}</label>
    <div className="row"><button className="primary" disabled={busy} onClick={() => void save()}>Guardar</button><button className="secondary" disabled={busy} onClick={() => void verify()}>Verificar clave y modelos</button></div>
    {msg && <div className="notice">{msg}</div>}
  </div>;
}

function ModelMap() {
  const providers = useProviders(); const [routes, setRoutes] = useModelMap(); const [msg, setMsg] = useState("");
  const set = (m: string, r: Route[]) => setRoutes(o => ({ ...o, [m]: r }));
  async function save() {
    if (!db) return;
    try { await setDoc(doc(db, "config", "modelMap"), { routes, updatedAt: serverTimestamp() }); setMsg("Asignación guardada."); } catch { setMsg("No se pudo guardar."); }
  }
  return <div>
    <CustomModelsAdmin/>
    <AutoConfigBar zone="models" canUndo/>
    <div className="notice">Cada nombre Mon-* es comercial: aquí lo conectas a modelos reales. Solo puedes elegir identificadores que el proveedor devolvió al «Verificar». Marca «Visión probada» únicamente después de comprobar que ese modelo realmente acepta imágenes; las solicitudes con imágenes solo se envían a rutas marcadas. El orden es el de prioridad: la primera fila es el modelo <b>principal</b> y las siguientes son sus <b>respaldos</b>. Si el principal está saturado, llega a su límite o tarda más de 20 s en empezar, Mon IA pasa solo al respaldo sin mostrar error, y ese modelo queda en pausa unos segundos para que las siguientes personas vayan directo al respaldo.</div>
    {ALL_MODELS.map(m => <div className="panel" key={m}><h3>{m}</h3>
      {(routes[m] ?? []).map((r, i) => <div className="row" key={i}>
        <span className={`badge ${i === 0 ? "" : "soft"}`}>{i === 0 ? "Principal" : `Respaldo ${i}`}</span>
        <select value={r.providerId} onChange={e => set(m, (routes[m] ?? []).map((x, j) => j === i ? { providerId: e.target.value, modelId: "" } : x))}>
          <option value="">Proveedor…</option>{providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <select value={r.modelId} onChange={e => set(m, (routes[m] ?? []).map((x, j) => j === i ? { ...x, modelId: e.target.value, supportsVision: false } : x))}>
          <option value="">Modelo verificado…</option>{(providers.find(p => p.id === r.providerId)?.models ?? []).map(id => <option key={id} value={id}>{id}</option>)}</select>
        <label className="check"><input type="checkbox" checked={r.supportsVision === true} onChange={e => set(m, (routes[m] ?? []).map((x, j) => j === i ? { ...x, supportsVision: e.target.checked } : x))}/> Visión probada</label>
        <button className="ghost small" onClick={() => set(m, (routes[m] ?? []).filter((_, j) => j !== i))} aria-label="Quitar"><X size={14}/></button></div>)}
      <button className="secondary small" onClick={() => set(m, [...(routes[m] ?? []), { providerId: "", modelId: "" }])}>{(routes[m] ?? []).length ? "+ Añadir respaldo" : "+ Añadir modelo principal"}</button></div>)}
    <div className="row"><button className="primary" onClick={() => void save()}>Guardar asignación</button></div>{msg && <div className="notice">{msg}</div>}
  </div>;
}

interface GameForm {
  id: string; title: string; tagline: string; description: string; genres: string; platforms: string; players: string;
  ageRating: string; duration: string; status: GameStatus; playUrl: string; coverUrl: string; featured: boolean; published: boolean; order: string;
}
const EMPTY_GAME: GameForm = { id: "", title: "", tagline: "", description: "", genres: "", platforms: "", players: "", ageRating: "", duration: "", status: "released", playUrl: "", coverUrl: "", featured: false, published: true, order: "10" };
const toForm = (g: Game): GameForm => ({ ...g, genres: g.genres.join(", "), platforms: g.platforms.join(", "), order: String(g.order) });
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Datos listos para Firestore (mismo formato que validan las reglas y lee el servidor). */
function gamePayload(f: GameForm) {
  return {
    title: f.title.trim().slice(0, 80), tagline: f.tagline.trim().slice(0, 140), description: f.description.trim().slice(0, 600),
    genres: splitList(f.genres), platforms: splitList(f.platforms), players: f.players.trim().slice(0, 40), ageRating: f.ageRating.trim().slice(0, 40),
    duration: f.duration.trim().slice(0, 60), status: f.status, playUrl: safeUrl(f.playUrl), coverUrl: safeUrl(f.coverUrl),
    featured: f.featured, published: f.published, order: Number.isFinite(Number(f.order)) ? Number(f.order) : 999, updatedAt: serverTimestamp()
  };
}

function GamesAdmin() {
  const { games } = useGames(true);
  const [f, setF] = useState<GameForm | null>(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [json, setJson] = useState(""); const [showImport, setShowImport] = useState(false);
  const set = (p: Partial<GameForm>) => setF(o => (o ? { ...o, ...p } : o));

  async function save() {
    if (!db || !f) return;
    if (!f.title.trim()) { setMsg("El juego necesita un título."); return; }
    for (const [k, v] of [["enlace para jugar", f.playUrl], ["portada", f.coverUrl]] as const)
      if (v.trim() && !safeUrl(v)) { setMsg(`El ${k} debe ser una URL completa que empiece con https://`); return; }
    const id = f.id || slug(f.title) || `juego-${Date.now()}`;
    if (!f.id && games.some(g => g.id === id)) { setMsg("Ya existe un juego con ese título."); return; }
    setBusy(true); setMsg("");
    try { await setDoc(doc(db, "games", id), gamePayload(f)); setMsg(`«${f.title.trim()}» guardado. Mon IA lo conocerá en menos de un minuto.`); setF(null); }
    catch { setMsg("No se pudo guardar (revisa que los datos sean válidos)."); } finally { setBusy(false); }
  }
  async function remove(g: Game) {
    if (!db || !confirm(`¿Eliminar «${g.title}» del catálogo? No se puede deshacer.`)) return;
    try { await deleteDoc(doc(db, "games", g.id)); setMsg("Juego eliminado."); } catch { setMsg("No se pudo eliminar."); }
  }
  async function togglePublished(g: Game) {
    if (!db) return;
    try { await updateDoc(doc(db, "games", g.id), { published: !g.published, updatedAt: serverTimestamp() }); } catch { setMsg("No se pudo cambiar la visibilidad."); }
  }
  async function importJson() {
    if (!db) return;
    let rows: unknown;
    try { rows = JSON.parse(json); } catch { setMsg("El JSON no es válido."); return; }
    if (!Array.isArray(rows)) { setMsg("Pega una lista: [ { \"title\": \"…\" }, … ]"); return; }
    const batch = writeBatch(db); let n = 0;
    for (const r of rows.slice(0, 100)) {
      const g = r && typeof r === "object" ? toGame("x", { published: true, ...(r as Record<string, unknown>) }) : null;
      if (!g) continue;
      const id = slug(typeof (r as { id?: unknown }).id === "string" ? String((r as { id: string }).id) : g.title) || `juego-${n}`;
      batch.set(doc(db, "games", id), gamePayload({ ...toForm(g), id })); n++;
    }
    if (!n) { setMsg("No encontré juegos con título en ese JSON."); return; }
    setBusy(true);
    try { await batch.commit(); setMsg(`${n} juego(s) importados.`); setJson(""); setShowImport(false); } catch { setMsg("No se pudo importar."); } finally { setBusy(false); }
  }

  return <div>
    <div className="notice">Este es el catálogo oficial que Mon IA usa para recomendar juegos. Solo conoce lo que escribas aquí: cuanto mejor la descripción y los géneros, mejores recomendaciones. Los juegos sin publicar no los ve nadie (ni Mon IA).</div>
    {!f && <div className="row"><button className="primary" onClick={() => setF({ ...EMPTY_GAME })}>+ Añadir juego</button>
      <button className="secondary" onClick={() => setShowImport(s => !s)}>Importar JSON</button></div>}
    {showImport && !f && <div className="panel"><h3>Importar varios juegos</h3>
      <p className="muted tiny">Lista JSON con los campos: title, tagline, description, genres (lista), platforms (lista), players, ageRating, duration, status ("released" | "beta" | "in_dev"), playUrl, coverUrl, featured, published, order. Si el id coincide con uno existente, se reemplaza.</p>
      <textarea className="json-box" rows={8} value={json} onChange={e => setJson(e.target.value)} placeholder='[{ "title": "Mi juego", "genres": ["Aventura"], "playUrl": "https://…" }]' style={{ width: "100%" }}/>
      <div className="row"><button className="primary" disabled={busy || !json.trim()} onClick={() => void importJson()}>Importar</button></div></div>}
    {f && <div className="panel"><h3>{f.id ? `Editar «${f.title}»` : "Nuevo juego"}</h3>
      <div className="grid3">
        <label className="field">Título *<input value={f.title} maxLength={80} onChange={e => set({ title: e.target.value })}/></label>
        <label className="field">Frase corta<input value={f.tagline} maxLength={140} onChange={e => set({ tagline: e.target.value })} placeholder="Un plataformas lleno de peluches"/></label>
        <label className="field">Estado<select value={f.status} onChange={e => set({ status: e.target.value as GameStatus })}>{(Object.keys(STATUS_LABEL) as GameStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
      </div>
      <label className="field">Descripción (de qué trata, cómo se juega, para quién es)<textarea rows={3} maxLength={600} value={f.description} onChange={e => set({ description: e.target.value })}/></label>
      <div className="grid3">
        <label className="field">Géneros (separados por comas)<input value={f.genres} onChange={e => set({ genres: e.target.value })} placeholder="Aventura, Puzle"/></label>
        <label className="field">Plataformas<input value={f.platforms} onChange={e => set({ platforms: e.target.value })} placeholder="Web, Android, PC"/></label>
        <label className="field">Jugadores<input value={f.players} maxLength={40} onChange={e => set({ players: e.target.value })} placeholder="1–4, cooperativo"/></label>
        <label className="field">Duración de partida<input value={f.duration} maxLength={60} onChange={e => set({ duration: e.target.value })} placeholder="5–10 min"/></label>
        <label className="field">Edad recomendada<input value={f.ageRating} maxLength={40} onChange={e => set({ ageRating: e.target.value })} placeholder="Todas las edades"/></label>
        <label className="field">Orden (menor = primero)<input type="number" value={f.order} onChange={e => set({ order: e.target.value })}/></label>
      </div>
      <label className="field">Enlace para jugar (https)<input value={f.playUrl} onChange={e => set({ playUrl: e.target.value })} placeholder="https://…"/></label>
      <label className="field">Imagen de portada (https, 16:9)<input value={f.coverUrl} onChange={e => set({ coverUrl: e.target.value })} placeholder="https://…"/></label>
      <label className="check"><input type="checkbox" checked={f.featured} onChange={e => set({ featured: e.target.checked })}/> Destacado (aparece primero y Mon lo tiene más presente)</label>
      <label className="check"><input type="checkbox" checked={f.published} onChange={e => set({ published: e.target.checked })}/> Publicado (visible para todos y para Mon IA)</label>
      <div className="row"><button className="primary" disabled={busy} onClick={() => void save()}>Guardar</button><button className="ghost" onClick={() => setF(null)}>Cancelar</button></div></div>}
    {msg && <div className="notice">{msg}</div>}
    {!games.length && !f && <p className="muted">Todavía no hay juegos en el catálogo.</p>}
    {games.map(g => <div className="panel admin-game" key={g.id}>
      {g.coverUrl ? <img src={g.coverUrl} alt="" referrerPolicy="no-referrer"/> : <div className="thumb"><Gamepad2 size={18}/></div>}
      <div><b>{g.title}</b> {!g.published && <span className="badge bad">borrador</span>}{g.featured && <span className="badge">destacado</span>}
        <div className="muted tiny">{STATUS_LABEL[g.status]}{g.genres.length ? ` · ${g.genres.join(", ")}` : ""}{g.playUrl ? "" : " · sin enlace"}</div></div>
      <div className="row" style={{ marginTop: 0 }}>
        <button className="secondary small" onClick={() => { setShowImport(false); setF(toForm(g)); }}>Editar</button>
        <button className="secondary small" onClick={() => void togglePublished(g)}>{g.published ? "Ocultar" : "Publicar"}</button>
        <button className="ghost small" onClick={() => void remove(g)}>Eliminar</button></div>
    </div>)}
  </div>;
}

/** «Mi cuenta»: a dónde transfiere la gente que pide un plan. */
function PayAccountAdmin() {
  const [v, setV] = useState<PayAccount | null>(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!db) return; void getDoc(doc(db, "config", "payAccount")).then(s => { const d = s.data() ?? {}; const t = (k: string) => (typeof d[k] === "string" ? d[k] as string : ""); setV({ bank: t("bank"), kind: t("kind"), name: t("name"), number: t("number"), note: t("note") }); }, e => setMsg(explainError(e))); }, []);
  if (!v) return <p className="muted" role="status">{msg || "Cargando…"}</p>;
  const set = (p: Partial<PayAccount>) => { setMsg(""); setV({ ...v, ...p }); };
  async function save() { setBusy(true); try { await call.adminSetPayAccount(v!); setMsg(v!.number.trim() ? "Cuenta guardada. La verán quienes soliciten un plan." : "Cuenta quitada. Nadie verá datos para transferir."); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); } }
  return <div><h3>Mi cuenta</h3><p className="muted">Aquí te transfieren directo. Solo la ven las personas con una solicitud de plan pendiente. Cuando llegue el dinero, confírmalo en la pestaña de pagos.</p>
    <div className="notice">Pon únicamente el número para recibir depósitos. Nunca escribas tu clave, tu PIN ni los datos de tu tarjeta.</div>
    <div className="grid3"><label className="field">Banco<input value={v.bank} maxLength={60} onChange={e => set({ bank: e.target.value })}/></label>
      <label className="field">Tipo<select value={v.kind} onChange={e => set({ kind: e.target.value })}><option value="">Elige</option><option>Monetaria</option><option>Ahorro</option></select></label>
      <label className="field">Número de cuenta<input value={v.number} maxLength={34} inputMode="numeric" autoComplete="off" onChange={e => set({ number: e.target.value })}/></label></div>
    <label className="field">A nombre de<input value={v.name} maxLength={80} onChange={e => set({ name: e.target.value })}/></label>
    <label className="field">Nota para quien paga (opcional)<input value={v.note} maxLength={200} onChange={e => set({ note: e.target.value })}/></label>
    <div className="row"><button className="primary" disabled={busy} onClick={() => void save()}>Guardar mi cuenta</button></div>
    {msg && <div className="notice" role="status">{msg}</div>}</div>;
}

function Payments() {
  const [items, setItems] = useState<ManualPaymentRequest[]>([]); const [msg, setMsg] = useState("");
  const [form, setForm] = useState<Record<string, { plan: string; amount: string; note: string }>>({});
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "manualPaymentRequests"), where("status", "==", "pending"), orderBy("createdAt", "asc")),
      s => setItems(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ManualPaymentRequest, "id">) }))), () => setMsg("No se pudieron cargar las solicitudes (¿falta un índice? revisa la consola)."));
  }, []);
  async function review(r: ManualPaymentRequest, decision: "confirmed" | "rejected") {
    const f = form[r.id] ?? { plan: r.requestedPlan, amount: String(r.amountQ), note: "" };
    const family = r.isFamily ? ` familiar para ${(r.familyUids?.length ?? 1)} cuentas (${r.familyUids?.join(", ") ?? r.uid})` : "";
    if (decision === "confirmed" && !confirm(`¿Confirmas que recibiste Q${f.amount} y activar el plan ${f.plan}${family}?`)) return;
    try { await call.reviewPayment({ requestId: r.id, decision, approvedPlan: f.plan, amountReceivedQ: Number(f.amount), note: f.note }); setMsg("Listo."); } catch (e) { setMsg(explainError(e)); }
  }
  return <div><div className="notice">Una captura de pantalla no demuestra que el dinero llegó: confirma solo después de ver el ingreso en tu cuenta. Cada decisión queda registrada con tu usuario y la fecha.</div>
    {!items.length && <p className="muted">No hay solicitudes pendientes.</p>}
    {items.map(r => { const f = form[r.id] ?? { plan: r.requestedPlan, amount: String(r.amountQ), note: "" }; const set = (p: Partial<typeof f>) => setForm(o => ({ ...o, [r.id]: { ...f, ...p } }));
      return <div className="panel" key={r.id}><div><b>{r.uid}</b> pidió <b>{r.isFamily ? `Plan Familiar ${r.requestedPlan}` : r.requestedPlan}</b> (Q{r.amountQ}) · {r.createdAt?.toDate().toLocaleString("es-GT")}</div>
        {r.isFamily && <div className="muted tiny">Cuentas del grupo ({r.familyUids?.length ?? 1}): {(r.familyUids ?? [r.uid]).join(" · ")}</div>}
        <div className="muted tiny">Código: MON-{r.id.slice(0, 6).toUpperCase()} · Referencia: {r.paymentReference || "—"}</div>
        <div className="grid3"><label className="field">Plan a activar<select value={f.plan} onChange={e => set({ plan: e.target.value })}>{PLANS.filter(p => p.id !== "free").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="field">Monto recibido (Q)<input type="number" min={0} value={f.amount} onChange={e => set({ amount: e.target.value })}/></label>
          <label className="field">Nota<input value={f.note} maxLength={300} onChange={e => set({ note: e.target.value })}/></label></div>
        <div className="row"><button className="primary" onClick={() => void review(r, "confirmed")}>Confirmar pago y activar</button><button className="secondary" onClick={() => void review(r, "rejected")}>Rechazar</button></div></div>; })}
    {msg && <div className="notice">{msg}</div>}</div>;
}

function Users({ onOpenUserChats }: { onOpenUserChats: (uid: string) => void }) {
  const [q, setQ] = useState(""); const [rows, setRows] = useState<(UserProfile & { id: string })[]>([]); const [msg, setMsg] = useState("");
  const [days, setDays] = useState("30");
  const [familyPlan, setFamilyPlan] = useState("pro");
  const search = useCallback(async () => {
    if (!db) return;
    const term = q.trim().toLowerCase();
    const col = collection(db, "users");
    const snap = await getDocs(term ? query(col, where("email", ">=", term), where("email", "<=", term + "\uf8ff"), limit(25)) : query(col, limit(25)))
      .catch(() => { setMsg("No se pudo buscar."); return null; });
    if (snap) setRows(snap.docs.map(d => ({ id: d.id, ...(d.data() as UserProfile) })));
  }, [q]);
  useEffect(() => { void search(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); setMsg("Listo."); void search(); } catch (e) { setMsg(explainError(e)); } };
  return <div>
    <div className="row"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por correo (empieza con…)" onKeyDown={e => { if (e.key === "Enter") void search(); }}/><button className="secondary" onClick={() => void search()}>Buscar</button>
      <input className="narrow" type="number" min={1} max={366} value={days} onChange={e => setDays(e.target.value)} aria-label="Días del plan"/><small className="muted">días</small></div>
    <div className="notice"><span>El correo se busca en minúsculas. «Sin límite» quita el tope de mensajes de esa persona; los límites gratuitos de los proveedores siguen aplicando (quitarlos costaría dinero).</span></div>
    <label className="field user-family-plan">Nivel para Plan Familiar (solo esta cuenta)
      <select value={familyPlan} onChange={e => setFamilyPlan(e.target.value)}>{PLANS.filter(p => p.id !== "free").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
    </label>
    {rows.map(u => { const familyActive = !!u.familyOwnerUid && (u.familyExpiresAt?.toMillis?.() ?? 0) > Date.now(); const familyMember = familyActive && u.familyOwnerUid !== u.id;
      return <div className="panel" key={u.id}><div><b>{u.displayName || "—"}</b> · {u.email} {u.suspended && <span className="badge bad">suspendido</span>}{u.unlimited && <span className="badge">sin límite</span>}{u.role === "admin" && <span className="badge">administrador</span>}{familyActive && <span className="badge">Plan Familiar</span>}</div>
      <div className="muted tiny">UID: {u.id} · plan: {u.plan ?? "free"}{u.planExpiresAt ? ` · vence ${u.planExpiresAt.toDate().toLocaleDateString("es-GT")}` : ""}{familyActive ? ` · titular: ${u.familyOwnerUid}` : ""}</div>
      <div className="row">{PLANS.map(p => <button key={p.id} className="secondary small" disabled={familyActive} title={familyActive ? "No se puede cambiar el plan individual de una cuenta con Plan Familiar activo." : undefined} onClick={() => void act(() => call.setUserPlan({ uid: u.id, plan: p.id, days: Number(days) || 30 }))}>{p.id === "free" ? "Retirar plan" : `Activar ${p.name}`}</button>)}
        <button className="primary small" disabled={familyMember} title={familyMember ? "La cuenta pertenece a otro grupo familiar activo." : "Asigna Plan Familiar únicamente a esta cuenta."} onClick={() => {
          if (confirm(`¿Asignar Plan Familiar ${PLANS.find(p => p.id === familyPlan)?.name} a ${u.email || u.id} por ${Number(days) || 30} días? No se agregarán integrantes y se reemplazará cualquier plan individual activo.`)) {
            void act(() => call.setFamilyPlan({ uid: u.id, plan: familyPlan, days: Number(days) || 30 }));
          }
        }}>Asignar Plan Familiar</button>
        <button className="secondary small" onClick={() => { if (confirm(u.suspended ? "¿Reactivar usuario?" : "¿Suspender usuario?")) void act(() => call.setSuspended({ uid: u.id, suspended: !u.suspended })); }}>{u.suspended ? "Reactivar" : "Suspender"}</button>
        <button className="secondary small" onClick={() => void act(() => call.setUnlimited({ uid: u.id, unlimited: !u.unlimited }))}>{u.unlimited ? "Quitar «sin límite»" : "Sin límite de mensajes"}</button>
        <button className="secondary small" onClick={() => onOpenUserChats(u.id)}>Ver conversaciones</button>
        <button className="secondary small" onClick={() => { if (confirm(u.role === "admin" ? `¿Quitar el acceso de administrador a ${u.email}?` : `¿Hacer administrador a ${u.email}? Podrá ver conversaciones, cambiar planes y configurar la IA.`)) void act(() => call.setAdmin({ uid: u.id, admin: u.role !== "admin" })); }}>{u.role === "admin" ? "Quitar administrador" : "Hacer administrador"}</button></div></div>; })}
    {msg && <div className="notice">{msg}</div>}</div>;
}

interface PromoRow { id: string; plan: string; days: number; maxUses: number; uses: number; active: boolean; expiresAt?: Timestamp | null }
function Codes() {
  const [rows, setRows] = useState<PromoRow[]>([]); const [msg, setMsg] = useState("");
  const [f, setF] = useState({ code: "", plan: "pro", days: "30", maxUses: "1", expires: "" });
  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, "promotionalCodes"), s => setRows(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<PromoRow, "id">) }))), () => undefined);
  }, []);
  async function create() {
    if (!db) return;
    const code = f.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (code.length < 4) { setMsg("El código necesita al menos 4 caracteres (letras, números, - o _)."); return; }
    try {
      await setDoc(doc(db, "promotionalCodes", code), {
        plan: f.plan, days: Math.min(Math.max(Number(f.days) || 30, 1), 366), maxUses: Math.max(Number(f.maxUses) || 1, 1), uses: 0, active: true,
        expiresAt: f.expires ? Timestamp.fromDate(new Date(`${f.expires}T23:59:59`)) : null, createdAt: serverTimestamp()
      });
      setMsg(`Código ${code} creado.`); setF({ ...f, code: "" });
    } catch { setMsg("No se pudo crear el código."); }
  }
  return <div><div className="panel"><h3>Crear código</h3><div className="grid3">
    <label className="field">Código<input value={f.code} onChange={e => setF({ ...f, code: e.target.value })} placeholder="CLAN-2026"/></label>
    <label className="field">Plan<select value={f.plan} onChange={e => setF({ ...f, plan: e.target.value })}>{PLANS.filter(p => p.id !== "free").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label className="field">Duración (días)<input type="number" min={1} max={366} value={f.days} onChange={e => setF({ ...f, days: e.target.value })}/></label>
    <label className="field">Usos máximos (1 = un solo uso)<input type="number" min={1} value={f.maxUses} onChange={e => setF({ ...f, maxUses: e.target.value })}/></label>
    <label className="field">Expira el<input type="date" value={f.expires} onChange={e => setF({ ...f, expires: e.target.value })}/></label></div>
    <div className="row"><button className="primary" onClick={() => void create()}>Crear</button></div></div>
    {rows.map(r => <div className="panel row between" key={r.id}><div><b>{r.id}</b> · {r.plan} · {r.days} días · {r.uses}/{r.maxUses} usos{r.expiresAt ? ` · expira ${r.expiresAt.toDate().toLocaleDateString("es-GT")}` : ""}</div>
      <button className="secondary small" onClick={() => { if (db) void updateDoc(doc(db, "promotionalCodes", r.id), { active: !r.active }); }}>{r.active ? "Desactivar" : "Activar"}</button></div>)}
    {msg && <div className="notice">{msg}</div>}</div>;
}
