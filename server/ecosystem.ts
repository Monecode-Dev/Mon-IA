// Mon Ecosystem: extensiones (tienda) y espacios compartidos.
// Extensiones: las publica el administrador en config/public.extensions; cada persona instala las que quiera
// (users.settings.extensions). Un «comando» rellena una plantilla y la manda al chat; un «panel» es una mini app
// HTML que corre aislada al lado del chat.
// Espacios: conversaciones con varias personas y Mon IA (spaces/{id} y spaces/{id}/messages, solo por el servidor).

export const EXT_KINDS = ["comando", "panel"] as const;
export type ExtKind = (typeof EXT_KINDS)[number];
export interface Extension { id: string; name: string; description: string; kind: ExtKind; command: string; template: string; html: string; author: string; plan: "free" | "pro" | "coding" | "max"; enabled: boolean }
export const EXT_MAX = 40;
export const EXT_HTML_MAX = 60_000;
const line = (v: unknown, n: number) => String(v ?? "").replace(/[\r\n<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

/** Extensiones que trae Mon IA (el administrador puede apagarlas o agregar más). */
export const BUILTIN_EXTENSIONS: Extension[] = [
  { id: "resumir", name: "Resumir", description: "Resume cualquier texto en 5 puntos claros.", kind: "comando", command: "resumir", template: "Resume este texto en 5 puntos claros, con lo más importante primero:\n\n{texto}", html: "", author: "Mon IA", plan: "free", enabled: true },
  { id: "correo", name: "Escribir correo", description: "Convierte una idea en un correo listo para enviar.", kind: "comando", command: "correo", template: "Escribe un correo claro y amable a partir de esta idea. Incluye asunto. Idea:\n\n{texto}", html: "", author: "Mon IA", plan: "free", enabled: true },
  { id: "explicar", name: "Explicar fácil", description: "Explica un tema como para alguien que empieza.", kind: "comando", command: "explicar", template: "Explícame esto de forma sencilla, con un ejemplo de la vida diaria y sin palabras difíciles:\n\n{texto}", html: "", author: "Mon IA", plan: "free", enabled: true },
  { id: "estudio", name: "Tarjetas de estudio", description: "Crea preguntas y respuestas para repasar un tema.", kind: "comando", command: "estudio", template: "Crea 8 tarjetas de estudio (pregunta y respuesta corta) para repasar este tema:\n\n{texto}", html: "", author: "Mon IA", plan: "free", enabled: true },
  { id: "notas", name: "Notas rápidas", description: "Un bloc de notas al lado del chat que se guarda en este dispositivo.", kind: "panel", command: "", template: "", author: "Mon IA", plan: "free", enabled: true,
    html: `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:14px system-ui;background:#0b1430;color:#e6ecff}textarea{box-sizing:border-box;width:100%;height:100vh;border:0;padding:12px;background:transparent;color:inherit;font:inherit;resize:none;outline:none}</style><textarea id="t" placeholder="Escribe aquí tus notas..."></textarea><script>var t=document.getElementById('t');t.value=window.monSaved||'';t.oninput=function(){parent.postMessage({type:'mon-ext-save',value:t.value},'*')};</script>` },
  { id: "cronometro", name: "Cronómetro de enfoque", description: "Temporizador de 25 minutos para estudiar o trabajar.", kind: "panel", command: "", template: "", author: "Mon IA", plan: "free", enabled: true,
    html: `<!doctype html><meta charset="utf-8"><style>body{margin:0;display:grid;place-items:center;height:100vh;font:15px system-ui;background:#0b1430;color:#e6ecff;text-align:center}b{font-size:48px;display:block;margin:8px 0}button{margin:4px;padding:8px 14px;border-radius:10px;border:1px solid #2a8cff;background:#12224a;color:#e6ecff;cursor:pointer}</style><div><div>Enfoque</div><b id="v">25:00</b><button id="s">Empezar</button><button id="r">Reiniciar</button></div><script>var left=1500,on=false,v=document.getElementById('v'),s=document.getElementById('s');function draw(){v.textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')}setInterval(function(){if(on&&left>0){left--;draw();if(!left){on=false;s.textContent='Empezar';alert('Tiempo cumplido')}}},1000);s.onclick=function(){on=!on;s.textContent=on?'Pausar':'Empezar'};document.getElementById('r').onclick=function(){left=1500;on=false;s.textContent='Empezar';draw()};</script>` },
  { id: "calculadora", name: "Calculadora", description: "Calculadora sencilla al lado del chat.", kind: "panel", command: "", template: "", author: "Mon IA", plan: "free", enabled: true,
    html: `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px system-ui;background:#0b1430;color:#e6ecff;padding:10px}input{width:100%;box-sizing:border-box;font-size:20px;padding:10px;border-radius:10px;border:1px solid #2a8cff;background:#12224a;color:#fff}p{font-size:26px}</style><input id="e" placeholder="Ejemplo: (12+8)*3"><p id="o">0</p><script>var e=document.getElementById('e'),o=document.getElementById('o');e.oninput=function(){var x=e.value.replace(/[^0-9+\\-*/().,% ]/g,'').replace(/,/g,'.');try{var r=Function('"use strict";return ('+(x||'0')+')')();o.textContent=isFinite(r)?String(Math.round(r*1e10)/1e10):'...'}catch(err){o.textContent='...'}};</script>` }
];

export function normalizeExtensions(raw: unknown): Extension[] {
  const list = Array.isArray(raw) ? raw : [];
  const ids = new Set<string>();
  const custom = list.slice(0, EXT_MAX).map(v => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const kind = (EXT_KINDS as readonly string[]).includes(String(o.kind)) ? o.kind as ExtKind : "comando";
    const html = kind === "panel" && typeof o.html === "string" ? o.html.slice(0, EXT_HTML_MAX) : "";
    return { id: String(o.id ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30), name: line(o.name, 40), description: line(o.description, 160), kind,
      command: String(o.command ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9-]/g, "").slice(0, 20),
      template: String(o.template ?? "").trim().slice(0, 2000), html, author: line(o.author, 40) || "Mon IA",
      plan: (["free", "pro", "coding", "max"] as const).includes(o.plan as "free") ? o.plan as Extension["plan"] : "free", enabled: o.enabled !== false } as Extension;
  }).filter(e => e.id && e.name && (e.kind === "panel" ? e.html.length > 20 : !!e.command && e.template.includes("{texto}")) && !ids.has(e.id) && !!ids.add(e.id));
  // Las de Mon IA se pueden reemplazar o apagar con una del mismo id.
  return [...BUILTIN_EXTENSIONS.filter(b => !ids.has(b.id)), ...custom];
}
/** «/resumir Hola mundo» con la plantilla de la extensión → texto que se manda al chat. */
export const fillTemplate = (tpl: string, text: string) => tpl.replace(/\{texto\}/g, text.trim());

