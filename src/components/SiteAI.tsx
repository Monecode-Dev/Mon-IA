import { useEffect, useId, useState } from "react";
import { Check, Copy, Globe, KeyRound, Pause, Play, RefreshCw, Trash2, X } from "lucide-react";
import { call, type SiteAi, type SiteDisplay, type SiteTool } from "../lib/api";
import ErrorCard from "./ErrorCard";

const TOOLS: { key: SiteTool; label: string; hint: string }[] = [
  { key: "chat", label: "Chat de Mon IA", hint: "Responde preguntas de tus visitantes." },
  { key: "code", label: "Mon Code", hint: "Ayuda a escribir y explicar código." },
  { key: "pics", label: "Mon Pics", hint: "Crea imágenes a partir de una idea." }
];
const STATUS: Record<SiteAi["status"], { label: string; bad?: boolean }> = {
  pending: { label: "En revisión" }, approved: { label: "Aprobada" }, rejected: { label: "Rechazada", bad: true }, revoked: { label: "Desactivada", bad: true }
};
const DISPLAYS: { key: SiteDisplay; label: string; hint: string }[] = [
  { key: "bubble", label: "Burbuja flotante", hint: "Una esfera en la esquina que abre el chat al pulsarla." },
  { key: "inline", label: "Chat en la página", hint: "El chat se ve dentro de tu página, donde pegues el código." }
];
function DisplayPick({ value, onChange }: { value: SiteDisplay; onChange: (v: SiteDisplay) => void }) {
  const group = useId();
  return <fieldset className="siteai-tools"><legend>Cómo se ve en tu página</legend>{DISPLAYS.map(d =>
    <label key={d.key} className="siteai-tool"><input type="radio" name={group} checked={value === d.key} onChange={() => onChange(d.key)}/><span><strong>{d.label}</strong><small className="muted">{d.hint}</small></span></label>)}</fieldset>;
}
const day = (ms: number) => (ms ? new Date(ms).toLocaleDateString("es-GT", { day: "numeric", month: "short", year: "numeric" }) : "");
const snippetFor = (key: string) => `<script src="${window.location.origin}/mon-widget.js" data-key="${key}" async></script>`;

