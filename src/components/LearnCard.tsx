import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { BookOpen, Check, Pencil, X } from "lucide-react";
import { db } from "../lib/firebase";
import { call } from "../lib/api";
import ErrorCard from "./ErrorCard";
import { CATEGORIES } from "../lib/knowledge";

interface Rel { targetId: string; type: string; note?: string }
interface Draft { id: string; name: string; category: string; description: string; aliases: string[]; tags: string[]; relations: Rel[]; status?: string }
interface Proposal {
  status: "pending" | "approved" | "rejected"; approvedAs?: string; summary?: string; conflicts?: string[]; text: string;
  entries: Draft[]; before?: Record<string, Partial<Draft>>; changes?: Record<string, string[]>; byOwner?: boolean;
}
const FIELD: Record<string, string> = { name: "nombre", description: "descripción", category: "categoría", status: "estado", aliases: "alias", tags: "etiquetas", relations: "relaciones", sources: "fuentes", "nueva entrada": "entrada nueva" };

/** Tarjeta de //learn// dentro del chat: vista previa editable y confirmación del propietario. */
export default function LearnCard({ proposalId, canDecide }: { proposalId: string; canDecide: boolean }) {
  const [p, setP] = useState<Proposal | null>(null); const [entries, setEntries] = useState<Draft[]>([]);
  const [editing, setEditing] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "knowledgeProposals", proposalId), s => { const d = s.data() as Proposal | undefined; if (d) { setP(d); setEntries(e => (e.length ? e : d.entries)); } }, e => setError(e));
  }, [proposalId]);
  if (error && !p) return <ErrorCard error={error} compact/>;
  if (!p) return <div className="learn-card muted">Cargando propuesta…</div>;
  const set = (i: number, patch: Partial<Draft>) => setEntries(list => list.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  async function decide(decision: "approve" | "reject", status?: string) {
    if (decision === "reject" && !confirm("¿Cancelar esta propuesta? No se guardará nada.")) return;
    setBusy(true); setError(null);
    try { await call.knowledge.decide({ proposalId, decision, status, entries }); setEditing(false); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="learn-card">
    <div className="learn-head"><BookOpen size={16}/> <b>Propuesta para la enciclopedia</b>
      <span className={`kstatus ${p.status === "approved" ? p.approvedAs ?? "canon" : p.status === "rejected" ? "archivado" : "pendiente"}`}>
        {p.status === "approved" ? `Guardado como ${p.approvedAs === "teoria" ? "teoría" : p.approvedAs}` : p.status === "rejected" ? "Cancelada" : "Sin confirmar"}</span></div>
    {!!p.conflicts?.length && <div className="learn-conflicts"><b>⚠️ Posibles contradicciones (no se resolvieron solas):</b><ul>{p.conflicts.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
    {entries.map((e, i) => {
      const ch = p.changes?.[e.id] ?? []; const prev = p.before?.[e.id];
      return <div className="learn-entry" key={i}>
        {editing ? <div className="learn-edit">
          <label className="field">Nombre<input value={e.name} onChange={x => set(i, { name: x.target.value })}/></label>
          <label className="field">Categoría<select value={e.category} onChange={x => set(i, { category: x.target.value })}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="field">Descripción<textarea rows={5} value={e.description} onChange={x => set(i, { description: x.target.value })}/></label>
          <label className="field">Alias (separados por comas)<input value={e.aliases.join(", ")} onChange={x => set(i, { aliases: x.target.value.split(",").map(v => v.trim()).filter(Boolean) })}/></label>
        </div> : <>
          <div className="learn-title"><b>{e.name}</b> <span className="muted tiny">· {e.category} · id: {e.id}</span></div>
          <p className="learn-desc">{e.description || <i className="muted">Sin descripción</i>}</p>
          {!!e.relations.length && <p className="tiny muted">Relaciones: {e.relations.map(r => `${r.type} → ${r.targetId}`).join(" · ")}</p>}
        </>}
        {ch.length > 0 && <p className="tiny learn-changes">{prev ? <>Modifica una entrada existente: <b>{ch.map(c => FIELD[c] ?? c).join(", ")}</b></> : "Entrada nueva"}</p>}
        {prev?.description && ch.includes("description") && <details className="tiny"><summary>Ver texto anterior</summary><p className="muted">{prev.description}</p></details>}
      </div>;
    })}
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {p.status === "pending" && (canDecide ? <div className="row">
      <button className="primary small" disabled={busy} onClick={() => void decide("approve", "canon")}><Check size={14}/> Guardar como canon</button>
      <button className="secondary small" disabled={busy} onClick={() => void decide("approve", "teoria")}>Guardar como teoría</button>
      <button className="secondary small" disabled={busy} onClick={() => setEditing(v => !v)}><Pencil size={14}/> {editing ? "Listo" : "Editar"}</button>
      <button className="ghost small" disabled={busy} onClick={() => void decide("reject")}><X size={14}/> Cancelar</button>
    </div> : <p className="tiny muted">El propietario de Clan Peluche la revisará. Hasta entonces no es oficial.</p>)}
  </div>;
}
