// Comandos con «/» (como los de Claude Code): se ejecutan en el dispositivo y NUNCA se envían a la IA,
// así que no cambian su memoria ni lo que piensa.
export interface CommandDef { name: string; args?: string[]; argHint?: string; desc: string; group: "Chat" | "Ajustes" | "Ir a" | "Ayuda" }
export const COMMANDS: CommandDef[] = [
  { name: "nuevo", desc: "Empieza una conversación nueva", group: "Chat" },
  { name: "modelo", argHint: "nombre", desc: "Cambia el modelo Mon", group: "Chat" },
  { name: "esfuerzo", args: ["bajo", "medio", "alto", "maximo"], desc: "Cambia cuánto piensa la IA", group: "Chat" },
  { name: "copiar", desc: "Copia la última respuesta", group: "Chat" },
  { name: "exportar", desc: "Descarga esta conversación (.md)", group: "Chat" },
  { name: "renombrar", argHint: "título", desc: "Cambia el título de esta conversación", group: "Chat" },
  { name: "borrar", desc: "Borra esta conversación", group: "Chat" },
  { name: "learn", desc: "Escribe //learn// para enseñar algo a la enciclopedia", group: "Chat" },
  { name: "investigar", argHint: "tema", desc: "Busca en internet, contrasta fuentes y hace un informe con citas (gasta 3 mensajes)", group: "Chat" },
  { name: "judge", argHint: "tu idea", desc: "5 Mons opinan y un juez da el veredicto (gasta 6 mensajes)", group: "Chat" },
  { name: "uso", desc: "Muestra cuántos mensajes te quedan", group: "Chat" },
  { name: "secreto", desc: "Guarda un secreto con contraseña (no pasa por la IA)", group: "Chat" },
  { name: "secretos", desc: "Abre tus secretos guardados (pide la contraseña)", group: "Chat" },
  { name: "tema", args: ["claro", "oscuro", "auto"], desc: "Modo claro, oscuro o automático", group: "Ajustes" },
  { name: "color", args: ["mon", "cian", "violeta", "verde", "rosa", "naranja"], desc: "Color de la app", group: "Ajustes" },
  { name: "pelaje", args: ["blanco", "beige", "chocolate"], desc: "Pelaje de los conejitos", group: "Ajustes" },
  { name: "letra", args: ["normal", "grande"], desc: "Tamaño de letra", group: "Ajustes" },
  { name: "diseno", args: ["clasico", "moderno", "suave", "aurora", "terminal"], desc: "Cambia el diseño de la app", group: "Ajustes" },
  { name: "fondo", args: ["futurista", "liso"], desc: "Fondo de la app", group: "Ajustes" },
  { name: "pantalla", desc: "Pantalla completa (activar/desactivar)", group: "Ajustes" },
  { name: "navegador", desc: "Abre el navegador de Mon (busca, abre páginas y te cuenta lo que vio)", group: "Ir a" },
  { name: "terminal", desc: "Abre la terminal local compartida de Mon IA", group: "Ir a" },
  { name: "code", desc: "Abre Mon Code", group: "Ir a" },
  { name: "pics", desc: "Abre Mon Pics", group: "Ir a" },
  { name: "sandbox", desc: "Abre el Sandbox de IA (tus IA propias)", group: "Ir a" },
  { name: "stickys", desc: "Abre Mon Stickys", group: "Ir a" },
  { name: "juegos", desc: "Abre los juegos del clan", group: "Ir a" },
  { name: "planes", desc: "Abre los planes", group: "Ir a" },
  { name: "config", desc: "Abre la configuración", group: "Ir a" },
  { name: "ayuda", desc: "Lista de comandos", group: "Ayuda" }
];
export interface ParsedCommand { name: string; arg: string; def?: CommandDef }
/** «/esfuerzo alto» → { name: "esfuerzo", arg: "alto" }. «//learn//» no es un comando (es para la enciclopedia). */
export function parseCommand(text: string): ParsedCommand | null {
  const m = /^\/([a-záéíóúñ]+)(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!m || text.trim().startsWith("//")) return null;
  const name = m[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return { name, arg: (m[2] ?? "").trim(), def: COMMANDS.find(c => c.name === name) };
}
/** Sugerencias mientras escribes «/…» (nombre o argumento). */
export function suggest(text: string, extraArgs: Record<string, string[]> = {}): { label: string; insert: string; desc: string }[] {
  if (!text.startsWith("/") || text.startsWith("//") || text.includes("\n")) return [];
  const [head, ...rest] = text.slice(1).split(" ");
  if (!rest.length) return COMMANDS.filter(c => c.name.startsWith(head.toLowerCase()))
    .map(c => ({ label: `/${c.name}${c.args || c.argHint ? ` ${c.argHint ? `<${c.argHint}>` : c.args!.join("|")}` : ""}`, insert: `/${c.name}${c.args || c.argHint ? " " : ""}`, desc: c.desc }));
  const def = COMMANDS.find(c => c.name === head.toLowerCase());
  const opts = def ? (def.args ?? extraArgs[def.name] ?? []) : [];
  const typed = rest.join(" ").toLowerCase();
  return opts.filter(o => o.toLowerCase().startsWith(typed) && o.toLowerCase() !== typed).map(o => ({ label: `/${def!.name} ${o}`, insert: `/${def!.name} ${o}`, desc: def!.desc }));
}
