import { useMemo, useRef, useState } from "react";
import { Battery, CircleHelp, Lightbulb, Search, Square, SplitSquareVertical, Wrench } from "lucide-react";
import { describeError, streamChat } from "../../lib/api";
import type { AiMode } from "../../lib/monLocal";
import { ARDUINO_BOARDS } from "../../lib/monLocal";
import { COLOR_CSS, LED_COLORS, QUICK_CHECKS, batteryLife, detectivePrompt, formatOhms, ledResistor, resistorBands, voltageDivider } from "../../lib/arduinoTools";
import VoiceButton from "../VoiceButton";

const num = (v: string) => Number(v.replace(",", "."));

/** Taller: calculadoras para armar circuitos sin quemar nada y un «Detective de fallas» con Mon IA. */
export default function ArduinoWorkshop({ aiMode, model, effort, code }: { aiMode: AiMode; model: string; effort: string; code: string }) {
  return <>
    <div className="panel">
      <h2><Wrench size={18}/> Taller de circuitos</h2>
      <p className="tiny muted">Calculadoras rápidas para que nada se queme. Funcionan sin internet y no usan mensajes de tu plan.</p>
      <div className="arduino-tools">
        <LedCalc/>
        <DividerCalc/>
        <BatteryCalc/>
        <ColorCalc/>
      </div>
    </div>
    <Detective aiMode={aiMode} model={model} effort={effort} code={code}/>
  </>;
}

function LedCalc() {
  const [supply, setSupply] = useState("5"); const [color, setColor] = useState("rojo"); const [ma, setMa] = useState("15");
  const ledV = LED_COLORS.find(c => c.id === color)?.volts ?? 2;
  const r = ledResistor(num(supply), ledV, num(ma));
  return <div className="arduino-tool">
    <h3><Lightbulb size={16}/> Resistencia para un LED</h3>
    <label className="field">Voltaje del pin<select value={supply} onChange={e => setSupply(e.target.value)}><option value="5">5 V (UNO, Nano, Mega, R4)</option><option value="3.3">3.3 V (ESP32, ESP8266, Pico)</option></select></label>
    <label className="field">Color del LED<select value={color} onChange={e => setColor(e.target.value)}>{LED_COLORS.map(c => <option key={c.id} value={c.id}>{c.label} (~{c.volts} V)</option>)}</select></label>
    <label className="field">Corriente (mA)<input inputMode="decimal" value={ma} onChange={e => setMa(e.target.value)}/></label>
    <p className={`tiny${r.ok ? "" : " muted"}`} aria-live="polite">{r.message}</p>
    {r.ok && <Bands ohms={r.standard}/>}
  </div>;
}

function DividerCalc() {
  const [vin, setVin] = useState("5"); const [r1, setR1] = useState("1000"); const [r2, setR2] = useState("2000");
  const r = voltageDivider(num(vin), num(r1), num(r2));
  return <div className="arduino-tool">
    <h3><SplitSquareVertical size={16}/> Divisor de voltaje</h3>
    <p className="tiny muted">Para bajar una señal de 5 V a 3.3 V (por ejemplo el Echo del HC-SR04 en un ESP32). Vin → R1 → salida → R2 → GND.</p>
    <label className="field">Voltaje de entrada (V)<input inputMode="decimal" value={vin} onChange={e => setVin(e.target.value)}/></label>
    <label className="field">R1, arriba (Ω)<input inputMode="decimal" value={r1} onChange={e => setR1(e.target.value)}/></label>
    <label className="field">R2, abajo (Ω)<input inputMode="decimal" value={r2} onChange={e => setR2(e.target.value)}/></label>
    <p className={`tiny${r.ok ? "" : " muted"}`} aria-live="polite">{r.message}</p>
  </div>;
}

function BatteryCalc() {
  const [mah, setMah] = useState("2000"); const [ma, setMa] = useState("120");
  const r = batteryLife(num(mah), num(ma));
  return <div className="arduino-tool">
    <h3><Battery size={16}/> ¿Cuánto dura la batería?</h3>
    <label className="field">Capacidad (mAh)<input inputMode="decimal" value={mah} onChange={e => setMah(e.target.value)}/></label>
    <label className="field">Consumo del circuito (mA)<input inputMode="decimal" value={ma} onChange={e => setMa(e.target.value)}/></label>
    <p className={`tiny${r.ok ? "" : " muted"}`} aria-live="polite">{r.message}</p>
  </div>;
}

