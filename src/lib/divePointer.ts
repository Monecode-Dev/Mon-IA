// Mon Dive: Mon IA puede señalar un punto de tu pantalla con una marca [[señalar x=0.42 y=0.31 | texto]].
// x e y van de 0 a 1 (izquierda→derecha, arriba→abajo). La marca no se lee en voz alta ni se muestra en el chat.
export interface DivePointer { x: number; y: number; label: string }
export type ChromeDiveAction = (
  | { type: "click"; x: number; y: number; label: string }
  | { type: "type"; text: string }
  | { type: "key"; combo: string }
  | { type: "scroll"; direction: "up" | "down"; amount: number }
) & { humanApproved?: boolean };
const RE = /\[\[\s*señalar\s+x\s*=\s*([0-9.]+)\s+y\s*=\s*([0-9.]+)\s*(?:\|\s*([^\]]*))?\]\]/gi;

export function parsePointers(text: string): DivePointer[] {
  const out: DivePointer[] = [];
  for (const m of text.matchAll(RE)) {
    const x = Number(m[1]), y = Number(m[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) continue;
    out.push({ x, y, label: (m[3] ?? "").trim().slice(0, 60) });
  }
  return out.slice(0, 4);
}
/** Acciones que Mon IA propone con control del equipo: [[acción clic x=0.4 y=0.3 | Guardar]], [[acción escribir | hola]],
 *  [[acción tecla | ctrl+s]], [[acción scroll | abajo 3]]. Nada se ejecuta sin que la persona toque «Aprobar». */
export type DiveAction =
  | { type: "click"; x: number; y: number; button: "left" | "right"; double: boolean; label: string }
  | { type: "type"; text: string }
  | { type: "key"; combo: string }
  | { type: "scroll"; direction: "up" | "down"; amount: number };
const ACT = /\[\[\s*acci[oó]n\s+(clic|click|doble|derecho)\s+x\s*=\s*([0-9.]+)\s+y\s*=\s*([0-9.]+)\s*(?:\|\s*([^\]]*))?\]\]|\[\[\s*acci[oó]n\s+(escribir|tecla|scroll)\s*\|\s*([^\]]*)\]\]/gi;

