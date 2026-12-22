// Panel de ejecución de Mon Code para proyectos que no son web: ejecutar en el servidor de pruebas (o simular la
// placa), darle datos de entrada, ver la salida, ejecutarlo en tu compu y subirlo a la placa real.
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Cpu, Loader2, Play, Plug, Square, Terminal, Unplug, Usb } from "lucide-react";
import { LANGS, howToRun, isArduinoLike, isBoardPython, langById } from "../../lib/codeLangs";
import { runRemote, runSummary, runsHere, type RunView } from "../../lib/codeRunner";
import { ARDUINO_BOARDS as BOARDS, MON_LOCAL_URL, checkMonLocal } from "../../lib/monLocal";

export default function RunPanel({ lang, autoLang, onLang, files, main, runReq, result, onResult, stdin, onStdin }: {
  lang: string; autoLang: string; onLang: (l: string | null) => void; files: Record<string, string>; main: string | null;
  /** cambia cuando alguien pulsa «Ejecutar» arriba */ runReq: number;
  result: RunView | null; onResult: (r: RunView | null) => void; stdin: string; onStdin: (s: string) => void;
}) {
  const info = langById(lang);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [showIn, setShowIn] = useState(!!stdin); const [showLocal, setShowLocal] = useState(false);
  const abort = useRef<AbortController | null>(null); const firstReq = useRef(runReq);
  async function run() {
    if (busy) { abort.current?.abort(); return; }
    setErr(""); setBusy(true); abort.current = new AbortController();
    try {
      const r = await runRemote(lang, files, stdin, abort.current.signal, main ?? undefined);
      if (!r) setErr(main ? "Este lenguaje no se ejecuta aquí: usa las instrucciones de abajo." : `Falta el archivo principal (${info.main}).`);
      onResult(r);
    } catch (e) { if ((e as Error).name !== "AbortError") setErr((e as Error).message || "No se pudo ejecutar."); }
    finally { setBusy(false); }
  }
  // «Ejecutar» de la barra de arriba.
  useEffect(() => { if (runReq !== firstReq.current) void run(); }, [runReq]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = (t: string) => { void navigator.clipboard?.writeText(t).catch(() => undefined); };
  const can = runsHere(lang);
  return <div className="mc-preview mc-run">
    <div className="mc-bar">
      <Terminal size={14}/><b className="tiny">{info.runner === "board" ? "Simulador" : "Ejecución"}</b>
      <select className="mini-select" value={lang} onChange={e => onLang(e.target.value === autoLang ? null : e.target.value)} aria-label="Lenguaje del proyecto" title="Lenguaje del proyecto (se detecta solo por los archivos)">
        {LANGS.map(l => <option key={l.id} value={l.id}>{l.name}{l.id === autoLang ? " (detectado)" : ""}</option>)}</select>
      <span className="spacer"/>
      {main && <code className="tiny muted" title="Archivo principal">{main}</code>}
      <button className={busy ? "secondary small" : "primary small"} onClick={() => void run()} disabled={!can}>{busy ? <><Square size={13}/> Detener</> : <><Play size={13}/> {info.runner === "board" ? "Simular" : "Ejecutar"}</>}</button>
    </div>
    <div className="mc-run-body">
      <p className="tiny muted">{info.note}</p>
      <button className="link-btn tiny" onClick={() => setShowIn(s => !s)}>{showIn ? <ChevronDown size={12}/> : <ChevronRight size={12}/>} Entrada{isArduinoLike(lang) ? " (llega por Serial)" : ""}{stdin ? " · con datos" : ""}</button>
      {showIn && <textarea className="mc-stdin" value={stdin} onChange={e => onStdin(e.target.value.slice(0, 20000))} rows={3} placeholder="Lo que escribirías en la terminal mientras corre el programa (una respuesta por línea)." aria-label="Entrada del programa"/>}
      {err && <div className="mc-log error">{err}</div>}
      {busy && <div className="mc-run-wait"><Loader2 size={14} className="spin"/> {info.runner === "board" ? "Simulando la placa…" : "Compilando y ejecutando…"}</div>}
      {!busy && result && <RunOutput r={result}/>}
      {!busy && !result && !err && can && <p className="tiny muted">Pulsa {info.runner === "board" ? "Simular" : "Ejecutar"} para ver la salida. El agente también lo ejecuta solo después de cada cambio y corrige los errores.</p>}
      {!can && <p className="tiny">Este lenguaje todavía no se puede ejecutar dentro de Mon Code. El agente revisa el código con cuidado; para probarlo, usa estas instrucciones:</p>}
      {(isArduinoLike(lang) || isBoardPython(lang)) && <BoardTools lang={lang} files={files} main={main}/>}
      <button className="link-btn tiny" onClick={() => setShowLocal(s => !s || !can)}>{showLocal || !can ? <ChevronDown size={12}/> : <ChevronRight size={12}/>} Ejecutarlo en tu computadora</button>
      {(showLocal || !can) && <div className="mc-howto"><pre>{howToRun(lang)}</pre><button className="ghost small" onClick={() => copy(info.local.join("\n"))}><Copy size={12}/> Copiar comandos</button>
        <p className="tiny muted">Descarga el proyecto con el botón ZIP de arriba y descomprímelo en una carpeta.</p></div>}
    </div>
  </div>;
}

function RunOutput({ r }: { r: RunView }) {
  const bad = !r.ok || r.stage === "compile" || r.timedOut;
  return <div className="mc-run-out">
    <div className={`mc-run-sum tiny${bad ? " bad" : " ok"}`}>{runSummary(r)}{r.simulated && " Es una simulación, no la placa real."}</div>
    {r.compileOutput.trim() && <pre className={r.stage === "compile" ? "err" : "warn"} aria-label="Salida del compilador">{r.compileOutput}</pre>}
    {r.stdout && <pre aria-label="Salida del programa">{r.stdout}</pre>}
    {r.stderr.trim() && <pre className="err" aria-label="Errores del programa">{r.stderr}</pre>}
    {!r.stdout && !r.stderr.trim() && r.stage === "run" && <p className="tiny muted">El programa no mostró nada.</p>}
  </div>;
}

// ── Placa real: subir con MonLocal (Arduino) y monitor serial por USB (Web Serial) ──
type Port = { address?: string; protocolLabel?: string; boards?: { name?: string }[] };
async function local<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${MON_LOCAL_URL}${path}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const d = await r.json().catch(() => ({})) as T & { error?: string; output?: string };
  if (!r.ok) throw new Error([d.error || `MonLocal respondió ${r.status}`, d.output].filter(Boolean).join("\n"));
  return d;
}
function BoardTools({ lang, files, main }: { lang: string; files: Record<string, string>; main: string | null }) {
  const [open, setOpen] = useState(false); const [ml, setMl] = useState<boolean | null>(null);
  const [ports, setPorts] = useState<Port[]>([]); const [port, setPort] = useState(""); const [board, setBoard] = useState(BOARDS[0].fqbn);
  const [out, setOut] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && isArduinoLike(lang) && ml === null) void checkMonLocal().then(s => setMl(s.ok)).catch(() => setMl(false)); }, [open, lang, ml]);
  const dir = main?.includes("/") ? main.slice(0, main.lastIndexOf("/") + 1) : "";
  const tabs = Object.keys(files).filter(p => p.startsWith(dir) && !p.slice(dir.length).includes("/") && p.endsWith(".ino") && p !== main).sort();
  const sketch = main ? [files[main], ...tabs.map(t => files[t])].join("\n") : "";
  const extra = Object.keys(files).some(p => /\.(h|hpp|cpp)$/.test(p));
  async function scan() { setBusy(true); setOut(""); try { const r = await local<{ ports: Port[] }>("/arduino/ports"); setPorts(r.ports ?? []); setPort(r.ports?.[0]?.address ?? ""); if (!r.ports?.length) setOut("No encontré placas. Conecta la placa con un cable USB de datos."); } catch (e) { setOut((e as Error).message); } finally { setBusy(false); } }
  async function upload() {
    if (!port || !sketch) return;
    if (!confirm(`¿Compilar y subir el programa a la placa del puerto ${port}? Reemplaza lo que tenga la placa.`)) return;
    setBusy(true); setOut("Compilando y subiendo…");
    try { const r = await local<{ output?: string }>("/arduino/upload", { fqbn: board, port, code: sketch, confirm: true }); setOut(`✓ Subido a la placa.\n${r.output ?? ""}`.trim()); }
    catch (e) { setOut(`No se pudo subir:\n${(e as Error).message}`); } finally { setBusy(false); }
  }
  return <div className="mc-board">
    <button className="link-btn tiny" onClick={() => setOpen(o => !o)}>{open ? <ChevronDown size={12}/> : <ChevronRight size={12}/>} <Cpu size={12}/> Probarlo en la placa real</button>
    {open && <div className="mc-board-body">
      {lang === "arduino" && (ml === null ? <p className="tiny muted">Buscando MonLocal…</p> : ml ? <>
        <p className="tiny">MonLocal está abierto: puedes subir el programa a tu placa desde aquí.{extra ? " Ojo: solo se suben los archivos .ino; si usas .h o .cpp, súbelo con el Arduino IDE." : ""}</p>
        <div className="row wrap"><select className="mini-select" value={board} onChange={e => setBoard(e.target.value)} aria-label="Placa">{BOARDS.map(b => <option key={b.fqbn} value={b.fqbn}>{b.label}</option>)}</select>
          <button className="ghost small" onClick={() => void scan()} disabled={busy}><Usb size={13}/> Buscar placas</button>
          {ports.length > 0 && <select className="mini-select" value={port} onChange={e => setPort(e.target.value)} aria-label="Puerto">{ports.map(p => <option key={p.address} value={p.address}>{p.address}{p.boards?.[0]?.name ? ` · ${p.boards[0].name}` : ""}</option>)}</select>}
          <button className="primary small" disabled={busy || !port} onClick={() => void upload()}>Subir a la placa</button></div>
        <p className="tiny muted">Si es la primera vez, instala el núcleo de tu placa en la pestaña Arduino Local.</p></>
        : <p className="tiny">Para subirlo desde aquí, abre <b>MonLocal</b> en tu computadora (pestaña Arduino Local de Mon IA). Si no lo tienes, copia el código al Arduino IDE, elige tu placa y el puerto, y pulsa Subir.</p>)}
      {lang === "esp32" && <p className="tiny">En el Arduino IDE instala «esp32 by Espressif» (Herramientas → Placa → Gestor de placas), elige tu placa y el puerto, y pulsa Subir. Copia el código con el botón de abajo.</p>}
      {lang === "raspberrypi" && <p className="tiny">Copia los archivos a tu Raspberry Pi (USB, o <code>scp -r proyecto pi@raspberrypi.local:~</code>) y en su terminal ejecuta <code>python3 main.py</code>. gpiozero ya viene en Raspberry Pi OS.</p>}
      {lang === "micropython" && <p className="tiny">Abre Thonny, elige el intérprete «MicroPython (Raspberry Pi Pico)» o ESP32 abajo a la derecha, abre main.py y pulsa «Guardar como → Dispositivo» con el nombre main.py para que se ejecute al encender.</p>}
      {(isArduinoLike(lang) || lang === "micropython") && main && <button className="ghost small" onClick={() => void navigator.clipboard?.writeText(isArduinoLike(lang) ? sketch : files[main]).catch(() => undefined)}><Copy size={12}/> Copiar el código</button>}
      {out && <pre className="mc-board-out">{out}</pre>}
      {lang !== "raspberrypi" && <SerialMonitor/>}
    </div>}
  </div>;
}

