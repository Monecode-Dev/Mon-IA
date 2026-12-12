import { useState } from "react";
import { Check, LayoutGrid, Send, X } from "lucide-react";
import ErrorCard from "./ErrorCard";

/** Abre la sección Publicaciones desde cualquier parte de Mon IA. */
export const openPublications = () => window.dispatchEvent(new CustomEvent("mon:open-tab", { detail: "pubs" }));

/**
 * Publicar algo hecho con Mon IA (video, imagen o canción) en la galería «Publicaciones».
 * Siempre lo decide la persona: elige el título y puede quitarlo después.
 */
export default function PublishMedia({ what, defaultTitle, onPublish, onClose, onLogin }: {
  what: string; defaultTitle: string; onClose: () => void; onLogin?: () => void;
  onPublish: (title: string, progress: (p: number) => void) => Promise<unknown>;
}) {
  const [title, setTitle] = useState(defaultTitle.slice(0, 70)); const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0); const [done, setDone] = useState(false); const [error, setError] = useState<unknown>(null);
  async function go() {
    setBusy(true); setError(null); setProgress(0);
    try { await onPublish(title.trim() || defaultTitle, setProgress); setDone(true); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="modal-wrap" onClick={busy ? undefined : onClose}><div className="modal publish pub-media" onClick={e => e.stopPropagation()} role="dialog" aria-label={`Publicar ${what}`}>
    <div className="modal-head"><h2><Send size={16}/> Publicar {what}</h2><button className="ghost" disabled={busy} onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body">
      {!done ? <>
        <p className="tiny muted">Aparecerá en <b>Publicaciones</b> para que cualquier persona la vea, con tu nombre. Puedes quitarla cuando quieras.</p>
        <label className="field">Título<input value={title} maxLength={70} onChange={e => setTitle(e.target.value)} autoFocus/></label>
        {busy && progress > 0 && <div className="pub-progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.round(progress * 100)}%` }}/></div>}
        <ErrorCard error={error} onClose={() => setError(null)} compact onLogin={onLogin}/>
        <div className="row between"><button className="secondary" disabled={busy} onClick={onClose}>Cancelar</button>
          <button className="primary" disabled={busy || !title.trim()} onClick={() => void go()}><Send size={14}/> {busy ? (progress > 0 ? `Subiendo… ${Math.round(progress * 100)}%` : "Publicando…") : "Publicar"}</button></div>
      </> : <div className="publish-done">
        <p><Check size={16}/> <b>¡Publicado!</b> Ya aparece en Publicaciones.</p>
        <div className="row"><button className="primary" onClick={() => { onClose(); openPublications(); }}><LayoutGrid size={14}/> Ver en Publicaciones</button><button className="secondary" onClick={onClose}>Listo</button></div>
      </div>}
    </div>
  </div></div>;
}
