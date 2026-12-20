// «Mon IA Agente» para Arduino: arma la guía (materiales, conexiones, pasos, bibliotecas) y el código de la placa.
// Una placa Arduino no puede correr un modelo de IA (un UNO tiene 2 KB de memoria). La arquitectura que sí funciona:
// la placa lee sus sensores, le pregunta a Mon IA por internet (o por USB a través de esta página) y ejecuta solo las
// acciones que tú le permites. Si no hay conexión, sigue respondiendo a comandos básicos sin IA.
// Todo es determinista para que la guía y el código no dependan de que la IA acierte.

export type AgentBoardId = "esp32" | "esp8266" | "unor4wifi" | "usb";
export type PartId = "boton" | "led" | "rele" | "servo" | "buzzer" | "dht11" | "ldr" | "ultrasonico" | "oled" | "lcd";

interface BoardPins { boton: string; led: string; rele: string; servo: string; buzzer: string; dht: string; ldr: string; trig: string; echo: string; sda: string; scl: string }
export interface AgentBoard {
  id: AgentBoardId; label: string; short: string; wifi: boolean; logic: "3.3 V" | "5 V"; adcMax: number; power3v: string; power5v: string;
  fqbn: string; core: string; coreName: string; boardsUrl?: string; pins: BoardPins; unsupported: PartId[]; note: string;
}

export const AGENT_BOARDS: AgentBoard[] = [
  {
    id: "esp32", label: "ESP32 DevKit (WiFi)", short: "ESP32", wifi: true, logic: "3.3 V", adcMax: 4095, power3v: "3V3", power5v: "VIN (5 V del USB)",
    fqbn: "esp32:esp32:esp32", core: "esp32:esp32", coreName: "esp32 de Espressif Systems", boardsUrl: "https://espressif.github.io/arduino-esp32/package_esp32_index.json",
    pins: { boton: "13", led: "25", rele: "26", servo: "27", buzzer: "33", dht: "14", ldr: "34", trig: "5", echo: "18", sda: "21", scl: "22" },
    unsupported: [], note: "La más recomendada: barata, con WiFi y memoria de sobra. Funciona sola, sin computadora."
  },
  {
    id: "esp8266", label: "NodeMCU ESP8266 (WiFi)", short: "ESP8266", wifi: true, logic: "3.3 V", adcMax: 1023, power3v: "3V3", power5v: "VIN (5 V del USB)",
    fqbn: "esp8266:esp8266:nodemcuv2", core: "esp8266:esp8266", coreName: "esp8266 de ESP8266 Community", boardsUrl: "https://arduino.esp8266.com/stable/package_esp8266com_index.json",
    pins: { boton: "D3", led: "D5", rele: "D6", servo: "D7", buzzer: "D8", dht: "D4", ldr: "A0", trig: "", echo: "", sda: "D2", scl: "D1" },
    unsupported: ["ultrasonico"], note: "Con WiFi y muy barata, pero tiene pocos pines libres. Funciona sola, sin computadora."
  },
  {
    id: "unor4wifi", label: "Arduino UNO R4 WiFi", short: "UNO R4 WiFi", wifi: true, logic: "5 V", adcMax: 1023, power3v: "3.3V", power5v: "5V",
    fqbn: "arduino:renesas_uno:unor4wifi", core: "arduino:renesas_uno", coreName: "Arduino UNO R4 Boards",
    pins: { boton: "2", led: "8", rele: "7", servo: "9", buzzer: "6", dht: "4", ldr: "A0", trig: "12", echo: "11", sda: "A4", scl: "A5" },
    unsupported: [], note: "Un Arduino oficial con WiFi. Trabaja a 5 V, como el UNO clásico. Funciona solo, sin computadora."
  },
  {
    id: "usb", label: "Arduino UNO, Nano o Mega por USB (sin WiFi)", short: "Arduino por USB", wifi: false, logic: "5 V", adcMax: 1023, power3v: "3.3V", power5v: "5V",
    fqbn: "arduino:avr:uno", core: "arduino:avr", coreName: "Arduino AVR Boards (ya viene con Arduino IDE)",
    pins: { boton: "2", led: "8", rele: "7", servo: "9", buzzer: "6", dht: "4", ldr: "A0", trig: "12", echo: "11", sda: "A4", scl: "A5" },
    unsupported: [], note: "Usa el Arduino que ya tienes. Se conecta a Mon IA por el cable USB a través del Puente USB de esta página (Chrome o Edge en una computadora)."
  }
];

export interface AgentPart { id: PartId; label: string; does: string; kind: "entrada" | "acción" | "pantalla" }
export const AGENT_PARTS: AgentPart[] = [
  { id: "boton", label: "Botón", does: "Al presionarlo, la placa le avisa a Mon IA.", kind: "entrada" },
  { id: "dht11", label: "Sensor de temperatura y humedad DHT11", does: "Mon IA sabe si hace calor o hay humedad.", kind: "entrada" },
  { id: "ldr", label: "Sensor de luz (LDR)", does: "Mon IA sabe si está claro u oscuro.", kind: "entrada" },
  { id: "ultrasonico", label: "Sensor de distancia HC-SR04", does: "Mon IA sabe si algo está cerca.", kind: "entrada" },
  { id: "led", label: "LED", does: "Mon IA puede encenderlo o apagarlo.", kind: "acción" },
  { id: "rele", label: "Módulo de relé", does: "Mon IA puede encender un ventilador o una tira LED de baja tensión.", kind: "acción" },
  { id: "servo", label: "Servomotor SG90", does: "Mon IA puede moverlo a un ángulo (abrir, señalar, saludar).", kind: "acción" },
  { id: "buzzer", label: "Zumbador activo", does: "Mon IA puede hacer sonar una alarma corta.", kind: "acción" },
  { id: "oled", label: "Pantalla OLED 0.96\" I2C", does: "Muestra lo que responde Mon IA.", kind: "pantalla" },
  { id: "lcd", label: "Pantalla LCD 16×2 con I2C", does: "Muestra lo que responde Mon IA.", kind: "pantalla" }
];

