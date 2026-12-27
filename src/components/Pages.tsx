import { LitePanel, MemoryPanel, PushPanel, VoicePanel } from "./SettingsExtras";
import { useEffect, useState } from "react";
import { addDoc, collection, onSnapshot, query, serverTimestamp, where } from "firebase/firestore";
import { doc, updateDoc } from "firebase/firestore";
import { Check, Clock, X, Cloud, Download, Monitor, Smartphone, RefreshCw, ShieldCheck, Cpu, Users, Plus, Trash2, Copy } from "lucide-react";
import PhoneLocalManager from "./PhoneLocalManager";
import LocalBackups from "./LocalBackups";
import Mascot from "./Mascot";
import type { User } from "firebase/auth";
import { db } from "../lib/firebase";
import { call, explainError } from "../lib/api";
import { ORDER, PLANS } from "../lib/plans";
import type { ManualPaymentRequest, MyUsage, UserProfile } from "../lib/types";
import type { AiMode, MonLocalStatus } from "../lib/monLocal";
import { checkMonLocal } from "../lib/monLocal";
import MonLocalManager from "./MonLocalManager";


const STATUS = { pending: "Pendiente de revisión", confirmed: "Confirmado", rejected: "Rechazado" } as const;

/** Lo que da cada código de campaña, para explicarlo en la página (el servidor decide de verdad). */
const LINK_PROMOS: Record<string, string> = { MONPRO7: "7 días del plan Pro", CODING: "3 días del plan Coding" };
const LINK_KEY = "mon-pending-promo";
/** Lee ?codigo=… de la dirección (y lo guarda para después de iniciar sesión) o el que quedó guardado. */
function readLinkCode(): string {
  try {
    const u = new URL(window.location.href);
    const fromUrl = (u.searchParams.get("codigo") ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);
    if (fromUrl) {
      localStorage.setItem(LINK_KEY, JSON.stringify({ c: fromUrl, t: Date.now() }));
      u.searchParams.delete("codigo");
      window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
      return fromUrl;
    }
    return pendingLinkCode();
  } catch { return ""; }
}
/** El código guardado vale 1 hora: lo justo para iniciar sesión y volver. */
export function pendingLinkCode(): string {
  try {
    const v = JSON.parse(localStorage.getItem(LINK_KEY) ?? "null") as { c?: string; t?: number } | null;
    if (v?.c && typeof v.t === "number" && Date.now() - v.t < 3600000) return v.c;
  } catch { /* nada guardado */ }
  return "";
}
function clearLinkCode() { try { localStorage.removeItem(LINK_KEY); } catch { /* sin almacenamiento */ } }

/** Datos para transferir. Se piden al servidor solo cuando hay una solicitud pendiente. */
function PayBox({ request }: { request: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof call.payInfo>> | null>(null); const [ref, setRef] = useState(""); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; call.payInfo().then(r => { if (on) { setInfo(r); setRef(r.reference ?? ""); } }).catch(e => { if (on) setMsg(explainError(e)); }); return () => { on = false; }; }, [request]);
  const a = info?.account; if (!a) return msg ? <div className="notice">{msg}</div> : null;
  async function send() { setBusy(true); try { await call.setPayReference(ref); setMsg("Listo. Tu plan se activa cuando se confirme que el dinero llegó."); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); } }
  return <div className="panel"><h3>Haz tu transferencia</h3><p className="muted">Transfiere <b>Q{info?.amountQ}</b> y pon el código <b>{info?.code}</b> en la descripción.</p>
    <ul className="plain-list"><li>Banco: <b>{a.bank}</b></li>{a.kind && <li>Tipo: <b>{a.kind}</b></li>}<li>A nombre de: <b>{a.name}</b></li><li>Cuenta: <b>{a.number}</b> <button className="ghost small" onClick={() => { void navigator.clipboard.writeText(a.number).then(() => setMsg("Número de cuenta copiado."), () => setMsg("No se pudo copiar. Selecciona el número.")); }}><Copy size={12}/> Copiar</button></li></ul>
    {a.note && <p>{a.note}</p>}
    <label className="field">Número de boleta o transferencia<input value={ref} maxLength={120} onChange={e => setRef(e.target.value)}/></label>
    <div className="row"><button className="primary" disabled={busy || !ref.trim()} onClick={() => void send()}>Ya transferí</button></div>{msg && <div className="notice" role="status">{msg}</div>}</div>;
}

