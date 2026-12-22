import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Check, Copy, Cpu, Download, KeyRound, Pause, Play, Plug, RefreshCw, Send, Square, Trash2, Unplug, Wand2 } from "lucide-react";
import { call, describeError, streamChat, type DeviceAi, type DeviceReply } from "../../lib/api";
import type { AiMode } from "../../lib/monLocal";
import { AGENT_BOARDS, AGENT_PARTS, AGENT_PRESETS, CHECK_OPTIONS, DEFAULT_HOST, GOAL_EXAMPLES, bridgeErrorLine, bridgeReplyLines, buildAgent, parseBridgeLine, type AgentBoardId, type PartId } from "../../lib/arduinoAgent";
import CodeEditor from "../code/CodeEditor";
import VoiceButton from "../VoiceButton";
import ErrorCard from "../ErrorCard";

type View = "materiales" | "conexiones" | "pasos" | "codigo" | "probar";
const VIEWS: { id: View; label: string }[] = [
  { id: "materiales", label: "Materiales" }, { id: "conexiones", label: "Conexiones" }, { id: "pasos", label: "Pasos" }, { id: "codigo", label: "Código" }, { id: "probar", label: "Probar" }
];
const BOARD_LABEL: Record<string, string> = Object.fromEntries(AGENT_BOARDS.map(b => [b.id, b.short]));
const hostForCode = () => { const h = window.location.host; return /^(localhost|127\.|\[::1\])/.test(h) || !h ? DEFAULT_HOST : h; };

