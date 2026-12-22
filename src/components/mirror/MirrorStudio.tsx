// Codemon Mirror · Estudio IA: banco de pruebas de prompts al estilo de Google AI Studio. Instrucciones del sistema,
// respuestas en JSON con esquema, comparar dos modelos lado a lado, prompts guardados y «obtener código» para tu app.
import { useEffect, useRef, useState } from "react";
import { Braces, Code2, Columns2, Copy, Loader2, Save, Send, Square, Trash2, X } from "lucide-react";
import Markdown from "../Markdown";
import ErrorCard from "../ErrorCard";
import { askMirror, useMirrorModel, type AiMsg } from "./mirrorAi";

interface Preset { name: string; system: string; json: boolean; schema: string }
interface Turn { user: string; replies: { model: string; text: string; done: boolean; error?: string }[] }
const PRESETS_KEY = "mirror-studio-presets";
/** Ejemplos de un toque para empezar sin saber escribir prompts. */
const STARTERS: Preset[] = [
  { name: "Personaje de juego", system: "Eres Zorry, un zorro bromista que acompaña al jugador en un juego de aventuras. Respondes en 1 o 2 frases, con humor, sin revelar el final del juego.", json: false, schema: "" },
  { name: "Tutor paciente", system: "Eres un tutor paciente para estudiantes. Explicas paso a paso con ejemplos sencillos y al final haces una pregunta corta para comprobar que se entendió.", json: false, schema: "" },
  { name: "Generador de niveles", system: "Creas niveles para un juego de plataformas según lo que pida la persona.", json: true, schema: '{"nombre": "texto", "dificultad": 1, "enemigos": ["texto"], "plataformas": [{"x": 0, "y": 0, "ancho": 0}]}' },
  { name: "Ideas para videos", system: "Propones ideas de videos cortos para YouTube con título llamativo, gancho de los primeros 3 segundos y guion en 5 pasos.", json: false, schema: "" }
];
const loadPresets = (): Preset[] => { try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || "[]"); } catch { return []; } };

export function jsonCheck(text: string): { ok: boolean; pretty: string } {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) ?? text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  const raw = (m ? m[1] : text).trim();
  try { return { ok: true, pretty: JSON.stringify(JSON.parse(raw), null, 2) }; } catch { return { ok: false, pretty: raw }; }
}

export function codeSnippet(system: string, json: boolean, schema: string): string {
  const sys = json ? `${system}\nResponde SOLO con JSON válido${schema.trim() ? ` con esta forma: ${schema.trim()}` : ""}.` : system;
  return `// Con el Mon SDK (Codemon Mirror → Empacar) o window.MonIA dentro de Mon IA
const historial = [];
async function preguntar(texto) {
  historial.push({ role: "user", content: texto });
  const respuesta = await Mon.ai.chat({
    system: ${JSON.stringify(sys)},
    messages: historial.slice(-30),
    maxTokens: 800
  });
  historial.push({ role: "assistant", content: respuesta });
  return ${json ? "JSON.parse(respuesta.replace(/^```json|```$/g, \"\").trim())" : "respuesta"};
}`;
}

