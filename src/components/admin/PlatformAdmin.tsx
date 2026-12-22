// Mon Platform Intelligence: administración unificada de las funciones nuevas (encender, plan mínimo, solo equipo),
// estadísticas de uso, comandos globales de la paleta (Ctrl+K) y extensiones de la tienda.
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { BarChart3, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import ErrorCard from "../ErrorCard";
import AutoConfigBar from "./AutoConfigBar";
import { COSTLY, FEATURE_HELP, FEATURE_IDS, FEATURE_LABEL, mergeFeatures, planLabel, sys, type Extension, type Features, type PlanName, type PlatformStats } from "../../lib/systems";

export default function PlatformAdmin() {
  const [f, setF] = useState<Features | null>(null); const [dirty, setDirty] = useState(false); const [msg, setMsg] = useState(""); const [error, setError] = useState<unknown>(null);
  const [stats, setStats] = useState<PlatformStats | null>(null); const [exts, setExts] = useState<string>(""); const [extList, setExtList] = useState<Extension[]>([]);
  useEffect(() => {
    if (!db) return;
    void getDoc(doc(db, "config", "public")).then(s => { setF(mergeFeatures(s.data()?.features)); setExts(JSON.stringify(Array.isArray(s.data()?.extensions) ? s.data()!.extensions : [], null, 2)); }).catch(setError);
    void sys.extensions(true).then(r => setExtList(r.extensions)).catch(() => undefined);
    loadStats();
  }, []);
  const loadStats = () => void sys.stats().then(setStats).catch(setError);
  const change = (p: Partial<Features>) => { setF(x => (x ? { ...x, ...p } : x)); setDirty(true); };
  async function save() {
    if (!db || !f) return; setMsg(""); setError(null);
    let extensions: unknown;
    try { extensions = JSON.parse(exts || "[]"); if (!Array.isArray(extensions)) throw new Error("Las extensiones deben ser una lista [ … ]."); } catch (e) { setError(new Error(`Extensiones: ${(e as Error).message}`)); return; }
    try { await setDoc(doc(db, "config", "public"), { features: f, extensions, updatedAt: serverTimestamp() }, { mergeFields: ["features", "extensions", "updatedAt"] }); setDirty(false); setMsg("Guardado. Se aplica para todos en unos segundos."); }
    catch (e) { setError(e); }
  }
  if (!f) return <p className="muted">Cargando…</p>;
  const days = stats?.features.slice().reverse() ?? [];
  const totals = Object.fromEntries(FEATURE_IDS.map(id => [id, days.reduce((s, d) => s + (d.counts[id] ?? 0), 0)]));
  const max = Math.max(1, ...Object.values(totals));
  return <div className="platform-admin">
    <div className="row between"><h3><BarChart3 size={16}/> Plataforma</h3><button className="primary small" disabled={!dirty} onClick={() => void save()}><Save size={14}/> Guardar</button></div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    <AutoConfigBar zone="platform" canUndo onDone={() => { if (db) void getDoc(doc(db, "config", "public")).then(s => { setF(mergeFeatures(s.data()?.features)); setDirty(false); }).catch(setError); }}/>
    {msg && <p className="muted tiny">{msg}</p>}
    <div className="panel"><div className="row between"><b>Estadísticas</b><button className="ghost small" onClick={loadStats}><RefreshCw size={13}/> Actualizar</button></div>
      {!stats ? <p className="muted">Cargando…</p> : <>
        <div className="stat-tiles">
          <div><b>{stats.users < 0 ? "—" : stats.users}</b><small>personas registradas</small></div>
          <div><b>{stats.activeToday}</b><small>usaron Mon hoy</small></div>
          <div><b>{stats.messagesToday}</b><small>mensajes hoy</small></div>
          <div><b>{stats.apps < 0 ? "—" : stats.apps}</b><small>apps publicadas</small></div>
          <div><b>{stats.spaces < 0 ? "—" : stats.spaces}</b><small>espacios</small></div>
          <div><b>{stats.searchesToday}</b><small>búsquedas web hoy (tope {f.searchPerDay})</small></div>
        </div>
        <b className="tiny">Uso de las funciones nuevas (últimos 7 días)</b>
        <div className="stat-bars">{FEATURE_IDS.filter(id => totals[id] > 0).map(id => <div key={id} className="stat-bar"><span>{FEATURE_LABEL[id]}</span><i style={{ width: `${(totals[id] / max) * 100}%` }}/><b>{totals[id]}</b></div>)}
          {!FEATURE_IDS.some(id => totals[id] > 0) && <p className="muted tiny">Todavía no hay uso registrado.</p>}</div>
      </>}</div>
    <div className="panel"><b>Funciones y permisos</b>
      <p className="muted tiny">Enciende o apaga cada función, elige desde qué plan se usa y si por ahora solo la ve el equipo. Tú, como administrador, puedes usarlas todas para probarlas. Las marcadas con «Cuesta» gastan búsquedas o llamadas que pueden cobrar en tus cuentas: vienen apagadas.</p>
      <table className="feature-table"><thead><tr><th>Función</th><th>Encendida</th><th>Plan mínimo</th><th>Solo equipo</th></tr></thead><tbody>
        {FEATURE_IDS.map(id => { const r = f.rules[id]; return <tr key={id}>
          <td><b>{FEATURE_LABEL[id]}</b>{COSTLY.includes(id) && <span className="nav-pro">Cuesta</span>}<br/><small className="muted">{FEATURE_HELP[id]}</small></td>
          <td><input type="checkbox" checked={r.on} aria-label={`Encender ${FEATURE_LABEL[id]}`} onChange={e => change({ rules: { ...f.rules, [id]: { ...r, on: e.target.checked } } })}/></td>
          <td><select value={r.plan} onChange={e => change({ rules: { ...f.rules, [id]: { ...r, plan: e.target.value as PlanName } } })}>{(["free", "pro", "coding", "max"] as PlanName[]).map(p => <option key={p} value={p}>{planLabel(p)}</option>)}</select></td>
          <td><input type="checkbox" checked={r.adminOnly} aria-label={`Solo equipo: ${FEATURE_LABEL[id]}`} onChange={e => change({ rules: { ...f.rules, [id]: { ...r, adminOnly: e.target.checked } } })}/></td></tr>; })}
      </tbody></table>
      <div className="grid2">
        <label className="field"><span>Modelo Gemini para búsquedas con fuentes</span><input value={f.searchModel} onChange={e => change({ searchModel: e.target.value.trim() })}/><small className="muted">Usa Google Search grounding. Recomendado: gemini-3.8-flash; respaldo automático: gemini-3.5-flash-lite. Google puede cobrar según el uso.</small></label>
        <label className="field"><span>Máximo de búsquedas web al día (entre todos)</span><input type="number" min={0} max={5000} value={f.searchPerDay} onChange={e => change({ searchPerDay: Math.max(0, Math.min(5000, Number(e.target.value) || 0)) })}/></label>
      </div></div>
    <div className="panel"><b>Comandos globales (Ctrl+K)</b>
      <p className="muted tiny">Aparecen en la paleta de comandos de todos. Al elegir uno se abre un chat nuevo con ese pedido.</p>
      {f.commands.map((c, i) => <div key={i} className="row"><input value={c.name} maxLength={40} placeholder="Nombre" onChange={e => change({ commands: f.commands.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}/>
        <input value={c.prompt} maxLength={600} placeholder="Pedido que se manda" onChange={e => change({ commands: f.commands.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)) })}/>
        <button className="ghost small" aria-label="Quitar comando" onClick={() => change({ commands: f.commands.filter((_, j) => j !== i) })}><Trash2 size={13}/></button></div>)}
      <button className="secondary small" disabled={f.commands.length >= 20} onClick={() => change({ commands: [...f.commands, { name: "", prompt: "" }] })}><Plus size={13}/> Comando</button></div>
    <div className="panel"><b>Extensiones de la tienda</b>
      <p className="muted tiny">Ahora hay {extList.length} (las de Mon IA más las tuyas). Para agregar una, escribe una lista JSON. Comando: {"{"}"id":"poema","name":"Poema","description":"…","kind":"comando","command":"poema","template":"Escribe un poema sobre {"{texto}"}"{"}"}. Panel: {"{"}"id":"reloj","name":"Reloj","kind":"panel","html":"&lt;!doctype html&gt;…"{"}"} (corre aislado, máximo 60 KB). Para apagar una de Mon IA usa su id con "enabled": false.</p>
      <textarea className="code-area" rows={8} value={exts} onChange={e => { setExts(e.target.value); setDirty(true); }} spellCheck={false}/></div>
  </div>;
}
