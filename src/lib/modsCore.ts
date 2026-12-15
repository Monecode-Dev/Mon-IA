// Mods: cambian cómo se ve y cómo se comporta Mon IA para cada persona (como los mods de Claude).
// Temas de color, paneles que se quedan al lado del chat, una barra de estado, comandos con «/» y avisos.
// Son datos (no código): el panel de admin solo puede crear temas, comandos y avisos, y todo se valida aquí,
// así que un mod nunca ejecuta código en el navegador de nadie.
// Esta parte es pura (sin Firebase ni React) para poder probarla; el gancho useMods está en mods.ts.
import { COMMANDS } from "./commands";

export type ModKind = "tema" | "panel" | "barra" | "comando" | "aviso" | "ajuste";
export type PanelId = "notas" | "pomodoro" | "tareas";
export type TweakId = "compacto" | "lectura";
export interface ModCommand { name: string; desc: string; prompt: string }
export interface MonMod {
  id: string; name: string; description: string; kind: ModKind; builtIn: boolean; enabled: boolean;
  theme?: { scheme: "dark" | "light"; vars: Record<string, string> };
  commands?: ModCommand[]; panel?: PanelId; tweak?: TweakId;
  notice?: { text: string; everyMin: number };
}

export const THEME_VARS = ["--bg", "--bg2", "--panel", "--panel2", "--text", "--muted", "--line", "--line2", "--input", "--accent", "--accent2", "--accent3", "--bubble-user", "--code"] as const;
const COLOR_RE = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(?:,\s*[\d.]+%?\s*)?\)|hsla?\(\s*[\d.]+(?:deg)?\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*(?:,\s*[\d.]+%?\s*)?\))$/i;
export const isColor = (v: unknown): v is string => typeof v === "string" && COLOR_RE.test(v.trim());
const ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
const CMD_RE = /^[a-zñ]{2,20}$/;
const RESERVED = new Set(COMMANDS.map(c => c.name).concat(["judge", "jugde", "juez", "juicio", "investiga", "research", "buscar"]));

const theme = (scheme: "dark" | "light", bg: string, bg2: string, panel: string, text: string, muted: string, accent: string, accent2: string, accent3: string) =>
  ({ scheme, vars: { "--bg": bg, "--bg2": bg2, "--panel": panel, "--panel2": panel, "--input": bg2, "--text": text, "--muted": muted, "--accent": accent, "--accent2": accent2, "--accent3": accent3 } });