export function parseActions(text: string): DiveAction[] {
  const out: DiveAction[] = [];
  for (const m of text.matchAll(ACT)) {
    if (m[1]) {
      const x = Number(m[2]), y = Number(m[3]); const k = m[1].toLowerCase();
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) continue;
      out.push({ type: "click", x, y, button: k === "derecho" ? "right" : "left", double: k === "doble", label: (m[4] ?? "").trim().slice(0, 60) });
    } else {
      const kind = m[5].toLowerCase(); const arg = (m[6] ?? "").trim();
      if (kind === "escribir" && arg && arg.length <= 500) out.push({ type: "type", text: arg });
      else if (kind === "tecla" && arg) out.push({ type: "key", combo: arg.slice(0, 40) });
      else if (kind === "scroll") { const n = /(\d+)/.exec(arg); out.push({ type: "scroll", direction: /arriba|up/i.test(arg) ? "up" : "down", amount: Math.min(10, Math.max(1, n ? Number(n[1]) : 3)) }); }
    }
  }
  return out.slice(0, 1); // una acción por turno
}
export function describeAction(a: DiveAction): string {
  switch (a.type) {
    case "click": return `${a.double ? "doble clic" : a.button === "right" ? "clic derecho" : "clic"}${a.label ? ` en «${a.label}»` : " en el punto marcado"}`;
    case "type": return `escribir «${a.text.length > 60 ? a.text.slice(0, 60) + "…" : a.text}»`;
    case "key": return `pulsar ${a.combo}`;
    case "scroll": return `desplazar ${a.direction === "up" ? "hacia arriba" : "hacia abajo"}`;
  }
}
/** Mon marca una acción delicada con [[confirmar | motivo]]; en modo autónomo eso fuerza a pedir permiso. */
const CHROME_ACT = /\[\[\s*chrome\s+(?:clic|click)\s+x\s*=\s*([0-9.]+)\s+y\s*=\s*([0-9.]+)\s*(?:\|\s*([^\]]*))?\]\]|\[\[\s*chrome\s+(escribir|tecla|scroll)\s*\|\s*([^\]]*)\]\]/gi;
export function parseChromeActions(text: string): ChromeDiveAction[] {
  const out: ChromeDiveAction[] = [];
  for (const m of text.matchAll(CHROME_ACT)) {
    if (m[1]) {
      const x = Number(m[1]), y = Number(m[2]);
      if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1) out.push({ type: "click", x, y, label: (m[3] ?? "").trim().slice(0, 60) });
    } else {
      const kind = (m[4] ?? "").toLowerCase(); const arg = (m[5] ?? "").trim();
      if (kind === "escribir" && arg && arg.length <= 500) out.push({ type: "type", text: arg });
      else if (kind === "tecla" && arg && arg.length <= 25) out.push({ type: "key", combo: arg });
      else if (kind === "scroll") { const n = /(\d+)/.exec(arg); out.push({ type: "scroll", direction: /arriba|up/i.test(arg) ? "up" : "down", amount: Math.min(10, Math.max(1, n ? Number(n[1]) : 3)) }); }
    }
  }
  return out.slice(0, 1);
}
export function describeChromeAction(a: ChromeDiveAction): string {
  switch (a.type) {
    case "click": return `clic${a.label ? ` en «${a.label}»` : " en el punto marcado"}`;
    case "type": return `escribir «${a.text.length > 60 ? a.text.slice(0, 60) + "…" : a.text}»`;
    case "key": return `pulsar ${a.combo}`;
    case "scroll": return `desplazar hacia ${a.direction === "up" ? "arriba" : "abajo"}`;
  }
}
export function chromeRiskOf(a: ChromeDiveAction): string {
  if (a.type === "click" && !a.label.trim()) return "El control no tiene una etiqueta clara; requiere aprobación manual";
  if (a.type === "click" && CHROME_RISKY_LABEL.test(a.label)) return `Parece una acción delicada («${a.label}»)`;
  if (a.type === "key" && /^(enter|intro)$/i.test(a.combo.trim())) return "Enter puede enviar un formulario";
  if (a.type === "key" && /^(backspace|delete|supr|ctrl\+w|ctrl\+q|ctrl\+shift\+(delete|supr|w|q))$/i.test(a.combo.replace(/\s+/g, ""))) return `Atajo delicado (${a.combo})`;
  if (a.type === "type" && (/(?<!\d)\d{4,19}(?!\d)/.test(a.text.replace(/[ -]/g, "")) || /contraseñ|password|clave|tarjeta|c[oó]digo|otp|verificaci[oó]n|security.?code|cvv|cvc|\bpin\b/i.test(a.text))) return "El texto puede ser una contraseña, un código privado o un dato de pago";
  return "";
}
const CONFIRM = /\[\[\s*confirmar\s*(?:\|\s*([^\]]*))?\]\]/i;
export function parseConfirm(text: string): string {
  const m = CONFIRM.exec(text);
  return m ? ((m[1] ?? "").trim().slice(0, 100) || "Mon pidió confirmar esta acción") : "";
}
const CHROME_RISKY_LABEL = /(enviar|send|submit|comprar|buy|pagar|pago|pay\b|checkout|eliminar|borrar|delete|remove|suprimir|confirmar|confirm|publicar|publish|post\b|instalar|install|descargar|download|suscrib|subscribe|transferir|transfer|cerrar sesi|sign ?out|log ?out|login|log ?in|sign ?in|iniciar sesi[oó]n|continuar|continue|siguiente|next|guardar cambios|save changes|aceptar|accept|firmar|sign\b)/i;
const RISKY_LABEL = /(enviar|send|comprar|buy|pagar|pago|pay\b|checkout|eliminar|borrar|delete|remove|suprimir|confirmar|confirm|publicar|publish|post\b|instalar|install|descargar|download|suscrib|subscribe|transferir|transfer|cerrar sesi|sign ?out|log ?out|formatear|vaciar|empty|reset|restablecer|aceptar|accept|firmar|sign\b)/i;
const RISKY_KEYS = /^(delete|supr|ctrl\+w|ctrl\+q|ctrl\+shift\+(delete|supr|w|q))$/i;
/** Revisión propia (sin IA) de acciones delicadas: sirve de red de seguridad aunque Mon no avise. Devuelve el motivo o "". */
export function riskOf(a: DiveAction): string {
  if (a.type === "click" && a.label && RISKY_LABEL.test(a.label)) return `Parece una acción delicada («${a.label}»)`;
  if (a.type === "key" && RISKY_KEYS.test(a.combo.replace(/\s+/g, ""))) return `Atajo delicado (${a.combo})`;
  if (a.type === "type" && (/\b\d{13,19}\b/.test(a.text.replace(/[ -]/g, "")) || /contraseñ|password|clave/i.test(a.text))) return "El texto parece una contraseña o un dato de tarjeta";
  return "";
}
/** Quita las marcas y acciones (y una a medio escribir) para mostrar o leer solo el texto. */
export function stripPointers(text: string): string {
  return text.replace(RE, "").replace(ACT, "").replace(CHROME_ACT, "").replace(new RegExp(CONFIRM.source, "gi"), "").replace(/\[\[\s*(acci[oó]n|chrome|confirmar)[^\]]*$/i, "").replace(/\[\[\s*señalar[^\]]*$/i, "").replace(/[ \t]+\n/g, "\n").trim();
}