export const CHECK_OPTIONS = [
  { min: 0, label: "Solo cuando le hablo o presiono el botón" },
  { min: 1, label: "Cada minuto" },
  { min: 5, label: "Cada 5 minutos" },
  { min: 15, label: "Cada 15 minutos" },
  { min: 60, label: "Cada hora" }
];

export const GOAL_EXAMPLES = [
  "Eres mi asistente de escritorio. Respóndeme corto y avísame si hace mucho calor.",
  "Cuida mi planta: si hay poca luz o mucho calor, avísame con el zumbador.",
  "Si alguien se acerca a menos de 30 cm, salúdalo moviendo el servo.",
  "Enciende el ventilador del relé si la temperatura pasa de 30 °C y apágalo cuando baje de 27 °C."
];

/** Proyectos listos: con un toque eligen piezas, objetivo y revisión automática. */
export const AGENT_PRESETS: { id: string; label: string; does: string; parts: PartId[]; goal: string; checkEveryMin: number }[] = [
  { id: "escritorio", label: "Asistente de escritorio", does: "Le escribes o presionas el botón y te responde en la pantalla.", parts: ["boton", "led", "dht11", "oled"], goal: GOAL_EXAMPLES[0], checkEveryMin: 0 },
  { id: "planta", label: "Cuidador de plantas", does: "Revisa luz y temperatura cada 15 minutos y te avisa con un pitido.", parts: ["dht11", "ldr", "buzzer", "oled"], goal: GOAL_EXAMPLES[1], checkEveryMin: 15 },
  { id: "saludo", label: "Saludo al acercarte", does: "Mueve el servo cuando alguien se acerca.", parts: ["ultrasonico", "servo", "led"], goal: GOAL_EXAMPLES[2], checkEveryMin: 1 },
  { id: "ventilador", label: "Ventilador automático", does: "Enciende un ventilador de baja tensión con el relé si hace calor.", parts: ["dht11", "rele", "lcd"], goal: GOAL_EXAMPLES[3], checkEveryMin: 5 }
];

export interface AgentConfig {
  board: AgentBoardId; parts: PartId[]; name: string; goal: string; checkEveryMin: number;
  /** Clave de la placa (solo WiFi). Vacía = el código deja un aviso para pegarla. */
  key?: string; host?: string;
}
export interface AgentPlan {
  board: AgentBoard; parts: PartId[]; unsupported: PartId[];
  materials: { item: string; qty: string; note?: string }[];
  wiring: { part: string; lines: string[] }[];
  libraries: { name: string; author: string; why: string }[];
  steps: string[]; warnings: string[]; actionsSpec: string; code: string; fileName: string;
}

export const DEFAULT_HOST = "mon-ia-system.vercel.app";
export const KEY_PLACEHOLDER = "PEGA_AQUI_TU_CLAVE";

/** Texto seguro dentro de una cadena de C++ (sin saltos de línea, comillas escapadas, tope de largo). */
export function cString(s: string, max: number): string {
  return s.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\?\?/g, "?\\?");
}
/** Texto seguro dentro de un comentario // de una línea. */
const cComment = (s: string, max: number) => s.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function agentBoard(id: AgentBoardId): AgentBoard { return AGENT_BOARDS.find(b => b.id === id) ?? AGENT_BOARDS[0]; }

/** Piezas que de verdad se usan: sin repetidos, sin las que la placa no admite y con una sola pantalla. */
export function usableParts(board: AgentBoard, parts: PartId[]): { parts: PartId[]; unsupported: PartId[] } {
  const known = AGENT_PARTS.map(p => p.id);
  const unique = known.filter(id => parts.includes(id));
  const unsupported = unique.filter(id => board.unsupported.includes(id));
  let ok = unique.filter(id => !board.unsupported.includes(id));
  if (ok.includes("oled") && ok.includes("lcd")) ok = ok.filter(id => id !== "lcd");
  return { parts: ok, unsupported };
}

export function actionsSpecFor(parts: PartId[]): string {
  const out: string[] = [];
  if (parts.includes("led")) out.push("luz:0-1:enciende (1) o apaga (0) el LED");
  if (parts.includes("rele")) out.push("rele:0-1:enciende (1) o apaga (0) lo conectado al rele");
  if (parts.includes("servo")) out.push("servo:0-180:mueve el servo a ese angulo");
  if (parts.includes("buzzer")) out.push("pitido:50-2000:suena el zumbador esos milisegundos");
  return out.join(";");
}

function materialsFor(b: AgentBoard, parts: PartId[]): AgentPlan["materials"] {
  const m: AgentPlan["materials"] = [
    { item: b.id === "usb" ? "Arduino UNO, Nano o Mega" : b.label, qty: "1" },
    { item: "Cable USB de datos (no solo de carga)", qty: "1", note: b.id === "esp32" || b.id === "esp8266" ? "Casi siempre micro USB o USB-C." : undefined },
    { item: "Protoboard", qty: "1" },
    { item: "Cables dupont macho-macho y macho-hembra", qty: "10 a 20" }
  ];
  if (parts.includes("boton")) m.push({ item: "Pulsador de 4 patas", qty: "1", note: b.id === "esp8266" ? "Opcional: puedes usar el botón FLASH que ya trae la NodeMCU." : undefined });
  if (parts.includes("led")) m.push({ item: "LED de 5 mm (cualquier color)", qty: "1" }, { item: "Resistencia de 220 Ω", qty: "1" });
  if (parts.includes("rele")) m.push({ item: "Módulo de relé de 1 canal de 5 V", qty: "1", note: b.logic === "3.3 V" ? "Que acepte señal de 3.3 V (los que dicen «3.3V/5V compatible» o traen optoacoplador)." : undefined });
  if (parts.includes("servo")) m.push({ item: "Microservo SG90", qty: "1" }, { item: "Fuente de 5 V aparte (por ejemplo un cargador USB)", qty: "1", note: "Opcional: solo si el servo tiembla o la placa se reinicia." });
  if (parts.includes("buzzer")) m.push({ item: "Zumbador activo (buzzer) de 5 V", qty: "1", note: "Activo: suena solo con darle corriente. Los pasivos no sirven con este código." });
  if (parts.includes("dht11")) m.push({ item: "Módulo DHT11 de 3 pines", qty: "1", note: "Si compras el sensor suelto de 4 patas, agrega una resistencia de 10 kΩ." });
  if (parts.includes("ldr")) m.push({ item: "Fotorresistencia (LDR)", qty: "1" }, { item: "Resistencia de 10 kΩ", qty: "1" });
  if (parts.includes("ultrasonico")) m.push({ item: "Sensor ultrasónico HC-SR04", qty: "1" }, ...(b.logic === "3.3 V" ? [{ item: "Resistencias de 1 kΩ y 2 kΩ", qty: "1 de cada una", note: "Para bajar la señal Echo de 5 V a 3.3 V." }] : []));
  if (parts.includes("oled")) m.push({ item: "Pantalla OLED 0.96\" SSD1306 128×64 I2C (4 pines)", qty: "1" });
  if (parts.includes("lcd")) m.push({ item: "Pantalla LCD 16×2 con módulo I2C soldado", qty: "1" });
  if (b.id === "usb") m.push({ item: "Computadora con Chrome o Edge", qty: "1", note: "Para el Puente USB de Mon IA. La placa necesita estar conectada a ella." });
  else m.push({ item: "Red WiFi de 2.4 GHz", qty: "1", note: "Estas placas no se conectan a redes de 5 GHz." });
  return m;
}