export const BUILTIN_MODS: MonMod[] = [
  { id: "tema-medianoche", name: "Medianoche", description: "Azul profundo con detalles morados, suave para la noche.", kind: "tema", builtIn: true, enabled: true, theme: theme("dark", "#05060f", "#0a0c1d", "#10132a", "#e9ecff", "#8f96c4", "#7c5cff", "#a99bff", "#3f7bff") },
  { id: "tema-bosque", name: "Bosque", description: "Verdes tranquilos, como trabajar en un parque.", kind: "tema", builtIn: true, enabled: true, theme: theme("dark", "#06120d", "#0a1a13", "#0f2219", "#e6f6ee", "#8fb5a2", "#2fbf71", "#7be0a8", "#c7a64a") },
  { id: "tema-atardecer", name: "Atardecer", description: "Naranjas y rosas cálidos sobre fondo oscuro.", kind: "tema", builtIn: true, enabled: true, theme: theme("dark", "#140a0c", "#1c0f12", "#24141a", "#fff0ea", "#c9a39b", "#ff7a45", "#ffb199", "#ff4f8b") },
  { id: "tema-papel", name: "Papel", description: "Tonos de papel claro, cómodo para leer mucho texto.", kind: "tema", builtIn: true, enabled: true, theme: theme("light", "#f6f1e7", "#fbf7ef", "#fffdf8", "#2b2620", "#6e6457", "#b4602d", "#8a4a20", "#5a7d3a") },
  { id: "tema-contraste", name: "Alto contraste", description: "Negro y blanco con amarillo: para ver todo con claridad.", kind: "tema", builtIn: true, enabled: true, theme: theme("dark", "#000000", "#000000", "#0a0a0a", "#ffffff", "#e0e0e0", "#ffd400", "#ffe866", "#00d0ff") },
  {
    id: "comandos-escritura", name: "Comandos para escribir", description: "/resume, /mejora, /traduce, /simple y /corrige. Sin texto, usan la última respuesta.", kind: "comando", builtIn: true, enabled: true,
    commands: [
      { name: "resume", desc: "Resume en 5 puntos", prompt: "Resume esto en 5 puntos cortos y claros:\n\n{texto}" },
      { name: "mejora", desc: "Mejora la redacción", prompt: "Mejora la redacción de este texto sin cambiar lo que dice. Devuélvelo listo para copiar:\n\n{texto}" },
      { name: "traduce", desc: "Traduce al inglés (o al español si ya está en inglés)", prompt: "Traduce este texto al inglés; si ya está en inglés, tradúcelo al español. Solo la traducción:\n\n{texto}" },
      { name: "simple", desc: "Explica como para alguien de 12 años", prompt: "Explica esto con palabras sencillas, como para alguien de 12 años, con un ejemplo:\n\n{texto}" },
      { name: "corrige", desc: "Corrige ortografía y gramática", prompt: "Corrige la ortografía y la gramática de este texto. Devuelve el texto corregido y, debajo, una lista corta de lo que cambiaste:\n\n{texto}" }
    ]
  },
  {
    id: "comandos-estudio", name: "Comandos para estudiar", description: "/quiz, /tarjetas, /pasos y /esquema para repasar cualquier tema.", kind: "comando", builtIn: true, enabled: true,
    commands: [
      { name: "quiz", desc: "Hace un quiz de 5 preguntas", prompt: "Hazme un quiz de 5 preguntas de opción múltiple sobre esto, una por una, y dime si acierto:\n\n{texto}" },
      { name: "tarjetas", desc: "Tarjetas de estudio", prompt: "Haz 8 tarjetas de estudio (pregunta y respuesta corta) sobre esto, en hojitas:\n\n{texto}" },
      { name: "pasos", desc: "Explica paso a paso en hojitas", prompt: "Explícalo paso a paso en hojitas, con una idea por hojita:\n\n{texto}" },
      { name: "esquema", desc: "Esquema o árbol de ideas", prompt: "Haz un esquema visual (árbol o mapa mental) con las ideas principales de esto:\n\n{texto}" }
    ]
  },
  { id: "panel-notas", name: "Notas rápidas", description: "Un panel al lado del chat para apuntar cosas. Se guarda en este dispositivo.", kind: "panel", builtIn: true, enabled: true, panel: "notas" },
  { id: "panel-pomodoro", name: "Pomodoro", description: "Temporizador de 25 minutos de trabajo y 5 de descanso, con aviso al terminar.", kind: "panel", builtIn: true, enabled: true, panel: "pomodoro" },
  { id: "panel-tareas", name: "Tareas", description: "Lista de pendientes al lado del chat. Se guarda en este dispositivo.", kind: "panel", builtIn: true, enabled: true, panel: "tareas" },
  { id: "barra-estado", name: "Barra de estado", description: "Debajo del cuadro de texto: palabras, caracteres, modelo y hora.", kind: "barra", builtIn: true, enabled: true },
  { id: "aviso-descanso", name: "Aviso de descanso", description: "Cada 50 minutos te recuerda pararte, estirarte y tomar agua.", kind: "aviso", builtIn: true, enabled: true, notice: { text: "Llevas un buen rato aquí. Párate, estírate y toma agua.", everyMin: 50 } },
  { id: "ajuste-compacto", name: "Modo compacto", description: "Mensajes más juntos y letra un poco más pequeña: ves más en la pantalla.", kind: "ajuste", builtIn: true, enabled: true, tweak: "compacto" },
  { id: "ajuste-lectura", name: "Lectura fácil", description: "Más espacio entre letras y líneas para leer con menos esfuerzo.", kind: "ajuste", builtIn: true, enabled: true, tweak: "lectura" }
];

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Valida un mod creado o subido por el admin. Solo temas, comandos y avisos. Devuelve null si no sirve. */
export function cleanMod(raw: unknown): MonMod | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 40).toLowerCase(); const name = str(r.name, 40);
  if (!ID_RE.test(id) || !name || BUILTIN_MODS.some(b => b.id === id)) return null;
  const base = { id, name, description: str(r.description, 200), builtIn: false, enabled: r.enabled !== false };
  if (r.kind === "tema") {
    const t = r.theme as { scheme?: unknown; vars?: Record<string, unknown> } | undefined;
    const vars: Record<string, string> = Object.fromEntries(THEME_VARS.filter(k => isColor(t?.vars?.[k])).map(k => [k, (t!.vars![k] as string).trim()]));
    if (!vars["--bg"] || !vars["--text"] || !vars["--accent"]) return null;
    // Lo que falte se completa con los colores básicos para que nada quede con el tema anterior.
    vars["--bg2"] ??= vars["--bg"]; vars["--input"] ??= vars["--bg2"]; vars["--panel"] ??= vars["--bg2"]; vars["--panel2"] ??= vars["--panel"];
    vars["--muted"] ??= vars["--text"]; vars["--accent2"] ??= vars["--accent"]; vars["--accent3"] ??= vars["--accent2"];
    return { ...base, kind: "tema", theme: { scheme: t?.scheme === "light" ? "light" : "dark", vars } };
  }
  if (r.kind === "comando") {
    const seen = new Set<string>();
    const commands = (Array.isArray(r.commands) ? r.commands : []).slice(0, 8).map(c => {
      const o = (c ?? {}) as Record<string, unknown>;
      const cname = str(o.name, 20).toLowerCase().replace(/^\//, "");
      const prompt = str(o.prompt, 1500);
      if (!CMD_RE.test(cname) || RESERVED.has(cname) || seen.has(cname) || !prompt) return null;
      seen.add(cname);
      return { name: cname, desc: str(o.desc, 80) || name, prompt };
    }).filter((c): c is ModCommand => !!c);
    return commands.length ? { ...base, kind: "comando", commands } : null;
  }
  if (r.kind === "aviso") {
    const n = (r.notice ?? {}) as Record<string, unknown>;
    const text = str(n.text, 140); const every = Math.round(Number(n.everyMin));
    if (!text || !(every >= 5 && every <= 240)) return null;
    return { ...base, kind: "aviso", notice: { text, everyMin: every } };
  }
  return null;
}

