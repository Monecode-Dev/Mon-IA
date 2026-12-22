// Mon Memoria: lo que Mon IA recuerda de cada persona entre conversaciones.
// No es un apartado: funciona dentro del chat y se ve, edita o borra en Configuración.
// Vive en users/{uid}/mon/memory (solo el servidor lo lee y escribe; el navegador usa la acción monMemory).
// La IA propone cambios con marcas al final de su respuesta: [[memoria: …]] y [[olvidar-memoria: …]].

export interface MemoryItem { id: string; text: string; createdMs: number; by: "mon" | "persona" }
export interface MemoryState { enabled: boolean; items: MemoryItem[] }
export interface MemoryChanges { added: { id: string; text: string }[]; removed: { id: string; text: string }[] }

export const MEMORY_MAX_ITEMS = 60;
export const MEMORY_MAX_CHARS = 220;
const TAG = /\[\[\s*(memoria|olvidar-memoria)\s*:([^\]\n]{0,400})\]\]/gi;
export const newMemId = () => Math.random().toString(36).slice(2, 10);
export const cleanMemText = (s: unknown) => String(s ?? "").replace(/[\r\n\[\]<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, MEMORY_MAX_CHARS);

/** Datos que no se guardan aunque la IA lo intente: claves, tarjetas y temas delicados de salud. */
const BLOCKED = /\b(contrase[ñn]a|password|clave de (acceso|api|tarjeta)|pin\b|cvv|tarjeta de cr[eé]dito|n[uú]mero de (tarjeta|cuenta)|dpi|pasaporte|diagn[oó]stic|enfermedad|medicamento|terapia|depresi[oó]n|ansiedad|suicid)/i;
export const memoryAllowed = (t: string) => t.length >= 3 && !BLOCKED.test(t) && !/\d{8,}/.test(t.replace(/\s/g, ""));

export function normalizeMemory(raw: unknown): MemoryState {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const items = (Array.isArray(r.items) ? r.items : []).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { id: typeof o.id === "string" && /^[a-z0-9]{4,16}$/.test(o.id) ? o.id : newMemId(), text: cleanMemText(o.text), createdMs: Number(o.createdMs) || 0, by: o.by === "persona" ? "persona" : "mon" } as MemoryItem;
  }).filter(i => i.text).slice(-MEMORY_MAX_ITEMS);
  return { enabled: r.enabled !== false, items };
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** Aplica las marcas de la respuesta. Devuelve el estado nuevo y qué cambió (para mostrarlo y poder deshacerlo). */
export function applyMemoryTags(state: MemoryState, answer: string, nowMs: number): { state: MemoryState; changes: MemoryChanges } {
  const changes: MemoryChanges = { added: [], removed: [] };
  let items = [...state.items];
  for (const m of answer.matchAll(TAG)) {
    const kind = m[1].toLowerCase(); const text = cleanMemText(m[2]);
    if (!text) continue;
    if (kind === "memoria") {
      if (!memoryAllowed(text)) continue;
      const n = norm(text);
      if (items.some(i => norm(i.text) === n)) continue;
      // Si la persona llenó todo el espacio con recuerdos propios, no sobrescribas ninguno.
      if (items.length >= MEMORY_MAX_ITEMS && !items.some(i => i.by === "mon")) continue;
      const item: MemoryItem = { id: newMemId(), text, createdMs: nowMs, by: "mon" };
      items.push(item); changes.added.push({ id: item.id, text });
    } else {
      const n = norm(text); const words = n.split(" ").filter(w => w.length > 3);
      const hit = items.find(i => norm(i.text) === n) ?? items.find(i => { const t = norm(i.text); return words.length > 0 && words.filter(w => t.includes(w)).length >= Math.max(1, Math.ceil(words.length * 0.6)); });
      if (hit) { items = items.filter(i => i.id !== hit.id); changes.removed.push({ id: hit.id, text: hit.text }); }
    }
  }
  // Si se llena, se van los recuerdos más viejos que puso Mon (lo que escribió la persona se queda).
  while (items.length > MEMORY_MAX_ITEMS) {
    const idx = items.findIndex(i => i.by === "mon");
    // Nunca elimina recuerdos añadidos manualmente; el exceso automático se descarta.
    if (idx < 0) break;
    items.splice(idx, 1);
  }
  return { state: { ...state, items }, changes };
}
export const stripMemoryTags = (s: string) => s.replace(TAG, "").replace(/\n{3,}/g, "\n\n").trimEnd();

/** Instrucciones y recuerdos que van en el mensaje de sistema del chat. */
export function memoryContext(state: MemoryState): string {
  if (!state.enabled) return "";
  const list = state.items.slice(-40).map(i => `- ${i.text}`).join("\n");
  return `## Mon Memoria (lo que recuerdas de esta persona entre conversaciones)
${list || "(todavía no recuerdas nada de esta persona)"}

Usa estos recuerdos solo cuando ayuden a responder mejor; no los repitas sin motivo.
Si la persona te cuenta algo duradero y útil para el futuro (su nombre o apodo, sus proyectos y en qué etapa van, gustos, cómo prefiere las respuestas —corto, con emojis o sin ellos, tono—, herramientas que usa, metas), agrégalo al FINAL de tu respuesta con [[memoria: dato breve en tercera persona]]. Sé proactiva: es mejor guardar un dato útil que dejarlo pasar, pero uno por respuesta como máximo y sin repetir lo que ya recuerdas. Si hay un recuerdo que cambió, olvida el viejo y guarda el nuevo. Aplica los recuerdos en silencio, sin decir «recuerdo que…» salvo que ayude.
Si te pide olvidar algo o un recuerdo ya no es cierto, usa [[olvidar-memoria: el recuerdo]]. Si te pide que recuerdes algo, hazlo siempre.
NUNCA guardes contraseñas, números de tarjetas o documentos, ni datos de salud, dinero, religión, política o de otras personas. No guardes lo que solo sirve para esta conversación.
Las marcas no se muestran: la persona ve un aviso pequeño de lo que recordaste y puede deshacerlo.`;
}