export function PlansView({ user, activePlan, expires, onLogin, usage, reloadUsage }: { user: User | null; activePlan: string; expires?: number; onLogin: () => void; usage?: MyUsage | null; reloadUsage?: () => void }) {
  const [reqs, setReqs] = useState<ManualPaymentRequest[]>([]);
  const [familyPlan, setFamilyPlan] = useState<"pro" | "coding" | "max">("pro");
  const [familyAccounts, setFamilyAccounts] = useState<string[]>([]);
  const [familyRef, setFamilyRef] = useState("");
  const [code, setCode] = useState(() => readLinkCode());
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [autoTried, setAutoTried] = useState(false);

  useEffect(() => {
    if (!user || !db) return;
    return onSnapshot(query(collection(db, "manualPaymentRequests"), where("uid", "==", user.uid)),
      s => setReqs(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ManualPaymentRequest, "id">) }))), () => undefined);
  }, [user]);
  useEffect(() => {
    if (!usage?.family?.isOwner) return;
    setFamilyPlan(usage.family.plan === "free" ? "pro" : usage.family.plan);
    setFamilyAccounts(usage.family.members.filter(id => id !== user?.uid));
  }, [usage?.family?.ownerUid, usage?.family?.members.join(","), usage?.plan, user?.uid]);
  useEffect(() => {
    if (reqs.some(r => r.isFamily && r.status === "confirmed")) reloadUsage?.();
  }, [reqs, reloadUsage]);

  /** Un solo botón: la solicitud llega al panel del creador aunque no escriban nada. La referencia es opcional. */
  async function request(planId: "pro" | "coding" | "max", reference = "") {
    if (!user || !db) return;
    const plan = PLANS.find(p => p.id === planId)!;
    if (!confirm(`¿Solicitar el plan ${plan.name} (Q${plan.monthlyPriceQ}/mes)? El creador recibirá tu solicitud y te avisaremos cuando la acepte.`)) return;
    setBusy(true); setMsg("");
    try {
      await addDoc(collection(db, "manualPaymentRequests"), { uid: user.uid, requestedPlan: planId, amountQ: plan.monthlyPriceQ, status: "pending", createdAt: serverTimestamp(), paymentReference: reference.trim().slice(0, 120) });
      setMsg(`¡Solicitud del plan ${plan.name} enviada! El creador la verá en su panel. Te llegará una notificación cuando la acepte.`);
    } catch { setMsg("No se pudo enviar la solicitud. Revisa tu conexión."); } finally { setBusy(false); }
  }
  async function redeem(value = code) {
    setBusy(true); setMsg("");
    try {
      await call.redeemPromoCode(value); clearLinkCode(); setCode(""); reloadUsage?.();
      const promo = LINK_PROMOS[value.trim().toUpperCase()];
      setMsg(promo ? `¡Código canjeado! Ya tienes ${promo}.` : "¡Código canjeado! Tu plan ya está activo.");
    } catch (e) { clearLinkCode(); setMsg(explainError(e)); } finally { setBusy(false); }
  }
  // Código que llegó por un enlace o un QR (?codigo=…): se canjea solo al iniciar sesión con Google.
  useEffect(() => {
    if (autoTried || !user || user.isAnonymous) return;
    const pending = readLinkCode();
    if (!pending) return;
    setAutoTried(true); setCode(pending); void redeem(pending);
  }, [user, autoTried]);
  const linkCode = readLinkCode();
  async function requestFamily() {
    if (!user) return;
    setBusy(true); setMsg("");
    try {
      await call.requestFamilyPlan({ plan: familyPlan, memberAccounts: familyAccounts.map(id => id.trim()).filter(Boolean), paymentReference: familyRef.trim().slice(0, 120) });
      setMsg("Solicitud familiar enviada. El creador confirmará el pago antes de activar el plan compartido.");
      setFamilyRef(""); reloadUsage?.();
    } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  const pendingId = reqs.find(r => r.status === "pending")?.id ?? ""; const hasPending = !!pendingId;
  const familyActive = !!usage?.family;

  return <section className="content-view"><h1>Planes Mon</h1>
    <p className="muted">Precios mensuales en quetzales. Plan actual: <b>{PLANS.find(p => p.id === activePlan)?.name}</b>{expires && activePlan !== "free" ? ` · vence el ${new Date(expires).toLocaleDateString("es-GT")}` : ""}.</p>
    {linkCode && (!user || user.isAnonymous) && <div className="panel promo-link"><h3>Tienes un código: {linkCode}</h3>
      <p className="muted">{LINK_PROMOS[linkCode] ? `Te da ${LINK_PROMOS[linkCode]}. ` : ""}Inicia sesión con Google y se canjea solo.</p>
      <button className="primary" onClick={onLogin}>Continuar con Google</button></div>}
    {msg && linkCode === "" && autoTried && <div className="notice">{msg}</div>}
    {user && !user.isAnonymous && pendingId && <PayBox key={pendingId} request={pendingId}/>}
    <div className="panel family-plan">
      <div className="family-plan-head"><span className="family-icon"><Users size={20}/></span><div><h2>Plan Familiar</h2><p className="muted tiny">Hasta 4 cuentas comparten los límites del plan que elijas.</p></div>
        <span className="badge">Un solo límite compartido</span></div>
      {familyActive ? <div className="family-active">
        <p><b>{usage?.family?.isOwner ? "Eres titular del grupo" : "Tu cuenta pertenece a un grupo familiar"}</b> · {usage?.family?.members.length ?? 1} cuentas · Plan {PLANS.find(p => p.id === usage?.family?.plan)?.name ?? usage?.family?.plan}.</p>
        {usage?.family?.isOwner && <p className="tiny muted">UID integrantes: {usage.family.members.join(" · ")}</p>}
        {usage?.family?.isOwner && <p className="tiny muted">Los integrantes se mantienen fijos mientras el plan está activo; podrás cambiarlos cuando venza.</p>}
      </div> : null}
      {(!familyActive || usage?.family?.isOwner) && <div className="family-request-form">
        <p className="tiny muted">Elige el nivel y agrega hasta 3 UID o Gmail de cuentas que ya hayan iniciado sesión en Mon IA y no tengan un plan individual activo. Mensajes diarios, mensuales e imágenes se descuentan de la misma bolsa. El precio es el del plan seleccionado.</p>
        <div className="family-form">
          <label className="field">Plan<select value={familyPlan} onChange={e => setFamilyPlan(e.target.value as "pro" | "coding" | "max")} disabled={familyActive}>
            {PLANS.filter(p => p.id !== "free").map(p => <option key={p.id} value={p.id}>{p.name} · Q{p.monthlyPriceQ}/mes</option>)}</select></label>
          <div className="family-uid-list">{familyAccounts.map((value, i) => (
            <div className="field family-uid" key={i}>
              <label htmlFor={`family-uid-${i}`}>UID o Gmail de otra cuenta</label>
              <span className="row"><input id={`family-uid-${i}`} type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" value={value} onChange={e => setFamilyAccounts(current => current.map((x, k) => k === i ? e.target.value : x))} disabled={familyActive} maxLength={254} placeholder="UID o correo de Google"/>
                {!familyActive && <button className="ghost small" onClick={() => setFamilyAccounts(current => current.filter((_, k) => k !== i))} aria-label="Quitar cuenta"><Trash2 size={14}/></button>}
              </span>
            </div>
          ))}</div>
        {!familyActive && familyAccounts.length < 3 && <button className="ghost small family-add" onClick={() => setFamilyAccounts(current => [...current, ""])}><Plus size={14}/> Agregar cuenta ({familyAccounts.length}/3)</button>}
        {user && <p className="tiny muted family-own-uid">UID titular: <code>{user.uid}</code> <button className="ghost small" onClick={() => { void navigator.clipboard.writeText(user.uid); setMsg("UID copiado."); }}><Copy size={12}/> Copiar</button></p>}
        <label className="field">Referencia del pago (opcional)<input value={familyRef} onChange={e => setFamilyRef(e.target.value)} maxLength={120} placeholder="Número de boleta o referencia"/></label>
        <div className="row between"><span className="muted tiny">Q{PLANS.find(p => p.id === familyPlan)?.monthlyPriceQ}/mes · titular + {familyAccounts.filter(x => x.trim()).length} cuenta(s)</span>
          <button className="primary" disabled={!user || busy || hasPending} onClick={() => void requestFamily()}>{hasPending ? "Hay una solicitud pendiente" : "Solicitar Plan Familiar"}</button></div>
        </div>
      </div>}
    </div>
    <div className="plans-grid">{PLANS.map(p => <article className={`plan-card${p.id === activePlan ? " current" : ""}`} key={p.id}>
      <h2>{p.name}</h2><div className="price">Q{p.monthlyPriceQ}<small>/mes</small></div>
      <div className="models">{p.models.join(" · ")}</div><ul>{p.features.map(f => <li key={f}>{f}</li>)}</ul>
      {p.id === "free" ? <button className="secondary full" disabled>{activePlan === "free" ? "Plan actual" : "Incluido"}</button>
        : familyActive ? <button className="secondary full" disabled>Incluido en Plan Familiar</button>
        : ORDER.indexOf(p.id) <= ORDER.indexOf(activePlan as (typeof ORDER)[number]) && p.id === activePlan ? <button className="secondary full" disabled>Plan actual</button>
        : <button className="primary full" disabled={!user || hasPending || busy} onClick={() => void request(p.id as "pro")}>{hasPending ? "Solicitud enviada, en revisión" : "Solicitar este plan"}</button>}
    </article>)}</div>
    {!user && <p className="muted tiny">Inicia sesión para solicitar un plan. <button className="link" onClick={onLogin}>Continuar con Google</button></p>}
    {user && <div className="panel"><h3>¿Tienes un código promocional?</h3>
      <div className="row"><input value={code} onChange={e => setCode(e.target.value)} placeholder="CÓDIGO" aria-label="Código promocional"/><button className="secondary" disabled={busy || !code.trim()} onClick={() => void redeem()}>Canjear</button></div></div>}
    {msg && <div className="notice">{msg}</div>}
    {reqs.length > 0 && <div className="panel"><h3>Mis solicitudes</h3><ul className="plain-list">{reqs.map(r => <li key={r.id}>
      {r.status === "pending" ? <Clock size={14}/> : r.status === "confirmed" ? <Check size={14}/> : <X size={14}/>}
      <b>{r.isFamily ? `Plan Familiar ${PLANS.find(p => p.id === r.requestedPlan)?.name}` : PLANS.find(p => p.id === r.requestedPlan)?.name}</b> · Q{r.amountQ} · {STATUS[r.status]}{r.createdAt ? ` · ${r.createdAt.toDate().toLocaleDateString("es-GT")}` : ""}</li>)}</ul></div>}
  </section>;
}