/** «Mon IA Agente»: guía para armar el circuito y código para que la placa sea un agente conectado a Mon IA. */
export default function ArduinoAgent({ dark, aiMode, model, effort, onOpenInEditor }: { dark: boolean; aiMode: AiMode; model: string; effort: string; onOpenInEditor: (code: string) => void }) {
  const [board, setBoard] = useState<AgentBoardId>("esp32");
  const [parts, setParts] = useState<PartId[]>(["boton", "led", "dht11", "oled"]);
  const [name, setName] = useState("Mi agente Arduino");
  const [goal, setGoal] = useState(GOAL_EXAMPLES[0]);
  const [check, setCheck] = useState(0);
  const [devices, setDevices] = useState<DeviceAi[] | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [presetMsg, setPresetMsg] = useState("");
  const [view, setView] = useState<View>("materiales");
  const [custom, setCustom] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [changeReq, setChangeReq] = useState("");
  const [changeAnswer, setChangeAnswer] = useState("");
  const [changeBusy, setChangeBusy] = useState(false);
  const changeAbort = useRef<AbortController | null>(null);

  const key = deviceId ? keys[deviceId] ?? "" : "";
  const plan = useMemo(() => buildAgent({ board, parts, name, goal, checkEveryMin: check, key, host: hostForCode() }), [board, parts, name, goal, check, key]);
  const code = custom ?? plan.code;
  const device = devices?.find(d => d.id === deviceId) ?? null;
  const boardInfo = plan.board;
  const flash = (t: string) => { setMsg(t); window.setTimeout(() => setMsg(m => (m === t ? "" : m)), 5000); };

  const load = () => {
    call.myDeviceAi().then(r => { setDevices(r.devices); setDeviceId(id => id || r.devices[0]?.id || ""); }).catch(e => { setDevices([]); setError(e); });
  };
  useEffect(load, []);

  function togglePart(id: PartId) {
    setParts(p => {
      if (p.includes(id)) return p.filter(x => x !== id);
      const next = [...p, id];
      if (id === "oled") return next.filter(x => x !== "lcd");
      if (id === "lcd") return next.filter(x => x !== "oled");
      return next;
    });
  }
  async function createDevice() {
    setBusy(true); setError(null);
    try {
      const r = await call.deviceAiCreate(name, board);
      setKeys(k => ({ ...k, [r.id]: r.key })); setDeviceId(r.id); setCustom(null);
      flash("Clave creada. Ya va puesta en el código.");
      load();
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function act(d: DeviceAi, action: "pause" | "resume" | "delete" | "rotate" | "forget") {
    if (action === "delete" && !window.confirm(`¿Borrar «${d.name}»? La placa que use esa clave dejará de funcionar.`)) return;
    if (action === "rotate" && !window.confirm("¿Crear una clave nueva? La clave anterior deja de funcionar y tendrás que subir el código otra vez.")) return;
    setBusy(true); setError(null);
    try {
      const r = await call.deviceAiUpdate(d.id, action);
      if (action === "rotate" && r.key) { setKeys(k => ({ ...k, [d.id]: r.key! })); setDeviceId(d.id); setCustom(null); flash("Clave nueva lista. Ya va puesta en el código: súbelo otra vez a la placa."); }
      else if (action === "delete") { if (deviceId === d.id) setDeviceId(""); flash("Placa borrada."); }
      else flash(action === "forget" ? "Listo: la placa olvidó la conversación." : "Cambios guardados.");
      load();
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function saveCap(d: DeviceAi, cap: number) {
    try { await call.deviceAiUpdate(d.id, "settings", { name: d.name, dailyCap: cap }); flash("Tope guardado."); load(); } catch (e) { setError(e); }
  }
  async function copyCode() {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { flash("No se pudo copiar. Selecciona el código y cópialo a mano."); }
  }
  function download() {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([code], { type: "text/plain;charset=utf-8" })); a.download = plan.fileName; a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function askChanges() {
    if (!changeReq.trim() || changeBusy) return;
    if (aiMode !== "cloud" && aiMode !== "computer" && aiMode !== "phone") { setChangeAnswer("Elige Nube o Local Computadora en Configuración para pedir cambios a Mon IA."); return; }
    const prompt = `Eres experto en Arduino. Modifica este programa de un agente de Mon IA para ${boardInfo.label} según lo que pide la persona.\n\nPedido: ${changeReq.trim()}\n\nCódigo actual:\n\`\`\`cpp\n${code}\n\`\`\`\n\nReglas: conserva la conexión con Mon IA (askMon, handleReply, doAction, localCommand) y la clave. No inventes pines ni bibliotecas. Si agregas una pieza, di cómo se conecta pin por pin. Devuelve una explicación corta y el código completo en un solo bloque \`\`\`cpp.`;
    setChangeBusy(true); setChangeAnswer(""); changeAbort.current = new AbortController();
    try { await streamChat({ action: "send", chatId: crypto.randomUUID(), newChat: true, text: prompt, model, effort }, c => setChangeAnswer(v => v + c), changeAbort.current.signal); }
    catch (e) { if ((e as Error).name !== "AbortError") setChangeAnswer(describeError(e).message); }
    finally { setChangeBusy(false); changeAbort.current = null; }
  }
  const proposed = changeAnswer.match(/```(?:cpp|c\+\+|ino|c)?\s*([\s\S]*?)```/i)?.[1]?.trim() || "";

  return <>
    <div className="panel arduino-explain">
      <h2><Bot size={18}/> Cómo funciona un agente de Mon IA en Arduino</h2>
      <ul>
        <li><b>La placa no piensa sola.</b> Un Arduino UNO tiene 2 KB de memoria y ningún modelo de IA cabe ahí. Tu placa lee sus sensores, le pregunta a Mon IA por internet y hace lo que Mon IA decide.</li>
        <li><b>Tú pones los límites.</b> Mon IA solo puede usar las acciones que tu circuito tiene (encender un LED, mover un servo…) y el servidor revisa cada valor antes de mandarlo.</li>
        <li><b>Sigue funcionando sin internet.</b> Si se cae la conexión, la placa entiende comandos básicos como «enciende luz» o «servo 90».</li>
      </ul>
    </div>

    <div className="panel">
      <h2>Empieza con un proyecto listo</h2>
      <p className="tiny muted">Toca uno y Mon IA elige las piezas y las instrucciones por ti. Después puedes cambiar lo que quieras.</p>
      <div className="arduino-cards">{AGENT_PRESETS.map(p =>
        <button key={p.id} className="arduino-card arduino-preset" onClick={() => { setParts(p.parts); setGoal(p.goal); setCheck(p.checkEveryMin); setName(p.label); setCustom(null); setPresetMsg(`Listo: «${p.label}». Elige tu placa y revisa la guía del paso 5.`); }}>
          <span><strong>{p.label}</strong><small className="muted">{p.does}</small></span>
        </button>)}</div>
      {presetMsg && <p className="tiny ok-text" role="status">{presetMsg}</p>}
    </div>

    <div className="panel">
      <h2>1. Elige tu placa</h2>
      <div className="arduino-cards">{AGENT_BOARDS.map(b =>
        <label key={b.id} className={`arduino-card${board === b.id ? " on" : ""}`}>
          <input type="radio" name="agent-board" checked={board === b.id} onChange={() => { setBoard(b.id); setCustom(null); }}/>
          <span><strong>{b.label}</strong><small className="muted">{b.note}</small></span>
        </label>)}</div>
    </div>

    <div className="panel">
      <h2>2. Elige las piezas</h2>
      <p className="tiny muted">Marca lo que tienes o quieres comprar. Solo puedes usar una pantalla a la vez.</p>
      <div className="arduino-parts">{AGENT_PARTS.map(p => {
        const off = boardInfo.unsupported.includes(p.id);
        return <label key={p.id} className={`arduino-part${parts.includes(p.id) && !off ? " on" : ""}${off ? " off" : ""}`}>
          <input type="checkbox" checked={parts.includes(p.id) && !off} disabled={off} onChange={() => { togglePart(p.id); setCustom(null); }}/>
          <span><strong>{p.label}</strong><small className="muted">{off ? `No cabe en ${boardInfo.short}.` : p.does}</small></span>
          <em className={`arduino-kind k-${p.kind === "acción" ? "accion" : p.kind}`}>{p.kind}</em>
        </label>;
      })}</div>
    </div>

    <div className="panel">
      <h2>3. ¿Qué debe hacer tu agente?</h2>
      <label className="field-label" htmlFor="agent-name">Nombre</label>
      <input id="agent-name" value={name} maxLength={40} onChange={e => { setName(e.target.value); setCustom(null); }}/>
      <label className="field-label" htmlFor="agent-goal">Objetivo e instrucciones</label>
      <div className="voice-field"><textarea id="agent-goal" rows={3} maxLength={boardInfo.id === "usb" ? 240 : 480} value={goal} onChange={e => { setGoal(e.target.value); setCustom(null); }} placeholder="Por ejemplo: avísame con el zumbador si la temperatura pasa de 30 °C."/><VoiceButton value={goal} onChange={v => { setGoal(v); setCustom(null); }}/></div>
      <div className="chips">{GOAL_EXAMPLES.map(g => <button key={g} className="chip" onClick={() => { setGoal(g); setCustom(null); }}>{g.length > 48 ? `${g.slice(0, 46)}…` : g}</button>)}</div>
      <label className="field-label" htmlFor="agent-check">Revisión automática de sensores</label>
      <select id="agent-check" value={check} onChange={e => { setCheck(Number(e.target.value)); setCustom(null); }}>{CHECK_OPTIONS.map(o => <option key={o.min} value={o.min}>{o.label}</option>)}</select>
      <p className="tiny muted">Cada revisión usa una respuesta de tu plan. Cada hora son 24 al día; cada minuto serían 1 440, y la placa se detiene al llegar a su tope diario.</p>
    </div>

    <div className="panel">
      <h2><KeyRound size={17}/> 4. Conecta la placa a tu cuenta</h2>
      <p className="tiny muted">{boardInfo.wifi ? "La placa usa una clave para hablar con Mon IA. Cada respuesta cuenta como un mensaje de tu plan, con un tope diario por placa." : "Por USB no necesitas clave en el código, pero sí una placa creada aquí: el Puente USB responde con ella y cuenta los mensajes de tu plan."}</p>
      {error ? <ErrorCard error={error} compact onClose={() => setError(null)}/> : null}
      {msg && <p className="tiny ok-text" role="status">{msg}</p>}
      {devices === null ? <p className="tiny muted">Cargando tus placas…</p> : <>
        {devices.length > 0 && <div className="arduino-devices">{devices.map(d =>
          <div key={d.id} className={`arduino-device${d.id === deviceId ? " on" : ""}`}>
            <label className="row"><input type="radio" name="agent-device" checked={d.id === deviceId} onChange={() => { setDeviceId(d.id); setCustom(null); }}/>
              <span><strong>{d.name}</strong> <small className="muted">· {BOARD_LABEL[d.board] ?? d.board} · clave …{d.keyEnd}{d.paused ? " · en pausa" : ""}</small></span></label>
            <p className="tiny muted">Hoy: {d.usedToday} de {d.dailyCap} respuestas{d.lastUsedMs ? ` · última vez ${new Date(d.lastUsedMs).toLocaleString("es-GT", { dateStyle: "short", timeStyle: "short" })}` : ""}</p>
            <div className="row wrap">
              <label className="tiny">Tope al día <select value={d.dailyCap} onChange={e => void saveCap(d, Number(e.target.value))}>{Array.from(new Set([20, 50, 100, 200, 500, 1000, d.dailyCap])).sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}</option>)}</select></label>
              <button className="ghost small" onClick={() => void act(d, d.paused ? "resume" : "pause")} disabled={busy}>{d.paused ? <><Play size={13}/> Reactivar</> : <><Pause size={13}/> Pausar</>}</button>
              <button className="ghost small" onClick={() => void act(d, "rotate")} disabled={busy}><RefreshCw size={13}/> Clave nueva</button>
              <button className="ghost small" onClick={() => void act(d, "forget")} disabled={busy}>Olvidar conversación</button>
              <button className="ghost small danger" onClick={() => void act(d, "delete")} disabled={busy}><Trash2 size={13}/> Borrar</button>
            </div>
          </div>)}</div>}
        <button className="primary" onClick={() => void createDevice()} disabled={busy}><KeyRound size={14}/> {devices.length ? "Crear otra placa" : "Crear la clave de mi placa"}</button>
        {boardInfo.wifi && deviceId && !key && <p className="tiny muted">Por seguridad, Mon IA solo muestra la clave al crearla. Si no la guardaste, pulsa «Clave nueva» y quedará puesta en el código.</p>}
        {key && boardInfo.wifi && <p className="tiny"><Check size={13}/> La clave de «{device?.name ?? name}» ya va dentro del código. No compartas el código con nadie: quien tenga la clave gasta tus mensajes.</p>}
      </>}
    </div>

    <div className="panel">
      <h2>5. Tu guía para armarlo</h2>
      {plan.warnings.length > 0 && <div className="notice">{plan.warnings.map(w => <p key={w} className="tiny">{w}</p>)}</div>}
      <div className="seg arduino-views" role="tablist">{VIEWS.map(v => <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? "on" : ""} onClick={() => setView(v.id)}>{v.label}</button>)}</div>

      {view === "materiales" && <ul className="arduino-list">{plan.materials.map(m => <li key={m.item}><b>{m.qty} ×</b> {m.item}{m.note && <small className="muted"> {m.note}</small>}</li>)}</ul>}

      {view === "conexiones" && <div className="arduino-wiring">
        <p className="tiny muted">Arma todo con la placa desconectada. GND es la tierra (el negativo). Placa: {boardInfo.label}, lógica de {boardInfo.logic}.</p>
        {plan.wiring.length === 0 && <p className="tiny">No elegiste piezas: solo conecta la placa por USB.</p>}
        {plan.wiring.map(w => <div key={w.part} className="arduino-wire"><h3>{w.part}</h3><ul>{w.lines.map(l => <li key={l}>{l}</li>)}</ul></div>)}
      </div>}

      {view === "pasos" && <>
        <ol className="arduino-steps">{plan.steps.map(s => <li key={s}>{s}</li>)}</ol>
        {plan.libraries.length > 0 && <><h3>Bibliotecas</h3><ul className="arduino-list">{plan.libraries.map(l => <li key={l.name}><b>{l.name}</b>{l.author && ` de ${l.author}`}: <span className="muted">{l.why}</span></li>)}</ul></>}
      </>}

      {view === "codigo" && <>
        <div className="row wrap">
          <button className="secondary small" onClick={() => void copyCode()}><Copy size={14}/> {copied ? "Copiado" : "Copiar"}</button>
          <button className="secondary small" onClick={download}><Download size={14}/> Descargar .ino</button>
          <button className="secondary small" onClick={() => onOpenInEditor(code)}><Cpu size={14}/> Abrir en Programar</button>
          {custom !== null && <button className="ghost small" onClick={() => setCustom(null)}>Volver al código generado</button>}
        </div>
        <div className="arduino-editor"><CodeEditor path={plan.fileName} value={code} onChange={setCustom} dark={dark}/></div>
        <h3><Wand2 size={16}/> Pedir cambios a Mon IA</h3>
        <div className="voice-field"><textarea rows={2} value={changeReq} onChange={e => setChangeReq(e.target.value)} placeholder="Por ejemplo: que el LED parpadee mientras espera la respuesta." aria-label="Cambios para el código del agente"/><VoiceButton value={changeReq} onChange={setChangeReq}/></div>
        <div className="row wrap"><button className="primary" onClick={() => void askChanges()} disabled={changeBusy || !changeReq.trim()}><Wand2 size={14}/> {changeBusy ? "Mon IA está cambiando el código…" : "Pedir cambios"}</button>{changeBusy && <button className="secondary" onClick={() => changeAbort.current?.abort()}><Square size={14}/> Detener</button>}</div>
        {changeAnswer && <div className="arduino-ai-answer"><pre>{changeAnswer}</pre>{proposed && !changeBusy && <button className="secondary small" onClick={() => { setCustom(proposed); flash("Código de Mon IA aplicado. Revísalo antes de subirlo."); }}>Usar este código</button>}</div>}
      </>}

      {view === "probar" && <AgentTester deviceId={deviceId} device={device} usb={!boardInfo.wifi} actions={plan.actionsSpec} goal={goal} ascii={parts.includes("oled") || parts.includes("lcd")}/>}
    </div>
  </>;
}

/** Probar la placa desde la página: mandar un mensaje como si fueras la placa y abrir el Puente USB. */
function AgentTester({ deviceId, device, usb, actions, goal, ascii }: { deviceId: string; device: DeviceAi | null; usb: boolean; actions: string; goal: string; ascii: boolean }) {
  const [text, setText] = useState("¿Qué ves en tus sensores?");
  const [sensors, setSensors] = useState("temperatura=31 C; humedad=60 %; luz=200 de 1023");
  const [reply, setReply] = useState<DeviceReply | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  if (!deviceId) return <p className="tiny muted">Primero crea o elige una placa en el paso 4.</p>;
  async function send() {
    setBusy(true); setError(null); setReply(null);
    try { setReply(await call.deviceAI({ id: deviceId, text, sensors, goal, actions, max: ascii ? 160 : 240, ascii })); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="arduino-tester">
    <h3>Prueba sin armar nada</h3>
    <p className="tiny muted">Mandas un mensaje como si fueras «{device?.name}» y ves lo que la placa recibiría. Usa una respuesta de tu plan.</p>
    <label className="field-label" htmlFor="tester-text">Mensaje</label>
    <input id="tester-text" value={text} maxLength={600} onChange={e => setText(e.target.value)}/>
    <label className="field-label" htmlFor="tester-sensors">Lecturas de sensores (inventadas para la prueba)</label>
    <input id="tester-sensors" value={sensors} maxLength={400} onChange={e => setSensors(e.target.value)}/>
    <button className="primary" onClick={() => void send()} disabled={busy || (!text.trim() && !sensors.trim())}><Send size={14}/> {busy ? "Esperando a Mon IA…" : "Mandar como la placa"}</button>
    {error ? <ErrorCard error={error} compact onClose={() => setError(null)}/> : null}
    {reply && <div className="arduino-ai-answer"><p><b>Mon IA:</b> {reply.text || "(sin texto)"}</p>{reply.actions.length > 0
      ? <p className="tiny">La placa haría: {reply.actions.map(a => <span key={a.name} className="arduino-action">{a.name} → {a.value}</span>)}</p>
      : <p className="tiny muted">Sin acciones.</p>}</div>}
    <UsbBridge deviceId={deviceId} highlight={usb}/>
  </div>;
}

interface SerialPortLike { open(o: { baudRate: number }): Promise<void>; close(): Promise<void>; readable: ReadableStream<Uint8Array> | null; writable: WritableStream<Uint8Array> | null }

/** Puente USB: un Arduino sin WiFi le pregunta a Mon IA a través de esta pestaña (Chrome o Edge en una computadora). */
function UsbBridge({ deviceId, highlight }: { deviceId: string; highlight: boolean }) {
  const nav = navigator as Navigator & { serial?: { requestPort(): Promise<SerialPortLike> } };
  const [on, setOn] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [line, setLine] = useState("");
  const [status, setStatus] = useState("");
  const port = useRef<SerialPortLike | null>(null);
  const reader = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const writer = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const box = useRef<HTMLPreElement>(null);
  const idRef = useRef(deviceId);
  idRef.current = deviceId;

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [log]);
  useEffect(() => () => { void stop(); }, []);

  const push = (l: string) => setLog(x => [...x, l].slice(-300));
  const write = (l: string) => {
    queue.current = queue.current.then(async () => { await writer.current?.write(new TextEncoder().encode(`${l}\n`)); }).catch(() => undefined);
    return queue.current;
  };

  async function handle(l: string) {
    const req = parseBridgeLine(l);
    if (!req) { if (l.trim()) push(l); return; }
    push(`Placa → Mon IA: ${req.text || "(revisión automática)"}`);
    await write("MON~");
    try {
      const r = await call.deviceAI({ id: idRef.current, ...req });
      push(`Mon IA → placa: ${r.text}${r.actions.length ? ` [${r.actions.map(a => `${a.name} ${a.value}`).join(", ")}]` : ""}`);
      for (const out of bridgeReplyLines(r)) await write(out);
    } catch (e) {
      const m = describeError(e).message; push(`Error: ${m}`);
      await write(bridgeErrorLine(m));
    }
  }

  async function start() {
    if (!nav.serial) return;
    try {
      const p = await nav.serial.requestPort();
      await p.open({ baudRate: 115200 });
      port.current = p; writer.current = p.writable?.getWriter() ?? null;
      setOn(true); setStatus("Conectado. La placa se reinicia al conectarse; espera su saludo."); setLog([]);
      const r = p.readable?.getReader(); reader.current = r ?? null;
      const dec = new TextDecoder(); let buf = "";
      void (async () => {
        try {
          while (r) {
            const { value, done } = await r.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let i: number;
            while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1); await handle(l); }
            if (buf.length > 4000) buf = buf.slice(-4000);
          }
        } catch { /* puerto cerrado */ }
        setOn(false);
      })();
    } catch (e) {
      setStatus((e as Error).name === "NotFoundError" ? "No elegiste ningún puerto." : "No se pudo abrir el puerto. Cierra el Monitor serie de Arduino IDE y prueba otra vez.");
    }
  }
  async function stop() {
    try { await reader.current?.cancel(); } catch { /* ya cerrado */ }
    try { reader.current?.releaseLock(); writer.current?.releaseLock(); } catch { /* ya liberado */ }
    try { await port.current?.close(); } catch { /* ya cerrado */ }
    reader.current = null; writer.current = null; port.current = null; setOn(false);
  }
  async function sendLine() { if (!line.trim() || !on) return; push(`Tú → placa: ${line}`); await write(line.trim()); setLine(""); }

  return <div className={`arduino-bridge${highlight ? " main" : ""}`}>
    <h3><Plug size={16}/> Puente USB {highlight ? "(tu placa usa este)" : "(para Arduino sin WiFi)"}</h3>
    {!nav.serial ? <p className="tiny muted">El Puente USB funciona en Chrome o Edge en una computadora, con la placa conectada por cable. En el teléfono no está disponible.</p> : <>
      <p className="tiny muted">Deja esta pestaña abierta mientras uses la placa. Cierra antes el Monitor serie de Arduino IDE: el puerto solo lo puede usar un programa.</p>
      <div className="row wrap">{on
        ? <button className="secondary" onClick={() => void stop()}><Unplug size={14}/> Desconectar</button>
        : <button className="primary" onClick={() => void start()}><Plug size={14}/> Conectar placa por USB</button>}</div>
      {status && <p className="tiny muted" role="status">{status}</p>}
      <pre ref={box} className="arduino-output" aria-live="polite">{log.length ? log.join("\n") : "Aquí verás lo que dice la placa y lo que responde Mon IA."}</pre>
      <div className="row"><input value={line} onChange={e => setLine(e.target.value)} placeholder="Escríbele a tu placa" aria-label="Mensaje para la placa" onKeyDown={e => { if (e.key === "Enter") void sendLine(); }}/><button className="secondary" onClick={() => void sendLine()} disabled={!on || !line.trim()}><Send size={14}/> Enviar</button></div>
    </>}
  </div>;
}
