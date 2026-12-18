// Mon Code: ver qué cambió en un archivo (líneas añadidas en verde, quitadas en rojo, con contexto), como «git diff».
import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { diffHunks, diffLines } from "../../lib/codeDiff";
import { isBinaryContent } from "../../lib/projectFiles";

const MAX_LINES = 2000;
export default function DiffView({ path, before, after, onClose }: { path: string; before: string; after: string; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const binary = isBinaryContent(before) || isBinaryContent(after);
  const hunks = useMemo(() => (binary ? [] : all ? [{ aStart: 1, bStart: 1, lines: diffLines(before, after) }] : diffHunks(before, after)), [before, after, all, binary]);
  const added = hunks.reduce((n, h) => n + h.lines.filter(l => l.type === "add").length, 0);
  const removed = hunks.reduce((n, h) => n + h.lines.filter(l => l.type === "del").length, 0);
  let shown = 0;
  return <div className="modal-wrap" onClick={onClose}><div className="modal mc-diff" onClick={e => e.stopPropagation()} role="dialog" aria-label={`Cambios en ${path}`}>
    <div className="modal-head"><h2><code>{path}</code></h2>
      {!binary && <small className="muted">{!before ? "Archivo nuevo" : !after ? "Archivo borrado" : <><span className="add">+{added}</span> <span className="del">−{removed}</span></>}</small>}
      <span className="spacer"/>
      {!binary && before && after && <button className="ghost small" onClick={() => setAll(!all)}>{all ? "Solo los cambios" : "Archivo completo"}</button>}
      <button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="mc-diff-body">
      {binary ? <p className="tiny muted">Es un archivo binario (imagen, sonido…): no se muestran sus diferencias.</p>
        : !hunks.length ? <p className="tiny muted">No hay diferencias.</p>
        : hunks.map((h, k) => <div key={k} className="mc-hunk">
          {!all && <div className="mc-hunk-head">Líneas {h.aStart} → {h.bStart}</div>}
          {h.lines.map((l, j) => { shown++; if (shown > MAX_LINES) return shown === MAX_LINES + 1 ? <div key={j} className="mc-dl more">…hay más cambios; descarga el proyecto para verlos todos.</div> : null;
            return <div key={j} className={`mc-dl ${l.type}`}><span className="n">{l.type === "add" ? "" : l.a}</span><span className="n">{l.type === "del" ? "" : l.b}</span><span className="s">{l.type === "add" ? "+" : l.type === "del" ? "−" : " "}</span><code>{l.text || " "}</code></div>; })}
        </div>)}
    </div>
  </div></div>;
}