// ───────────── Espacios compartidos ─────────────
export const SPACE_MAX_MEMBERS = 20;
export const SPACES_PER_USER = 20;
export const SPACE_MSG_MAX = 4000;
export interface SpaceMember { uid: string; name: string; role: "dueño" | "miembro" }
/** Código para invitar: 8 letras y números fáciles de dictar (sin 0/O ni 1/I). */
export function inviteCode(rand: () => number = Math.random): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = "";
  for (let i = 0; i < 8; i++) s += abc[Math.floor(rand() * abc.length)];
  return s;
}
export const validCode = (c: unknown) => typeof c === "string" && /^[A-HJ-NP-Z2-9]{8}$/.test(c.toUpperCase());
/** ¿Hay que llamar a Mon? Si la persona lo pide con @mon o con el botón. */
export const callsMon = (text: string) => /(^|\s)@mon\b/i.test(text);
export function spaceSystem(spaceName: string, members: SpaceMember[]): string {
  return `## Espacio compartido «${spaceName}»
Estás en un chat con VARIAS personas: ${members.map(m => m.name).join(", ")}. Cada mensaje dice quién lo escribió.
Responde a quien te llamó, pero ten en cuenta lo que dijeron los demás. Si piden repartir tareas, propón quién hace qué con sus nombres.
Sé breve: es una conversación de grupo. No reveles datos de una persona a las demás que ella no haya dicho en este espacio.`;
}