/** «IA en tu página web»: solicitar, ver y administrar el asistente de Mon IA para una página propia. Con `admin`, revisa todas las solicitudes. */
export default function SiteAI({ signedIn, onLogin, admin = false }: { signedIn: boolean; onLogin: () => void; admin?: boolean }) {
  const [sites, setSites] = useState<SiteAi[] | null>(null); const [error, setError] = useState<unknown>(null);
  const [domain, setDomain] = useState(""); const [name, setName] = useState(""); const [tools, setTools] = useState<SiteTool[]>(["chat"]); const [display, setDisplay] = useState<SiteDisplay>("bubble");
  const [cap, setCap] = useState(100); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(""); const [filter, setFilter] = useState<SiteAi["status"] | "all">("pending");

  const load = () => {
    if (!signedIn && !admin) { setSites([]); return; }
    setError(null);
    void (admin ? call.adminSiteAi() : call.mySiteAi()).then(r => setSites(r.sites)).catch(e => { setError(e); setSites(s => s ?? []); });
  };
  useEffect(load, [signedIn, admin]);
  const flash = (t: string) => { setMsg(t); setTimeout(() => setMsg(""), 4000); };

  async function send() {
    if (!domain.trim()) { flash("Escribe el dominio de tu página, por ejemplo mitienda.com."); return; }
    if (!tools.length) { flash("Elige al menos una herramienta."); return; }
    setBusy(true); setError(null);
    try {
      await call.siteAiRequest({ domain: domain.trim(), name: name.trim(), tools, display, dailyCap: cap, note: note.trim() });
      setDomain(""); setName(""); setNote(""); setTools(["chat"]); setDisplay("bubble"); setCap(100);
      flash("Listo, tu solicitud se envió. Te avisamos aquí cuando el equipo la revise."); load();
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function act(s: SiteAi, action: "pause" | "resume" | "delete" | "rotate") {
    if (action === "delete" && !confirm(`¿Borrar «${s.name || s.domain}»? El asistente dejará de funcionar en esa página.`)) return;
    if (action === "rotate" && !confirm("¿Crear una clave nueva? La anterior deja de funcionar y tendrás que cambiar el código en tu página.")) return;
    try { await call.siteAiUpdate(s.id, action); flash(action === "rotate" ? "Clave nueva lista. Copia el código otra vez." : "Cambios guardados."); load(); } catch (e) { setError(e); }
  }
  async function saveSettings(s: SiteAi, t: SiteTool[], c: number, d: SiteDisplay) {
    if (!t.length) { flash("Deja al menos una herramienta."); return; }
    try { await call.siteAiUpdate(s.id, "settings", { tools: t, display: d, dailyCap: c }); flash("Cambios guardados."); load(); } catch (e) { setError(e); }
  }
  async function review(s: SiteAi, status: "approved" | "rejected" | "revoked") {
    let why = "";
    if (status !== "approved") { const r = prompt(status === "rejected" ? "¿Por qué se rechaza? (lo verá la persona)" : "¿Por qué se desactiva? (lo verá la persona)"); if (r === null) return; why = r; }
    try { await call.adminReviewSiteAi(s.id, status, why); load(); } catch (e) { setError(e); }
  }
  async function copy(key: string) {
    try { await navigator.clipboard.writeText(snippetFor(key)); setCopied(key); setTimeout(() => setCopied(""), 2500); } catch { flash("No se pudo copiar. Selecciona el código y cópialo a mano."); }
  }
  const toggle = (list: SiteTool[], t: SiteTool) => (list.includes(t) ? list.filter(x => x !== t) : [...list, t]);

  if (admin) {
    const shown = (sites ?? []).filter(s => filter === "all" || s.status === filter);
    return <div className="siteai admin">
      <p className="muted">Solicitudes para poner Mon IA en páginas web. Cada respuesta usa los mensajes e imágenes del plan de quien la pidió.</p>
      <div className="row between"><div className="seg" role="tablist">{(["pending", "approved", "rejected", "revoked", "all"] as const).map(f =>
        <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f === "all" ? "Todas" : STATUS[f].label}{f !== "all" && sites ? ` (${sites.filter(s => s.status === f).length})` : ""}</button>)}</div>
        <button className="ghost small" onClick={load} aria-label="Actualizar" title="Actualizar"><RefreshCw size={14}/></button></div>
      <ErrorCard error={error} onClose={() => setError(null)} onRetry={load} compact/>
      {!sites ? <p className="muted">Cargando…</p> : !shown.length ? <p className="muted">No hay solicitudes aquí.</p> :
        <div className="siteai-list">{shown.map(s => <div key={s.id} className="siteai-card">
          <div className="row between"><strong><Globe size={14}/> {s.domain}</strong><span className={`badge ${STATUS[s.status].bad ? "bad" : ""}`}>{STATUS[s.status].label}{s.paused ? " · en pausa" : ""}</span></div>
          <div className="muted small">{s.name && <>{s.name} · </>}{s.ownerName || "Sin nombre"}{s.ownerEmail ? ` (${s.ownerEmail})` : ""} · {day(s.createdAtMs)}</div>
          <div className="small">Herramientas: {s.toolLabels.join(", ")} · Límite diario: {s.dailyCap} · Hoy: {s.usedToday}</div>
          {s.note && <div className="small siteai-note">«{s.note}»</div>}
          {s.reviewNote && <div className="small muted">Nota: {s.reviewNote}</div>}
          <div className="row siteai-actions">
            {s.status !== "approved" && <button className="primary small" onClick={() => void review(s, "approved")}><Check size={14}/> Aprobar</button>}
            {s.status === "pending" && <button className="secondary small" onClick={() => void review(s, "rejected")}><X size={14}/> Rechazar</button>}
            {s.status === "approved" && <button className="secondary small" onClick={() => void review(s, "revoked")}><X size={14}/> Desactivar</button>}
          </div>
        </div>)}</div>}
    </div>;
  }

  return <section className="content-view siteai">
    <header className="pubs-head"><Globe size={26}/><div><h1>IA en tu página web</h1>
      <p className="muted">Pon a Mon IA en tu propia página. Tus visitantes podrán usar el chat, Mon Code o Mon Pics, y cada respuesta usa los mensajes e imágenes de tu plan.</p></div></header>
    {!signedIn ? <div className="siteai-card"><p>Inicia sesión con tu cuenta para pedir Mon IA para tu página.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div> : <>
      <div className="siteai-card siteai-form">
        <h2>Nueva solicitud</h2>
        <label className="field"><span>Dominio o subdominio</span><input value={domain} onChange={e => setDomain(e.target.value)} placeholder="mitienda.com o blog.mitienda.com" inputMode="url" autoCapitalize="off" spellCheck={false}/></label>
        <label className="field"><span>Nombre del asistente (opcional)</span><input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Asistente de Mi Tienda"/></label>
        <fieldset className="siteai-tools"><legend>Herramientas</legend>{TOOLS.map(t =>
          <label key={t.key} className="siteai-tool"><input type="checkbox" checked={tools.includes(t.key)} onChange={() => setTools(l => toggle(l, t.key))}/><span><strong>{t.label}</strong><small className="muted">{t.hint}</small></span></label>)}</fieldset>
        <DisplayPick value={display} onChange={setDisplay}/>
        <label className="field"><span>Máximo de respuestas al día en tu página</span><input type="number" min={1} max={2000} value={cap} onChange={e => setCap(Math.max(1, Math.min(2000, Number(e.target.value) || 1)))}/></label>
        <label className="field"><span>¿Para qué la vas a usar? (opcional)</span><textarea value={note} onChange={e => setNote(e.target.value)} maxLength={300} rows={2} placeholder="Por ejemplo: para responder dudas de mis clientes."/></label>
        <p className="muted small">El equipo de Mon IA revisa cada solicitud. Cuando la aprueben, aquí verás el código para pegar en tu página. Solo funciona en el dominio que escribas, y cada visitante puede usarlo hasta 20 veces al día.</p>
        <button className="primary" disabled={busy} onClick={() => void send()}>{busy ? "Enviando…" : "Enviar solicitud"}</button>
      </div>
      {msg && <p className="pubs-note" role="status">{msg}</p>}
      <ErrorCard error={error} onClose={() => setError(null)} onRetry={load} compact/>
      <div className="row between"><h2 className="siteai-h2">Tus páginas</h2><button className="ghost small" onClick={load} aria-label="Actualizar" title="Actualizar"><RefreshCw size={14}/></button></div>
      {!sites ? <p className="muted">Cargando…</p> : !sites.length ? <p className="muted">Aún no tienes páginas. Envía tu primera solicitud arriba.</p> :
        <div className="siteai-list">{sites.map(s => <MySite key={s.id} s={s} copied={copied === s.key} onCopy={() => void copy(s.key)} onAct={a => void act(s, a)} onSave={(t, c, d) => void saveSettings(s, t, c, d)} toggle={toggle}/>)}</div>}
      <p className="muted small">Puedes cambiar entre burbuja y chat en la página cuando quieras, sin tocar el código. Por ahora tu página puede usar el chat, Mon Code y Mon Pics. Mon Videos, Mon Música y Mon 3D llegarán después.</p>
    </>}
  </section>;
}

function MySite({ s, copied, onCopy, onAct, onSave, toggle }: { s: SiteAi; copied: boolean; onCopy: () => void; onAct: (a: "pause" | "resume" | "delete" | "rotate") => void; onSave: (t: SiteTool[], c: number, d: SiteDisplay) => void; toggle: (l: SiteTool[], t: SiteTool) => SiteTool[] }) {
  const [edit, setEdit] = useState(false); const [t, setT] = useState<SiteTool[]>(s.tools); const [c, setC] = useState(s.dailyCap); const [d, setD] = useState<SiteDisplay>(s.display ?? "bubble");
  const st = STATUS[s.status]; const live = s.status === "approved";
  return <div className="siteai-card">
    <div className="row between"><strong><Globe size={14}/> {s.domain}</strong><span className={`badge ${st.bad ? "bad" : ""}`}>{st.label}{live && s.paused ? " · en pausa" : ""}</span></div>
    <div className="muted small">{s.name && <>{s.name} · </>}{s.toolLabels.join(", ")} · {s.display === "inline" ? "Chat en la página" : "Burbuja flotante"}</div>
    {live && <div className="siteai-usage" aria-label={`Hoy: ${s.usedToday} de ${s.dailyCap}`}><div style={{ width: `${Math.min(100, (s.usedToday / Math.max(1, s.dailyCap)) * 100)}%` }}/><span className="small">Hoy: {s.usedToday} de {s.dailyCap} respuestas{s.perVisitor ? ` · hasta ${s.perVisitor} por persona${s.perArea ? " en cada parte" : ""}` : ""}</span></div>}
    {s.status === "pending" && <p className="small muted">El equipo de Mon IA está revisando tu solicitud.</p>}
    {s.reviewNote && s.status !== "approved" && <p className="small">Nota del equipo: {s.reviewNote}</p>}
    {live && <><p className="small">{s.display === "inline" ? <>Pega este código donde quieras que aparezca el chat en tu página:</> : <>Pega este código antes de <code>&lt;/body&gt;</code> en tu página:</>}</p>
      <pre className="siteai-snippet">{snippetFor(s.key)}</pre>
      <button className="secondary small" onClick={onCopy}>{copied ? <><Check size={14}/> Copiado</> : <><Copy size={14}/> Copiar código</>}</button></>}
    {edit && <div className="siteai-edit">
      {TOOLS.map(x => <label key={x.key} className="siteai-tool"><input type="checkbox" checked={t.includes(x.key)} onChange={() => setT(l => toggle(l, x.key))}/><span>{x.label}</span></label>)}
      <DisplayPick value={d} onChange={setD}/>
      <label className="field"><span>Máximo de respuestas al día</span><input type="number" min={1} max={2000} value={c} onChange={e => setC(Math.max(1, Math.min(2000, Number(e.target.value) || 1)))}/></label>
      <div className="row"><button className="primary small" onClick={() => { onSave(t, c, d); setEdit(false); }}>Guardar</button><button className="ghost small" onClick={() => setEdit(false)}>Cancelar</button></div>
    </div>}
    <div className="row siteai-actions">
      {live && (s.paused ? <button className="secondary small" onClick={() => onAct("resume")}><Play size={14}/> Reanudar</button> : <button className="secondary small" onClick={() => onAct("pause")}><Pause size={14}/> Pausar</button>)}
      {live && <button className="secondary small" onClick={() => onAct("rotate")}><KeyRound size={14}/> Nueva clave</button>}
      {(live || s.status === "pending") && !edit && <button className="ghost small" onClick={() => { setT(s.tools); setC(s.dailyCap); setD(s.display ?? "bubble"); setEdit(true); }}>Cambiar ajustes</button>}
      <button className="ghost small" onClick={() => onAct("delete")} aria-label={`Borrar ${s.domain}`} title="Borrar"><Trash2 size={14}/></button>
    </div>
  </div>;
}
