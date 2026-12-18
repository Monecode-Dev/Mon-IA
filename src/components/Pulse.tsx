// Mon Pulse: temas que la persona sigue, con un resumen de lo más reciente y sus fuentes.
import { useEffect, useState } from "react";
import { Newspaper, Plus, RefreshCw, Trash2 } from "lucide-react";
import ErrorCard from "./ErrorCard";
import Markdown from "./Markdown";
import { SourcesList } from "./ChatExtras";
import { sys, type PulseEntry } from "../lib/systems";

/** Temas de ejemplo para empezar con un toque. */
const PULSE_IDEAS = ["Tecnología en Guatemala", "Inteligencia artificial", "Videojuegos indie", "Roblox", "Ciencia y espacio"];

export default function PulseView({ signedIn, onLogin }: { signedIn: boolean; onLogin: () => void }) {
  const [topics, setTopics] = useState<{ id: string; q: string }[] | null>(null); const [cache, setCache] = useState<Record<string, PulseEntry>>({});
  const [q, setQ] = useState(""); const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [retryId, setRetryId] = useState("");
  const apply = (r: { topics: { id: string; q: string }[]; cache: Record<string, PulseEntry> }) => { setTopics(r.topics); setCache(r.cache); };
  useEffect(() => { if (signedIn) void sys.pulse("get").then(apply).catch(e => { setError(e); setTopics([]); }); }, [signedIn]);
  async function run(op: "add" | "remove" | "refresh", extra: { q?: string; id?: string; force?: boolean }) {
    setBusy(extra.id ?? op); setError(null);
    try { apply(await sys.pulse(op, extra)); setRetryId(""); if (op === "add") setQ(""); } catch (e) { if (op === "refresh" && extra.id) setRetryId(extra.id); setError(e); } finally { setBusy(""); }
  }
  if (!signedIn) return <section className="content-view"><h1><Newspaper size={22}/> Mon Pulse</h1><div className="panel"><p>Sigue los temas que te interesan y Mon te resume lo más reciente de la web, con sus fuentes. Inicia sesión para empezar.</p><button className="primary" onClick={onLogin}>Iniciar sesión</button></div></section>;
  return <section className="content-view"><h1><Newspaper size={22}/> Mon Pulse</h1>
    <p className="muted">Sigue hasta 8 temas. Al actualizar uno, Mon busca lo más reciente en la web y te lo resume con sus fuentes. Cada actualización gasta 1 mensaje; si la actualizaste hace menos de una hora, se muestra la que ya tienes.</p>
    <div className="panel row"><input value={q} maxLength={120} onChange={e => setQ(e.target.value)} placeholder="Ejemplo: videojuegos indie, Roblox, tecnología en Guatemala" onKeyDown={e => { if (e.key === "Enter" && q.trim()) void run("add", { q }); }}/>
      <button className="primary" disabled={!q.trim() || !!busy} onClick={() => void run("add", { q })}><Plus size={15}/> Seguir</button></div>
    <ErrorCard error={error} onClose={() => setError(null)} onRetry={retryId ? () => { const id = retryId; setError(null); void run("refresh", { id, force: true }); } : undefined} compact/>
    {topics === null ? <p className="muted">Cargando…</p> : !topics.length ? <div className="panel"><p className="muted">Todavía no sigues ningún tema. Prueba con uno de estos:</p>
        <div className="pulse-ideas">{PULSE_IDEAS.map(idea => <button key={idea} className="secondary small" disabled={!!busy} onClick={() => void run("add", { q: idea })}><Plus size={13}/> {idea}</button>)}</div></div>
      : topics.map(t => { const c = cache[t.id]; return <div key={t.id} className="panel pulse-card">
        <div className="row between"><b>{t.q}</b><span className="row">
          <button className="secondary small" disabled={!!busy} onClick={() => void run("refresh", { id: t.id, force: !!c })}><RefreshCw size={13} className={busy === t.id ? "spin" : ""}/> {busy === t.id ? "Buscando…" : c ? "Actualizar" : "Ver lo más reciente"}</button>
          <button className="ghost small" aria-label={`Dejar de seguir ${t.q}`} onClick={() => void run("remove", { id: t.id })}><Trash2 size={13}/></button></span></div>
        {c ? <><small className="muted">Actualizado {new Date(c.atMs).toLocaleString("es", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small><Markdown text={c.text}/><SourcesList sources={c.sources}/></> : <small className="muted">Pulsa «Ver lo más reciente».</small>}
      </div>; })}
  </section>;
}