function wiringFor(b: AgentBoard, parts: PartId[]): AgentPlan["wiring"] {
  const p = b.pins; const w: AgentPlan["wiring"] = [];
  const v3 = b.logic === "3.3 V";
  if (parts.includes("boton")) w.push({ part: "Botón", lines: [`Una pata del pulsador → pin ${p.boton}.`, "La pata del lado opuesto → GND.", "No hace falta resistencia: el código usa la resistencia interna (INPUT_PULLUP).", ...(b.id === "esp8266" ? ["Si no tienes pulsador, el botón FLASH de la NodeMCU ya está en D3."] : [])] });
  if (parts.includes("led")) w.push({ part: "LED", lines: [`Pin ${p.led} → resistencia de 220 Ω → pata larga del LED (ánodo).`, "Pata corta del LED (cátodo) → GND.", "Nunca conectes el LED sin la resistencia."] });
  if (parts.includes("rele")) w.push({ part: "Relé", lines: [`VCC del módulo → ${b.power5v}.`, "GND del módulo → GND.", `IN del módulo → pin ${p.rele}.`, "En los tornillos del relé conecta solo baja tensión (por ejemplo un ventilador o una tira LED de 5 a 12 V con su propia fuente). No uses la corriente de la casa (110/220 V)."] });
  if (parts.includes("servo")) w.push({ part: "Servo", lines: ["Cable café o negro → GND.", `Cable rojo → ${b.power5v}.`, `Cable naranja o amarillo (señal) → pin ${p.servo}.`, "Si el servo tiembla o la placa se reinicia, aliméntalo con una fuente de 5 V aparte y une su GND con el GND de la placa."] });
  if (parts.includes("buzzer")) w.push({ part: "Zumbador", lines: [`Pata + (la más larga o marcada con +) → pin ${p.buzzer}.`, "Pata − → GND."] });
  if (parts.includes("dht11")) w.push({ part: "DHT11", lines: [`+ o VCC → ${v3 ? b.power3v : b.power5v}.`, "− o GND → GND.", `S, OUT o DATA → pin ${p.dht}.`] });
  if (parts.includes("ldr")) w.push({ part: "Sensor de luz", lines: [`${v3 ? b.power3v : b.power5v} → una pata de la LDR.`, `La otra pata de la LDR → pin ${p.ldr}.`, `Del mismo pin ${p.ldr} → resistencia de 10 kΩ → GND (es un divisor de voltaje).`,
    ...(b.id === "esp32" ? ["En ESP32 usa el pin 34: los pines ADC2 dejan de leer cuando el WiFi está encendido."] : b.id === "esp8266" ? ["El A0 de la NodeMCU aguanta hasta 3.3 V: usa 3V3, nunca 5 V."] : [])] });
  if (parts.includes("ultrasonico")) w.push({ part: "Sensor de distancia", lines: [`VCC → ${b.power5v}.`, "GND → GND.", `Trig → pin ${p.trig}.`, v3 ? `Echo → resistencia de 1 kΩ → pin ${p.echo}; y del pin ${p.echo} → resistencia de 2 kΩ → GND. Así los 5 V del sensor bajan a unos 3.3 V y no dañas la placa.` : `Echo → pin ${p.echo}.`] });
  const i2c = (label: string, vcc: string, addr: string) => w.push({ part: label, lines: [`VCC → ${vcc}.`, "GND → GND.", `SDA → pin ${p.sda}.`, `SCL → pin ${p.scl}.`, addr] });
  if (parts.includes("oled")) i2c("Pantalla OLED", v3 ? b.power3v : b.power5v, "Dirección I2C 0x3C (la más común). Si no se enciende, revisa SDA y SCL; casi siempre están cruzados.");
  if (parts.includes("lcd")) i2c("Pantalla LCD", b.power5v, "Dirección I2C 0x27. Si se enciende pero no se ve texto, gira el tornillo azul de contraste del módulo; si sigue igual, cambia 0x27 por 0x3F en el código.");
  return w;
}

function librariesFor(b: AgentBoard, parts: PartId[]): AgentPlan["libraries"] {
  const l: AgentPlan["libraries"] = [];
  if (parts.includes("servo")) l.push(b.id === "esp32" ? { name: "ESP32Servo", author: "Kevin Harrington", why: "Mover el servo en ESP32." } : b.id === "esp8266" ? { name: "Servo (ya viene con la placa ESP8266)", author: "", why: "Mover el servo." } : { name: "Servo", author: "Arduino", why: "Mover el servo." });
  if (parts.includes("dht11")) l.push({ name: "DHT sensor library", author: "Adafruit", why: "Leer el DHT11. Si te pregunta, instala también «Adafruit Unified Sensor»." });
  if (parts.includes("oled")) l.push({ name: "Adafruit SSD1306", author: "Adafruit", why: "Usar la pantalla OLED. Acepta instalar también «Adafruit GFX Library»." });
  if (parts.includes("lcd")) l.push({ name: "LiquidCrystal I2C", author: "Frank de Brabander", why: "Usar la pantalla LCD con I2C." });
  return l;
}

