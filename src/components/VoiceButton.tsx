import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Mic, X } from "lucide-react";
import { appendDictation, micError, startDictation, voiceSupported, type DictationSession } from "../lib/voice";

/**
 * Botón de dictado (como el micrófono de ChatGPT): pulsas, hablas, pulsas ✓ y el texto aparece en la caja.
 * `onChange` recibe el texto completo (lo que ya había + lo dictado).
 */
export default function VoiceButton({ value, onChange, disabled, className = "", onError }: { value: string; onChange: (text: string) => void; disabled?: boolean; className?: string; onError?: (msg: string) => void }) {
  const [state, setState] = useState<"idle" | "rec" | "busy">("idle");
  const [level, setLevel] = useState(0); const [secs, setSecs] = useState(0); const [partial, setPartial] = useState(""); const [err, setErr] = useState("");
  const session = useRef<DictationSession | null>(null);
  const base = useRef(value); const latest = useRef(value); latest.current = value;
  useEffect(() => () => session.current?.cancel(), []);
  useEffect(() => { if (state !== "rec") return; const t0 = Date.now(); const id = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 500); return () => clearInterval(id); }, [state]);
  useEffect(() => { if (!err) return; const t = setTimeout(() => setErr(""), 6000); return () => clearTimeout(t); }, [err]);
  if (!voiceSupported()) return null;
  const fail = (m: string) => { setErr(m); onError?.(m); };
  async function start() {
    setErr(""); setPartial(""); setSecs(0); base.current = latest.current;
    try {
      session.current = await startDictation({
        onLevel: setLevel,
        onPartial: p => { setPartial(p); onChange(appendDictation(base.current, p)); },
        onTranscribing: () => setState("busy"),
        onText: t => onChange(appendDictation(base.current, t)),
        onError: fail,
        onEnd: () => { setState("idle"); setLevel(0); setPartial(""); session.current = null; }
      });
      setState("rec");
    } catch (e) { fail(micError(e)); setState("idle"); }
  }
  const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  if (state === "rec") return <span className={`voice-rec ${className}`} role="group" aria-label="Dictando">
    <button type="button" className="voice-x" onClick={() => { onChange(base.current); session.current?.cancel(); }} title="Cancelar dictado" aria-label="Cancelar dictado"><X size={15}/></button>
    <span className="voice-wave" aria-hidden>{[0.5, 0.8, 1, 0.8, 0.5].map((k, i) => <i key={i} style={{ height: `${6 + Math.round(level * k * 16)}px` }}/>)}</span>
    <span className="voice-time tiny">{partial ? "" : mmss}</span>
    <button type="button" className="voice-ok" onClick={() => session.current?.stop()} title="Terminar y escribir el texto" aria-label="Terminar dictado"><Check size={15}/></button>
  </span>;
  return <span className="voice-wrap">
    <button type="button" className={`voice-btn ${className}`} disabled={disabled || state === "busy"} onClick={() => void start()} title={state === "busy" ? "Transcribiendo…" : "Dictar con la voz"} aria-label={state === "busy" ? "Transcribiendo" : "Dictar con la voz"}>
      {state === "busy" ? <Loader2 size={16} className="spin"/> : <Mic size={16}/>}</button>
    {err && <span className="voice-err tiny" role="alert">{err}</span>}
  </span>;
}