export default function MirrorStudio({ plan, onPlans }: { plan: string; onPlans: () => void }) {
  const [models, model, setModel] = useMirrorModel(plan, "mirror-studio-model");
  const [model2, setModel2] = useState(""); const [compare, setCompare] = useState(false);
  const [system, setSystem] = useState(""); const [json, setJson] = useState(false); const [schema, setSchema] = useState("");
  const [maxTokens, setMaxTokens] = useState(1024);
  const [turns, setTurns] = useState<Turn[]>([]); const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [code, setCode] = useState(false);
  const [presets, setPresets] = useState<Preset[]>(loadPresets);
  const abort = useRef<AbortController | null>(null); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [turns]);
  const second = compare ? (models.includes(model2) && model2 !== model ? model2 : models.find(m => m !== model) ?? "") : "";

  const send = async () => {
    const text = input.trim(); if (!text || busy || !model) return;
    const list = [model, ...(second ? [second] : [])];
    const sys = json ? `${system}\n\nResponde SOLO con JSON válido, sin texto alrededor${schema.trim() ? `, con esta forma:\n${schema.trim()}` : ""}.` : system;
    const history = (m: string): AiMsg[] => turns.flatMap(t => { const r = t.replies.find(x => x.model === m) ?? t.replies[0]; return [{ role: "user" as const, content: t.user }, ...(r?.text ? [{ role: "assistant" as const, content: r.text }] : [])]; });
    const idx = turns.length;
    setTurns(t => [...t, { user: text, replies: list.map(m => ({ model: m, text: "", done: false })) }]); setInput(""); setBusy(true); setError(null);
    const ac = new AbortController(); abort.current = ac;
    const patch = (m: string, p: Partial<Turn["replies"][number]>) => setTurns(t => t.map((x, i) => i !== idx ? x : { ...x, replies: x.replies.map(r => r.model === m ? { ...r, ...p } : r) }));
    await Promise.all(list.map(async m => {
      try { const out = await askMirror({ model: m, system: sys || "Eres un asistente útil.", maxTokens, signal: ac.signal, messages: [...history(m), { role: "user", content: text }], onText: tx => patch(m, { text: tx }) }); patch(m, { text: out, done: true }); }
      catch (e) { patch(m, { done: true, error: (e as Error).name === "AbortError" ? "Detenido." : (e as Error).message }); if ((e as Error).name !== "AbortError" && list.length === 1) setError(e); }
    }));
    setBusy(false); abort.current = null;
  };
  const savePreset = () => {
    const name = prompt("Nombre para guardar este prompt"); if (!name) return;
    const next = [{ name: name.slice(0, 40), system, json, schema }, ...presets.filter(p => p.name !== name)].slice(0, 20);
    setPresets(next); localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  };
  const usePreset = (name: string) => { const p = presets.find(x => x.name === name); if (p) { setSystem(p.system); setJson(p.json); setSchema(p.schema); } };

  return <div className="mirror-studio">
    <div className="mirror-video-grid">
      <aside className="mirror-side mirror-studio-side">
        <div className="panel mirror-card">
          <h3>Instrucciones del sistema</h3>
          <div className="mirror-quick">{STARTERS.map(p => <button key={p.name} className="chip" onClick={() => { setSystem(p.system); setJson(p.json); setSchema(p.schema); }}>{p.name}</button>)}</div>
          <textarea rows={6} maxLength={3500} value={system} onChange={e => setSystem(e.target.value)} placeholder="Ej.: Eres Pingüi, un pingüino guía de un juego de aventuras. Respondes en 1 o 2 frases, con humor y sin spoilers."/>
          <div className="row wrap">
            <select value={model} onChange={e => setModel(e.target.value)} aria-label="Modelo">{models.map(m => <option key={m}>{m}</option>)}</select>
            <label className="mirror-check"><input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} disabled={models.length < 2}/> <Columns2 size={13}/> Comparar</label>
            {compare && <select value={second} onChange={e => setModel2(e.target.value)} aria-label="Segundo modelo">{models.filter(m => m !== model).map(m => <option key={m}>{m}</option>)}</select>}
          </div>
          <label className="mirror-field"><span>Largo máximo de la respuesta <small className="muted">{maxTokens} tokens</small></span><input type="range" min={128} max={8192} step={128} value={maxTokens} onChange={e => setMaxTokens(Number(e.target.value))}/></label>
          <label className="mirror-check"><input type="checkbox" checked={json} onChange={e => setJson(e.target.checked)}/> <Braces size={13}/> Respuesta en JSON</label>
          {json && <textarea rows={4} value={schema} onChange={e => setSchema(e.target.value)} placeholder={'Forma esperada, ej.: {"nombre": "texto", "vida": 0, "poderes": ["texto"]}'}/>}
          <div className="row wrap">
            <button className="ghost small" onClick={savePreset}><Save size={13}/> Guardar</button>
            {presets.length > 0 && <select defaultValue="" onChange={e => { usePreset(e.target.value); e.target.value = ""; }} aria-label="Prompts guardados"><option value="" disabled>Prompts guardados</option>{presets.map(p => <option key={p.name}>{p.name}</option>)}</select>}
            <button className="ghost small" onClick={() => setCode(true)}><Code2 size={13}/> Obtener código</button>
          </div>
          <p className="tiny muted">Cada respuesta gasta 1 mensaje{compare ? " por modelo" : ""}.</p>
        </div>
      </aside>
      <div className="mirror-stage">
        <div className="panel mirror-chat">
          {!turns.length && <p className="tiny muted mirror-pad">Escribe abajo para probar tu prompt. Puedes cambiar las instrucciones entre mensajes y comparar cómo responde cada modelo.</p>}
          {turns.map((t, i) => <div key={i} className="mirror-turn">
            <div className="mirror-user">{t.user}</div>
            <div className={t.replies.length > 1 ? "mirror-replies two" : "mirror-replies"}>{t.replies.map(r => {
              const j = json && r.done && !r.error ? jsonCheck(r.text) : null;
              return <div key={r.model} className="mirror-reply">
                <small className="muted">{r.model}{j ? (j.ok ? " · JSON válido" : " · JSON no válido") : ""}</small>
                {r.error ? <p className="tiny warn">{r.error}</p> : j ? <pre className="mirror-json">{j.pretty}</pre> : r.text ? <Markdown text={r.text}/> : <span className="typing"><i/><i/><i/></span>}
              </div>; })}</div>
          </div>)}
          <div ref={end}/>
        </div>
        <div className="composer">
          <textarea rows={2} value={input} onChange={e => setInput(e.target.value)} placeholder="Mensaje de prueba" onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} aria-label="Mensaje de prueba"/>
          {busy ? <button className="send" onClick={() => abort.current?.abort()} aria-label="Detener"><Square size={16}/></button>
            : <button className="send" disabled={!input.trim() || !model} onClick={() => void send()} aria-label="Enviar"><Send size={16}/></button>}
        </div>
        <div className="row between"><span className="tiny muted">{busy && <><Loader2 size={12} className="spin"/> Respondiendo…</>}</span>{turns.length > 0 && <button className="ghost small" onClick={() => setTurns([])} disabled={busy}><Trash2 size={13}/> Empezar de nuevo</button>}</div>
      </div>
    </div>
    {code && <div className="modal-wrap" onClick={() => setCode(false)}><div className="modal" onClick={e => e.stopPropagation()} role="dialog" aria-label="Código para tu app">
      <div className="modal-head"><h2>Código para tu app</h2><span className="spacer"/><button className="ghost" onClick={() => setCode(false)} aria-label="Cerrar"><X size={18}/></button></div>
      <p className="tiny muted">Pega esto en tu juego o app. Funciona dentro de Mon IA (vista previa de Mon Code o app publicada); la IA gasta mensajes del plan de quien creó la app.</p>
      <pre className="mirror-json">{codeSnippet(system, json, schema)}</pre>
      <button className="secondary" onClick={() => void navigator.clipboard?.writeText(codeSnippet(system, json, schema))}><Copy size={13}/> Copiar</button>
    </div></div>}
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
  </div>;
}