/** Monitor serial por USB desde el navegador (Chrome o Edge en computadora). */
interface SerialPortLike { open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; readable: ReadableStream<Uint8Array> | null; writable: WritableStream<Uint8Array> | null }
function SerialMonitor() {
  const nav = navigator as Navigator & { serial?: { requestPort(): Promise<SerialPortLike> } };
  const [baud, setBaud] = useState(9600); const [text, setText] = useState(""); const [on, setOn] = useState(false); const [msg, setMsg] = useState("");
  const port = useRef<SerialPortLike | null>(null); const reader = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null); const box = useRef<HTMLPreElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [text]);
  useEffect(() => () => { void stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!nav.serial) return <p className="tiny muted">Monitor serial por USB: ábrelo desde Chrome o Edge en una computadora.</p>;
  async function start() {
    try {
      const p = await nav.serial!.requestPort(); await p.open({ baudRate: baud }); port.current = p; setOn(true); setMsg(""); setText("");
      const dec = new TextDecoder();
      while (p.readable) {
        const r = p.readable.getReader(); reader.current = r;
        try { for (;;) { const { value, done } = await r.read(); if (done) break; if (value) setText(t => (t + dec.decode(value, { stream: true })).slice(-20000)); } }
        finally { r.releaseLock(); }
        if (!port.current) break;
      }
    } catch (e) { if ((e as Error).name !== "NotFoundError") setMsg((e as Error).message); setOn(false); }
  }
  async function stop() { const p = port.current; port.current = null; try { await reader.current?.cancel(); } catch { /* nada */ } try { await p?.close(); } catch { /* nada */ } setOn(false); }
  async function send(line: string) { const w = port.current?.writable?.getWriter(); if (!w) return; try { await w.write(new TextEncoder().encode(`${line}\n`)); } finally { w.releaseLock(); } }
  return <div className="mc-serial">
    <div className="row wrap"><b className="tiny">Monitor serial (USB)</b>
      <select className="mini-select" value={baud} onChange={e => setBaud(Number(e.target.value))} disabled={on} aria-label="Baudios">{[9600, 19200, 38400, 57600, 115200].map(b => <option key={b} value={b}>{b} baudios</option>)}</select>
      {on ? <button className="ghost small" onClick={() => void stop()}><Unplug size={13}/> Desconectar</button> : <button className="ghost small" onClick={() => void start()}><Plug size={13}/> Conectar</button>}</div>
    {msg && <p className="tiny bad">{msg}</p>}
    {on && <><pre ref={box} className="mc-board-out">{text || "Esperando datos de la placa…"}</pre>
      <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget.elements.namedItem("l") as HTMLInputElement; void send(f.value); f.value = ""; }}><input name="l" placeholder="Enviar a la placa" aria-label="Enviar a la placa"/></form></>}
  </div>;
}
