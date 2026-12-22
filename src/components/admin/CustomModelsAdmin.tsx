// Tus modelos Mon: el dueño crea modelos comerciales nuevos (nombre, descripción, plan e instrucciones privadas).
// Luego, en la lista de abajo, les asigna el modelo real con sus respaldos, igual que a los modelos Mon de siempre.
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Plus, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { useCustomModels } from "../../lib/publicConfig";
import { CUSTOM_ID_RE, ORDER, PLANS, isBuiltInModel, type CustomModel } from "../../lib/plans";

type Row = CustomModel & { notes: string };
const planName = (id: string) => PLANS.find(p => p.id === id)?.name ?? id;

export default function CustomModelsAdmin() {
  const live = useCustomModels();
  const [rows, setRows] = useState<Row[] | null>(null); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (rows || !db || !live) return;
    void getDoc(doc(db, "config", "monModels")).then(s => {
      const notes = (s.data()?.notes ?? {}) as Record<string, string>;
      setRows(live.map(m => ({ ...m, notes: typeof notes[m.id] === "string" ? notes[m.id] : "" })));
    }).catch(() => setRows(live.map(m => ({ ...m, notes: "" }))));
  }, [live, rows]);
  if (!rows) return <p className="muted tiny">Cargando tus modelos Mon…</p>;
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const problem = (r: Row, i: number) => !CUSTOM_ID_RE.test(r.id) ? "El nombre debe empezar con «Mon-» y usar letras, números, puntos o guiones (sin espacios)."
    : isBuiltInModel(r.id) ? "Ese nombre ya es de un modelo Mon de siempre." : rows.some((x, j) => j !== i && x.id.toLowerCase() === r.id.toLowerCase()) ? "Hay dos modelos con el mismo nombre." : "";
  const bad = rows.map(problem).find(Boolean);
  const save = async () => {
    if (!db || bad) return; setBusy(true); setMsg("");
    try {
      const models: CustomModel[] = rows.map(({ id, info, plan, enabled }) => ({ id: id.trim(), info: info.trim().slice(0, 120), plan, enabled }));
      await setDoc(doc(db, "config", "public"), { customModels: models, updatedAt: serverTimestamp() }, { merge: true });
      await setDoc(doc(db, "config", "monModels"), { notes: Object.fromEntries(rows.filter(r => r.notes.trim()).map(r => [r.id.trim(), r.notes.trim().slice(0, 4000)])), updatedAt: serverTimestamp() });
      setMsg("Guardado. Ahora asígnale su modelo real (y respaldos) en la lista de abajo; aparece en el selector de quienes tengan ese plan.");
    } catch { setMsg("No se pudo guardar. Revisa que sigas con sesión de administrador."); } finally { setBusy(false); }
  };
  return <div className="panel custom-models">
    <div className="row between"><h3>Tus modelos Mon</h3>
      <button className="secondary small" disabled={rows.length >= 30} onClick={() => setRows([...rows, { id: "Mon-", info: "", plan: "free", enabled: true, notes: "" }])}><Plus size={14}/> Nuevo modelo Mon</button></div>
    <p className="tiny muted">Crea modelos con tu propio nombre comercial (por ejemplo Mon-8.0-Tutor), elige desde qué plan se pueden usar y dales instrucciones (su especialidad o personalidad; la gente no las ve). Después, abajo, conéctalos a un modelo real con sus respaldos.</p>
    {!rows.length && <p className="tiny muted">Todavía no has creado ninguno.</p>}
    {rows.map((r, i) => <div key={i} className="cm-row">
      <div className="cm-grid">
        <label className="field">Nombre<input value={r.id} maxLength={40} onChange={e => set(i, { id: e.target.value.replace(/\s+/g, "-") })} placeholder="Mon-8.0-Tutor"/></label>
        <label className="field">Plan<select value={r.plan} onChange={e => set(i, { plan: e.target.value as Row["plan"] })}>{ORDER.map(p => <option key={p} value={p}>{planName(p)} y superiores</option>)}</select></label>
        <label className="field cm-wide">Descripción en el selector<input value={r.info} maxLength={120} onChange={e => set(i, { info: e.target.value })} placeholder="Explica paso a paso, ideal para estudiar"/></label>
        <label className="field cm-wide">Instrucciones (privadas)<textarea rows={3} maxLength={4000} value={r.notes} onChange={e => set(i, { notes: e.target.value })} placeholder="Eres un tutor paciente. Usa hojitas para los pasos y ejemplos de Guatemala."/></label>
      </div>
      <div className="row between">
        <label className="check"><input type="checkbox" checked={r.enabled} onChange={e => set(i, { enabled: e.target.checked })}/> Disponible para la gente</label>
        <button className="ghost small" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={14}/> Quitar</button>
      </div>
      {problem(r, i) && <p className="tiny warn">{problem(r, i)}</p>}
    </div>)}
    <div className="row"><button className="primary" disabled={busy || !!bad} onClick={() => void save()}>{busy ? "Guardando…" : "Guardar mis modelos Mon"}</button></div>
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
