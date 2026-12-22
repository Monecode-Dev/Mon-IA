// Mon Open Lab: compara 2 o 3 modelos (Mon y Otros Modelos) con la misma pregunta, vota el mejor y mira la tabla de la comunidad.
import { useEffect, useMemo, useState } from "react";
import { FlaskConical, Play, Trophy } from "lucide-react";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import { modelsForPlan } from "../lib/plans";
import { otherModelsForPlan } from "../lib/otherModels";
import ModelLogo from "./ModelLogo";
import { sys, type LabResult } from "../lib/systems";

export default function OpenLab({ plan, signedIn, onLogin }: { plan: string; signedIn: boolean; onLogin: () => void }) {
  const models = useMemo(() => [...modelsForPlan(plan).filter(m => !/picture/i.test(m)), ...otherModelsForPlan(plan)], [plan]);
  const [pick, setPick] = useState<string[]>(() => models.slice(0, 2)); const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false); const [results, setResults] = useState<LabResult[] | null>(null); const [voted, setVoted] = useState("");
  const [board, setBoard] = useState<{ wins: Record<string, number>; games: Record<string, number> } | null>(null); const [error, setError] = useState<unknown>(null);
  useEffect(() => { if (signedIn) void sys.labBoard().then(setBoard).catch(() => undefined); }, [signedIn]);
  if (!signedIn) return <section className="content-view"><h1><FlaskConical size={22}/> Mon Open Lab</h1><div className="panel"><p>Inicia sesión para comparar modelos.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div></section>;
  async function run() {
    setBusy(true); setError(null); setResults(null); setVoted("");
    try { setResults((await sys.labRun(prompt, pick)).results); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function vote(m: string) { setVoted(m); try { setBoard(await sys.labVote(m, results!.map(r => r.model))); } catch (e) { setError(e); } }
  const key = (m: string) => m.replace(/\./g, "_");
  const ranking = board ? Object.keys(board.games).map(k => ({ m: k.replace(/_/g, "."), wins: board.wins[k] ?? 0, games: board.games[k] ?? 0 })).filter(x => x.games > 0).sort((a, b) => b.wins / b.games - a.wins / a.games).slice(0, 8) : [];
  return <section className="content-view"><h1><FlaskConical size={22}/> Mon Open Lab</h1>
    <p className="muted">Haz la misma pregunta a varios modelos, Mon u Otros Modelos, y compara sus respuestas lado a lado. Cada comparación gasta un mensaje por modelo (si uno falla, ese no se cobra).</p>
    <div className="panel">
      <div className="lab-models">{models.map(m => <label key={m} className={`chip${pick.includes(m) ? " on" : ""}`}><input type="checkbox" checked={pick.includes(m)} disabled={!pick.includes(m) && pick.length >= 3}
        onChange={e => setPick(p => (e.target.checked ? [...p, m].slice(0, 3) : p.filter(x => x !== m)))}/> <ModelLogo model={m} size={16}/> {m}</label>)}</div>
      <textarea rows={3} value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Escribe la pregunta para los modelos"/>
      <div className="row"><button className="primary" disabled={busy || pick.length < 2 || !prompt.trim()} onClick={() => void run()}><Play size={15}/> {busy ? "Comparando…" : `Comparar (${pick.length} mensajes)`}</button></div>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {results && <div className="lab-grid" style={{ ["--cols" as string]: results.length }}>{results.map(r => <div key={r.model} className={`panel lab-col${voted === r.model ? " won" : ""}`}>
      <div className="row between"><b className="lab-name"><ModelLogo model={r.model} size={18}/> {r.model}</b><small className="muted">{(r.ms / 1000).toFixed(1)} s · {r.text.length} letras</small></div>
      <Markdown text={r.text}/>
      {r.ok && <button className={voted === r.model ? "primary small" : "secondary small"} disabled={!!voted} onClick={() => void vote(r.model)}><Trophy size={13}/> {voted === r.model ? "Tu favorito" : "Esta es mejor"}</button>}
    </div>)}</div>}
    {ranking.length > 0 && <div className="panel"><h3><Trophy size={16}/> Tabla de la comunidad</h3>
      <table className="lab-table"><thead><tr><th>Modelo</th><th>Ganó</th><th>Comparaciones</th></tr></thead><tbody>{ranking.map(x => <tr key={x.m}><td><span className="lab-name"><ModelLogo model={x.m} size={16}/> {x.m}</span></td><td>{Math.round((x.wins / x.games) * 100)}%</td><td>{board?.games[key(x.m)] ?? x.games}</td></tr>)}</tbody></table></div>}
  </section>;
}
