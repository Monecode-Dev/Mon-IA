import { useMemo, useState } from "react";

interface PollData { question: string; options: string[]; multiple?: boolean }

/** Encuesta interactiva local: muestra la selección de esta persona, no votos globales. */
export default function PollWidget({ raw, onAction }: { raw: string; onAction?: (prompt: string) => void }) {
  const data = useMemo(() => {
    try {
      const x = JSON.parse(raw) as Partial<PollData>;
      if (typeof x.question !== "string" || !x.question.trim() || !Array.isArray(x.options)) return null;
      const options = x.options.filter((v): v is string => typeof v === "string" && !!v.trim()).slice(0, 8);
      if (options.length < 2) return null;
      return { question: x.question.slice(0, 240), options: options.map(v => v.slice(0, 120)), multiple: x.multiple === true };
    } catch { return null; }
  }, [raw]);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  if (!data) return <pre><code>{raw}</code></pre>;
  const toggle = (option: string) => {
    setSubmitted(false);
    setSelected(old => data.multiple ? (old.includes(option) ? old.filter(x => x !== option) : [...old, option]) : [option]);
  };
  return <section className="mon-poll" aria-label="Pregunta interactiva">
    <h3>{data.question}</h3>
    {data.multiple && <small className="muted">Puedes elegir varias respuestas.</small>}
    <div className="mon-poll-options">{data.options.map((option, i) => <button type="button" key={`${i}-${option}`} className={`mon-poll-option${selected.includes(option) ? " selected" : ""}`} aria-pressed={selected.includes(option)} onClick={() => toggle(option)}>
      <span className="mon-poll-mark">{selected.includes(option) ? "✓" : String.fromCharCode(65 + i)}</span>{option}
    </button>)}</div>
    {data.multiple && <button type="button" className="primary small" disabled={!selected.length} onClick={() => setSubmitted(true)}>Confirmar respuesta</button>}
    {!data.multiple && selected.length > 0 && <p className="tiny" role="status">Seleccionaste: {selected[0]}.</p>}
    {selected.length > 0 && <button type="button" className="primary small" onClick={() => { setSubmitted(true); onAction?.(`Mi respuesta a «${data.question}» es: ${selected.join(", ")}. Continúa la conversación teniendo en cuenta mi elección.`); }}>Enviar respuesta</button>}
    {submitted && <p className="tiny" role="status">Respuesta enviada. La selección no representa votos globales.</p>}
  </section>;
}
