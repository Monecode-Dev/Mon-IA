/** Reglas puras del agente integrado al chat. No ejecuta herramientas por sí mismas. */
export type WorkMode = "app" | "tools" | "auto";

export function normalizeWorkMode(value: unknown): WorkMode {
  return value === "tools" || value === "auto" ? value : "app";
}

export function workModeInstruction(mode: WorkMode): string {
  if (mode === "app") return [
    "## Modo de trabajo: Solo aplicación",
    "Resuelve la solicitud con las capacidades disponibles dentro de Mon IA (incluidos los conectores que la persona ya conectó, si el servidor devuelve sus resultados). No sugieras que abriste la terminal, modificaste el equipo, controlaste Chrome ni ejecutaste acciones externas si no existe confirmación verificable. Si la tarea requiere herramientas locales, explica brevemente que la persona puede cambiar a Aplicación + herramientas.",
    "Mantén el chat sencillo: no muestres planes largos para preguntas simples."
  ].join("\n");
  if (mode === "tools") return [
    "## Modo de trabajo: Aplicación + herramientas",
    "Actúa como el coordinador de trabajo dentro del chat normal. Puedes aplicar los Monlearns activos y usar el contexto de memoria del proyecto. Los conectores solo están disponibles cuando el servidor devuelve resultados autorizados para esta petición.",
    "Mon Code, Mon Flow, Espacios, Mon Chrome y MonLocal son módulos existentes, pero no supongas que puedes invocarlos directamente desde este mensaje. Cuando una acción no esté conectada como herramienta ejecutable, guía a la persona al módulo apropiado y prepara los pasos; no afirmes haber leído o cambiado archivos, controlado el navegador ni ejecutado terminal.",
    "Antes de comandos, navegador, archivos locales, publicación, borrado o envío externo de datos, muestra exactamente qué ocurrirá y pide aprobación. No reveles secretos ni solicites que se peguen claves privadas en el chat."
  ].join("\n");
  return [
    "## Modo de trabajo: Automático (agente Mon integrado)",
    "Coordina el trabajo desde este chat. Primero identifica el resultado que la persona necesita; para tareas complejas, divide el trabajo en pasos breves y elige solo las herramientas realmente necesarias. Aprovecha los Monlearns disponibles, los conectores autorizados devueltos por el servidor y la memoria del proyecto activo si se proporcionan.",
    "Mon Code, Mon Flow, Espacios, Mon Chrome y MonLocal siguen siendo módulos separados: no supongas que puedes invocarlos o ejecutar acciones en ellos directamente desde el chat. Puedes indicar el módulo adecuado y preparar sus pasos; solo declara una operación completada cuando la herramienta conectada haya devuelto un resultado verificable.",
    "Antes de ejecutar comandos, modificar archivos locales, controlar el navegador, publicar, borrar o enviar datos, muestra exactamente qué ocurrirá y pide aprobación explícita. Prefiere cambios reversibles, conserva originales y verifica los resultados antes de decir que terminaste.",
    "Si una función no está conectada en esta sesión, dilo con claridad y ofrece el siguiente paso dentro de Mon IA. No conviertas preguntas sencillas en planes largos."
  ].join("\n");
}

export const PROJECT_MEMORY_MAX_ITEMS = 40;
export const PROJECT_MEMORY_MAX_CHARS = 280;
const SECRET_PATTERN = /(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:api[_ -]?key|secret|access[_ -]?token|refresh[_ -]?token|password|contrase(?:ña|na)|clave privada)\s*[:=]|\bAIza[0-9A-Za-z_-]{20,}|\bsk-[A-Za-z0-9_-]{16,}|\bsk_(?:live|test)_[A-Za-z0-9]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bglpat-[A-Za-z0-9_-]{20,}|\bxox[baprs]-[A-Za-z0-9-]{20,}|\bGOCSPX-[A-Za-z0-9_-]{20,}|\bAKIA[0-9A-Z]{16}\b)/i;
export function cleanProjectMemoryText(value: unknown): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, PROJECT_MEMORY_MAX_CHARS) : "";
}
export function projectMemoryTextAllowed(value: unknown): boolean {
  const text = cleanProjectMemoryText(value);
  return text.length >= 8 && !SECRET_PATTERN.test(text);
}

export interface ProjectMemoryItem { id: string; text: string; createdMs: number; updatedMs: number }
export function normalizeProjectMemory(value: unknown): ProjectMemoryItem[] {
  const items = value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items) ? (value as { items: unknown[] }).items : [];
  return items.slice(-PROJECT_MEMORY_MAX_ITEMS).flatMap(raw => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id.slice(0, 40) : "";
    const text = cleanProjectMemoryText(item.text);
    if (!id || !projectMemoryTextAllowed(text)) return [];
    return [{ id, text, createdMs: Number.isFinite(Number(item.createdMs)) ? Number(item.createdMs) : 0, updatedMs: Number.isFinite(Number(item.updatedMs)) ? Number(item.updatedMs) : 0 }];
  });
}
