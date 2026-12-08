import { useEffect, useState } from "react";
import { addDoc, collection, onSnapshot, query, serverTimestamp, where } from "firebase/firestore";
import { doc, updateDoc } from "firebase/firestore";
import { Check, Clock, X, Cloud, Monitor, Smartphone, RefreshCw, ShieldCheck, Cpu } from "lucide-react";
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

export function PlansView({ user, activePlan, expires, onLogin }: { user: User | null; activePlan: string; expires?: number; onLogin: () => void }) {
  const [reqs, setReqs] = useState<ManualPaymentRequest[]>([]);
  const [ref_, setRef] = useState("");
  const [picked, setPicked] = useState<"pro" | "coding" | "max" | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || !db) return;
    return onSnapshot(query(collection(db, "manualPaymentRequests"), where("uid", "==", user.uid)),
      s => setReqs(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ManualPaymentRequest, "id">) }))), () => undefined);
  }, [user]);

  async function request() {
    if (!user || !db || !picked) return;
    const plan = PLANS.find(p => p.id === picked)!;
    setBusy(true); setMsg("");
    try {
      await addDoc(collection(db, "manualPaymentRequests"), { uid: user.uid, requestedPlan: picked, amountQ: plan.monthlyPriceQ, status: "pending", createdAt: serverTimestamp(), paymentReference: ref_.trim().slice(0, 120) });
      setMsg("Solicitud enviada. El creador revisará si el pago llegó y activará tu plan."); setPicked(null); setRef("");
    } catch { setMsg("No se pudo enviar la solicitud. Revisa tu conexión."); } finally { setBusy(false); }
  }
  async function redeem() {
    setBusy(true); setMsg("");
    try { await call.redeemPromoCode(code); setMsg("¡Código canjeado! Tu plan ya está activo."); setCode(""); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  }
  const hasPending = reqs.some(r => r.status === "pending");

  return <section className="content-view"><h1>Planes Mon</h1>
    <p className="muted">Precios mensuales en quetzales. Plan actual: <b>{PLANS.find(p => p.id === activePlan)?.name}</b>{expires && activePlan !== "free" ? ` · vence el ${new Date(expires).toLocaleDateString("es-GT")}` : ""}.</p>
    <div className="plans-grid">{PLANS.map(p => <article className={`plan-card${p.id === activePlan ? " current" : ""}`} key={p.id}>
      <h2>{p.name}</h2><div className="price">Q{p.monthlyPriceQ}<small>/mes</small></div>
      <div className="models">{p.models.join(" · ")}</div><ul>{p.features.map(f => <li key={f}>{f}</li>)}</ul>
      {p.id === "free" ? <button className="secondary full" disabled>{activePlan === "free" ? "Plan actual" : "Incluido"}</button>
        : ORDER.indexOf(p.id) <= ORDER.indexOf(activePlan as (typeof ORDER)[number]) && p.id === activePlan ? <button className="secondary full" disabled>Plan actual</button>
        : <button className="secondary full" disabled={!user || hasPending} onClick={() => setPicked(p.id as "pro")}>{hasPending ? "Hay una solicitud pendiente" : "Solicitar acceso"}</button>}
    </article>)}</div>
    {!user && <p className="muted tiny">Inicia sesión para solicitar un plan. <button className="link" onClick={onLogin}>Continuar con Google</button></p>}
    {picked && user && <div className="panel"><h3>Pago manual: plan {PLANS.find(p => p.id === picked)?.name} (Q{PLANS.find(p => p.id === picked)?.monthlyPriceQ})</h3>
      <p className="muted tiny">Realiza tu pago como te indique el creador y escribe aquí tu referencia (número de boleta, nombre del depositante, etc.). Una captura por sí sola no activa el plan: el creador confirma que el dinero llegó.</p>
      <input value={ref_} onChange={e => setRef(e.target.value)} maxLength={120} placeholder="Referencia del pago" aria-label="Referencia del pago"/>
      <div className="row"><button className="primary" disabled={busy || !ref_.trim()} onClick={() => void request()}>Enviar solicitud</button><button className="ghost" onClick={() => setPicked(null)}>Cancelar</button></div></div>}
    {user && <div className="panel"><h3>¿Tienes un código promocional?</h3>
      <div className="row"><input value={code} onChange={e => setCode(e.target.value)} placeholder="CÓDIGO" aria-label="Código promocional"/><button className="secondary" disabled={busy || !code.trim()} onClick={() => void redeem()}>Canjear</button></div></div>}
    {msg && <div className="notice">{msg}</div>}
    {reqs.length > 0 && <div className="panel"><h3>Mis solicitudes</h3><ul className="plain-list">{reqs.map(r => <li key={r.id}>
      {r.status === "pending" ? <Clock size={14}/> : r.status === "confirmed" ? <Check size={14}/> : <X size={14}/>}
      <b>{PLANS.find(p => p.id === r.requestedPlan)?.name}</b> · Q{r.amountQ} · {STATUS[r.status]}{r.createdAt ? ` · ${r.createdAt.toDate().toLocaleDateString("es-GT")}` : ""}</li>)}</ul></div>}
  </section>;
}

