import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Code2, Copy, Cpu, Download, ExternalLink, FilePlus2, FolderOpen, RefreshCw, Usb, Upload, Play, Square, Terminal, Wrench } from "lucide-react";
import { ARDUINO_BOARDS, MON_LOCAL_URL, type AiMode } from "../lib/monLocal";
import { streamChat } from "../lib/api";
import CodeEditor from "./code/CodeEditor";
import VoiceButton from "./VoiceButton";
import ArduinoAgent from "./arduino/ArduinoAgent";
import ArduinoWorkshop from "./arduino/ArduinoWorkshop";

type Section = "programar" | "agente" | "taller";
const SECTIONS: { id: Section; label: string; hint: string; icon: typeof Cpu }[] = [
  { id: "programar", label: "Programar", hint: "Escribe, compila y sube código", icon: Code2 },
  { id: "agente", label: "Mon IA Agente", hint: "Tu placa habla con Mon IA", icon: Bot },
  { id: "taller", label: "Taller", hint: "Calculadoras y fallas", icon: Wrench }
];
const SECTION_KEY = "mon-arduino-section-v1";
function readSection(): Section { try { const v = localStorage.getItem(SECTION_KEY); return v === "agente" || v === "taller" ? v : "programar"; } catch { return "programar"; } }

type Board = { label: string; fqbn: string; core: string; coreLabel: string };
type Port = { address?: string; protocol?: string; protocolLabel?: string; boards?: { name?: string; fqbn?: string }[] };
const BOARDS: Board[] = ARDUINO_BOARDS;
type Sketch = { id: string; title: string; description: string; materials: string; connections: string; code: string };
const SKETCHES: Sketch[] = [
  { id: "blink", title: "1. LED integrado (Blink)", description: "Hace parpadear el LED integrado de la placa.", materials: "Arduino UNO R3 y cable USB de datos.", connections: "No requiere componentes externos. Usa LED_BUILTIN, normalmente asociado al LED marcado L.", code: `// Mon IA · Arduino Local · Blink\nvoid setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(1000);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(1000);\n}` },
  { id: "external-led", title: "2. LED externo con resistencia", description: "Enciende y apaga un LED conectado al pin digital 8.", materials: "LED, resistencia de 220–330 Ω, protoboard y cables.", connections: "Pin 8 → resistencia → ánodo (pata larga) del LED; cátodo (pata corta) → GND. No conectes el LED sin resistencia.", code: `// LED externo protegido por resistencia\nconst byte LED_PIN = 8;\nvoid setup() { pinMode(LED_PIN, OUTPUT); }\nvoid loop() {\n  digitalWrite(LED_PIN, HIGH);\n  delay(500);\n  digitalWrite(LED_PIN, LOW);\n  delay(500);\n}` },
  { id: "button", title: "3. Leer un botón", description: "Lee un botón con resistencia pull-up interna y controla el LED integrado.", materials: "Pulsador y cables.", connections: "Conecta un lado del pulsador al pin 2 y el otro a GND. INPUT_PULLUP hace que presionado sea LOW.", code: `const byte BUTTON_PIN = 2;\nvoid setup() {\n  pinMode(BUTTON_PIN, INPUT_PULLUP);\n  pinMode(LED_BUILTIN, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  const bool pressed = digitalRead(BUTTON_PIN) == LOW;\n  digitalWrite(LED_BUILTIN, pressed ? HIGH : LOW);\n  Serial.println(pressed ? "Presionado" : "Libre");\n  delay(30);\n}` },
  { id: "potentiometer", title: "4. Leer un potenciómetro", description: "Lee una entrada analógica y muestra el valor en el monitor serial.", materials: "Potenciómetro de 10 kΩ y tres cables.", connections: "Un extremo a 5V, el otro a GND y el pin central (cursor) a A0. Verifica el pinout del componente.", code: `void setup() { Serial.begin(9600); }\nvoid loop() {\n  int value = analogRead(A0);\n  Serial.println(value); // 0 a 1023 en UNO R3\n  delay(100);\n}` },
  { id: "serial", title: "5. Comunicación serial", description: "Envía un mensaje cada segundo al monitor serial.", materials: "Arduino UNO R3 y cable USB de datos.", connections: "No requiere cableado externo. Abre el monitor serial a 9600 baudios.", code: `void setup() {\n  Serial.begin(9600);\n  Serial.println("Hola desde Mon IA");\n}\nvoid loop() {\n  Serial.println("Arduino UNO R3 funcionando");\n  delay(1000);\n}` },
  { id: "ldr", title: "6. Sensor de luz LDR", description: "Lee la luz mediante un divisor de voltaje con una LDR.", materials: "LDR, resistencia de 10 kΩ y protoboard.", connections: "Conecta 5V → LDR → nodo A0 → resistencia 10 kΩ → GND. No conectes el pin A0 directamente a 5V/GND por un sensor desconocido.", code: `void setup() { Serial.begin(9600); }\nvoid loop() {\n  int light = analogRead(A0);\n  Serial.print("Lectura LDR: ");\n  Serial.println(light);\n  delay(200);\n}` },
  { id: "servo", title: "7. Servomotor", description: "Mueve un servo entre tres posiciones usando la biblioteca Servo.", materials: "Microservo compatible (por ejemplo SG90), fuente regulada adecuada y cables.", connections: "Señal al pin 9. Alimenta el servo según su ficha técnica; para servos que demanden más corriente usa fuente externa y une GND de la fuente con GND de Arduino. No alimentes motores desde un pin I/O.", code: `#include <Servo.h>\nServo servo;\nvoid setup() { servo.attach(9); }\nvoid loop() {\n  servo.write(0); delay(700);\n  servo.write(90); delay(700);\n  servo.write(180); delay(700);\n}` },
  { id: "motor", title: "8. Motor DC con driver", description: "Control básico de velocidad/dirección mediante un driver de motor. No conectes el motor directamente al Arduino.", materials: "Motor DC, driver compatible (por ejemplo L293D), fuente externa adecuada y cables.", connections: "Este ejemplo usa EN=5 (PWM), IN1=7 e IN2=8. Cablea motor, fuente y driver según la hoja de datos del módulo; GND común entre fuente y Arduino. No conectes el motor a 5V/GND de la placa.", code: `const byte EN = 5;\nconst byte IN1 = 7;\nconst byte IN2 = 8;\nvoid setup() {\n  pinMode(EN, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);\n  analogWrite(EN, 160); delay(2000);\n  analogWrite(EN, 0); delay(500);\n  digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH);\n  analogWrite(EN, 160); delay(2000);\n  analogWrite(EN, 0); delay(500);\n}` },
];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${MON_LOCAL_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store" });
  const data = await response.json().catch(() => ({})) as T & { error?: string; output?: string };
  if (!response.ok) throw new Error([data.error || `MonLocal respondió ${response.status}`, data.output].filter(Boolean).join("\n"));
  return data;
}

