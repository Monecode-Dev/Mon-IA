import { useEffect, useMemo, useState } from "react";
import { Check, ExternalLink, LogIn, Plug, Search, ShieldCheck, Unplug, X } from "lucide-react";
import ConnectorLogo from "./ConnectorLogo";
import { call, type ConnectorInfo, type ConnectorsInfo, type OAuthSetupField } from "../lib/api";
import ErrorCard from "./ErrorCard";

const AUTH_LABEL: Record<ConnectorInfo["auth"], string> = { oauth: "Inicias sesión en el servicio", token: "Pegas una clave del servicio", none: "Sin cuenta" };
const EXAMPLES = ["¿Qué correos tengo sin leer?", "¿Qué tengo en el calendario esta semana?", "Crea un issue en mi repo con este error", "¿Va a llover mañana en Xela?", "¿Quién va primero en el ranking de mi juego en MonBase?", "Agrega a Todoist: comprar tortillas mañana"];
const RETURN_MSG: Record<string, string> = { ok: "¡Listo! Tu cuenta quedó conectada.", cancelado: "Cancelaste la conexión. No se guardó nada.", expirado: "El enlace para conectar venció. Inténtalo de nuevo.", error: "No se pudo conectar la cuenta. Inténtalo de nuevo." };
export default function Connectors({ signedIn, onLogin }: { signedIn: boolean; onLogin: () => void }) {
  const [info, setInfo] = useState<ConnectorsInfo | null>(null); const [error, setError] = useState<unknown>(null);
  const [q, setQ] = useState(""); const [cat, setCat] = useState("Todos");
  const [open, setOpen] = useState<string | null>(null); const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const load = () => call.connectorsList().then(setInfo).catch(setError);
  useEffect(() => {
    if (!signedIn) return;
    void load();
    // Vuelta de «Conectar» (OAuth): se muestra el resultado y se limpia la dirección.
    const u = new URL(window.location.href); const st = u.searchParams.get("conector");
    if (st) {
      setNotice({ ok: st === "ok", text: RETURN_MSG[st] ?? RETURN_MSG.error });
      ["conector", "c", "tab"].forEach(k => u.searchParams.delete(k)); window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
    }
  }, [signedIn]);

  const connected = useMemo(() => new Map((info?.connected ?? []).map(c => [c.id, c])), [info]);
  const mineCount = (info?.connected ?? []).filter(c => !c.always).length;
  const setupOf = (id: string) => info?.setup?.[id];
  // Los conectores que el administrador aún no configuró solo los ve él (para configurarlos); al resto no le aparecen.
  const visible = useMemo(() => (info?.catalog ?? []).filter(c => c.auth !== "oauth" || info?.oauthReady[c.id] || info?.redirectUri || connected.has(c.id)), [info, connected]);
  const cats = useMemo(() => ["Todos", "Conectados", ...new Set(visible.map(c => c.category))], [visible]);
  const shown = visible.filter(c => (cat === "Todos" || (cat === "Conectados" ? connected.has(c.id) : c.category === cat))
    && `${c.name} ${c.description} ${c.category}`.toLowerCase().includes(q.trim().toLowerCase()));

  if (!signedIn) return <section className="content-view feature-locked"><Plug size={40}/><h1>Conectores</h1>
    <p>Conecta Gmail, GitHub, Google Calendar, Notion y más para que Mon IA use tus cuentas. Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;

  const act = async (c: ConnectorInfo, fn: () => Promise<unknown>, okText: string) => {
    setBusy(c.id); setError(null); setNotice(null);
    try { await fn(); setNotice({ ok: true, text: okText }); setOpen(null); await load(); }
    catch (e) { setError(e); }
    finally { setBusy(null); }
  };
  const connect = (c: ConnectorInfo) => {
    if (c.auth === "oauth") { setBusy(c.id); setError(null); call.connectorStart(c.id).then(r => { window.location.href = r.url; }).catch(e => { setError(e); setBusy(null); }); return; }
    if (c.auth === "none") { void act(c, () => call.connectorConnect(c.id), `${c.name} está activo. Pregúntale a Mon IA en el chat.`); return; }
    setOpen(open === c.id ? null : c.id);
  };

  return <section className="content-view connectors">
    <header className="connectors-head"><div className="connectors-icon"><Plug size={26}/></div><div>
      <h1>Conectores</h1>
      <p className="muted">Conecta tus cuentas y pídele a Mon IA en el chat cosas como {EXAMPLES.slice(0, 3).map((e, i) => <span key={e}>{i ? ", " : ""}«{e}»</span>)}. Cada conexión es solo tuya. Los de información (clima, noticias, Wikipedia…) ya funcionan sin hacer nada.</p>
    </div></header>
    <div className="panel connectors-safety"><ShieldCheck size={18}/><p className="tiny">Tus claves se guardan cifradas y nunca se muestran. Mon IA solo consulta tus cuentas cuando tu mensaje lo necesita, y <b>todo lo que envía, crea o publica te pide confirmar</b> con un botón antes de hacerlo. Puedes desconectar cuando quieras.</p></div>
    {notice && <div className={`panel connectors-notice ${notice.ok ? "ok" : "bad"}`}>{notice.ok ? <Check size={16}/> : <X size={16}/>} {notice.text}<button className="ghost small" onClick={() => setNotice(null)} aria-label="Cerrar"><X size={14}/></button></div>}
    {error != null && <ErrorCard error={error} onClose={() => setError(null)}/>}
    {info?.redirectUri && <p className="tiny muted">Administración: los conectores con inicio de sesión necesitan que registres la app de cada servicio en «Manual y instalación» del panel. Dirección de vuelta para todas: <code>{info.redirectUri}</code></p>}
    <div className="connectors-tools">
      <label className="search"><Search size={14}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar conector" aria-label="Buscar conector"/></label>
      <div className="chips">{cats.map(c => <button key={c} className={`chip${cat === c ? " active" : ""}`} onClick={() => setCat(c)}>{c}{c === "Conectados" && mineCount ? ` (${mineCount})` : ""}</button>)}</div>
    </div>
    {!info && !error && <p className="muted">Cargando conectores…</p>}
    <div className="connectors-grid">{shown.map(c => {
      const conn = connected.get(c.id); const ready = c.auth !== "oauth" || info?.oauthReady[c.id];
      return <article key={c.id} className={`panel connector${conn ? " on" : ""}`}>
        <div className="connector-top">
          <ConnectorLogo id={c.id} name={c.name}/>
          <div className="connector-name"><b>{c.name}</b><span className="tiny muted">{c.category} · {AUTH_LABEL[c.auth]}</span></div>
          {conn && <span className={`connector-state${conn.needsReconnect ? " warn" : ""}`}>{conn.needsReconnect ? "Reconectar" : conn.always ? "Siempre activo" : "Conectado"}</span>}
        </div>
        <p className="tiny">{c.description}</p>
        {conn && conn.account && c.auth !== "none" && <p className="tiny muted">Cuenta: {conn.account}</p>}
        <div className="row">
          {(!conn || conn.needsReconnect) && (ready || !setupOf(c.id)) && <button className="primary small" disabled={busy === c.id || !ready} onClick={() => connect(c)}>{busy === c.id ? "Conectando…" : !ready ? "Aún no disponible" : c.auth === "none" ? "Activar" : conn ? "Reconectar" : "Conectar"}</button>}
          {!ready && setupOf(c.id) && <button className="primary small" onClick={() => setOpen(open === `setup:${c.id}` ? null : `setup:${c.id}`)}>Configurar (admin)</button>}
          {conn && <TryButton c={c}/>}
          {conn && !conn.always && <button className="ghost small" disabled={busy === c.id} onClick={() => { if (confirm(`¿Desconectar ${c.name}? Se borra la clave guardada.`)) void act(c, () => call.connectorDisconnect(c.id), `${c.name} se desconectó.`); }}><Unplug size={14}/> Desconectar</button>}
        </div>
        {!ready && !setupOf(c.id) && <p className="tiny muted">El administrador de Mon IA todavía no activó {c.name}.</p>}
        {open === `setup:${c.id}` && setupOf(c.id) && <OAuthSetup c={c} fields={setupOf(c.id)!} redirectUri={info?.redirectUri ?? ""}
          alsoFor={(info?.catalog ?? []).filter(x => x.id !== c.id && setupOf(x.id)?.[0]?.name === setupOf(c.id)![0].name).map(x => x.name)}
          onDone={() => { setOpen(null); setNotice({ ok: true, text: `Listo: ${c.name} ya se puede conectar.` }); void load(); }}/>}
        {open === c.id && c.auth === "token" && <TokenForm c={c} busy={busy === c.id} onCancel={() => setOpen(null)}
          onSave={fields => void act(c, () => call.connectorConnect(c.id, fields), `${c.name} quedó conectado.`)}/>}
      </article>;
    })}</div>
    {info && !shown.length && <p className="muted">No hay conectores con ese filtro.</p>}
    <p className="tiny muted">Ideas para el chat: {EXAMPLES.map(e => `«${e}»`).join(" · ")}</p>
  </section>;
}

