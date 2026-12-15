// Mon Games: Mon IA juega los juegos publicados en Apps y juegos (los de la propia plataforma), paso a paso.
// Mira una captura del juego, decide teclas o toques y los hace dentro del juego, que corre aislado en este navegador.
// Modo video: narración grande en pantalla para grabar videos de «IA juega…».
import { useEffect, useMemo, useRef, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Clapperboard, Gamepad2, Play, Search, Square, StepForward } from "lucide-react";
import ErrorCard from "./ErrorCard";
import { db } from "../lib/firebase";
import { call, post, type PubItem } from "../lib/api";
import { CHECK_BRIDGE } from "../lib/codeCheck";

/** Script del juego: recibe las jugadas de Mon (teclas, toques, esperas) y las hace dentro de la página. */
const PLAY_BRIDGE = `<script>(function(){
function key(k,up){var code=k===" "?"Space":k.length===1?(/[0-9]/.test(k)?"Digit"+k:"Key"+k.toUpperCase()):k;var o={key:k,code:code,bubbles:true,cancelable:true};var t=document.activeElement||document.body;[t,document,window].forEach(function(x){try{x.dispatchEvent(new KeyboardEvent(up?"keyup":"keydown",o))}catch(e){}})}
function tap(fx,fy){var x=fx*innerWidth,y=fy*innerHeight,el=document.elementFromPoint(x,y)||document.body;["pointerdown","mousedown","pointerup","mouseup","click"].forEach(function(t){try{var E=t.indexOf("pointer")===0&&window.PointerEvent?PointerEvent:MouseEvent;el.dispatchEvent(new E(t,{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:1,isPrimary:true}))}catch(e){}});try{if(el.focus)el.focus()}catch(e){}}
addEventListener("message",function(ev){var d=ev.data||{};if(!d.__monGameCmd)return;var list=d.actions||[],i=0;
(function next(){if(i>=list.length){parent.postMessage({__monGame:1,type:"done",id:d.id},"*");return}var a=list[i++];
if(a.type==="key"){key(a.key);setTimeout(function(){key(a.key,true);setTimeout(next,60)},a.ms||150)}
else if(a.type==="click"){tap(a.x,a.y);setTimeout(next,160)}
else setTimeout(next,a.ms||300)})()});
})();</script>`;
const inject = (html: string) => { const s = CHECK_BRIDGE + PLAY_BRIDGE; return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + s) : s + html; };
type Move = { comment: string; actions: { type: "key" | "click" | "wait"; key?: string; ms?: number; x?: number; y?: number }[]; model?: string };
const describe = (a: Move["actions"][number]) => a.type === "key" ? `tecla ${a.key === " " ? "Espacio" : a.key}` : a.type === "click" ? "toque" : "espera";

export default function MonGames({ signedIn, onLogin, onPlans }: { signedIn: boolean; plan: string; onLogin: () => void; onPlans: () => void }) {
  const [games, setGames] = useState<PubItem[] | null>(null); const [q, setQ] = useState("");
  const [game, setGame] = useState<{ id: string; title: string; html: string } | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { void call.listPublications().then(r => setGames((r.items.app ?? []).filter(x => !x.hidden && (x.cat ?? "app") === "juego"))).catch(e => { setError(e); setGames([]); }); }, []);
  async function open(it: PubItem) {
    setError(null);
    try {
      let id = it.id;
      for (let i = 0; i < 4 && db; i++) {
        const s = await getDoc(doc(db, "publishedApps", id)); const d = s.data();
        if (!d) throw new Error("Ese juego ya no está publicado.");
        if (typeof d.aliasOf === "string" && d.aliasOf) { id = d.aliasOf; continue; }
        setGame({ id, title: String(d.name ?? it.title), html: String(d.html ?? "") }); return;
      }
    } catch (e) { setError(e); }
  }
  const shown = useMemo(() => (games ?? []).filter(g => g.title.toLowerCase().includes(q.trim().toLowerCase())), [games, q]);
  if (game) return <GamePlayer game={game} signedIn={signedIn} onLogin={onLogin} onPlans={onPlans} onBack={() => setGame(null)}/>;
  return <section className="content-view"><h1><Gamepad2 size={22}/> Mon Games</h1>
    <p className="muted">Elige un juego publicado en Apps y juegos y deja que Mon IA lo juegue mientras narra lo que hace. Sirve para probar tus juegos o grabar videos de «IA juega…». Solo funciona con los juegos de Mon IA: no controla juegos de otras plataformas.</p>
    <div className="row"><Search size={15}/><input className="flow-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar juego" aria-label="Buscar juego"/></div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    <div className="store-grid">{games === null ? <p className="muted">Cargando juegos…</p> : !shown.length ? <p className="muted">No hay juegos publicados todavía. Publica uno desde Mon Code o desde un artefacto del chat (categoría «juego»).</p>
      : shown.map(g => <button key={g.id} className="store-card game-card" onClick={() => void open(g)}><Gamepad2 size={20}/><b>{g.title}</b><small className="muted">de {g.ownerName || "alguien del clan"}</small></button>)}</div>
  </section>;
}