function warningsFor(b: AgentBoard, parts: PartId[], unsupported: PartId[]): string[] {
  const w: string[] = [];
  if (unsupported.includes("ultrasonico")) w.push("La NodeMCU ESP8266 no tiene pines libres para el sensor de distancia; lo dejé fuera. Usa un ESP32 si lo necesitas.");
  if (b.id === "usb" && parts.includes("oled")) w.push("Con un Arduino UNO o Nano no alcanza la memoria para la pantalla OLED junto con todo lo demás (la OLED sola usa la mitad). Usa la pantalla LCD, o la OLED con un Arduino Mega.");
  if (b.logic === "3.3 V" && parts.includes("lcd")) w.push("La LCD funciona a 5 V y la placa a 3.3 V. Suele funcionar, pero con ESP32 o ESP8266 es mejor la pantalla OLED.");
  if (parts.includes("rele")) w.push("Muchos módulos de relé se activan al revés (con LOW). Si el relé se enciende cuando debería apagarse, cambia RELE_ACTIVO_EN_BAJO en el código.");
  if (!parts.some(id => ["led", "rele", "servo", "buzzer"].includes(id))) w.push("Sin LED, relé, servo ni zumbador, tu agente solo puede responder con texto. Agrega una pieza de acción para que haga cosas.");
  return w;
}

function stepsFor(b: AgentBoard, parts: PartId[], libraries: AgentPlan["libraries"], hasKey: boolean): string[] {
  const s: string[] = [];
  s.push("Instala Arduino IDE 2 desde arduino.cc/en/software (es gratis).");
  if (b.boardsUrl) s.push(`En Arduino IDE abre Archivo → Preferencias y en «URLs adicionales de gestor de placas» pega: ${b.boardsUrl}`);
  s.push(`Abre el Gestor de placas (icono de la placa a la izquierda), busca e instala «${b.coreName}».`);
  if (libraries.length) s.push(`Abre el Gestor de bibliotecas (icono de libros) e instala: ${libraries.map(l => `«${l.name}»${l.author ? ` de ${l.author}` : ""}`).join(", ")}.`);
  s.push("Con la placa desconectada del USB, arma el circuito siguiendo la pestaña Conexiones, una pieza a la vez.");
  s.push("Antes de conectar, revisa dos cosas: que todos los GND estén unidos y que ningún cable una 5V o 3V3 directo con GND.");
  if (b.wifi) s.push(hasKey ? "Abre el código en Arduino IDE y cambia WIFI_SSID y WIFI_PASS por el nombre y la contraseña de tu WiFi. Tu clave de placa ya va puesta." : `Abre el código en Arduino IDE, cambia WIFI_SSID y WIFI_PASS por los de tu WiFi y pega tu clave de placa en lugar de ${KEY_PLACEHOLDER}.`);
  else s.push("Abre el código en Arduino IDE. Esta versión no necesita WiFi ni clave: habla con Mon IA por el cable USB.");
  s.push(`Conecta la placa por USB, elige en Herramientas la placa «${b.id === "usb" ? "Arduino Uno (o Nano/Mega, la que tengas)" : b.label}» y su puerto, y pulsa Subir (la flecha).`);
  if (b.wifi) s.push("Abre el Monitor serie a 115200 baudios y escribe una pregunta, por ejemplo «¿qué temperatura hace?». La respuesta tarda unos segundos.");
  else s.push("Cierra el Monitor serie de Arduino IDE (el puerto solo lo puede usar un programa a la vez). En esta página abre la pestaña Probar, pulsa «Conectar placa por USB» y escribe tu pregunta.");
  if (parts.includes("boton")) s.push("Presiona el botón: la placa le avisa a Mon IA y te responde.");
  s.push("Prueba sin internet: si Mon IA no responde, la placa entiende comandos básicos como «enciende luz», «apaga luz», «servo 90» o «sensores».");
  return s;
}

/** Arma todo: guía y código. */
export function buildAgent(cfg: AgentConfig): AgentPlan {
  const b = agentBoard(cfg.board);
  const { parts, unsupported } = usableParts(b, cfg.parts);
  const libraries = librariesFor(b, parts);
  const key = (cfg.key ?? "").trim();
  const hasKey = /^mond_[A-Za-z0-9_-]{24,48}$/.test(key);
  const actionsSpec = actionsSpecFor(parts);
  return {
    board: b, parts, unsupported, materials: materialsFor(b, parts), wiring: wiringFor(b, parts), libraries,
    steps: stepsFor(b, parts, libraries, hasKey), warnings: warningsFor(b, parts, unsupported), actionsSpec,
    code: agentCode({ ...cfg, key: hasKey ? key : "" }, b, parts, actionsSpec), fileName: "MonIA_Agente.ino"
  };
}