export interface ModsConfig { custom: MonMod[]; disabled: string[] }
/** Lo que guarda el admin en config/public.mods: sus mods y los que trae Mon IA que apagó. */
export function cleanModsConfig(raw: unknown): ModsConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as { custom?: unknown; disabled?: unknown };
  const custom: MonMod[] = []; const ids = new Set<string>(); const names = new Set(BUILTIN_MODS.flatMap(b => b.commands?.map(c => c.name) ?? []));
  for (const m of (Array.isArray(r.custom) ? r.custom : []).slice(0, 40)) {
    const c = cleanMod(m);
    if (!c || ids.has(c.id)) continue;
    if (c.commands) { c.commands = c.commands.filter(x => !names.has(x.name)); if (!c.commands.length) continue; c.commands.forEach(x => names.add(x.name)); }
    ids.add(c.id); custom.push(c);
  }
  const disabled = (Array.isArray(r.disabled) ? r.disabled : []).filter((x): x is string => typeof x === "string" && BUILTIN_MODS.some(b => b.id === x));
  return { custom, disabled };
}

/** Catálogo que ve la gente: los de Mon IA que el admin no apagó y los suyos que están disponibles. */
export function modCatalog(cfg: ModsConfig): MonMod[] {
  return [...BUILTIN_MODS.filter(b => !cfg.disabled.includes(b.id)), ...cfg.custom.filter(c => c.enabled)];
}

/** Al encender un tema se apagan los otros temas (solo uno a la vez). */
export function toggleMod(on: string[], id: string, catalog: MonMod[]): string[] {
  if (on.includes(id)) return on.filter(x => x !== id);
  const mod = catalog.find(m => m.id === id);
  if (!mod) return on;
  const themes = new Set(catalog.filter(m => m.kind === "tema").map(m => m.id));
  return [...(mod.kind === "tema" ? on.filter(x => !themes.has(x)) : on), id];
}

/** «/resume hola» con un mod de comandos → el mensaje que se manda a la IA. Sin texto usa la última respuesta. */
export function expandModCommand(cmd: ModCommand, arg: string, lastReply: string): string {
  const texto = arg.trim() || lastReply.trim().slice(0, 6000);
  if (!texto && cmd.prompt.includes("{texto}")) throw new Error(`Escribe el texto después de /${cmd.name}. Ejemplo: /${cmd.name} la fotosíntesis`);
  return cmd.prompt.includes("{texto}") ? cmd.prompt.split("{texto}").join(texto) : `${cmd.prompt}\n\n${texto}`.trim();
}

/** Palabras y caracteres del texto que escribes (barra de estado). */
export function countText(t: string): { words: number; chars: number } {
  const s = t.trim();
  return { words: s ? s.split(/\s+/).length : 0, chars: t.length };
}