function ColorCalc() {
  const [ohms, setOhms] = useState("220");
  const value = num(ohms);
  return <div className="arduino-tool">
    <h3><CircleHelp size={16}/> Colores de una resistencia</h3>
    <label className="field">Valor (Ω)<input inputMode="decimal" value={ohms} onChange={e => setOhms(e.target.value)}/></label>
    <p className="tiny muted">Valores comunes: 220 (LED), 1000, 10000 (botones y sensores).</p>
    <Bands ohms={value}/>
  </div>;
}

function Bands({ ohms }: { ohms: number }) {
  const bands = resistorBands(ohms);
  if (!bands.length) return <p className="tiny muted">Escribe un valor de 1 Ω o más.</p>;
  return <div className="arduino-bands" aria-label={`Bandas: ${bands.join(", ")}`}>
    <span className="arduino-resistor">{bands.map((b, i) => <i key={i} style={{ background: COLOR_CSS[b] }}/>)}</span>
    <span className="tiny">{formatOhms(ohms)}: {bands.join(", ")}</span>
  </div>;
}

function Detective({ aiMode, model, effort, code }: { aiMode: AiMode; model: string; effort: string; code: string }) {
  const [board, setBoard] = useState(ARDUINO_BOARDS[0].label);
  const [problem, setProblem] = useState("");
  const [output, setOutput] = useState("");
  const [useCode, setUseCode] = useState(true);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number[]>([]);
  const abort = useRef<AbortController | null>(null);
  const boards = useMemo(() => Array.from(new Set([...ARDUINO_BOARDS.map(b => b.label), "ESP32 DevKit", "NodeMCU ESP8266", "Raspberry Pi Pico"])), []);
  async function ask() {
    if (!problem.trim() || busy) return;
    if (aiMode !== "cloud" && aiMode !== "computer" && aiMode !== "phone") { setAnswer("Elige Nube o Local Computadora en Configuración para usar el Detective de fallas."); return; }
    setBusy(true); setAnswer(""); abort.current = new AbortController();
    try { await streamChat({ action: "send", chatId: crypto.randomUUID(), newChat: true, text: detectivePrompt({ board, problem, output, code: useCode ? code : "" }), model, effort }, c => setAnswer(v => v + c), abort.current.signal); }
    catch (e) { if ((e as Error).name !== "AbortError") setAnswer(describeError(e).message); }
    finally { setBusy(false); abort.current = null; }
  }
  return <div className="panel">
    <h2><Search size={18}/> Detective de fallas</h2>
    <p className="tiny muted">Antes de preguntar, revisa esta lista: resuelve la mayoría de los problemas.</p>
    <ul className="arduino-checks">{QUICK_CHECKS.map((c, i) => <li key={c}><label><input type="checkbox" checked={done.includes(i)} onChange={() => setDone(d => (d.includes(i) ? d.filter(x => x !== i) : [...d, i]))}/> <span>{c}</span></label></li>)}</ul>
    <label className="field-label" htmlFor="det-board">Placa</label>
    <select id="det-board" value={board} onChange={e => setBoard(e.target.value)}>{boards.map(b => <option key={b} value={b}>{b}</option>)}</select>
    <label className="field-label" htmlFor="det-problem">¿Qué pasa?</label>
    <div className="voice-field"><textarea id="det-problem" rows={3} value={problem} onChange={e => setProblem(e.target.value)} placeholder="Por ejemplo: el servo tiembla y la placa se reinicia cuando se mueve."/><VoiceButton value={problem} onChange={setProblem}/></div>
    <label className="field-label" htmlFor="det-output">Error o lo que sale en el monitor serie (opcional)</label>
    <textarea id="det-output" rows={3} value={output} onChange={e => setOutput(e.target.value)} placeholder="Pega aquí el mensaje de error de Arduino IDE."/>
    <label className="row tiny"><input type="checkbox" checked={useCode} onChange={e => setUseCode(e.target.checked)}/> Incluir el código que tengo en Programar</label>
    <div className="row wrap"><button className="primary" onClick={() => void ask()} disabled={busy || !problem.trim()}><Search size={14}/> {busy ? "Buscando la causa…" : "Buscar la causa"}</button>{busy && <button className="secondary" onClick={() => abort.current?.abort()}><Square size={14}/> Detener</button>}</div>
    {answer && <div className="arduino-ai-answer"><pre>{answer}</pre></div>}
  </div>;
}
