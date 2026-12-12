// /investigar: busca en internet con Google, contrasta fuentes y entrega un informe con citas.
import { useEffect, useState } from "react";
import { Copy, Download, Globe, X } from "lucide-react";
import Markdown from "./Markdown";
import { call, explainError, type ResearchResult } from "../lib/api";

function hostOf(url: string): string { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } }

/** El informe en Markdown con la lista de fuentes al final, listo para copiar o descargar. */
function asMarkdown(question: string, r: ResearchResult): string {
  const src = r.sources.map((s, i) => `${i + 1}. [${s.title || hostOf(s.url)}](${s.url})`).join("\n");
  return `# Investigación: ${question}\n\n${r.answer}\n\n## Fuentes\n${src || "La búsqueda no devolvió enlaces."}\n\n_Hecho con Mon IA el ${new Date().toLocaleDateString("es")}._\n`;
}

export default function ResearchPanel({ question, onClose }: { question: string; onClose: () => void }) {
  const [r, setR] = useState<ResearchResult | null>(null); const [err, setErr] = useState(""); const [note, setNote] = useState("");
  useEffect(() => {
    let alive = true;
    call.research(question).then(x => { if (alive) setR(x); }).catch(e => { if (alive) setErr(explainError(e)); });
    return () => { alive = false; };
  }, [question]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  function copy() { if (!r) return; void navigator.clipboard.writeText(asMarkdown(question, r)).then(() => setNote("Informe copiado.")); }
  function download() {
    if (!r) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([asMarkdown(question, r)], { type: "text/markdown" }));
    a.download = `investigacion-${question.slice(0, 40).replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return <div className="modal-wrap" onClick={onClose}><section className="modal judge-panel research-panel" role="dialog" aria-modal="true" aria-label="Investigación en internet" onClick={e => e.stopPropagation()}>
    <header className="modal-head"><div><h2><Globe size={18}/> Investigación en internet</h2><span className="tiny muted">Búsqueda actual con fuentes · gasta 3 mensajes de tu plan</span></div>
      <button className="ghost small" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></header>
    <div className="modal-body">
      <p className="judge-q"><b>Tema:</b> {question}</p>
      {err && <div className="error" role="alert">{err}</div>}
      {!r && !err && <p className="muted"><span className="typing"><i/><i/><i/></span> Buscando en internet y comparando fuentes…</p>}
      {r && <>
        {r.queries.length > 0 && <p className="tiny muted">Busqué: {r.queries.join(" · ")}</p>}
        <div className="judge-verdict"><Markdown text={r.answer}/></div>
        <h3 className="research-h">Fuentes ({r.sources.length})</h3>
        {r.sources.length ? <ol className="research-sources">{r.sources.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title || hostOf(s.url)}</a> <span className="tiny muted">{hostOf(s.url)}</span></li>)}</ol>
          : <p className="tiny muted">La búsqueda no devolvió enlaces para este tema.</p>}
        <div className="row research-actions"><button className="ghost small" onClick={copy}><Copy size={15}/> Copiar informe</button><button className="ghost small" onClick={download}><Download size={15}/> Descargar (.md)</button>{note && <span className="tiny ok-text">{note}</span>}</div>
      </>}
    </div>
  </section></div>;
}
