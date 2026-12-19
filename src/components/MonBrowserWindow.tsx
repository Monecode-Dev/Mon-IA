import { useState } from "react";
import { AlertTriangle, Ban, Check, ChevronDown, ChevronUp, Code2, Copy, Globe, Loader2, MessageSquare, Search, Square, X } from "lucide-react";
import { closeBrowser, outcomeText, runBrowse, stopBrowsing, toggleMinimize, useBrowser, type BrowseStep } from "../lib/monBrowser";

const host = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };

function StepIcon({ s }: { s: BrowseStep }) {
  if (s.blocked) return <Ban size={13} className="mb-blocked"/>;
  if (s.error) return <AlertTriangle size={13} className="mb-error"/>;
  return <Check size={13} className="mb-ok"/>;
}

/**
 * Ventana de Mon Navegador: muestra en vivo lo que Mon hace en la web (dirección, captura y pasos),
 * deja detenerlo, y al terminar permite llevar el resultado al chat o a Mon Code.
 */
export default function MonBrowserWindow({ signedIn, onLogin, onToChat }: { signedIn: boolean; onLogin: () => void; onToChat: (text: string) => void }) {
  const b = useBrowser();
  const [goal, setGoal] = useState(""); const [copied, setCopied] = useState(false);
  if (!b.open) return null;
  const urlLike = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(goal.trim());
  const start = () => {
    if (!signedIn) { onLogin(); return; }
    const g = goal.trim(); if (g.length < 3) return;
    void runBrowse(urlLike ? `Abre ${g} y dime lo más importante de la página.` : g, { url: urlLike ? g : undefined, source: b.source });
    setGoal("");
  };
  const copy = async () => { if (!b.result) return; try { await navigator.clipboard.writeText(outcomeText(b.result)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* sin portapapeles */ } };
  const toCode = () => { if (b.result) window.dispatchEvent(new CustomEvent("mon-browser-to-code", { detail: outcomeText(b.result) })); };

  return <section className={`mon-browser${b.minimized ? " min" : ""}`} aria-label="Navegador de Mon">
    <header className="mb-head">
      <Globe size={15}/>
      <div className="mb-addr" title={b.url || undefined}>
        {b.running ? <Loader2 size={12} className="spin"/> : null}
        <span>{b.url ? host(b.url) : "Navegador de Mon"}</span>
        {b.result && <small className="mb-mode">{b.result.mode === "chrome" ? "completo" : "ligero"}</small>}
      </div>
      {b.running && <button className="ghost small" onClick={stopBrowsing} aria-label="Detener el navegador" title="Detener"><Square size={13}/></button>}
      <button className="ghost small" onClick={toggleMinimize} aria-label={b.minimized ? "Mostrar el navegador" : "Minimizar el navegador"}>{b.minimized ? <ChevronUp size={15}/> : <ChevronDown size={15}/>}</button>
      {!b.running && <button className="ghost small" onClick={closeBrowser} aria-label="Cerrar el navegador"><X size={15}/></button>}
    </header>
    {b.minimized ? (b.running ? <div className="mb-mini-status tiny muted">{b.status || "Trabajando…"}</div> : null) : <div className="mb-body">
      {b.goal && <p className="mb-goal tiny"><b>Tarea:</b> {b.goal}</p>}
      <div className="mb-view">
        {b.shot ? <img src={b.shot} alt={b.title ? `Captura de ${b.title}` : "Lo que ve Mon"}/> :
          <div className="mb-empty">{b.running ? <><Loader2 size={22} className="spin"/><span>{b.status || "Abriendo…"}</span></> :
            b.url ? <span>{b.title || host(b.url)}<br/><small className="muted">Modo ligero: Mon leyó el texto de la página.</small></span> :
            <span>Dile a Mon qué hacer en la web: buscar algo, abrir una página, comparar precios o revisar tu app publicada.</span>}</div>}
        {b.running && b.status && b.shot && <div className="mb-status">{b.status}</div>}
      </div>
      {b.steps.length > 0 && <ol className="mb-steps">
        {b.steps.map(s => <li key={s.n}><StepIcon s={s}/><span>{s.label}{s.blocked ? <em> · {s.blocked}</em> : s.error ? <em> · {s.error}</em> : null}</span></li>)}
      </ol>}
      {b.error && <div className="error mb-err">{b.error}</div>}
      {b.result && !b.running && <div className="mb-result">
        <p>{b.result.summary}</p>
        {b.result.pages.length > 0 && <ul className="tiny">{b.result.pages.slice(0, 5).map((p, i) => <li key={p.url}><a href={p.url} target="_blank" rel="noopener noreferrer nofollow">[{i + 1}] {p.title || host(p.url)}</a></li>)}</ul>}
        <div className="row wrap">
          <button className="secondary small" onClick={() => onToChat(outcomeText(b.result!))}><MessageSquare size={13}/> Llevar al chat</button>
          {b.source === "code" && <button className="secondary small" onClick={toCode}><Code2 size={13}/> Usar en Mon Code</button>}
          <button className="ghost small" onClick={() => void copy()}><Copy size={13}/> {copied ? "Copiado" : "Copiar"}</button>
        </div>
      </div>}
      {!b.running && <div className="mb-ask">
        <Search size={14}/>
        <input value={goal} onChange={e => setGoal(e.target.value)} onKeyDown={e => { if (e.key === "Enter") start(); }} placeholder="Busca, abre una página o pide una tarea" aria-label="Qué hace Mon en la web" maxLength={1500}/>
        <button className="primary small" onClick={start} disabled={goal.trim().length < 3}>Ir</button>
      </div>}
      <p className="mb-foot tiny muted">Mon no inicia sesión, no compra ni envía tus datos. Lo que dicen las páginas puede estar equivocado.</p>
    </div>}
  </section>;
}