function agentCode(cfg: AgentConfig, b: AgentBoard, parts: PartId[], actionsSpec: string): string {
  const has = (id: PartId) => parts.includes(id);
  const P = b.pins; const avr = b.id === "usb";
  const display = has("oled") || has("lcd");
  const checkMs = Math.max(0, Math.round(cfg.checkEveryMin)) * 60000;
  const host = /^[a-z0-9.-]{3,120}$/i.test(cfg.host ?? "") ? String(cfg.host) : DEFAULT_HOST;
  const maxChars = display ? (has("lcd") ? 96 : 160) : 240;
  const L: string[] = [];
  const add = (...x: string[]) => L.push(...x);

  add(
    "// Mon IA Agente · código generado por Mon IA (apartado Arduino).",
    `// Placa: ${b.label}. Agente: ${cComment(cfg.name || "Mi agente Arduino", 40)}.`,
    `// Piezas: ${parts.length ? parts.map(id => AGENT_PARTS.find(x => x.id === id)?.label).join(", ") : "ninguna (solo texto)"}.`,
    "// Cómo funciona: la placa lee sus sensores, le pregunta a Mon IA y ejecuta solo las acciones permitidas.",
    "// Sin conexión, entiende comandos básicos: «enciende luz», «apaga luz», «servo 90», «sensores».",
    "// Monitor serie: 115200 baudios.",
    ""
  );
  // Bibliotecas
  if (b.id === "esp32") add("#include <WiFi.h>", "#include <WiFiClientSecure.h>", "#include <HTTPClient.h>");
  if (b.id === "esp8266") add("#include <ESP8266WiFi.h>", "#include <ESP8266HTTPClient.h>", "#include <WiFiClientSecureBearSSL.h>");
  if (b.id === "unor4wifi") add("#include <WiFiS3.h>");
  if (has("oled") || has("lcd")) add("#include <Wire.h>");
  if (has("oled")) add("#include <Adafruit_GFX.h>", "#include <Adafruit_SSD1306.h>");
  if (has("lcd")) add("#include <LiquidCrystal_I2C.h>");
  if (has("servo")) add(b.id === "esp32" ? "#include <ESP32Servo.h>" : "#include <Servo.h>");
  if (has("dht11")) add("#include <DHT.h>");
  add("");

  // Configuración
  add("// ───── Configuración: cambia esto ─────");
  if (b.wifi) add(
    "const char* WIFI_SSID = \"TU_WIFI\";         // nombre de tu red WiFi (2.4 GHz)",
    "const char* WIFI_PASS = \"TU_CONTRASENA\";   // contraseña de tu WiFi",
    `const char* MON_KEY = "${cfg.key || KEY_PLACEHOLDER}";  // clave de esta placa (no la compartas)`,
    `const char* MON_HOST = "${host}";`
  );
  add(
    `const char GOAL[] ${avr ? "PROGMEM " : ""}= "${cString(cfg.goal || "Eres un asistente amable dentro de una placa Arduino.", avr ? 240 : 480)}";`,
    `const unsigned long CHECK_EVERY_MS = ${checkMs}UL;  // revisión automática de sensores (0 = apagada)`,
    `const int MAX_CHARS = ${maxChars};  // largo máximo de cada respuesta`,
    ""
  );
  add(`const char ACTIONS[] ${avr ? "PROGMEM " : ""}= "${cString(actionsSpec, 400)}";`, `const bool ASCII_ONLY = ${display ? "true" : "false"};  // sin acentos (las pantallas pequeñas no los dibujan)`, "");

  // Pines
  add("// ───── Pines ─────");
  const pin = (n: string, v: string) => add(`const uint8_t ${n} = ${v};`);
  if (has("boton")) pin("PIN_MON_BOTON", P.boton);
  if (has("led")) pin("PIN_MON_LED", P.led);
  if (has("rele")) { pin("PIN_MON_RELE", P.rele); add("const bool RELE_ACTIVO_EN_BAJO = true;  // cambia a false si tu relé se enciende con HIGH"); }
  if (has("servo")) pin("PIN_MON_SERVO", P.servo);
  if (has("buzzer")) pin("PIN_MON_BUZZER", P.buzzer);
  if (has("dht11")) pin("PIN_MON_DHT", P.dht);
  if (has("ldr")) pin("PIN_MON_LDR", P.ldr);
  if (has("ultrasonico")) { pin("PIN_MON_TRIG", P.trig); pin("PIN_MON_ECHO", P.echo); }
  add("");

  // Objetos
  if (has("oled")) add("Adafruit_SSD1306 display(128, 64, &Wire, -1);");
  if (has("lcd")) add("LiquidCrystal_I2C lcd(0x27, 16, 2);  // si no se ve nada, prueba 0x3F");
  if (has("servo")) add("Servo servo;");
  if (has("dht11")) add("DHT dht(PIN_MON_DHT, DHT11);");
  add("int estadoLuz = 0, estadoRele = 0, anguloServo = 90;", "unsigned long ultimaRevision = 0;");
  if (has("boton")) add("bool botonAntes = false;");
  add("");

  // Pantalla y salida
  add("// Muestra un texto en el monitor serie y en la pantalla (si hay).", "void showText(const String& t) {");
  if (has("oled")) add(
    "  display.clearDisplay();", "  display.setTextSize(1);", "  display.setTextColor(SSD1306_WHITE);", "  display.setCursor(0, 0);",
    "  display.print(t.substring(0, 168));", "  display.display();"
  );
  if (has("lcd")) add(
    "  // La LCD tiene 2 filas de 16: muestra el texto por páginas.",
    "  for (unsigned int i = 0; i < t.length() && i < 96; i += 32) {",
    "    unsigned int a = i + 16, c = i + 32;",
    "    if (a > t.length()) a = t.length();",
    "    if (c > t.length()) c = t.length();",
    "    lcd.clear();", "    lcd.setCursor(0, 0);", "    lcd.print(t.substring(i, a));", "    lcd.setCursor(0, 1);", "    lcd.print(t.substring(a, c));",
    "    if (c < t.length()) delay(2200);", "  }"
  );
  if (!display) add("  (void)t;");
  add("}", "", "void say(const String& t) {", "  Serial.print(F(\"Mon IA: \"));", "  Serial.println(t);", "  showText(t);", "}", "");

  // Sensores
  add("// Lecturas de los sensores en texto, para que Mon IA las entienda.");
  if (has("ultrasonico")) add(
    "long distanciaCm() {", "  digitalWrite(PIN_MON_TRIG, LOW);", "  delayMicroseconds(2);", "  digitalWrite(PIN_MON_TRIG, HIGH);", "  delayMicroseconds(10);", "  digitalWrite(PIN_MON_TRIG, LOW);",
    "  unsigned long d = pulseIn(PIN_MON_ECHO, HIGH, 30000UL);", "  return d == 0 ? -1 : (long)(d / 58);", "}", ""
  );
  add("String readSensors() {", "  String s;");
  if (has("dht11")) add(
    "  float t = dht.readTemperature();", "  float h = dht.readHumidity();",
    "  if (isnan(t) || isnan(h)) s += F(\"temperatura=sin dato; \");",
    "  else { s += F(\"temperatura=\"); s += String(t, 1); s += F(\" C; humedad=\"); s += String(h, 0); s += F(\" %; \"); }"
  );
  if (has("ldr")) add(`  s += F("luz="); s += String(analogRead(PIN_MON_LDR)); s += F(" de ${b.adcMax} (mas alto = mas luz); ");`);
  if (has("ultrasonico")) add("  long d = distanciaCm();", "  if (d < 0) s += F(\"distancia=nada cerca; \");", "  else { s += F(\"distancia=\"); s += String(d); s += F(\" cm; \"); }");
  if (has("boton")) add("  s += F(\"boton=\"); s += (digitalRead(PIN_MON_BOTON) == LOW) ? F(\"presionado; \") : F(\"suelto; \");");
  if (has("led")) add("  s += F(\"led=\"); s += estadoLuz ? F(\"encendido; \") : F(\"apagado; \");");
  if (has("rele")) add("  s += F(\"rele=\"); s += estadoRele ? F(\"encendido; \") : F(\"apagado; \");");
  if (has("servo")) add("  s += F(\"servo=\"); s += String(anguloServo); s += F(\" grados; \");");
  add("  s.trim();", "  return s;", "}", "");

  // Acciones
  add("// Acciones que Mon IA puede pedir. Solo existen las que están aquí.", "void doAction(const String& name, long v) {");
  if (has("led")) add("  if (name == \"luz\") { estadoLuz = v ? 1 : 0; digitalWrite(PIN_MON_LED, estadoLuz ? HIGH : LOW); }");
  if (has("rele")) add("  if (name == \"rele\") { estadoRele = v ? 1 : 0; digitalWrite(PIN_MON_RELE, (estadoRele != 0) != RELE_ACTIVO_EN_BAJO ? HIGH : LOW); }");
  if (has("servo")) add("  if (name == \"servo\") { anguloServo = (int)constrain(v, 0L, 180L); servo.write(anguloServo); }");
  if (has("buzzer")) add("  if (name == \"pitido\") { digitalWrite(PIN_MON_BUZZER, HIGH); delay((unsigned long)constrain(v, 50L, 2000L)); digitalWrite(PIN_MON_BUZZER, LOW); }");
  add("  Serial.print(F(\"Accion: \"));", "  Serial.print(name);", "  Serial.print(' ');", "  Serial.println(v);", "}", "");

  // Comandos sin conexión
  add(
    "// Sin conexión: comandos básicos para que la placa siga siendo útil.",
    "bool localCommand(String q) {",
    "  q.toLowerCase();",
    "  bool on = q.indexOf(\"enciende\") >= 0 || q.indexOf(\"prende\") >= 0;",
    "  bool off = q.indexOf(\"apaga\") >= 0;",
    "  if (q.indexOf(\"sensor\") >= 0 || q.indexOf(\"estado\") >= 0) { say(readSensors()); return true; }"
  );
  if (has("led")) add("  if (q.indexOf(\"luz\") >= 0 && (on || off)) { doAction(\"luz\", on ? 1 : 0); say(on ? \"Luz encendida.\" : \"Luz apagada.\"); return true; }");
  if (has("rele")) add("  if (q.indexOf(\"rele\") >= 0 && (on || off)) { doAction(\"rele\", on ? 1 : 0); say(on ? \"Rele encendido.\" : \"Rele apagado.\"); return true; }");
  if (has("servo")) add("  int sv = q.indexOf(\"servo\");", "  if (sv >= 0) { long a = q.substring(sv + 5).toInt(); doAction(\"servo\", a); say(\"Servo movido.\"); return true; }");
  if (has("buzzer")) add("  if (q.indexOf(\"pita\") >= 0 || q.indexOf(\"alarma\") >= 0) { doAction(\"pitido\", 300); return true; }");
  add("  return false;", "}", "");

  // JSON
  add(
    "// Escapa un texto para mandarlo dentro de JSON.",
    "String jsonEscape(const String& s) {",
    "  String o;",
    "  o.reserve(s.length() + 8);",
    "  for (unsigned int i = 0; i < s.length(); i++) {",
    "    char c = s.charAt(i);",
    "    if (c == '\"' || c == '\\\\') { o += '\\\\'; o += c; }",
    "    else if (c == '\\n') o += \"\\\\n\";",
    "    else if ((unsigned char)c >= 32) o += c;",
    "  }",
    "  return o;",
    "}",
    ""
  );

  if (b.wifi) {
    add(
      "void connectWiFi() {",
      "  if (WiFi.status() == WL_CONNECTED) return;",
      "  Serial.print(F(\"Conectando al WiFi \"));",
      "  Serial.println(WIFI_SSID);",
      ...(b.id === "unor4wifi" ? [] : ["  WiFi.mode(WIFI_STA);"]),
      "  WiFi.begin(WIFI_SSID, WIFI_PASS);",
      "  unsigned long t = millis();",
      "  while (WiFi.status() != WL_CONNECTED && millis() - t < 15000UL) { delay(300); Serial.print('.'); }",
      "  if (WiFi.status() == WL_CONNECTED) Serial.println(F(\" listo\"));",
      "  else Serial.println(F(\" no se pudo; sigo con comandos sin conexion\"));",
      "}",
      "",
      "String buildBody(const String& text, const String& sensors) {",
      "  String b = \"{\\\"text\\\":\\\"\";",
      "  b += jsonEscape(text);",
      "  b += \"\\\",\\\"sensors\\\":\\\"\";",
      "  b += jsonEscape(sensors);",
      "  b += \"\\\",\\\"goal\\\":\\\"\";",
      "  b += jsonEscape(String(GOAL));",
      "  b += \"\\\",\\\"actions\\\":\\\"\";",
      "  b += jsonEscape(String(ACTIONS));",
      "  b += \"\\\",\\\"max\\\":\";",
      "  b += String(MAX_CHARS);",
      "  b += ASCII_ONLY ? \",\\\"ascii\\\":1}\" : \",\\\"ascii\\\":0}\";",
      "  return b;",
      "}",
      "",
      "// Le pregunta a Mon IA por internet. Devuelve \"\" si no hubo conexión.",
      "String askMon(const String& text, const String& sensors) {",
      "  connectWiFi();",
      "  if (WiFi.status() != WL_CONNECTED) return \"\";"
    );
    if (b.id === "esp32" || b.id === "esp8266") {
      if (b.id === "esp32") add("  WiFiClientSecure client;", "  client.setInsecure();  // sencillo: no revisa el certificado");
      else add("  BearSSL::WiFiClientSecure client;", "  client.setInsecure();  // sencillo: no revisa el certificado");
      add(
        "  HTTPClient http;",
        "  http.setTimeout(30000);",
        "  if (!http.begin(client, String(\"https://\") + MON_HOST + \"/api/deviceAI\")) return \"\";",
        "  http.addHeader(\"Content-Type\", \"application/json\");",
        "  http.addHeader(\"Accept\", \"text/plain\");",
        "  http.addHeader(\"X-Mon-Key\", MON_KEY);",
        "  int code = http.POST(buildBody(text, sensors));",
        "  String out = code > 0 ? http.getString() : String(\"\");",
        "  http.end();",
        "  if (code <= 0) { Serial.println(F(\"Sin respuesta de Mon IA.\")); return \"\"; }",
        "  return out;  // 200 = respuesta; otro código = \"ERROR: ...\"",
        "}",
        ""
      );
    } else {
      add(
        "  WiFiSSLClient client;",
        "  if (!client.connect(MON_HOST, 443)) { Serial.println(F(\"No pude conectar con Mon IA.\")); return \"\"; }",
        "  String body = buildBody(text, sensors);",
        "  client.print(F(\"POST /api/deviceAI HTTP/1.1\\r\\nHost: \"));",
        "  client.print(MON_HOST);",
        "  client.print(F(\"\\r\\nContent-Type: application/json\\r\\nAccept: text/plain\\r\\nConnection: close\\r\\nX-Mon-Key: \"));",
        "  client.print(MON_KEY);",
        "  client.print(F(\"\\r\\nContent-Length: \"));",
        "  client.print(body.length());",
        "  client.print(F(\"\\r\\n\\r\\n\"));",
        "  client.print(body);",
        "  unsigned long t = millis();",
        "  while (!client.available() && client.connected() && millis() - t < 30000UL) delay(20);",
        "  String status = client.readStringUntil('\\n');",
        "  int code = status.length() > 12 ? status.substring(9, 12).toInt() : 0;",
        "  bool chunked = false;",
        "  while (client.connected() || client.available()) {",
        "    String h = client.readStringUntil('\\n');",
        "    if (h == \"\\r\" || h.length() == 0) break;",
        "    h.toLowerCase();",
        "    if (h.startsWith(\"transfer-encoding:\") && h.indexOf(\"chunked\") > 0) chunked = true;",
        "  }",
        "  String raw;",
        "  t = millis();",
        "  while ((client.connected() || client.available()) && millis() - t < 30000UL) {",
        "    while (client.available()) raw += (char)client.read();",
        "    delay(5);",
        "  }",
        "  client.stop();",
        "  String out = raw;",
        "  if (chunked) {  // el servidor puede mandar la respuesta por partes: «tamaño en hex» + datos",
        "    out = \"\";",
        "    int pos = 0;",
        "    while (pos < (int)raw.length()) {",
        "      int eol = raw.indexOf('\\n', pos);",
        "      if (eol < 0) break;",
        "      long size = strtol(raw.substring(pos, eol).c_str(), NULL, 16);",
        "      if (size <= 0) break;",
        "      out += raw.substring(eol + 1, eol + 1 + size);",
        "      pos = eol + 1 + size + 2;",
        "    }",
        "  }",
        "  if (code == 0) { Serial.println(F(\"Sin respuesta de Mon IA.\")); return \"\"; }",
        "  return out;  // 200 = respuesta; otro código = \"ERROR: ...\"",
        "}",
        ""
      );
    }
  } else {
    add(
      "// Imprime un texto guardado en la memoria de programa como JSON (ahorra memoria en el UNO).",
      "void printJsonP(const char* p) {",
      "  for (char c = pgm_read_byte(p); c; c = pgm_read_byte(++p)) {",
      "    if (c == '\"' || c == '\\\\') Serial.print('\\\\');",
      "    if ((unsigned char)c >= 32) Serial.print(c);",
      "  }",
      "}",
      "",
      "// Le pregunta a Mon IA por el cable USB, a través del Puente USB de la página de Mon IA.",
      "// Manda una línea MON?{...} y espera líneas MON! (texto), MON@ (acciones) y MON. (fin).",
      "String askMon(const String& text, const String& sensors) {",
      "  Serial.print(F(\"MON?{\\\"text\\\":\\\"\"));",
      "  Serial.print(jsonEscape(text));",
      "  Serial.print(F(\"\\\",\\\"sensors\\\":\\\"\"));",
      "  Serial.print(jsonEscape(sensors));",
      "  Serial.print(F(\"\\\",\\\"goal\\\":\\\"\"));",
      "  printJsonP(GOAL);",
      "  Serial.print(F(\"\\\",\\\"actions\\\":\\\"\"));",
      "  printJsonP(ACTIONS);",
      "  Serial.print(F(\"\\\",\\\"max\\\":\"));",
      "  Serial.print(MAX_CHARS);",
      "  Serial.println(ASCII_ONLY ? F(\",\\\"ascii\\\":1}\") : F(\",\\\"ascii\\\":0}\"));",
      "  String out;",
      "  bool heard = false;",
      "  unsigned long t = millis();",
      "  while (millis() - t < (heard ? 40000UL : 3000UL)) {",
      "    if (!Serial.available()) continue;",
      "    String line = Serial.readStringUntil('\\n');",
      "    line.trim();",
      "    if (line == \"MON~\") heard = true;",
      "    else if (line.startsWith(\"MON!\")) { out += line.substring(4); out += '\\n'; }",
      "    else if (line.startsWith(\"MON@\")) { out += '@'; out += line.substring(4); out += '\\n'; }",
      "    else if (line.startsWith(\"MONERR\")) return String(\"ERROR: \") + line.substring(6);",
      "    else if (line == \"MON.\") return out.length() ? out : String(\"...\");",
      "  }",
      "  if (!heard) Serial.println(F(\"El Puente USB de Mon IA no esta abierto.\"));",
      "  return \"\";",
      "}",
      ""
    );
  }

  add(
    "// Lee la respuesta: las líneas con @ son acciones; lo demás es texto.",
    "void handleReply(const String& reply) {",
    "  if (reply.startsWith(\"ERROR:\")) { say(reply); return; }",
    "  String text;",
    "  int start = 0;",
    "  while (start < (int)reply.length()) {",
    "    int end = reply.indexOf('\\n', start);",
    "    if (end < 0) end = reply.length();",
    "    String line = reply.substring(start, end);",
    "    line.trim();",
    "    start = end + 1;",
    "    if (line.startsWith(\"@\")) {",
    "      int sp = line.indexOf(' ');",
    "      if (sp > 1) doAction(line.substring(1, sp), line.substring(sp + 1).toInt());",
    "    } else if (line.length()) {",
    "      if (text.length()) text += ' ';",
    "      text += line;",
    "    }",
    "  }",
    "  if (text.length()) say(text);",
    "}",
    "",
    "void ask(const String& q) {",
    "  if (q.length()) { Serial.print(F(\"Tu: \")); Serial.println(q); }",
    "  showText(\"Pensando...\");",
    "  String reply = askMon(q, readSensors());",
    "  if (reply.length()) { handleReply(reply); return; }",
    "  if (q.length() && localCommand(q)) return;",
    "  say(\"Sin conexion con Mon IA. Prueba: enciende luz, apaga luz, servo 90 o sensores.\");",
    "}",
    "",
    "void setup() {",
    "  Serial.begin(115200);",
    "  Serial.setTimeout(1000);",
    "  delay(300);"
  );
  if (has("boton")) add("  pinMode(PIN_MON_BOTON, INPUT_PULLUP);");
  if (has("led")) add("  pinMode(PIN_MON_LED, OUTPUT);", "  digitalWrite(PIN_MON_LED, LOW);");
  if (has("rele")) add("  pinMode(PIN_MON_RELE, OUTPUT);", "  digitalWrite(PIN_MON_RELE, RELE_ACTIVO_EN_BAJO ? HIGH : LOW);  // empieza apagado");
  if (has("buzzer")) add("  pinMode(PIN_MON_BUZZER, OUTPUT);", "  digitalWrite(PIN_MON_BUZZER, LOW);");
  if (has("servo")) add("  servo.attach(PIN_MON_SERVO);", "  servo.write(anguloServo);");
  if (has("ultrasonico")) add("  pinMode(PIN_MON_TRIG, OUTPUT);", "  pinMode(PIN_MON_ECHO, INPUT);");
  if (has("dht11")) add("  dht.begin();");
  if (has("oled") || has("lcd")) add(b.id === "esp32" ? `  Wire.begin(${P.sda}, ${P.scl});` : b.id === "esp8266" ? `  Wire.begin(${P.sda}, ${P.scl});` : "  Wire.begin();");
  if (has("oled")) add("  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) Serial.println(F(\"No encontre la pantalla OLED (revisa SDA, SCL y la direccion 0x3C).\"));");
  if (has("lcd")) add("  lcd.init();", "  lcd.backlight();");
  if (b.wifi) add("  connectWiFi();");
  add(
    "  say(\"Hola, soy tu agente de Mon IA. Escribeme en el monitor serie.\");",
    "}",
    "",
    "void loop() {",
    "  // 1) Lo que escribas en el monitor serie (o en el Puente USB) es una pregunta.",
    "  if (Serial.available()) {",
    "    String q = Serial.readStringUntil('\\n');",
    "    q.trim();",
    "    if (q.length() && !q.startsWith(\"MON\")) ask(q);",
    "  }"
  );
  if (has("boton")) add(
    "  // 2) El botón avisa a Mon IA.",
    "  bool boton = digitalRead(PIN_MON_BOTON) == LOW;",
    "  if (boton && !botonAntes) { delay(30); if (digitalRead(PIN_MON_BOTON) == LOW) ask(\"Presionaron el boton.\"); }",
    "  botonAntes = boton;"
  );
  add(
    "  // 3) Revisión automática: Mon IA mira los sensores y decide según el objetivo.",
    "  if (CHECK_EVERY_MS > 0 && millis() - ultimaRevision >= CHECK_EVERY_MS) {",
    "    ultimaRevision = millis();",
    "    ask(\"\");",
    "  }",
    "  delay(10);",
    "}",
    ""
  );
  return L.join("\n");
}

