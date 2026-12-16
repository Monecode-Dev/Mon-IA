import { useEffect, useState, type FormEvent } from "react";
import { Brain, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { sys, type ProjectMemoryItem } from "../lib/systems";

export default function ProjectMemoryPanel({ projectId, projectName, onClose }: { projectId: string; projectName: string; onClose: () => void }) {
  const [items, setItems] = useState<ProjectMemoryItem[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void sys.projectMemory(projectId, "get").then(r => { if (alive) setItems(r.items); })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : "No se pudo cargar la memoria."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [projectId]);
  async function add(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (text.length < 8 || busy) return;
    setBusy(true); setError("");
    try { const r = await sys.projectMemory(projectId, "add", { text }); setItems(r.items); setDraft(""); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar."); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (busy) return;
    setBusy(true); setError("");
    try { const r = await sys.projectMemory(projectId, "delete", { id }); setItems(r.items); }
    catch (e) { setError(e instanceof Error ? e.message : "No se pudo borrar."); }
    finally { setBusy(false); }
  }
  return <div className="modal-wrap" onClick={onClose}>
    <section className="modal project-memory-modal" role="dialog" aria-modal="true" aria-label={`Memoria del proyecto ${projectName}`} onClick={e => e.stopPropagation()}>
      <div className="modal-head"><div><h2><Brain size={18}/> Memoria del proyecto</h2><small className="muted">{projectName}</small></div><button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
      <div className="modal-body">
        <p className="muted tiny">Aquí Mon guarda decisiones y contexto de este proyecto, separado de tu memoria personal. No guardes contraseñas, claves ni datos privados.</p>
        <form onSubmit={add} className="project-memory-form">
          <textarea value={draft} onChange={e => setDraft(e.target.value.slice(0, 280))} rows={3} maxLength={280} placeholder="Ej.: La aplicación usa React, Firebase y Tailwind. La autenticación debe mantenerse con Google." aria-label="Nuevo recuerdo del proyecto"/>
          <div className="row between"><small className="muted">{draft.length}/280 · máximo 40 recuerdos</small><button className="primary small" disabled={busy || draft.trim().length < 8}><Plus size={14}/> Guardar recuerdo</button></div>
        </form>
        {error && <div className="error" role="alert">{error}</div>}
        {loading ? <p className="muted"><LoaderCircle size={14}/> Cargando memoria…</p> : !items.length ? <p className="muted">Todavía no hay recuerdos para este proyecto.</p> : <div className="project-memory-list">
          {items.map(item => <div key={item.id} className="project-memory-item"><span>{item.text}</span><button className="ghost small" disabled={busy} onClick={() => void remove(item.id)} aria-label="Borrar recuerdo"><Trash2 size={14}/></button></div>)}
        </div>}
      </div>
    </section>
  </div>;
}