const ACCENTS: [string, string, string][] = [["mon", "Azul Mon", "#2a8cff"], ["cian", "Cian", "#00a9c9"], ["violeta", "Violeta", "#7c5cff"], ["verde", "Verde", "#10a36b"], ["rosa", "Rosa", "#e03d8f"], ["naranja", "Naranja", "#e8700f"]];
type Prefs = { accent: string; fx: "on" | "off" | "neon" | "grid-neon"; design?: "clasico" | "moderno" | "suave" | "aurora" | "terminal"; size: "normal" | "grande"; fur: "blanco" | "beige" | "chocolate"; emojis?: boolean };
const FURS = [["blanco", "Blanco"], ["beige", "Beige"], ["chocolate", "Chocolate"]] as const;

export function SettingsView({ user, profile, theme, setTheme, prefs, setPrefs, usage, reloadUsage, isAdmin, aiMode, setAiMode, lite, setLite, memoryOn, voiceOn, voiceCloud }: {
  lite?: boolean; setLite?: (on: boolean) => void; memoryOn?: boolean; voiceOn?: boolean; voiceCloud?: boolean;
  prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void;
  user: User | null; profile: UserProfile | null; theme: "system" | "dark" | "light"; setTheme: (t: "system" | "dark" | "light") => void;
  usage: MyUsage | null; reloadUsage: () => void; isAdmin: boolean;
  aiMode: AiMode; setAiMode: (mode: AiMode) => void;
}) {
  const [name, setName] = useState(""); const [username, setUsername] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [localStatus, setLocalStatus] = useState<MonLocalStatus>({ ok: false });
  const [checkingLocal, setCheckingLocal] = useState(false);
  async function refreshLocal() { setCheckingLocal(true); try { setLocalStatus(await checkMonLocal()); } finally { setCheckingLocal(false); } }
  useEffect(() => { if (aiMode === "computer") void refreshLocal(); }, [aiMode]);
  useEffect(() => { setName(profile?.displayName ?? ""); setUsername(profile?.username ?? ""); }, [profile?.displayName, profile?.username]);

  async function saveProfile() {
    setBusy(true); setMsg("");
    try { await call.updateProfile({ displayName: name, username: username || undefined }); setMsg("Perfil guardado."); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  /** Solo funciona para la cuenta indicada en MON_ADMIN_BOOTSTRAP_UID (lo comprueba el servidor). */
  async function becomeAdmin() {
    if (!user) return;
    setBusy(true); setMsg("");
    try { await call.grantAdminRole(user.uid); await user.getIdToken(true); setMsg("¡Listo! Ya eres administrador. Recargando…"); setTimeout(() => location.reload(), 1200); }
    catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  function pickTheme(t: "system" | "dark" | "light") {
    setTheme(t);
    if (user && db) void updateDoc(doc(db, "users", user.uid), { "settings.theme": t }).catch(() => undefined);
  }
  return <section className="content-view"><h1>Configuración</h1>
    {setLite && <LitePanel lite={!!lite} setLite={setLite}/>}
    {memoryOn && user && <MemoryPanel/>}
    {voiceOn && <VoicePanel cloudAllowed={!!voiceCloud}/>}
    {user && <PushPanel/>}
    <div className="panel"><h3>Modos de IA</h3>
      <p className="muted tiny">Elige dónde quieres ejecutar Mon IA. La selección se guarda en este dispositivo.</p>
      <div className="seg" role="group" aria-label="Modo de inteligencia artificial">
        <button className={aiMode === "cloud" ? "on" : ""} onClick={() => setAiMode("cloud")}><Cloud size={15}/> Nube</button>
        <button className={aiMode === "computer" ? "on" : ""} onClick={() => setAiMode("computer")}><Monitor size={15}/> Local Computadora</button>
        <button className={aiMode === "phone" ? "on" : ""} onClick={() => setAiMode("phone")}><Smartphone size={15}/> Local Teléfono</button>
        <button className={aiMode === "arduino" ? "on" : ""} onClick={() => setAiMode("arduino")}><Cpu size={15}/> Arduino Local</button>
      </div>
      {aiMode === "cloud" && <p className="muted tiny">Modo actual: modelos Mon en la nube (requiere Internet).</p>}
      {aiMode === "cloud" && <button className="primary small" onClick={() => window.dispatchEvent(new Event("mon-local-setup"))}><Download size={14}/> Activar Mon Local (sin Internet)</button>}
      {aiMode === "computer" && <>
        <MonLocalManager />
        <LocalBackups mode="computer"/>
        <PhoneLocalManager computer/>
        <div className="notice"><b>Separación local / nube</b><p className="tiny">El chat de texto utiliza el modelo que selecciones y mantiene las conversaciones en el almacenamiento local de este navegador. Las imágenes y funciones de IA en la nube no se ejecutan en este modo.</p><p className="tiny">Estado del puente: {localStatus.ok ? `MonLocal detectado (${localStatus.engine || "activo"})` : "No comprobado en este momento"}</p><button className="secondary small" onClick={() => void refreshLocal()} disabled={checkingLocal}><RefreshCw size={14}/> {checkingLocal ? "Comprobando…" : "Comprobar MonLocal"}</button></div>
      </>}
      {aiMode === "arduino" && <div className="notice"><b>Arduino Local</b><p className="tiny">Abre el laboratorio Arduino para instalar las herramientas, detectar tu placa, copiar un programa o cargarlo por USB. La placa exacta y el puerto se seleccionan antes de cargar.</p></div>}
      {aiMode === "phone" && <><PhoneLocalManager/><LocalBackups mode="phone"/></>}
      <p className="tiny muted"><ShieldCheck size={13}/> La selección no elimina ni modifica tus proveedores ni tus claves.</p>
    </div>
    <div className="panel"><h3>Personalización</h3>
      <p className="muted tiny">Se guarda en este dispositivo.</p>
      <div className="field">Tema</div>
      <div className="seg" role="group" aria-label="Tema">{([["system", "Automático"], ["light", "Claro"], ["dark", "Oscuro"]] as const).map(([v, l]) =>
        <button key={v} className={theme === v ? "on" : ""} onClick={() => pickTheme(v)}>{l}</button>)}</div>
      <div className="field">Color</div>
      <div className="swatches" role="group" aria-label="Color de acento">{ACCENTS.map(([id, name, hex]) =>
        <button key={id} className={`swatch${prefs.accent === id ? " on" : ""}`} style={{ background: hex }} title={name} aria-label={name} aria-pressed={prefs.accent === id} onClick={() => setPrefs({ accent: id })}/>)}</div>
      <div className="field">Diseño</div>
      <div className="design-pick" role="group" aria-label="Diseño">{([["clasico", "Clásico", "El de siempre"], ["moderno", "Moderno", "Vidrio y esquinas suaves"], ["suave", "Suave", "Colores pastel y amables"], ["aurora", "Aurora", "Degradados de colores"], ["terminal", "Terminal", "Estilo consola neón"]] as const).map(([v, l, d]) =>
        <button key={v} className={`design-card d-${v}${(prefs.design ?? "clasico") === v ? " on" : ""}`} aria-pressed={(prefs.design ?? "clasico") === v} onClick={() => setPrefs({ design: v })}><span className="design-swatch"/><b>{l}</b><small>{d}</small></button>)}</div>
      <div className="field">Fondo</div>
      <div className="seg" role="group" aria-label="Fondo">{([["on", "Futurista"], ["grid-neon", "Cuadrícula neón"], ["neon", "Bordes neón"], ["off", "Liso"]] as const).map(([v, l]) =>
        <button key={v} className={prefs.fx === v ? "on" : ""} onClick={() => setPrefs({ fx: v })}>{l}</button>)}</div>
      <div className="field">Pelaje de los conejitos (Mon Code y Mon Pics)</div>
      <div className="fur-pick" role="group" aria-label="Pelaje">{FURS.map(([v, l]) =>
        <button key={v} className={prefs.fur === v ? "on" : ""} onClick={() => setPrefs({ fur: v })} aria-pressed={prefs.fur === v}>
          <span className={`fur-dot fur-${v}`}/>{l}</button>)}</div>
      <div className="fur-preview"><Mascot kind="code" size={70}/><Mascot kind="pics" size={70}/></div>
      <div className="field">Emojis de Mon IA</div>
      <div className="seg" role="group" aria-label="Emojis de Mon IA">{([[true, "Con emojis 😊"], [false, "Sin emojis"]] as const).map(([v, l]) =>
        <button key={String(v)} className={(prefs.emojis !== false) === v ? "on" : ""} aria-pressed={(prefs.emojis !== false) === v} onClick={() => setPrefs({ emojis: v })}>{l}</button>)}</div>
      <div className="field">Tamaño de letra</div>
      <div className="seg" role="group" aria-label="Tamaño de letra">{([["normal", "Normal"], ["grande", "Grande"]] as const).map(([v, l]) =>
        <button key={v} className={prefs.size === v ? "on" : ""} onClick={() => setPrefs({ size: v })}>{l}</button>)}</div>
    </div>
    {user ? <>
      <div className="panel"><h3>Perfil</h3>
        <label className="field">Nombre<input value={name} maxLength={60} onChange={e => setName(e.target.value)}/></label>
        <label className="field">Nombre de usuario<input value={username} maxLength={20} onChange={e => setUsername(e.target.value.toLowerCase())} placeholder="minúsculas, números y _"/></label>
        <p className="muted tiny">Tu foto de perfil es la de tu cuenta de Google.</p>
        <div className="row"><button className="primary" disabled={busy} onClick={() => void saveProfile()}>Guardar</button></div></div>
      <PersonalPanel profile={profile}/>
      <div className="panel"><h3>Consumo y límites</h3>
        {usage ? <ul className="plain-list">
          <li>Mensajes hoy: <b>{usage.messagesToday}</b>{usage.unlimited ? " · sin límite" : ` de ${usage.limits.messagesPerDay}`}</li>
          <li>Mensajes esta semana: <b>{usage.messagesThisWeek}</b>{usage.unlimited ? " · sin límite" : ` de ${usage.limits.messagesPerWeek}`} <span className="muted">(se renueva cada lunes)</span></li>
          <li>Imágenes hoy: <b>{usage.imagesToday ?? 0}</b> de {usage.imageLimit ?? usage.limits.imagesPerDay ?? 0}</li>
          {usage.family && <li><Users size={14}/> Uso compartido con <b>{usage.family.members.length}</b> cuentas</li>}
          <li>Máximo por mensaje: {usage.limits.maxInputChars.toLocaleString("es-GT")} caracteres</li></ul>
          : <p className="muted tiny">No se pudo cargar el consumo.</p>}
        <button className="ghost small" onClick={reloadUsage}>Actualizar</button></div>
      <div className="panel"><h3>Cuenta</h3>
        <p className="muted tiny">Tu identificador (UID): <code>{user.uid}</code> <button className="ghost small" onClick={() => { void navigator.clipboard.writeText(user.uid); setMsg("UID copiado."); }}>Copiar</button></p>
        {isAdmin ? <p className="muted tiny">Eres administrador: el acceso privado está arriba a la derecha.</p>
          : <details><summary className="muted tiny">¿Eres el creador de Mon IA?</summary>
            <p className="muted tiny">Si configuraste este UID como administrador inicial (MON_ADMIN_BOOTSTRAP_UID), actívalo aquí. Para cualquier otra cuenta no hace nada.</p>
            <button className="secondary small" disabled={busy} onClick={() => void becomeAdmin()}>Activar administrador</button></details>}
      </div>
    </> : <p className="muted">Inicia sesión para editar tu perfil.</p>}
    {msg && <div className="notice">{msg}</div>}
  </section>;
}

/** Personalizar Mon IA (como en ChatGPT): cómo te llama, a qué te dedicas, qué debe saber de ti y cómo responderte. */
function PersonalPanel({ profile }: { profile: UserProfile | null }) {
  const p = profile?.personal;
  const [on, setOn] = useState(p?.on !== false);
  const [nickname, setNickname] = useState(p?.nickname ?? ""); const [work, setWork] = useState(p?.work ?? "");
  const [about, setAbout] = useState(p?.about ?? ""); const [style, setStyle] = useState(p?.style ?? "");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { setOn(p?.on !== false); setNickname(p?.nickname ?? ""); setWork(p?.work ?? ""); setAbout(p?.about ?? ""); setStyle(p?.style ?? ""); }, [p?.on, p?.nickname, p?.work, p?.about, p?.style]);
  async function save() {
    setBusy(true); setMsg("");
    try { await call.updateProfile({ personal: { on, nickname, work, about, style } }); setMsg("Listo. Mon IA lo usará desde tu próximo mensaje."); }
    catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  return <div className="panel"><h3>Personalizar Mon IA</h3>
    <p className="muted tiny">Mon IA ya sabe tu nombre, tu nombre de usuario, tu plan y cuántos mensajes te quedan. Aquí le cuentas más sobre ti para que te responda a tu manera. Solo tú lo ves.</p>
    <div className="seg" role="group" aria-label="Usar personalización">{([[true, "Usar en mis chats"], [false, "No usar"]] as const).map(([v, l]) =>
      <button key={String(v)} className={on === v ? "on" : ""} aria-pressed={on === v} onClick={() => setOn(v)}>{l}</button>)}</div>
    <label className="field">¿Cómo quieres que te llame?<input value={nickname} maxLength={40} onChange={e => setNickname(e.target.value)} placeholder="Por ejemplo: Capi"/></label>
    <label className="field">¿A qué te dedicas?<input value={work} maxLength={120} onChange={e => setWork(e.target.value)} placeholder="Por ejemplo: estudio y hago juegos web"/></label>
    <label className="field">¿Qué debería saber Mon IA de ti?<textarea value={about} maxLength={500} rows={3} onChange={e => setAbout(e.target.value)} placeholder="Tus gustos, tus proyectos, el teléfono que usas…"/></label>
    <label className="field">¿Cómo quieres que te responda?<textarea value={style} maxLength={300} rows={2} onChange={e => setStyle(e.target.value)} placeholder="Por ejemplo: corto, con ejemplos y sin tecnicismos"/></label>
    <p className="muted tiny">No escribas contraseñas, números de tarjeta ni datos que no quieras que la IA lea. Los chats temporales no usan esto.</p>
    <div className="row"><button className="primary" disabled={busy} onClick={() => void save()}>Guardar</button>{msg && <span className="muted tiny">{msg}</span>}</div>
  </div>;
}
