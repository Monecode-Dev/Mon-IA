// /judge: cinco Mons opinan por separado y un juez da el veredicto con un solo siguiente paso.
import { useEffect, useState } from "react";
import { Gavel, X } from "lucide-react";
import ToTasks from "./ToTasks";
import Markdown from "./Markdown";
import { call, explainError, type JudgeResult } from "../lib/api";

const ROLE_ICON: Record<string, string> = { diablo: "😈", cero: "🔄", grande: "🚀", fuera: "🧭", ejecutor: "🛠️" };
const ROLES = [["diablo", "Abogado del diablo"], ["cero", "El que empieza desde cero"], ["grande", "El Pensador Grande"], ["fuera", "El de fuera"], ["ejecutor", "El ejecutor"]];

export default function JudgePanel({ question, model, onClose, onDone }: { question: string; model: string; onClose: () => void; onDone?: (r: JudgeResult) => void }) {
  const [r, setR] = useState<JudgeResult | null>(null); const [err, setErr] = useState(""); const [open, setOpen] = useState<string>("");
  useEffect(() => {
    let alive = true;
    call.judge(question, model).then(x => { if (!alive) return; setR(x); onDone?.(x); }).catch(e => { if (alive) setErr(explainError(e)); });
    return () => { alive = false; };
  }, [question, model]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="modal-wrap" onClick={onClose}><section className="modal judge-panel" role="dialog" aria-modal="true" aria-label="Juicio de los Mons" onClick={e => e.stopPropagation()}>
    <header className="modal-head"><div><h2><Gavel size={18}/> Juicio de los Mons</h2><span className="tiny muted">5 consejeros + 1 juez · gasta 6 mensajes de tu plan</span></div>
      <button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></header>
    <div className="modal-body">
      <p className="judge-q"><b>Tu pregunta:</b> {question}</p>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="judge-grid">{ROLES.map(([id, name]) => { const o = r?.opinions.find(x => x.id === id);
        return <article key={id} className={`judge-card${o ? " done" : ""}${open === id ? " open" : ""}`}>
          <button className="judge-head" onClick={() => setOpen(open === id ? "" : id)} disabled={!o}>
            <span className="judge-ic">{ROLE_ICON[id]}</span><b>{name}</b>
            {o ? <span className="judge-score">{o.score === null ? "—" : `${o.score}/10`}</span> : !err && <span className="typing small"><i/><i/><i/></span>}
          </button>
          {o && open === id && <div className="judge-body"><Markdown text={o.text}/></div>}
        </article>; })}</div>
      <div className="judge-verdict">{r ? <><Markdown text={r.verdict}/><ToTasks text={r.verdict} min={1} nextOnly label="Agregar el siguiente paso a mis tareas"/></> : !err && <p className="muted"><span className="typing"><i/><i/><i/></span> Los Mons están pensando por separado; luego el juez califica sin saber quién dijo qué…</p>}</div>
    </div>
  </section></div>;
}