/** Administrador: registra la app del servicio (una sola vez) y pega aquí su ID y secreto. */
function OAuthSetup({ c, fields, redirectUri, alsoFor, onDone }: { c: ConnectorInfo; fields: OAuthSetupField[]; redirectUri: string; alsoFor: string[]; onDone: () => void }) {
  const [v, setV] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setErr(null);
    try { for (const f of fields) await call.adminSetSecret(f.name, (v[f.name] ?? "").trim()); onDone(); }
    catch (e) { setErr(e instanceof Error ? e.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  };
  return <form className="connector-form" onSubmit={e => { e.preventDefault(); void save(); }}>
    <p className="tiny"><b>Solo una vez:</b> registra Mon IA como app en {c.name}{alsoFor.length ? ` (sirve también para ${alsoFor.join(", ")})` : ""}. Después cada persona conecta su propia cuenta.</p>
    <ol className="tiny">{fields[0].steps.map(s => <li key={s}>{s}</li>)}{fields.slice(1).flatMap(f => f.steps).map(s => <li key={s}>{s}</li>)}</ol>
    {redirectUri && <p className="tiny">Dirección de vuelta: <code className="copyable" onClick={() => void navigator.clipboard?.writeText(redirectUri)} title="Copiar">{redirectUri}</code></p>}
    <a className="tiny" href={fields[0].url} target="_blank" rel="noreferrer">Abrir la consola de {c.name} <ExternalLink size={12}/></a>
    {fields.map(f => <label key={f.name} className="tiny">{f.label}
      <input type={/SECRET/.test(f.name) ? "password" : "text"} autoComplete="off" spellCheck={false} value={v[f.name] ?? ""} onChange={e => setV(x => ({ ...x, [f.name]: e.target.value }))} required/></label>)}
    {err && <p className="tiny error-text">{err}</p>}
    <div className="row"><button className="primary small" disabled={busy || fields.some(f => !(v[f.name] ?? "").trim())}>{busy ? "Guardando…" : "Guardar y activar"}</button></div>
  </form>;
}

function TokenForm({ c, busy, onSave, onCancel }: { c: ConnectorInfo; busy: boolean; onSave: (f: Record<string, string>) => void; onCancel: () => void }) {
  const [v, setV] = useState<Record<string, string>>({});
  return <form className="connector-form" onSubmit={e => { e.preventDefault(); onSave(v); }}>
    <ol className="tiny">{c.tokenSteps.map(s => <li key={s}>{s}</li>)}</ol>
    {c.tokenUrl && <a className="tiny" href={c.tokenUrl} target="_blank" rel="noreferrer">Abrir {c.name} <ExternalLink size={12}/></a>}
    {c.fields.map(f => <label key={f.key} className="tiny">{f.label}
      <input type={f.secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={f.placeholder} value={v[f.key] ?? ""} onChange={e => setV(x => ({ ...x, [f.key]: e.target.value }))} required/></label>)}
    <div className="row"><button className="primary small" disabled={busy}>{busy ? "Comprobando…" : "Guardar y conectar"}</button><button type="button" className="ghost small" onClick={onCancel}>Cancelar</button></div>
  </form>;
}

/** Prueba una acción de lectura para ver que la conexión funciona. */
function TryButton({ c }: { c: ConnectorInfo }) {
  const reads = c.actions.filter(a => !a.write);
  const [openForm, setOpenForm] = useState(false); const [a, setA] = useState(reads[0]?.id ?? "");
  const [params, setParams] = useState<Record<string, string>>({}); const [out, setOut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  if (!reads.length) return null;
  const action = reads.find(x => x.id === a) ?? reads[0];
  const run = async () => {
    setBusy(true); setErr(null); setOut(null);
    try { setOut((await call.connectorRun({ id: c.id, action: action.id, params })).result); }
    catch (e) { setErr(e instanceof Error ? e.message : "No se pudo."); }
    finally { setBusy(false); }
  };
  return <>
    <button className="ghost small" onClick={() => setOpenForm(!openForm)}>Probar</button>
    {openForm && <div className="connector-form">
      {reads.length > 1 && <select value={action.id} onChange={e => { setA(e.target.value); setParams({}); }} aria-label="Acción">{reads.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select>}
      {action.params.map(p => <label key={p.key} className="tiny">{p.label}{p.required ? " *" : ""}<input value={params[p.key] ?? ""} onChange={e => setParams(x => ({ ...x, [p.key]: e.target.value }))}/></label>)}
      <div className="row"><button className="primary small" disabled={busy || action.params.some(p => p.required && !params[p.key]?.trim())} onClick={() => void run()}>{busy ? "Consultando…" : action.label}</button></div>
      {err && <p className="tiny error-text">{err}</p>}
      {out && <pre className="connector-out">{out}</pre>}
    </div>}
  </>;
}
