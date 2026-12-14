// «Pasar a tareas»: los pasos de una respuesta se vuelven pendientes en Duet, para que el consejo se haga y no se quede en el chat.
import { useMemo, useState } from "react";
import { Check, ListChecks } from "lucide-react";
import { call } from "../lib/api";
import { extractSteps } from "../lib/actionSteps";

export default function ToTasks({ text, min = 2, label = "Pasar a tareas", nextOnly = false }: { text: string; min?: number; label?: string; nextOnly?: boolean }) {
  const steps = useMemo(() => extractSteps(text, 8, nextOnly), [text, nextOnly]);
  const [open, setOpen] = useState(false); const [pick, setPick] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(0); const [err, setErr] = useState<string | null>(null);
  if (steps.length < min) return null;
  const chosen = steps.filter((_, i) => pick[i] !== false);
  const add = async () => {
    setBusy(true); setErr(null);
    try { for (const s of chosen) await call.duetUpdate({ op: "add", text: s }); setDone(chosen.length); setOpen(false); }
    catch (e) { setErr(e instanceof Error ? e.message : "No se pudieron agregar."); }
    finally { setBusy(false); }
  };
  if (done) return <span className="tiny ok-text to-tasks-done"><Check size={13}/> {done === 1 ? "Agregada a tus tareas" : `${done} tareas agregadas`} (Duet)</span>;
  return <span className="to-tasks">
    <button className="ghost small" title="Convertir los pasos en tareas de Duet" onClick={() => setOpen(!open)}><ListChecks size={14}/> {label}</button>
    {open && <div className="to-tasks-pop" role="dialog" aria-label="Pasar a tareas">
      {steps.map((s, i) => <label key={s} className="tiny"><input type="checkbox" checked={pick[i] !== false} onChange={e => setPick(p => { const n = [...p]; n[i] = e.target.checked; return n; })}/> {s}</label>)}
      {err && <p className="tiny error-text">{err}</p>}
      <div className="row"><button className="primary small" disabled={busy || !chosen.length} onClick={() => void add()}>{busy ? "Agregando…" : `Agregar ${chosen.length} a mis tareas`}</button>
        <button className="ghost small" onClick={() => setOpen(false)}>Cancelar</button></div>
    </div>}
  </span>;
}
