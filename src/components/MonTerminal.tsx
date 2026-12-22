import { MONLOCAL_DOWNLOAD } from "../lib/downloads";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Check, ChevronRight, CircleStop, Clipboard, FolderOpen, Loader2, Play, RefreshCw, Terminal, XCircle } from "lucide-react";
import { chooseMonTerminalWorkspace, getMonTerminalJob, getMonTerminalStatus, runMonTerminalCommand, stopMonTerminalJob, type MonTerminalJob, type MonTerminalStatus } from "../lib/monTerminal";
import ErrorCard from "./ErrorCard";

interface CommandHistory { command: string; at: number; status: string; }

export default function MonTerminal({ onAskMon }: { onAskMon?: (task: string, workspace: string, shell: string) => void }) {
  const [status, setStatus] = useState<MonTerminalStatus | null>(null);
  const [command, setCommand] = useState("");
  const [task, setTask] = useState("");
  const [job, setJob] = useState<MonTerminalJob | null>(null);
  const [history, setHistory] = useState<CommandHistory[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState("");
  const outputRef = useRef<HTMLPreElement>(null);
  const refreshTimer = useRef<number | null>(null);

  const refreshStatus = useCallback(async () => {
    try { setStatus(await getMonTerminalStatus()); setError(null); }
    catch (e) { setStatus(null); setError(e); }
  }, []);

  useEffect(() => { void refreshStatus(); return () => { if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current); }; }, [refreshStatus]);

  useEffect(() => {
    if (!job || job.status !== "running") return;
    let canceled = false;
    const poll = async () => {
      try {
        const next = await getMonTerminalJob(job.jobId);
        if (canceled) return;
        setJob(next);
        if (next.status === "running") refreshTimer.current = window.setTimeout(poll, 900);
        else {
          setHistory(items => [{ command: next.command, at: Date.now(), status: next.status }, ...items].slice(0, 20));
          void refreshStatus();
        }
      } catch (e) {
        if (!canceled) { setError(e); refreshTimer.current = window.setTimeout(poll, 1800); }
      }
    };
    refreshTimer.current = window.setTimeout(poll, 700);
    return () => { canceled = true; if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current); };
  }, [job?.jobId, job?.status, refreshStatus]);

  useEffect(() => { outputRef.current?.scrollTo({ top: outputRef.current.scrollHeight }); }, [job?.output]);

  async function selectWorkspace() {
    setBusy(true); setError(null); setNotice("");
    try {
      const next = await chooseMonTerminalWorkspace();
      if (!next.canceled) setNotice("Carpeta de trabajo seleccionada.");
      await refreshStatus();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function execute(e?: FormEvent) {
    e?.preventDefault();
    const value = command.trim();
    if (!value || busy || job?.status === "running") return;
    setBusy(true); setError(null); setNotice("Revisa el aviso nativo de MonLocal y autoriza o cancela el comando.");
    try {
      const next = await runMonTerminalCommand(value);
      setJob(next); setCommand(""); setNotice("Comando enviado a MonLocal. La salida aparecerá aquí.");
      if (next.status !== "running") setHistory(items => [{ command: next.command, at: Date.now(), status: next.status }, ...items].slice(0, 20));
    } catch (e) { setError(e); setNotice(""); }
    finally { setBusy(false); void refreshStatus(); }
  }

  async function stop() {
    if (!job || job.status !== "running") return;
    setBusy(true); setError(null);
    try { await stopMonTerminalJob(job.jobId); setNotice("Se solicitó detener el proceso."); setJob(current => current ? { ...current, status: "stopped" } : current); }
    catch (e) { setError(e); }
    finally { setBusy(false); void refreshStatus(); }
  }

  async function copyOutput() {
    if (!job?.output) return;
    try { await navigator.clipboard.writeText(job.output); setNotice("Salida copiada."); }
    catch { setError(new Error("No se pudo copiar. Selecciona el texto de la consola y cópialo manualmente.")); }
  }

  const askMon = () => {
    const request = task.trim();
    if (!request || !status?.workspace || !onAskMon) return;
    onAskMon(request, status.workspace, status.shell || "PowerShell");
  };

  const connected = !!status;
  const running = job?.status === "running";
  const statusLabel = running ? "Ejecutando" : job?.status === "completed" ? "Terminado" : job?.status === "failed" || job?.status === "error" ? "Error" : job?.status === "stopped" ? "Detenido" : job?.status === "timeout" ? "Tiempo agotado" : "Preparado";

  return <section className="terminal-view content-view" aria-label="Terminal local de Mon IA">
    <div className="terminal-heading">
      <div className="terminal-brand"><span className="terminal-icon"><Terminal size={24}/></span><div><h1>Terminal de Mon IA</h1><p className="muted">Un espacio local compartido para trabajar con tus proyectos desde cualquier sección.</p></div></div>
      <button className="secondary small" onClick={() => void refreshStatus()} disabled={busy}><RefreshCw size={14}/> Comprobar</button>
    </div>

    {!connected ? <div className="panel terminal-connect">
      <AlertTriangle size={24}/><div><b>No se detectó MonLocal</b><p className="muted">La terminal se ejecuta en tu computadora, no en Vercel. Abre MonLocal en el mismo equipo y vuelve a comprobar. Si no lo tienes, <a href={MONLOCAL_DOWNLOAD} target="_blank" rel="noopener noreferrer">descarga MonLocal para Windows</a> (gratis, se instala solo).</p><p className="tiny muted">El navegador del teléfono no puede controlar la terminal de tu PC.</p></div>
    </div> : <>
      <div className="panel terminal-workspace-row">
        <div className="terminal-workspace-copy"><span className="tiny muted">CARPETA DE TRABAJO</span><b>{status.workspace || "Todavía no seleccionada"}</b><small className="muted">{status.shell} · {status.platform} · {status.activeJobs}/{status.maxActiveJobs} procesos activos</small></div>
        <button className="secondary" onClick={() => void selectWorkspace()} disabled={busy || !!running}><FolderOpen size={16}/> {status.workspace ? "Cambiar carpeta" : "Elegir carpeta"}</button>
      </div>

      <div className="terminal-mon-help panel">
        <div><b>Trabaja con Mon en cualquier apartado</b><p className="muted">Abre Terminal desde el botón de la barra superior o el menú lateral. Mon puede ayudarte a preparar los pasos; tú revisas cada comando y autorizas su ejecución en el aviso de MonLocal. Esta versión ejecuta comandos sin una TTY interactiva, así que no podrá contestar preguntas que aparezcan dentro de un proceso.</p></div>
        {onAskMon && <div className="terminal-task"><input value={task} onChange={e => setTask(e.target.value)} placeholder="¿Qué quieres hacer en esta carpeta?" onKeyDown={e => { if (e.key === "Enter") askMon(); }}/><button className="secondary" onClick={askMon} disabled={!task.trim() || !status.workspace}>Pedir ayuda a Mon</button></div>}
      </div>

      <div className="terminal-shell panel">
        <div className="terminal-shell-top"><div className="terminal-lights"><i/><i/><i/></div><span>{status.shell} · {status.workspace ? status.workspace.split(/[\\/]/).filter(Boolean).slice(-2).join(" / ") : "sin carpeta"}</span><span className={`terminal-state ${running ? "running" : ""}`}>{running && <Loader2 size={12} className="spin"/>}{statusLabel}</span></div>
        <div className="terminal-output" role="log" aria-live="polite">
          {!job ? <div className="terminal-empty"><span>$</span> Selecciona una carpeta y ejecuta tu primer comando. <small>Ejemplo: npm run build</small></div> : <>
            <div className="terminal-command-line"><span>$</span> {job.command}</div>
            <pre ref={outputRef}>{job.output || (running ? "Ejecutando…" : "El proceso no devolvió salida.")}</pre>
            {job.truncated && <div className="terminal-truncated">La salida se recortó para limitar el uso de memoria.</div>}
            {!running && <div className="terminal-exit">{job.status === "completed" ? <Check size={13}/> : <XCircle size={13}/>} {job.exitCode === null ? job.status : `Código de salida: ${job.exitCode}`}</div>}
          </>}
        </div>
        <form className="terminal-command-form" onSubmit={execute}>
          <span>$</span><input value={command} onChange={e => setCommand(e.target.value)} placeholder={status.workspace ? "Escribe un comando (por ejemplo: npm test)" : "Primero elige una carpeta de trabajo"} disabled={!status.workspace || busy || !!running} aria-label="Comando de terminal" autoComplete="off" spellCheck={false}/>
          {running ? <button className="danger small" type="button" onClick={() => void stop()} disabled={busy}><CircleStop size={15}/> Detener</button> : <button className="primary small" type="submit" disabled={!status.workspace || !command.trim() || busy}><Play size={14}/> Ejecutar</button>}
        </form>
        {job?.output && <div className="terminal-output-actions"><button className="ghost small" onClick={() => void copyOutput()}><Clipboard size={13}/> Copiar salida</button><button className="ghost small" onClick={() => setJob(null)} disabled={running}><XCircle size={13}/> Limpiar consola</button></div>}
      </div>

      <div className="terminal-safety"><AlertTriangle size={15}/><span>Seguridad: cada ejecución requiere confirmación en una ventana nativa. Los comandos usan los permisos de tu cuenta y pueden acceder a otros archivos; el directorio elegido es el punto de inicio, no una caja de arena. No autorices comandos que no entiendas.</span></div>
      {!!history.length && <div className="terminal-history"><b>Comandos recientes</b>{history.slice(0, 6).map((item, index) => <button key={`${item.at}-${index}`} className="terminal-history-item" onClick={() => setCommand(item.command)} disabled={busy || !!running}><ChevronRight size={13}/><code>{item.command}</code><small>{item.status}</small></button>)}</div>}
    </>}
    {notice && <p className="terminal-notice" role="status">{notice}</p>}
    {error != null && <ErrorCard error={error} onClose={() => setError(null)}/>}
    <p className="tiny muted terminal-footnote">Los procesos se ejecutan localmente, no se envían a Firebase ni se guardan en el historial de conversaciones. No hay entrada interactiva para procesos que pidan respuestas por teclado. MonLocal conserva como máximo dos procesos activos, limita cada uno a 10 minutos y recorta la salida para controlar la memoria.</p>
  </section>;
}