function GamePlayer({ game, signedIn, onLogin, onPlans, onBack }: { game: { id: string; title: string; html: string }; signedIn: boolean; onLogin: () => void; onPlans: () => void; onBack: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null); const [run, setRun] = useState(0);
  const [goal, setGoal] = useState(""); const [auto, setAuto] = useState(false); const autoRef = useRef(false); autoRef.current = auto;
  const [busy, setBusy] = useState(false); const [turns, setTurns] = useState(0); const [maxTurns, setMaxTurns] = useState(15);
  const [log, setLog] = useState<{ comment: string; acts: string }[]>([]); const [video, setVideo] = useState(false); const [error, setError] = useState<unknown>(null);
  const html = useMemo(() => inject(game.html), [game.html]);
  const ask = <T,>(msg: Record<string, unknown>, match: (d: Record<string, unknown>) => boolean, ms: number) => new Promise<T | null>(res => {
    const f = (e: MessageEvent) => { if (e.source !== frame.current?.contentWindow) return; const d = (e.data ?? {}) as Record<string, unknown>; if (match(d)) { removeEventListener("message", f); clearTimeout(t); res(d as T); } };
    const t = setTimeout(() => { removeEventListener("message", f); res(null); }, ms);
    addEventListener("message", f); frame.current?.contentWindow?.postMessage(msg, "*");
  });
  async function turn(): Promise<boolean> {
    if (!signedIn) { onLogin(); return false; }
    setBusy(true); setError(null);
    try {
      const id = Math.random().toString(36).slice(2);
      const look = await ask<{ shot: string; probe: { text?: string } }>({ __monCheckCmd: 1, cmd: "look", id, maxW: 640 }, d => d.__monCheck === 1 && d.type === "look" && d.id === id, 6000);
      if (!look?.shot) throw new Error("No pude ver el juego. Pulsa «Reiniciar» y vuelve a intentarlo.");
      const move = await post<Move>("monGameTurn", { shot: look.shot, text: look.probe?.text ?? "", title: game.title, goal, history: log.slice(-6).map(l => `${l.comment} (${l.acts})`) });
      setLog(l => [...l, { comment: move.comment || "Sigo jugando…", acts: move.actions.map(describe).join(", ") }].slice(-40)); setTurns(t => t + 1);
      const id2 = Math.random().toString(36).slice(2);
      await ask({ __monGameCmd: 1, id: id2, actions: move.actions }, d => d.__monGame === 1 && d.type === "done" && d.id === id2, 12000);
      return true;
    } catch (e) { setError(e); setAuto(false); return false; } finally { setBusy(false); }
  }
  // Modo automático: juega turno tras turno hasta el máximo elegido.
  useEffect(() => {
    if (!auto || busy) return;
    if (turns >= maxTurns) { setAuto(false); return; }
    const t = setTimeout(() => { if (autoRef.current) void turn(); }, 350);
    return () => clearTimeout(t);
  }, [auto, busy, turns]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = log[log.length - 1];
  return <section className={`content-view game-player${video ? " video" : ""}`}>
    <div className="row between wrap"><button className="ghost small" onClick={onBack}>← Juegos</button><h2>Mon IA juega {game.title}</h2>
      <button className={video ? "primary small" : "secondary small"} onClick={() => setVideo(v => !v)}><Clapperboard size={14}/> Modo video</button></div>
    <div className="game-stage">
      <iframe key={run} ref={frame} title={game.title} sandbox="allow-scripts allow-modals allow-pointer-lock" srcDoc={html}/>
      {video && <div className="game-overlay"><span className="game-badge">Mon IA juega · jugada {turns}</span>{last && <p className="game-say">{last.comment}</p>}</div>}
    </div>
    {!video && last && <p className="game-say-small">«{last.comment}» <small className="muted">· {last.acts}</small></p>}
    <div className="panel row wrap game-controls">
      <input className="flow-search" value={goal} maxLength={200} onChange={e => setGoal(e.target.value)} placeholder="Objetivo (opcional): por ejemplo, llegar al nivel 2 sin perder"/>
      <label className="tiny">Máximo de jugadas <select value={maxTurns} onChange={e => setMaxTurns(Number(e.target.value))}>{[5, 10, 15, 25, 40].map(n => <option key={n}>{n}</option>)}</select></label>
      {auto ? <button className="secondary" onClick={() => setAuto(false)}><Square size={14}/> Detener</button>
        : <button className="primary" disabled={busy} onClick={() => { setTurns(0); setAuto(true); }}><Play size={15}/> Que juegue Mon</button>}
      <button className="secondary" disabled={busy || auto} onClick={() => void turn()}><StepForward size={15}/> Una jugada</button>
      <button className="ghost small" onClick={() => { setRun(r => r + 1); setLog([]); setTurns(0); setAuto(false); }}>Reiniciar juego</button>
      <small className="muted">Cada jugada gasta 1 mensaje de tu plan. Llevas {turns}.</small>
    </div>
    <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans} compact/>
    {log.length > 0 && <details className="panel"><summary>Lo que hizo Mon ({log.length} jugadas)</summary><ol className="tiny">{log.map((l, i) => <li key={i}>{l.comment} <span className="muted">· {l.acts}</span></li>)}</ol></details>}
  </section>;
}
