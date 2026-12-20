// Taller de Arduino: calculadoras rápidas para armar circuitos sin quemar nada. Todo funciona sin internet.

/** Serie E12 de resistencias comunes (las que venden en cualquier tienda de electrónica). */
const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];

/** Valor comercial E12 igual o mayor (más seguro para un LED). */
export function nextE12(ohms: number): number {
  if (!(ohms > 0) || !Number.isFinite(ohms)) return 0;
  const exp = Math.floor(Math.log10(ohms));
  for (let e = exp; e <= exp + 1; e++) for (const v of E12) { const r = +(v * 10 ** e).toPrecision(3); if (r >= ohms * 0.999) return r; }
  return +(10 ** (exp + 1)).toPrecision(3);
}

export function formatOhms(ohms: number): string {
  if (!(ohms > 0)) return "—";
  if (ohms >= 1e6) return `${+(ohms / 1e6).toPrecision(3)} MΩ`;
  if (ohms >= 1e3) return `${+(ohms / 1e3).toPrecision(3)} kΩ`;
  return `${+ohms.toPrecision(3)} Ω`;
}

/** Voltaje típico de un LED según su color. */
export const LED_COLORS: { id: string; label: string; volts: number }[] = [
  { id: "rojo", label: "Rojo", volts: 2.0 }, { id: "amarillo", label: "Amarillo", volts: 2.1 }, { id: "verde", label: "Verde", volts: 2.2 },
  { id: "azul", label: "Azul", volts: 3.0 }, { id: "blanco", label: "Blanco", volts: 3.0 }
];

export interface LedResult { ok: boolean; exact: number; standard: number; currentMa: number; powerW: number; message: string }
/** Resistencia para un LED: (V de la placa − V del LED) / corriente. */
export function ledResistor(supplyV: number, ledV: number, ma: number): LedResult {
  if (!(supplyV > 0) || !(ledV > 0) || !(ma > 0)) return { ok: false, exact: 0, standard: 0, currentMa: 0, powerW: 0, message: "Escribe el voltaje de la placa, el del LED y la corriente." };
  if (ledV >= supplyV) return { ok: false, exact: 0, standard: 0, currentMa: 0, powerW: 0, message: "El LED necesita más voltaje del que da la placa: no encenderá bien. Usa una salida de 5 V o un LED rojo." };
  const exact = (supplyV - ledV) / (ma / 1000);
  const standard = nextE12(exact);
  const currentMa = ((supplyV - ledV) / standard) * 1000;
  const powerW = (supplyV - ledV) * (currentMa / 1000);
  const warn = ma > 20 ? " Ojo: más de 20 mA cansa el pin de la placa; mejor usa 10 a 15 mA." : "";
  return { ok: true, exact, standard, currentMa, powerW, message: `Usa una de ${formatOhms(standard)} (calculado: ${formatOhms(exact)}). Pasarán unos ${currentMa.toFixed(1)} mA.${warn}` };
}

export interface DividerResult { ok: boolean; vout: number; message: string }
/** Divisor de voltaje: Vout = Vin × R2 / (R1 + R2). R1 va arriba (a Vin) y R2 abajo (a GND). */
export function voltageDivider(vin: number, r1: number, r2: number): DividerResult {
  if (!(vin > 0) || !(r1 > 0) || !(r2 > 0)) return { ok: false, vout: 0, message: "Escribe el voltaje de entrada y las dos resistencias." };
  const vout = (vin * r2) / (r1 + r2);
  const note = vout > 3.4 && vout <= 5.05 ? " Sirve para un Arduino de 5 V, pero es demasiado para un ESP32 o ESP8266 (máximo 3.3 V)." : vout > 5.05 ? " Es demasiado para cualquier pin de Arduino: usa una R2 más pequeña." : " Es seguro para un ESP32, ESP8266 y Arduino.";
  return { ok: true, vout, message: `Salida: ${vout.toFixed(2)} V.${note}` };
}