export default function ArduinoLab({ dark, aiMode, model, effort }: { dark: boolean; aiMode: AiMode; model: string; effort: string }) {
  const [section, setSectionState] = useState<Section>(readSection);
  const setSection = (v: Section) => { setSectionState(v); try { localStorage.setItem(SECTION_KEY, v); } catch { /* almacenamiento deshabilitado */ } };
  const [boardId, setBoardId] = useState(BOARDS[0].fqbn);
  const [ports, setPorts] = useState<Port[]>([]);
  const [port, setPort] = useState("");
  const [baud, setBaud] = useState(9600);
  const [sketchId, setSketchId] = useState("blink");
  const [code, setCode] = useState(SKETCHES[0].code);
  const [status, setStatus] = useState("Aún no se ha comprobado MonLocal.");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [output, setOutput] = useState("");
  const [serialOutput, setSerialOutput] = useState("");
  const [serialText, setSerialText] = useState("");
  const [serialRunning, setSerialRunning] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiGeneratedCode, setAiGeneratedCode] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const aiAbort = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const board = BOARDS.find(b => b.fqbn === boardId) || BOARDS[0];
  const sketch = useMemo<Sketch>(() => SKETCHES.find(s => s.id === sketchId) || { id: "custom", title: "Proyecto personalizado", description: "Sketch abierto o creado por ti.", materials: "Dependen de tu circuito.", connections: "Documenta y verifica las conexiones antes de alimentar la placa.", code: "" }, [sketchId]);
  const answerCode = aiAnswer.match(/```(?:cpp|c\+\+|ino|c)?\s*([\s\S]*?)```/i)?.[1]?.trim() || "";
  useEffect(() => { setAiGeneratedCode(answerCode); }, [answerCode]);

  useEffect(() => {
    if (!serialRunning) return;
    const timer = window.setInterval(() => {
      void request<{ output?: string; running?: boolean }>("/arduino/monitor/read").then(r => {
        if (r.output) setSerialOutput(s => (s + r.output).slice(-50000));
        if (!r.running) setSerialRunning(false);
      }).catch(e => { setSerialOutput(s => (s + `\n${e instanceof Error ? e.message : "Error serial"}`).slice(-50000)); setSerialRunning(false); });
    }, 500);
    return () => window.clearInterval(timer);
  }, [serialRunning]);

  async function check() {
    setBusy(true); setOutput("");
    try { const h = await request<{ arduinoCli?: boolean; arduinoCliVersion?: string; arduinoIde?: boolean; arduinoIdePath?: string }>("/arduino/status"); setStatus(`${h.arduinoCli ? `Arduino CLI ${h.arduinoCliVersion || "detectado"}` : "Falta Arduino CLI"} · ${h.arduinoIde ? "Arduino IDE detectado" : "Arduino IDE no detectado en rutas habituales"}`); }
    catch (e) { setStatus(e instanceof Error ? e.message : "No se detectó MonLocal Desktop."); }
    finally { setBusy(false); }
  }
  async function installCli() {
    if (!window.confirm("MonLocal descargará Arduino CLI 1.6.0 desde el repositorio oficial de Arduino y verificará su SHA-256 antes de instalarlo. ¿Continuar?")) return;
    setBusy(true); setOutput("Descargando y verificando Arduino CLI…");
    try { const r = await request<{ output?: string }>("/arduino/install-cli", { method: "POST", body: JSON.stringify({ confirm: true }) }); setOutput(r.output || "Arduino CLI instalado y verificado."); setStatus("Arduino CLI instalado en el directorio privado de MonLocal."); }
    catch (e) { setOutput(e instanceof Error ? e.message : "No se pudo instalar Arduino CLI."); }
    finally { setBusy(false); }
  }
  async function installLibrary(library: "Servo") {
    if (!window.confirm(`Se descargará e instalará la biblioteca ${library} desde el índice de bibliotecas de Arduino. ¿Continuar?`)) return;
    setBusy(true); setOutput(`Instalando biblioteca ${library}…`);
    try { const r = await request<{ output?: string }>("/arduino/install-library", { method: "POST", body: JSON.stringify({ library, confirm: true }) }); setOutput(r.output || `${library} instalada.`); setStatus(`Biblioteca ${library} instalada.`); }
    catch (e) { setOutput(e instanceof Error ? e.message : `No se pudo instalar ${library}.`); }
    finally { setBusy(false); }
  }
  async function scanPorts() {
    setBusy(true); setOutput("");
    try { const r = await request<{ ports: Port[] }>("/arduino/ports"); setPorts(r.ports || []); if (r.ports?.length) { setPort(r.ports[0].address || ""); setStatus("Se detectaron puertos. Selecciona el que corresponde a tu placa."); } else setStatus("No se detectaron placas. Sin cable USB de datos no se puede verificar la conexión física."); }
    catch (e) { setStatus(e instanceof Error ? e.message : "No se pudieron buscar puertos."); }
    finally { setBusy(false); }
  }
  async function installCore() {
    if (!window.confirm(`Se descargará e instalará el paquete ${board.core} desde el índice de Arduino. ¿Continuar?`)) return;
    setBusy(true); setOutput(`Instalando ${board.coreLabel}…`);
    try { const r = await request<{ output?: string }>("/arduino/install-core", { method: "POST", body: JSON.stringify({ core: board.core }) }); setOutput(r.output || "Paquete instalado."); setStatus("Paquete de placa instalado. Ya puedes compilar."); }
    catch (e) { setOutput(e instanceof Error ? e.message : "Error al instalar el paquete."); }
    finally { setBusy(false); }
  }
  async function upgradeCore() {
    if (!window.confirm(`Se actualizará el paquete ${board.core} mediante Arduino CLI. ¿Continuar?`)) return;
    setBusy(true); setOutput(`Actualizando ${board.core}…`);
    try { const r = await request<{ output?: string }>("/arduino/upgrade-core", { method: "POST", body: JSON.stringify({ core: board.core, confirm: true }) }); setOutput(r.output || "Core actualizado."); setStatus("Core actualizado."); }
    catch (e) { setOutput(e instanceof Error ? e.message : "No se pudo actualizar el core."); }
    finally { setBusy(false); }
  }
  async function uninstallCore() {
    if (!window.confirm(`Se eliminará el paquete ${board.core} y puede afectar a otros proyectos. ¿Continuar?`)) return;
    setBusy(true); setOutput(`Eliminando ${board.core}…`);
    try { const r = await request<{ output?: string }>("/arduino/uninstall-core", { method: "POST", body: JSON.stringify({ core: board.core, confirm: true }) }); setOutput(r.output || "Core eliminado."); setStatus("Core eliminado."); }
    catch (e) { setOutput(e instanceof Error ? e.message : "No se pudo eliminar el core."); }
    finally { setBusy(false); }
  }
  async function compile() {
    setBusy(true); setOutput("Compilando el sketch…");
    try { const r = await request<{ output?: string }>("/arduino/compile", { method: "POST", body: JSON.stringify({ fqbn: board.fqbn, code }) }); setOutput(r.output || "Compilación terminada correctamente."); setStatus("Compilación superada. No se ha cargado nada en la placa."); }
    catch (e) { setOutput(e instanceof Error ? e.message : "Error de compilación."); setStatus("La compilación no terminó correctamente."); }
    finally { setBusy(false); }
  }
  async function upload() {
    if (!port) { setStatus("Primero selecciona el puerto USB de tu Arduino."); return; }
    if (!window.confirm(`Se compilará y cargará el programa en ${board.label} (${port}). Esta operación modifica el programa de la placa. ¿Continuar?`)) return;
    setBusy(true); setOutput("Compilando y cargando… No desconectes la placa.");
    try { const r = await request<{ output?: string }>("/arduino/upload", { method: "POST", body: JSON.stringify({ fqbn: board.fqbn, port, code, confirm: true }) }); setOutput(r.output || "Carga terminada correctamente."); setStatus("La herramienta confirmó la carga. Comprueba el comportamiento físico del circuito."); }
    catch (e) { setOutput(e instanceof Error ? e.message : "No se pudo cargar el programa."); setStatus("No se confirmó una carga exitosa."); }
    finally { setBusy(false); }
  }
  async function askArduinoAi() {
    if (!aiPrompt.trim() || aiBusy) return;
    if (aiMode !== "cloud" && aiMode !== "computer" && aiMode !== "phone") { setAiAnswer( "Arduino Local es el laboratorio, no un proveedor de IA. Elige manualmente Nube o Local Computadora en Configuración."); return; }
    const prompt = `Actúa como asistente de ingeniería Arduino para principiantes. Placa seleccionada: ${board.label} (FQBN ${board.fqbn}). Solicitud: ${aiPrompt.trim()}

Código actual (si existe):
\`\`\`cpp
${code}
\`\`\`

Reglas obligatorias: no inventes pines, funciones ni bibliotecas. Usa solo pines y funciones documentados para la placa indicada. Si el componente, módulo o biblioteca no está identificado, pregunta o declara la incertidumbre en vez de adivinar. Para Arduino UNO R3 recuerda que los pines digitales son 0–13, las entradas analógicas A0–A5 y PWM 3,5,6,9,10,11; no confundas pines PWM con analógicos. Devuelve instrucciones de materiales, conexiones pin a pin, código completo en un bloque \`\`\`cpp y explicación. Advierte sobre polaridad, voltaje, corriente, resistencias, drivers y alimentación externa. No ordenes ni afirmes que se ha cargado el programa; nunca intentes ejecutar comandos del sistema. Si la petición no se puede resolver con certeza, pregunta antes de generar código.`;
    setAiBusy(true); setAiAnswer(""); setAiGeneratedCode(""); aiAbort.current = new AbortController();
    try {
      await streamChat({ action: "send", chatId: crypto.randomUUID(), newChat: true, text: prompt, model, effort }, chunk => setAiAnswer(v => v + chunk), aiAbort.current.signal, setStatus);
      setAiAnswer(current => current || "La IA no devolvió texto.");
    } catch (e) { if ((e as Error).name !== "AbortError") setAiAnswer(e instanceof Error ? e.message : "No se pudo consultar la IA."); }
    finally { setAiBusy(false); aiAbort.current = null; }
  }
  function applyAiCode() {
    if (!aiGeneratedCode) return;
    if (!window.confirm("¿Reemplazar el código actual por el código propuesto por la IA? Revisa después las conexiones y compila antes de cargar.")) return;
    setCode(aiGeneratedCode); setSketchId("custom"); setStatus("Código de IA aplicado al editor. Todavía no está compilado ni cargado.");
  }
  async function startSerial() {
    if (!port) { setStatus("Selecciona un puerto antes de abrir el monitor serial."); return; }
    try { await request("/arduino/monitor/start", { method: "POST", body: JSON.stringify({ port, baud }) }); setSerialOutput(""); setSerialRunning(true); }
    catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo abrir el monitor serial."); }
  }
  async function stopSerial() { await request("/arduino/monitor/stop", { method: "POST", body: "{}" }).catch(() => undefined); setSerialRunning(false); }
  async function sendSerial() { if (!serialText.trim()) return; try { await request("/arduino/monitor/write", { method: "POST", body: JSON.stringify({ text: `${serialText}\n` }) }); setSerialText(""); } catch (e) { setStatus(e instanceof Error ? e.message : "No se pudo enviar texto."); } }
  async function copyCode() { try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setStatus("No se pudo copiar. Selecciona el código y cópialo manualmente."); } }
  function saveSketch() { const blob = new Blob([code], { type: "text/plain;charset=utf-8" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "MonArduino.ino"; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  async function openSketch(file?: File) { if (!file) return; if (!file.name.toLowerCase().endsWith(".ino")) { setStatus("Selecciona un archivo .ino."); return; } if (file.size > 100000) { setStatus("El archivo supera el límite de 100 KB de esta versión."); return; } setCode(await file.text()); setSketchId("custom"); setStatus(`Proyecto abierto: ${file.name}`); }

  return <section className="content-view arduino-lab">
    <div className="row between"><div><p className="eyebrow">MON IA · ARDUINO</p><h1><Cpu size={25} style={{ verticalAlign: "-4px" }}/> Arduino</h1><p className="muted">Programa tu placa, conviértela en un agente de Mon IA y arma circuitos sin quemar nada.</p></div>{section === "programar" && <button className="secondary small" onClick={() => void check()} disabled={busy}><RefreshCw size={14}/> Comprobar MonLocal</button>}</div>
    <div className="arduino-sections" role="tablist" aria-label="Secciones de Arduino">{SECTIONS.map(x => { const Icon = x.icon; return <button key={x.id} role="tab" aria-selected={section === x.id} className={section === x.id ? "on" : ""} onClick={() => setSection(x.id)}><Icon size={17}/><span><b>{x.label}</b><small>{x.hint}</small></span></button>; })}</div>
    {section === "agente" && <ArduinoAgent dark={dark} aiMode={aiMode} model={model} effort={effort} onOpenInEditor={c => { setCode(c); setSketchId("custom"); setStatus("Código del agente abierto en el editor. Revisa la placa elegida antes de compilar."); setSection("programar"); window.scrollTo({ top: 0 }); }}/>}
    {section === "taller" && <ArduinoWorkshop aiMode={aiMode} model={model} effort={effort} code={code}/>}
    {section === "programar" && <>
    <div className="panel"><h2>Asistente de inicio</h2><ol className="arduino-steps">
      <li><b>Instala Arduino IDE si aún no lo tienes.</b><p className="tiny muted">Arduino IDE y Arduino CLI son herramientas oficiales de terceros. MonLocal utiliza Arduino CLI para compilar y cargar.</p><a className="button-link" href="https://www.arduino.cc/en/software/" target="_blank" rel="noreferrer">Descarga oficial de Arduino IDE <ExternalLink size={13}/></a></li>
      <li><b>Instala Arduino CLI.</b><p className="tiny muted">MonLocal instala Arduino CLI 1.6.0 x64 desde la publicación oficial de Arduino y verifica el SHA-256 antes de copiar el ejecutable. La descarga requiere Internet.</p><div className="row wrap"><button className="secondary" onClick={() => void installCli()} disabled={busy}><Download size={14}/> Instalar/actualizar Arduino CLI</button><a className="button-link" href="https://docs.arduino.cc/arduino-cli/installation" target="_blank" rel="noreferrer">Documentación oficial <ExternalLink size={13}/></a></div></li>
      <li><b>Instala el soporte de tu placa.</b><p className="tiny muted">Elige Arduino UNO R3 y pulsa «Instalar soporte». Se utiliza el core oficial arduino:avr.</p></li>
      <li><b>Conecta la placa con un cable USB de datos.</b><p className="tiny muted">No todos los cables USB transmiten datos. Como todavía no tienes uno, las pruebas físicas de puerto y carga quedan pendientes.</p></li>
    </ol><div className="row wrap"><button className="secondary" onClick={() => void check()} disabled={busy}><RefreshCw size={14}/> Comprobar Arduino CLI</button><button className="secondary" onClick={() => void scanPorts()} disabled={busy}><Usb size={14}/> Buscar puertos</button></div><p className="tiny muted" role="status">Estado: {status}</p></div>
    <div className="panel"><h2>1. Configurar placa</h2><label className="field-label" htmlFor="arduino-board">Modelo</label><select id="arduino-board" value={boardId} onChange={e => setBoardId(e.target.value)}>{BOARDS.map(b => <option key={b.fqbn} value={b.fqbn}>{b.label}</option>)}</select><p className="tiny muted">Core requerido: {board.core} ({board.coreLabel}).</p><div className="row wrap"><button className="secondary" onClick={() => void installCore()} disabled={busy}><Download size={14}/> Instalar core</button><button className="secondary" onClick={() => void upgradeCore()} disabled={busy}>Actualizar core</button><button className="ghost" onClick={() => void uninstallCore()} disabled={busy}>Eliminar core</button><button className="secondary" onClick={() => void scanPorts()} disabled={busy}><RefreshCw size={14}/> Buscar puertos</button></div><label className="field-label" htmlFor="arduino-port">Puerto USB</label><select id="arduino-port" value={port} onChange={e => setPort(e.target.value)}><option value="">Selecciona un puerto…</option>{ports.map(p => <option key={p.address} value={p.address}>{p.address} · {p.protocolLabel || p.protocol || "Puerto"} {p.boards?.[0]?.name || ""}</option>)}</select></div>
    <div className="panel"><h2>2. Asistente IA para Arduino</h2><p className="tiny muted">Utiliza el modo seleccionado en Configuración: Nube consulta el proveedor configurado; Local Computadora consulta el modelo local seleccionado. No hay cambio automático entre ambos.</p><div className="voice-field"><textarea rows={3} value={aiPrompt} onChange={e => setAiPrompt(e.target.value)} placeholder="Describe qué quieres construir, qué componentes tienes y qué debe hacer…" aria-label="Solicitud para la IA de Arduino"/><VoiceButton value={aiPrompt} onChange={setAiPrompt}/></div><div className="row wrap"><button className="primary" onClick={() => void askArduinoAi()} disabled={aiBusy || !aiPrompt.trim()}><Cpu size={14}/> {aiBusy ? "Consultando IA…" : "Generar / corregir con IA"}</button>{aiBusy && <button className="secondary" onClick={() => aiAbort.current?.abort()}><Square size={14}/> Detener</button>}</div>{aiAnswer && <div className="arduino-ai-answer"><pre>{aiAnswer}</pre>{aiGeneratedCode && <button className="secondary small" onClick={applyAiCode}>Aplicar código al editor…</button>}</div>}</div>
    <div className="panel"><h2>3. Editor de código</h2><label className="field-label" htmlFor="arduino-example">Biblioteca de ejemplos</label><select id="arduino-example" value={sketchId === "custom" ? "custom" : sketchId} onChange={e => { const s = SKETCHES.find(x => x.id === e.target.value); if (s) { setSketchId(s.id); setCode(s.code); } }}><option value="custom">Proyecto abierto / personalizado</option>{SKETCHES.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select><p className="tiny muted">{sketch.description}</p>{sketchId === "servo" && <button className="secondary small" onClick={() => void installLibrary("Servo")} disabled={busy}><Download size={14}/> Instalar biblioteca Servo</button>}<p className="tiny"><b>Materiales:</b> {sketch.materials}</p><p className="tiny"><b>Conexiones:</b> {sketch.connections}</p><div className="row wrap"><button className="secondary small" onClick={() => fileInput.current?.click()}><FolderOpen size={14}/> Abrir .ino</button><input ref={fileInput} type="file" accept=".ino,text/plain" hidden onChange={e => { void openSketch(e.target.files?.[0]); e.currentTarget.value = ""; }}/><button className="secondary small" onClick={saveSketch}><Download size={14}/> Guardar .ino</button><button className="secondary small" onClick={() => void copyCode()}><Copy size={14}/> {copied ? "Copiado" : "Copiar"}</button><button className="secondary small" onClick={() => { setCode(sketch.code); setSketchId(sketch.id); }}><FilePlus2 size={14}/> Restaurar ejemplo</button></div><div className="arduino-editor"><CodeEditor path="MonArduino.ino" value={code} onChange={v => { setCode(v); setSketchId("custom"); }} dark={dark}/></div><div className="row wrap"><button className="secondary" onClick={() => void compile()} disabled={busy || !code.trim()}><Play size={14}/> Solo compilar</button><button className="primary" onClick={() => void upload()} disabled={busy || !code.trim() || !port}><Upload size={15}/> Compilar y cargar</button></div>{output && <pre className="arduino-output" aria-live="polite">{output}</pre>}</div>
    <div className="panel"><h2><Terminal size={18}/> 4. Monitor serial</h2><p className="tiny muted">Abre el monitor después de cargar un programa que utilice Serial.begin() con la misma velocidad configurada. El botón Enviar agrega un salto de línea al final.</p><div className="row wrap"><label className="field">Baudios<select value={baud} onChange={e => setBaud(Number(e.target.value))}>{[9600,19200,38400,57600,115200].map(v => <option key={v} value={v}>{v}</option>)}</select></label>{serialRunning ? <button className="secondary" onClick={() => void stopSerial()}><Square size={14}/> Cerrar monitor</button> : <button className="secondary" onClick={() => void startSerial()} disabled={!port}><Play size={14}/> Abrir monitor</button>}<button className="ghost small" onClick={() => setSerialOutput("")}>Limpiar</button></div><pre className="arduino-output" aria-live="polite">{serialOutput || "Esperando datos seriales…"}</pre><div className="row"><input value={serialText} onChange={e => setSerialText(e.target.value)} placeholder="Texto para enviar por serial" aria-label="Texto serial" onKeyDown={e => { if (e.key === "Enter") void sendSerial(); }}/><button className="secondary" onClick={() => void sendSerial()} disabled={!serialRunning || !serialText.trim()}>Enviar</button></div></div>
    </>}
    <div className="notice"><b>Seguridad y límites</b><p className="tiny">Revisa el código y el circuito antes de conectar. Los motores, relés y servos pueden necesitar alimentación externa y un controlador. No excedas los límites de corriente ni apliques tensiones desconocidas a los pines. La compilación es una prueba de software; solo la carga física y el comportamiento de la placa confirman el circuito real.</p></div>
  </section>;
}
