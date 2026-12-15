// Panel: Monlearns. Apaga los que trae Mon IA o crea los tuyos (nombre con @, qué hacen, plan e instrucciones privadas).
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Plus, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { call } from "../../lib/api";
import { loadMonlearns, type MonLearnInfo } from "../../lib/monlearns";
import { ORDER, PLANS } from "../../lib/plans";

type Custom = { handle: string; name: string; description: string; icon: string; kind: "prompt" | "router" | "coop"; plan: string; enabled: boolean; notes: string };
const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,29}$/;

export default function MonlearnsAdmin() {
  const [builtIn, setBuiltIn] = useState<MonLearnInfo[] | null>(null); const [custom, setCustom] = useState<Custom[]>([]);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!db) return;
    void Promise.all([call.monlearnsList(true), getDoc(doc(db, "config", "monLearns"))]).then(([r, n]) => {
      const notes = (n.data()?.notes ?? {}) as Record<string, string>;
      setBuiltIn(r.learns.filter(l => l.builtIn));
      setCustom(r.learns.filter(l => !l.builtIn).map(l => ({ handle: l.handle, name: l.name, description: l.description, icon: l.icon, kind: l.kind, plan: l.plan, enabled: l.enabled, notes: typeof notes[l.handle] === "string" ? notes[l.handle] : "" })));
    }).catch(() => setMsg("No se pudo cargar. Revisa tu sesión de administrador."));
  }, []);
  if (!builtIn) return <p className="muted">{msg || "Cargando Monlearns…"}</p>;
  const taken = new Set(builtIn.map(b => b.handle));
  const problem = (c: Custom, i: number) => !HANDLE_RE.test(c.handle) ? "El nombre con @ usa minúsculas, números, guion o guion bajo (2 a 30), sin espacios." : taken.has(c.handle) || custom.some((x, j) => j !== i && x.handle === c.handle) ? "Ese @nombre ya existe." : !c.name.trim() ? "Ponle un nombre." : c.kind === "prompt" && !c.notes.trim() ? "Escribe las instrucciones: es lo que hace este Monlearn." : "";
  const bad = custom.map(problem).find(Boolean);
  const set = (i: number, patch: Partial<Custom>) => setCustom(custom.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const save = async () => {
    if (!db || bad) return; setBusy(true); setMsg("");
    try {
      const list = [...builtIn.map(b => ({ id: b.id, builtIn: true, enabled: b.enabled })), ...custom.map(({ notes: _n, ...c }) => ({ ...c, name: c.name.trim(), description: c.description.trim() }))];
      await setDoc(doc(db, "config", "public"), { monlearns: list, updatedAt: serverTimestamp() }, { merge: true });
      await setDoc(doc(db, "config", "monLearns"), { notes: Object.fromEntries(custom.filter(c => c.notes.trim()).map(c => [c.handle, c.notes.trim().slice(0, 4000)])), updatedAt: serverTimestamp() });
      void loadMonlearns(true).catch(() => undefined);
      setMsg("Guardado. En unos segundos la gente los ve en Monlearns y puede usarlos con @nombre.");
    } catch { setMsg("No se pudo guardar."); } finally { setBusy(false); }
  };
  return <div className="monlearns-admin">
    <div className="notice">Los Monlearns son habilidades que cada persona enciende en su Mon IA y usa en un chat escribiendo @nombre. Smart Router elige el modelo Mon según el mensaje; Agentic Co-op hace que varios modelos se repartan la tarea (usa más llamadas a los proveedores por cada mensaje).</div>
    <div className="panel"><h3>Los que trae Mon IA</h3>
      {builtIn.map((b, i) => <label key={b.id} className="check"><input type="checkbox" checked={b.enabled} onChange={e => setBuiltIn(builtIn.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))}/> <b>@{b.handle}</b> · {b.name} <small className="muted">{b.description}</small></label>)}
    </div>
    <div className="panel"><div className="row between"><h3>Tus Monlearns</h3><button className="secondary small" onClick={() => setCustom([...custom, { handle: "", name: "", description: "", icon: "idea", kind: "prompt", plan: "free", enabled: true, notes: "" }])}><Plus size={14}/> Nuevo Monlearn</button></div>
      {!custom.length && <p className="tiny muted">Todavía no has creado ninguno.</p>}
      {custom.map((c, i) => <div key={i} className="cm-row">
        <div className="cm-grid">
          <label className="field">@nombre<input value={c.handle} maxLength={30} onChange={e => set(i, { handle: e.target.value.toLowerCase().replace(/^@/, "").replace(/\s+/g, "-") })} placeholder="chef"/></label>
          <label className="field">Nombre<input value={c.name} maxLength={40} onChange={e => set(i, { name: e.target.value })} placeholder="Chef guatemalteco"/></label>
          <label className="field cm-wide">Qué hace (lo ve la gente)<input value={c.description} maxLength={200} onChange={e => set(i, { description: e.target.value })} placeholder="Recetas paso a paso con ingredientes de Guatemala"/></label>
          <label className="field">Tipo<select value={c.kind} onChange={e => set(i, { kind: e.target.value as Custom["kind"] })}><option value="prompt">Habilidad (instrucciones)</option><option value="router">Elige el modelo (como Smart Router)</option><option value="coop">Equipo de modelos (como Co-op)</option></select></label>
          <label className="field">Plan<select value={c.plan} onChange={e => set(i, { plan: e.target.value })}>{ORDER.map(p => <option key={p} value={p}>{PLANS.find(x => x.id === p)?.name} y superiores</option>)}</select></label>
          <label className="field cm-wide">Instrucciones (privadas)<textarea rows={3} maxLength={4000} value={c.notes} onChange={e => set(i, { notes: e.target.value })} placeholder="Eres un chef guatemalteco. Da recetas en hojitas con ingredientes, pasos y tiempo."/></label>
        </div>
        <div className="row between"><label className="check"><input type="checkbox" checked={c.enabled} onChange={e => set(i, { enabled: e.target.checked })}/> Disponible</label>
          <button className="ghost small" onClick={() => setCustom(custom.filter((_, j) => j !== i))}><Trash2 size={14}/> Quitar</button></div>
        {problem(c, i) && <p className="tiny warn">{problem(c, i)}</p>}
      </div>)}
    </div>
    <div className="row"><button className="primary" disabled={busy || !!bad} onClick={() => void save()}>{busy ? "Guardando…" : "Guardar Monlearns"}</button></div>
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