const ACCENTS: [string, string, string][] = [["mon", "Azul Mon", "#2a8cff"], ["cian", "Cian", "#00a9c9"], ["violeta", "Violeta", "#7c5cff"], ["verde", "Verde", "#10a36b"], ["rosa", "Rosa", "#e03d8f"], ["naranja", "Naranja", "#e8700f"]];
type Prefs = { accent: string; fx: "on" | "off"; size: "normal" | "grande"; fur: "blanco" | "beige" | "chocolate" };
const FURS = [["blanco", "Blanco"], ["beige", "Beige"], ["chocolate", "Chocolate"]] as const;

export function SettingsView({ user, profile, theme, setTheme, prefs, setPrefs, usage, reloadUsage, isAdmin, aiMode, setAiMode }: {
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
    <div className="panel"><h3>Modos de IA</h3>
      <p className="muted tiny">Elige dónde quieres ejecutar Mon IA. La selección se guarda en este dispositivo.</p>
      <div className="seg" role="group" aria-label="Modo de inteligencia artificial">
        <button className={aiMode === "cloud" ? "on" : ""} onClick={() => setAiMode("cloud")}><Cloud size={15}/> Nube</button>
        <button className={aiMode === "computer" ? "on" : ""} onClick={() => setAiMode("computer")}><Monitor size={15}/> Local Computadora</button>
        <button className={aiMode === "phone" ? "on" : ""} onClick={() => setAiMode("phone")}><Smartphone size={15}/> Local Teléfono</button>
        <button className={aiMode === "arduino" ? "on" : ""} onClick={() => setAiMode("arduino")}><Cpu size={15}/> Arduino Local</button>
      </div>
      {aiMode === "cloud" && <p className="muted tiny">Modo actual: proveedores configurados (requiere Internet).</p>}
      {aiMode === "computer" && <>
        <MonLocalManager />
        <div className="notice"><b>Separación local / nube</b><p className="tiny">El chat de texto utiliza el modelo que selecciones y mantiene las conversaciones en el almacenamiento local de este navegador. Las imágenes y funciones de IA en la nube no se ejecutan en este modo.</p><p className="tiny">Estado del puente: {localStatus.ok ? `MonLocal detectado (${localStatus.engine || "activo"})` : "No comprobado en este momento"}</p><button className="secondary small" onClick={() => void refreshLocal()} disabled={checkingLocal}><RefreshCw size={14}/> {checkingLocal ? "Comprobando…" : "Comprobar MonLocal"}</button></div>
      </>}
      {aiMode === "arduino" && <div className="notice"><b>Arduino Local</b><p className="tiny">Abre el laboratorio Arduino para instalar las herramientas, detectar tu placa, copiar un programa o cargarlo por USB. La placa exacta y el puerto se seleccionan antes de cargar.</p></div>}
      {aiMode === "phone" && <div className="notice"><b>MonLocal Mobile · Android</b><p className="tiny">Modo reservado para la futura aplicación Android nativa. No ejecuta modelos en este navegador y no usa la nube como sustituto. La arquitectura Android está documentada, pero aún falta el cliente nativo y las pruebas en dispositivos.</p></div>}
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
      <div className="field">Fondo</div>
      <div className="seg" role="group" aria-label="Fondo">{([["on", "Futurista"], ["off", "Liso"]] as const).map(([v, l]) =>
        <button key={v} className={prefs.fx === v ? "on" : ""} onClick={() => setPrefs({ fx: v })}>{l}</button>)}</div>
      <div className="field">Pelaje de los conejitos (Mon Code y Mon Pics)</div>
      <div className="fur-pick" role="group" aria-label="Pelaje">{FURS.map(([v, l]) =>
        <button key={v} className={prefs.fur === v ? "on" : ""} onClick={() => setPrefs({ fur: v })} aria-pressed={prefs.fur === v}>
          <span className={`fur-dot fur-${v}`}/>{l}</button>)}</div>
      <div className="fur-preview"><Mascot kind="code" size={70}/><Mascot kind="pics" size={70}/></div>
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
      <div className="panel"><h3>Consumo y límites</h3>
        {usage ? <ul className="plain-list">
          <li>Mensajes hoy: <b>{usage.messagesToday}</b>{usage.unlimited ? " · sin límite" : ` de ${usage.limits.messagesPerDay}`}</li>
          <li>Mensajes este mes: <b>{usage.messagesThisMonth}</b>{usage.unlimited ? " · sin límite" : ` de ${usage.limits.messagesPerMonth}`}</li>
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
