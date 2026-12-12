import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Check, CircleAlert, ClipboardCopy, ExternalLink, KeyRound, RefreshCw, Save, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { call, type AdminStatus } from "../../lib/api";
import ErrorCard from "../ErrorCard";
import Markdown from "../Markdown";
import RULES from "../../../firestore.rules?raw";
import INDEXES from "../../../firestore.indexes.json?raw";
import GUIDE from "../../../PUBLICAR.md?raw";

function Copy({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return <button className="secondary small" onClick={() => { void navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1400); }}>{ok ? <Check size={13}/> : <ClipboardCopy size={13}/>} {ok ? "Copiado" : label}</button>;
}
const Mark = ({ ok, warn }: { ok: boolean; warn?: boolean }) => ok ? <span className="st ok"><Check size={13}/></span> : <span className={`st ${warn ? "warn" : "bad"}`}><CircleAlert size={13}/></span>;

/** «Manual y instalación»: estado en vivo, claves guardadas, variables, reglas de Firebase, guía completa y notas. */
export default function Manual() {
  const [st, setSt] = useState<AdminStatus | null>(null); const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(""); const [notes, setNotes] = useState(""); const [notesSaved, setNotesSaved] = useState(true);
  const [phrase, setPhrase] = useState(""); const [sec, setSec] = useState<"estado" | "claves" | "vercel" | "firebase" | "guia" | "notas">("estado");
  const load = () => { setBusy(true); call.adminStatus().then(setSt).catch(setError).finally(() => setBusy(false)); };
  useEffect(() => { load(); if (db) void getDoc(doc(db, "config", "adminNotes")).then(s => setNotes(String(s.data()?.text ?? ""))).catch(() => undefined); }, []);
  async function saveSecret(name: string, value: string) {
    setError(null); setMsg("");
    try { await call.adminSetSecret(name, value); setVals(v => ({ ...v, [name]: "" })); setMsg(value ? `${name} guardada. Se usa al momento (en menos de 30 s), sin desplegar.` : `${name} borrada del panel.`); load(); }
    catch (e) { setError(e); }
  }
  const checks: [string, boolean, string, boolean?][] = st ? [
    ["Clave de Firebase del servidor (FIREBASE_SERVICE_ACCOUNT en Vercel)", st.env.FIREBASE_SERVICE_ACCOUNT, "Sin ella no funciona nada del servidor. Va en Vercel."],
    [`Creadores (MON_ADMIN_BOOTSTRAP_UID en Vercel): ${st.env.MON_ADMIN_BOOTSTRAP_UID}`, st.env.MON_ADMIN_BOOTSTRAP_UID > 0, "Tu UID; para varios, sepáralos con comas."],
    [`Frase del panel (${st.env.MON_ADMIN_PHRASE === "vercel" ? "en Vercel" : st.env.MON_ADMIN_PHRASE === "panel" ? "guardada en el panel" : "falta"})`, st.env.MON_ADMIN_PHRASE !== "none", "Puedes cambiarla en «Claves de API»."],
    [`Proveedores de IA activos con clave: ${st.providers.filter(p => p.enabled && p.hasKey && p.status === "ok").length}`, st.providers.some(p => p.enabled && p.hasKey && p.status === "ok"), "Pestaña «Proveedores IA»: activa Gemini y pulsa «Verificar»."],
    [`Modelos Mon conectados: ${st.models.total - st.models.missing.length} de ${st.models.total}`, st.models.missing.length === 0, st.models.missing.length ? `Faltan: ${st.models.missing.join(", ")} (pestaña «Modelos Mon»).` : "Todos conectados.", st.models.missing.length > 0 && st.models.missing.length < st.models.total],
    ["Imágenes (Cloudflare para Mon Pics y Stickys)", st.images, "Opcional: pon el Account ID y el token en «Claves de API».", true]
  ] : [];
  return <div className="manual">
    <div className="seg manual-tabs">{([["estado", "Estado"], ["claves", "Claves de API"], ["vercel", "Vercel"], ["firebase", "Reglas de Firebase"], ["guia", "Guía completa"], ["notas", "Mis notas"]] as const).map(([k, l]) =>
      <button key={k} className={sec === k ? "on" : ""} onClick={() => setSec(k)}>{l}</button>)}</div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {msg && <div className="cmd-toast" onClick={() => setMsg("")}>{msg}</div>}

    {sec === "estado" && <div className="panel">
      <div className="row between" style={{ marginTop: 0 }}><h3 style={{ margin: 0 }}>Estado de Mon IA</h3><button className="ghost small" onClick={load} disabled={busy}><RefreshCw size={13}/> Actualizar</button></div>
      {!st ? <p className="muted">{busy ? "Comprobando…" : "No se pudo leer el estado."}</p> : <>
        {checks.map(([t, ok, help, warn]) => <div key={t} className="check-row"><Mark ok={ok} warn={warn}/><div><b>{t}</b><small className="muted">{help}</small></div></div>)}
        <p className="tiny muted">Usuarios: {st.counts.users} · Apps publicadas: {st.counts.apps} · Hora del servidor: {new Date(st.time).toLocaleString("es-GT")}</p>
        <p className="tiny muted">El chat sin cuenta necesita «Anónimo» activado en Firebase → Authentication → Método de acceso (no se puede comprobar desde aquí).</p>
      </>}
    </div>}

    {sec === "claves" && <div className="panel">
      <h3><KeyRound size={15}/> Claves de API</h3>
      <p className="tiny muted">Pégalas aquí y el servidor las usa <b>al momento</b>, sin tocar Vercel ni volver a desplegar. Se guardan cifradas en reposo por Google y <b>ningún navegador puede leerlas</b> (ni siquiera el tuyo): solo verás los últimos 4 caracteres. Si una clave también está en Vercel, manda la de Vercel.{st && !st.isOwner && " Solo los creadores pueden cambiarlas."}</p>
      {st?.secrets.map(s => <div key={s.name} className="secret-row">
        <div className="secret-meta"><b>{s.label}</b><code>{s.name}</code><small className="muted">{s.help} <a href={s.url} target="_blank" rel="noopener">Conseguirla <ExternalLink size={11}/></a></small>
          {s.steps?.length ? <details className="key-steps"><summary>Cómo conseguirla, paso a paso</summary><ol>{s.steps.map((x, i) => <li key={i}>{x}</li>)}<li>Pégala en el campo de abajo y pulsa «Guardar». Funciona al momento.</li></ol></details> : null}</div>
        <span className={`badge${s.source === "none" ? " bad" : ""}`}>{s.source === "vercel" ? "en Vercel" : s.source === "panel" ? `guardada ${s.masked}` : "falta"}</span>
        <div className="row secret-edit"><input type="password" autoComplete="off" value={vals[s.name] ?? ""} placeholder={s.source === "panel" ? "Pegar una nueva para reemplazarla" : "Pega la clave aquí"} onChange={e => setVals(v => ({ ...v, [s.name]: e.target.value }))}/>
          <button className="primary small" disabled={!vals[s.name]?.trim() || !st.isOwner} onClick={() => void saveSecret(s.name, vals[s.name])}><Save size={13}/> Guardar</button>
          {s.source === "panel" && <button className="ghost small" disabled={!st.isOwner} onClick={() => { if (confirm(`¿Borrar ${s.name} del panel?`)) void saveSecret(s.name, ""); }} aria-label={`Borrar ${s.name}`}><Trash2 size={13}/></button>}</div>
      </div>)}
      <div className="secret-row"><div className="secret-meta"><b>Frase del panel</b><code>MON_ADMIN_PHRASE</code><small className="muted">Si está en Vercel, manda la de Vercel. Aquí se guarda solo su huella (no se puede leer).</small></div>
        <span className="badge">{st?.env.MON_ADMIN_PHRASE === "vercel" ? "en Vercel" : st?.env.MON_ADMIN_PHRASE === "panel" ? "guardada" : "falta"}</span>
        <div className="row secret-edit"><input type="password" autoComplete="new-password" value={phrase} onChange={e => setPhrase(e.target.value)} placeholder="Nueva frase (8+ caracteres)"/>
          <button className="primary small" disabled={phrase.length < 8 || !st?.isOwner} onClick={() => { void saveSecret("MON_ADMIN_PHRASE", phrase); setPhrase(""); }}><Save size={13}/> Guardar</button></div></div>
    </div>}

    {sec === "vercel" && <div className="panel">
      <h3>Variables de entorno de Vercel</h3>
      <p className="tiny muted">Vercel → tu proyecto → Settings → Environment Variables. Después de cambiar una variable: Deployments → ⋯ → Redeploy. <b>Solo las dos primeras son obligatorias en Vercel</b>; las demás puedes ponerlas en «Claves de API» y te ahorras desplegar.</p>
      <table className="env-table"><thead><tr><th>Key</th><th>Value</th><th/></tr></thead><tbody>
        {([["FIREBASE_SERVICE_ACCOUNT", "Todo el contenido del archivo .json de Firebase (Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada)", true],
          ["MON_ADMIN_BOOTSTRAP_UID", "Tu UID (Configuración → Cuenta). Varios: UID1,UID2", true],
          ["MON_ADMIN_PHRASE", "Tu frase del panel (o guárdala en «Claves de API»)", false],
          ...(st?.secrets.map(s => [s.name, `${s.help} (o guárdala en «Claves de API»)`, false] as [string, string, boolean]) ?? []),
          ["MON_IMAGES_PER_DAY", "Opcional: tope diario de imágenes para todos (también se cambia en «Configuración»)", false]] as [string, string, boolean][]).map(([k, v, must]) =>
          <tr key={k}><td><code>{k}</code>{must && <span className="badge">obligatoria</span>}</td><td className="tiny">{v}</td><td><Copy text={k} label="Copiar nombre"/></td></tr>)}
      </tbody></table>
    </div>}

    {sec === "firebase" && <div className="panel">
      <h3>Reglas de Firestore</h3>
      <p className="tiny muted">Firebase → Firestore Database → pestaña <b>Reglas</b> → borra todo → pega → <b>Publicar</b>. Hazlo cada vez que una versión nueva lo indique.</p>
      <div className="row"><Copy text={RULES} label="Copiar reglas completas"/><a className="btn secondary" href="https://console.firebase.google.com/project/mon-ia-7fa1e/firestore/rules" target="_blank" rel="noopener"><ExternalLink size={13}/> Abrir reglas en Firebase</a></div>
      <pre className="code-copy">{RULES}</pre>
      <h3>Índices</h3>
      <p className="tiny muted">Firestore → Índices: «userUsage» (day ↑, messages ↓), «manualPaymentRequests» (status ↑, createdAt ↑) y la exención de campo único «chats · updatedAt» con «Grupo de colecciones» descendente. Si algún día falta otro, el error trae un enlace para crearlo.</p>
      <details><summary className="tiny">Ver archivo de índices</summary><pre className="code-copy">{INDEXES}</pre><Copy text={INDEXES}/></details>
      <h3>Autenticación</h3>
      <p className="tiny muted">Authentication → Método de acceso: <b>Google</b> y <b>Anónimo</b> habilitados. Configuración → Dominios autorizados: tu dirección de Vercel (sin https://).</p>
    </div>}

    {sec === "guia" && <div className="panel md"><Markdown text={GUIDE}/></div>}

    {sec === "notas" && <div className="panel">
      <h3>Mis notas</h3><p className="tiny muted">Recordatorios privados para los administradores (no pongas claves aquí: usa «Claves de API»).</p>
      <textarea rows={10} value={notes} onChange={e => { setNotes(e.target.value); setNotesSaved(false); }} placeholder="Ej.: renovar el plan Pro de Ana el 1 de enero…"/>
      <div className="row"><button className="primary small" disabled={notesSaved || !db} onClick={() => void setDoc(doc(db!, "config", "adminNotes"), { text: notes.slice(0, 20000), updatedAt: serverTimestamp() }).then(() => setNotesSaved(true)).catch(setError)}><Save size={13}/> {notesSaved ? "Guardado" : "Guardar notas"}</button></div>
    </div>}
  </div>;
}