export interface BatteryResult { ok: boolean; hours: number; message: string }
/** Duración aproximada de una batería. Se descuenta un 30 % porque nunca se aprovecha toda la carga. */
export function batteryLife(mah: number, ma: number): BatteryResult {
  if (!(mah > 0) || !(ma > 0)) return { ok: false, hours: 0, message: "Escribe la capacidad de la batería y lo que consume tu circuito." };
  const hours = (mah * 0.7) / ma;
  const human = hours >= 48 ? `${(hours / 24).toFixed(1)} días` : hours >= 1 ? `${hours.toFixed(1)} horas` : `${Math.round(hours * 60)} minutos`;
  return { ok: true, hours, message: `Durará unas ${human}. Un ESP32 con WiFi gasta entre 80 y 160 mA; un Arduino UNO, unos 50 mA.` };
}

const COLORS = ["negro", "café", "rojo", "naranja", "amarillo", "verde", "azul", "violeta", "gris", "blanco"];
export const COLOR_CSS: Record<string, string> = {
  negro: "#111", "café": "#7a4a21", rojo: "#d62828", naranja: "#f77f00", amarillo: "#f5c400", verde: "#2a9d3f", azul: "#1f5fd6", violeta: "#7b2cbf",
  gris: "#8d8d8d", blanco: "#f2f2f2", dorado: "#c9a227", plata: "#b8b8b8"
};

/** Bandas de colores de una resistencia de 4 bandas (2 cifras, multiplicador y tolerancia dorada). */
export function resistorBands(ohms: number): string[] {
  if (!(ohms >= 1) || !Number.isFinite(ohms)) return [];
  const exp = Math.floor(Math.log10(ohms)) - 1;
  let digits = Math.round(ohms / 10 ** exp);
  let mult = exp;
  if (digits >= 100) { digits = Math.round(digits / 10); mult += 1; }
  const a = Math.floor(digits / 10); const b = digits % 10;
  const m = mult >= 0 ? COLORS[mult] : mult === -1 ? "dorado" : "plata";
  return m ? [COLORS[a], COLORS[b], m, "dorado"] : [];
}

/** Revisiones rápidas que resuelven la mayoría de los problemas. */
export const QUICK_CHECKS = [
  "¿El cable USB transmite datos? Muchos solo cargan. Prueba otro si la computadora no ve el puerto.",
  "¿Elegiste la placa y el puerto correctos en Herramientas?",
  "¿Están unidos todos los GND (placa, sensores y fuentes externas)?",
  "¿El LED está al derecho? La pata larga va hacia el pin; la corta, a GND.",
  "¿Usaste el pin que dice el código? En las NodeMCU el «D5» de la placa no es el pin 5.",
  "En ESP32 o ESP8266: ¿ningún sensor le manda 5 V a un pin? Esas placas aguantan 3.3 V.",
  "¿El monitor serie está a la misma velocidad que Serial.begin()?",
  "Si la placa se reinicia sola: un servo o un motor está pidiendo más corriente de la que da el USB. Usa una fuente aparte."
];

/** Instrucciones para el «Detective de fallas». */
export function detectivePrompt(o: { board: string; problem: string; output: string; code: string }): string {
  return [
    "Actúa como un técnico de Arduino paciente que ayuda a un principiante a encontrar por qué su proyecto no funciona.",
    `Placa: ${o.board}.`,
    `Lo que pasa, según la persona: ${o.problem.trim()}`,
    o.output.trim() ? `Mensaje de error o salida del monitor serie:\n\`\`\`\n${o.output.trim().slice(0, 4000)}\n\`\`\`` : "",
    o.code.trim() ? `Código que está usando:\n\`\`\`cpp\n${o.code.trim().slice(0, 6000)}\n\`\`\`` : "",
    "Responde así: 1) la causa más probable en una frase; 2) una lista corta de revisiones en orden, de la más fácil a la más difícil (cables, alimentación, pines, código); 3) si el problema está en el código, el código corregido completo en un bloque ```cpp.",
    "No inventes pines, bibliotecas ni mensajes. Si falta información, di exactamente qué dato necesitas. Advierte sobre voltajes peligrosos y nunca sugieras trabajar con la corriente de la casa."
  ].filter(Boolean).join("\n\n");
}