// ───── Puente USB (Arduino sin WiFi) ─────

export interface BridgeRequest { text: string; sensors: string; goal: string; actions: string; max: number; ascii: boolean }

/** Lee una línea «MON?{...}» que manda la placa. Devuelve null si la línea no es un pedido válido. */
export function parseBridgeLine(line: string): BridgeRequest | null {
  const t = line.trim();
  if (!t.startsWith("MON?")) return null;
  try {
    const d = JSON.parse(t.slice(4)) as Record<string, unknown>;
    const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
    return { text: s(d.text, 600), sensors: s(d.sensors, 400), goal: s(d.goal, 500), actions: s(d.actions, 1200), max: Number(d.max) || 240, ascii: d.ascii === 1 || d.ascii === true };
  } catch { return null; }
}

/** Respuesta para la placa por USB: texto en líneas MON!, acciones en MON@ y fin con MON. */
export function bridgeReplyLines(r: { text: string; actions: { name: string; value: number }[] }): string[] {
  const lines = (r.text || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => `MON!${x.slice(0, 200)}`);
  return [...lines, ...r.actions.map(a => `MON@${a.name} ${a.value}`), "MON."];
}

/** Error para la placa por USB, en una sola línea. */
export const bridgeErrorLine = (message: string) => `MONERR ${message.replace(/[\r\n]+/g, " ").slice(0, 160)}`;
