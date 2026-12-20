// Mon Voz Total: lo que dices en el modo voz puede manejar todo Mon IA (abrir apartados, chats, ajustes, crear
// imágenes, cámara…). Las órdenes se reconocen aquí, en el dispositivo: no gastan mensajes y responden al instante.
// Si una frase no es una orden clara, va al chat como siempre (preguntas, ideas, «recuerda que…»).

export type VoiceTab = "chat" | "code" | "pics" | "stickys" | "videos" | "music" | "model3d" | "settings" | "plans" | "connectors" | "games"
  | "monGames" | "pubs" | "mods" | "monlearns" | "sandbox" | "flow" | "spaces" | "store" | "pulse" | "lab" | "terminal" | "arduino" | "ads" | "siteai" | "study" | "notes" | "dive";
export type CreateTab = "pics" | "code" | "stickys" | "model3d" | "videos" | "music" | "study";

export type VoiceCmd =
  | { kind: "tab"; tab: VoiceTab }
  | { kind: "new" }
  | { kind: "temp"; on: boolean }
  | { kind: "duet" }
  | { kind: "routine"; text: string }
  | { kind: "theme"; value: "light" | "dark" | "system" }
  | { kind: "model"; name: string }
  | { kind: "effort"; value: "bajo" | "medio" | "alto" | "maximo" }
  | { kind: "font"; value: "normal" | "grande" }
  | { kind: "fullscreen" }
  | { kind: "lite"; on: boolean }
  | { kind: "usage" }
  | { kind: "rename"; title: string }
  | { kind: "delete" }
  | { kind: "openChat"; query: string }
  | { kind: "create"; tab: CreateTab; text: string }
  | { kind: "youtubeClipboard"; ask: string }
  | { kind: "memory" }
  | { kind: "palette" }
  | { kind: "handoff" }
  | { kind: "continue" }
  // Las siguientes las resuelve el propio modo voz.
  | { kind: "stop" } | { kind: "exit" } | { kind: "minimize" } | { kind: "expand" } | { kind: "help" } | { kind: "repeat" }
  | { kind: "camera"; on: boolean } | { kind: "flipCamera" } | { kind: "screen"; on: boolean }
  | { kind: "rate"; delta: number } | { kind: "voiceSettings" } | { kind: "wake"; on: boolean };

/** Minúsculas, sin tildes ni signos, y sin muletillas al principio o al final («Mon,», «por favor», «oye»). */
export function normVoice(text: string): string {
  let t = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¿?¡!.,;:"«»“”()]/g, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) {
    const before = t;
    t = t.replace(/^(oye|hey|ok|okay|bueno|a ver|ey|eh)\s+/, "").replace(/^(mon ia|mon|monia)\s+/, "").replace(/^(por favor|porfa|porfavor)\s+/, "")
      .replace(/\s+(por favor|porfa|porfavor|gracias|mon|mon ia)$/, "")
      .replace(/^(?:me |tu )?(?:puedes|podrias|quiero que|necesito que|me gustaria que|quisiera que)\s+/, "").trim();
    if (t === before) break;
  }
  // «crear una imagen…», «abrir Mon Code…»: se entienden igual que «crea», «abre».
  const INF: Record<string, string> = { crear: "crea", crearme: "creame", hacer: "haz", hacerme: "hazme", generar: "genera", generarme: "generame", dibujar: "dibuja", dibujarme: "dibujame",
    pintar: "pinta", pintarme: "pintame", abrir: "abre", abrirme: "abreme", programar: "programa", programarme: "programame", mostrar: "muestra", mostrarme: "muestrame", poner: "pon", ponerme: "ponme", cambiar: "cambia", recordarme: "recuerdame", disenar: "disena" };
  const first = t.split(" ")[0];
  if (INF[first]) t = INF[first] + t.slice(first.length);
  return t;
}

/** Nombres con los que la gente llama a cada apartado (ya normalizados). */
const TAB_NAMES: [VoiceTab, string[]][] = [
  ["chat", ["chat", "el chat", "conversacion", "inicio", "chats"]],
  ["code", ["mon code", "moncode", "code", "codigo", "programar", "el editor", "editor de codigo"]],
  ["pics", ["mon pics", "monpics", "pics", "imagenes", "crear imagenes", "fotos", "dibujos"]],
  ["stickys", ["mon stickys", "stickys", "stickers", "pegatinas"]],
  ["videos", ["mon videos", "videos", "crear videos"]],
  ["music", ["mon musica", "musica", "canciones", "crear musica"]],
  ["model3d", ["mon 3d", "mon tres d", "3d", "tres d", "modelos 3d", "modelos tres d"]],
  ["settings", ["configuracion", "ajustes", "opciones", "preferencias", "la configuracion"]],
  ["plans", ["planes", "mi plan", "suscripcion", "precios"]],
  ["connectors", ["conectores", "conexiones", "mis conectores", "mis apps conectadas"]],
  ["monGames", ["mon games", "mongames"]],
  ["games", ["juegos", "juegos del clan", "los juegos"]],
  ["pubs", ["publicaciones", "mis publicaciones"]],
  ["mods", ["mods", "los mods"]],
  ["monlearns", ["monlearns", "mon learns", "habilidades"]],
  ["sandbox", ["sandbox", "ias personalizadas", "mis ias", "crear una ia"]],
  ["flow", ["mon flow", "flow", "mapa de conocimiento", "mi mapa"]],
  ["spaces", ["espacios", "espacios compartidos", "mis espacios"]],
  ["store", ["tienda", "tienda mon", "extensiones"]],
  ["pulse", ["mon pulse", "pulse", "noticias", "actualidad"]],
  ["lab", ["open lab", "mon open lab", "laboratorio"]],
  ["terminal", ["terminal", "la terminal", "terminal local"]],
  ["arduino", ["arduino", "arduino local"]],
  ["ads", ["anuncios", "mis anuncios"]],
  ["siteai", ["ia en tu pagina", "ia en mi pagina", "ia para mi pagina", "ia en tu pagina web", "ia para mi pagina web"]],
  ["study", ["mon estudio", "estudio", "modo estudio", "estudiar"]],
  ["notes", ["notas de voz", "mon notas", "notas", "reuniones", "grabadora", "mis notas de voz"]],
  ["dive", ["mon dive", "mon chrome", "mon dive y chrome", "apartado de mon dive", "descargas", "mis descargas"]]
];
const TAB_BY_NAME = new Map<string, VoiceTab>(TAB_NAMES.flatMap(([tab, names]) => names.map(n => [n, tab] as [string, VoiceTab])));

const OPEN = "(?:abre(?:me)?|abrir|abri|ve a|vete a|ir a|vamos a|llevame a|lleva(?:me)? a|muestrame|muestra|ensename|entra a|entra en|entrar a|pon(?:me)?|cambia a|pasa(?:me)? a|quiero ir a|regresa a|vuelve a|regresame a|ensena(?:me)?)";
const ARTICLE = "(?:(?:el|la|los|las|mi|mis|al|a la|a el)\\s+)?(?:(?:apartado|seccion|pestana|pantalla|parte|modo)\\s+(?:de\\s+)?)?";

function tabFrom(rest: string): VoiceTab | null {
  const r = rest.replace(/^(?:el|la|los|las|mi|mis|al)\s+/, "").replace(/^(?:apartado|seccion|pestana|pantalla|parte)\s+(?:de\s+)?/, "").trim();
  return TAB_BY_NAME.get(r) ?? TAB_BY_NAME.get(rest.trim()) ?? null;
}

const CAP = (s: string) => s.trim().replace(/\s+/g, " ");

/** Reconoce una orden para la app. null = no es una orden: se manda al chat. */
export function parseVoiceCommand(raw: string): VoiceCmd | null {
  const t = normVoice(raw);
  if (!t || t.length > 260) return null;
  const words = t.split(" ").length;
  const short = words <= 9;
  // El texto original sin la muletilla del principio (para crear cosas con las palabras de la persona).
  const original = raw.trim().replace(/^\s*(?:oye|hey|ok|okay)[,\s]+/i, "").replace(/^\s*mon(?:\s*ia)?[,\s]+/i, "").trim();

  // ── El modo voz ──
  if (short && /^(?:para|parale|detente|callate|silencio|alto|stop|basta|espera|ya esta bien|deja de hablar)(?: ya| de hablar| un momento)?$/.test(t)) return { kind: "stop" };
  if (short && /^(?:sal|salir|salte|cierra|cerrar|termina|terminar|cuelga|colgar)(?: (?:del|el|la) (?:modo voz|modo de voz|llamada|voz))?$|^(?:adios|chao|hasta luego|nos vemos)(?: mon)?$/.test(t)) return { kind: "exit" };
  if (short && /^(?:minimiza(?:te)?|achica(?:te)?|hazte (?:pequena|chiquita)|ocultate|pon(?:te)? en pequeno|modo (?:mini|pequeno|flotante))$/.test(t)) return { kind: "minimize" };
  if (short && /^(?:agranda(?:te)?|maximiza(?:te)?|vuelve a la pantalla (?:de voz|completa de voz)|abre el modo voz|modo voz|pantalla de voz)$/.test(t)) return { kind: "expand" };
  if (short && /^(?:que (?:puedo|le puedo) (?:decir|pedir)(?:te)?|que ordenes (?:hay|entiendes)|comandos de voz|ayuda(?: con la voz)?|que puedes hacer(?: en la app| con la voz)?|que sabes hacer con la voz)$/.test(t)) return { kind: "help" };
  if (short && /^(?:repite(?:lo|me)?|repitelo otra vez|que dijiste|otra vez|lee(?:me)? (?:la ultima respuesta|lo ultimo|eso otra vez))$/.test(t)) return { kind: "repeat" };
  if (short && /^(?:habla(?:me)?|lee) (?:un poco )?(?:mas )?(?:rapido|deprisa)$/.test(t)) return { kind: "rate", delta: 0.15 };
  if (short && /^(?:habla(?:me)?|lee) (?:un poco )?(?:mas )?(?:lento|despacio|pausado)$/.test(t)) return { kind: "rate", delta: -0.15 };
  if (short && /^(?:cambia (?:la|tu) voz|ajustes de (?:la )?voz|configura(?:r)? (?:la|tu) voz|elige otra voz)$/.test(t)) return { kind: "voiceSettings" };
  if (short && /^(?:abre|enciende|activa|usa|pon|prende|muestra)(?:me)? (?:la )?camara(?: trasera| frontal)?$|^(?:mira|ve|observa) (?:esto|lo que te (?:muestro|enseno)|aqui)$|^(?:te muestro algo|quiero mostrarte algo)$/.test(t)) return { kind: "camera", on: true };
  if (short && /^(?:apaga|cierra|quita|desactiva|deten) (?:la )?camara$|^deja de (?:ver|mirar)$/.test(t)) return { kind: "camera", on: false };
  if (short && /^(?:cambia|voltea|gira|da vuelta a) (?:la )?camara$|^camara (?:frontal|trasera|de atras|de adelante|de selfie)$/.test(t)) return { kind: "flipCamera" };
  if (short && /^(?:comparte|compartir|ensena|muestra) (?:mi |la |tu )?pantalla$|^mira mi pantalla$/.test(t)) return { kind: "screen", on: true };
  if (short && /^(?:deja de|para de|no) (?:compartir|ver) (?:mi |la )?pantalla$/.test(t)) return { kind: "screen", on: false };
  if (short && /^(?:activa|enciende|pon) (?:el )?oye mon$/.test(t)) return { kind: "wake", on: true };
  if (short && /^(?:desactiva|apaga|quita) (?:el )?oye mon$/.test(t)) return { kind: "wake", on: false };

  // ── Conversaciones ──
  if (short && /^(?:(?:abre|crea|empieza|inicia|haz|comienza|nueva|otra|pon)(?:me)? )?(?:un |una |otra |otro )?(?:nuevo chat|chat nuevo|nueva conversacion|conversacion nueva|otro chat|otra conversacion|nuevo tema)$|^(?:empecemos|empieza|empezar) de (?:nuevo|cero)$|^borron y cuenta nueva$/.test(t)) return { kind: "new" };
  if (short && /^(?:(?:abre|crea|empieza|inicia|activa|pon|usa|entra en|entra a|cambia a)(?:me)? )?(?:un |el |modo )?(?:chat|conversacion) (?:temporal|privad[oa]|incognito|secret[oa])$|^modo incognito$|^(?:activa|pon) (?:el )?modo incognito$/.test(t)) return { kind: "temp", on: true };
  if (short && /^(?:sal|salir|salte|quita|desactiva|apaga|cierra|termina)(?: (?:del|el|de|la))? (?:chat|conversacion|modo) (?:temporal|incognito|privad[oa])$/.test(t)) return { kind: "temp", on: false };
  if (short && /^(?:borra|elimina|quita)(?:r)? (?:este|esta|el|la) (?:chat|conversacion)(?: actual)?$/.test(t)) return { kind: "delete" };
  let m = /^(?:cambia(?:le)? el (?:nombre|titulo) (?:de |a )?(?:este|esta|el|la) (?:chat|conversacion) (?:a|por)|renombra (?:este|esta|el|la) (?:chat|conversacion)(?: como| a)?|ponle (?:de nombre|por nombre|como nombre) a (?:este|esta) (?:chat|conversacion)) (.{2,60})$/.exec(t);
  if (m) return { kind: "rename", title: CAP(original.slice(original.length - m[1].length)) || m[1] };
  m = /^(?:abre|busca|ve a|vuelve a|regresa a|llevame a|encuentra|quiero ver)(?:me)? (?:el |la |mi |mis )?(?:chat|conversacion|charla|platica)(?:s)? (?:de|del|sobre|llamad[oa]|que se llama|acerca de|con el nombre|con el titulo)? ?(.{2,60})$/.exec(t);
  if (m && !/^(?:temporal|nuev[oa]|privad[oa]|incognito)$/.test(m[1])) return { kind: "openChat", query: m[1].replace(/^(?:la |el |los |las )/, "") };
  if (short && /^(?:sigue|continua|continuar|termina la respuesta|sigue escribiendo|completa la respuesta)$/.test(t)) return { kind: "continue" };

  // ── Mon Duet y acciones programadas ──
  if (short && /^(?:(?:abre|habla con|hablar con|llama a|pon|activa|usa|quiero hablar con|pasame a|cambia a)(?:me)? )?(?:a )?(?:mon duet|duet|mi asistente)$/.test(t)) return { kind: "duet" };
  if (/^(?:recuerdame|recordame|avisame|programa(?:me)?|agenda(?:me)?|crea (?:una )?(?:rutina|accion programada|alarma|recordatorio)|pon(?:me)? (?:una )?(?:rutina|alarma|un recordatorio)|cada (?:dia|manana|noche|semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|hora|mes)|todos los (?:dias|lunes|martes|miercoles|jueves|viernes|sabados|domingos)|todas las (?:mananas|noches|tardes|semanas))\b/.test(t)
    && !/^programa(?:me)? (?:una |un )?(?:app|aplicacion|pagina|juego|sitio|web|calculadora|codigo|script|bot)\b/.test(t)) return { kind: "routine", text: original };

  // ── Ajustes ──
  m = /^(?:(?:pon|cambia|activa|usa|quiero)(?:me)? (?:a |el |la )?)?(?:modo|tema) (oscuro|negro|noche|claro|blanco|dia|automatico|del sistema)$/.exec(t);
  if (m) return { kind: "theme", value: /oscuro|negro|noche/.test(m[1]) ? "dark" : /claro|blanco|dia/.test(m[1]) ? "light" : "system" };
  m = /^(?:cambia|pon|usa|elige|selecciona)(?:me)? (?:el )?modelo(?: a| por| de)? (.{1,40})$/.exec(t);
  if (m) return { kind: "model", name: m[1] };
  m = /^(?:(?:pon|cambia|usa|sube|baja)(?:me)? (?:el )?)?esfuerzo(?: a| en)? (bajo|medio|alto|maximo|al maximo)$/.exec(t);
  if (m) return { kind: "effort", value: m[1].replace("al ", "") as "bajo" | "medio" | "alto" | "maximo" };
  if (short && /^(?:pon(?:me)? )?(?:la )?letra (?:mas )?(?:grande|gorda)$|^(?:agranda|aumenta) (?:la )?letra$|^no veo bien la letra$/.test(t)) return { kind: "font", value: "grande" };
  if (short && /^(?:pon(?:me)? )?(?:la )?letra (?:normal|mas pequena|chica|pequena)$|^(?:achica|reduce) (?:la )?letra$/.test(t)) return { kind: "font", value: "normal" };
  if (short && /^(?:pon(?:me)? |activa |entra en |sal de |quita )?(?:la )?pantalla completa$/.test(t)) return { kind: "fullscreen" };
  if (short && /^(?:activa|enciende|pon|usa)(?:me)? (?:el )?(?:mon ligero|modo ligero|modo lite|modo ahorro)$/.test(t)) return { kind: "lite", on: true };
  if (short && /^(?:desactiva|apaga|quita)(?:me)? (?:el )?(?:mon ligero|modo ligero|modo lite|modo ahorro)$/.test(t)) return { kind: "lite", on: false };
  if (short && /^(?:cuantos mensajes me quedan|cuanto (?:uso )?me queda|cuanto he usado|mi uso|como va mi uso|cuantos mensajes llevo)(?: hoy)?$/.test(t)) return { kind: "usage" };
  if (short && /^(?:que sabes de mi|que recuerdas de mi|abre mi memoria|mi memoria|muestrame (?:mi|tu) memoria|ver mi memoria)$/.test(t)) return { kind: "memory" };
  if (/^(?:sigue|seguir|continua|continuar|pasa|pasame|lleva|llevame|manda|abre)(?:la|lo)? (?:esta |la )?(?:conversacion|chat|esto)? ?(?:en|a) (?:mi |el |la |otro |otra )?(?:computadora|compu|pc|laptop|telefono|celular|cel|otro dispositivo|otra pantalla|tablet)$/.test(t)) return { kind: "handoff" };
  if (short && /^(?:abre (?:los )?comandos|abre la paleta(?: de comandos)?|paleta de comandos)$/.test(t)) return { kind: "palette" };

  // ── Crear con los apartados ──
  m = /^(?:resume(?:me)?|explica(?:me)?|mira|ve|analiza|de que trata)(?: el)? (?:video|enlace|link)(?: de youtube)? (?:que (?:copie|tengo copiado)|copiado|del portapapeles)(.*)$/.exec(t);
  if (m) return { kind: "youtubeClipboard", ask: /^(?:explica|analiza)/.test(t) ? "Explícame este video" : /^de que trata/.test(t) ? "¿De qué trata este video?" : "Resúmeme este video" };
  m = /^(?:en mon code|abre mon code y|con mon code)[, ]*(.{4,})$/.exec(t);
  if (m) return { kind: "create", tab: "code", text: tail(original, m[1]) };
  m = /^(?:programa(?:me)?|codifica(?:me)?) (.{4,})$/.exec(t);
  if (m) return { kind: "create", tab: "code", text: tail(original, m[0]) };
  m = /^(?:crea(?:me)?|haz(?:me)?|genera(?:me)?|dibuja(?:me)?|pinta(?:me)?|disena(?:me)?|quiero) (?:una |un |unas |unos )?(?:imagen(?:es)?|foto(?:s)?|dibujo(?:s)?|ilustracion(?:es)?|fondo(?:s)? de pantalla|wallpaper|retrato|logo|poster)(?: de| con| que sea| donde)? (.{3,})$/.exec(t);
  if (m) return { kind: "create", tab: "pics", text: tail(original, m[1]) };
  m = /^(?:dibuja(?:me)?|pinta(?:me)?) (.{3,})$/.exec(t);
  if (m) return { kind: "create", tab: "pics", text: tail(original, m[1]) };
  m = /^(?:crea(?:me)?|haz(?:me)?|genera(?:me)?|disena(?:me)?) (?:un |una |unos |unas )?(?:sticker(?:s)?|pegatina(?:s)?|stickys?)(?: de| con)? (.{3,})$/.exec(t);
  if (m) return { kind: "create", tab: "stickys", text: tail(original, m[1]) };
  m = /^(?:crea(?:me)?|haz(?:me)?|genera(?:me)?|modela(?:me)?) (?:un |una )?(?:modelo|objeto|figura)? ?(?:3d|tres d|en 3d|en tres d)(?: de| con)? (.{3,})$/.exec(t);
  if (m) return { kind: "create", tab: "model3d", text: tail(original, m[1]) };
  m = /^(?:crea(?:me)?|haz(?:me)?|genera(?:me)?) (?:un |una )?(?:video|clip|animacion)(?: corto)?(?: de| con| sobre| donde)? (.{3,})$/.exec(t);
  if (m) return { kind: "create", tab: "videos", text: tail(original, m[1]) };
  m = /^(?:crea(?:me)?|haz(?:me)?|genera(?:me)?|compon(?:me)?) (?:una |un )?(?:cancion|musica|melodia|beat|pista)(?: de| con| sobre| para)? (.{3,})$/.exec(t);
  if (m) return { kind: "create", tab: "music", text: tail(original, m[1]) };

  // ── Abrir apartados ──
  m = new RegExp(`^${OPEN} ${ARTICLE}(.{2,40})$`).exec(t);
  if (m) { const tab = tabFrom(m[1]); if (tab) return { kind: "tab", tab }; }
  if (short) { const tab = TAB_BY_NAME.get(t); if (tab && words <= 3 && tab !== "chat") return { kind: "tab", tab }; }
  return null;
}

/** El final del texto original que corresponde a lo reconocido (conserva mayúsculas y tildes de la persona). */
function tail(original: string, normalizedPart: string): string {
  const n = normalizedPart.trim().split(" ").length;
  const words = original.replace(/[¿?¡!]/g, "").trim().split(/\s+/);
  return CAP(words.slice(Math.max(0, words.length - n)).join(" ")).replace(/[.,;:]+$/, "") || normalizedPart;
}

/** Ejemplos que el modo voz muestra y lee cuando preguntas «¿qué puedo decir?». */
export const VOICE_HELP: { group: string; items: string[] }[] = [
  { group: "Moverte por Mon IA", items: ["Abre Mon Code", "Ve a configuración", "Abre Mon Pics", "Nuevo chat", "Abre el chat de recetas", "Minimízate"] },
  { group: "Crear", items: ["Crea una imagen de un conejito astronauta", "En Mon Code haz una calculadora", "Hazme un sticker de un gato", "Abre Mon Estudio"] },
  { group: "Ver contigo", items: ["Abre la cámara", "Cambia la cámara", "Comparte mi pantalla (en computadora)", "Resume el video que copié"] },
  { group: "Organizar", items: ["Recuérdame todos los días a las 8 revisar mis tareas", "Chat temporal", "¿Qué sabes de mí?", "Notas de voz"] },
  { group: "Ajustes", items: ["Modo oscuro", "Letra grande", "Esfuerzo alto", "Habla más despacio", "¿Cuántos mensajes me quedan?"] },
  { group: "La voz", items: ["Para", "Repite", "Sigue", "Sal del modo voz"] }
];
export const VOICE_HELP_SPOKEN = "Puedes pedirme cosas como: abre Mon Code, nuevo chat, crea una imagen de un conejito, abre la cámara, recuérdame todos los días a las 8 revisar mis tareas, chat temporal, modo oscuro o minimízate. Y si no es una orden, simplemente pregúntame lo que quieras.";

// ───── Pedidos para otros apartados (el apartado los toma al abrirse) ─────
export interface Prefill { tab: CreateTab; text: string; run: boolean; at: number }
let pending: Prefill | null = null;
export function requestPrefill(tab: CreateTab, text: string, run: boolean) {
  pending = { tab, text, run, at: Date.now() };
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mon:prefill", { detail: pending }));
}
/** Toma el pedido pendiente para ese apartado (solo si es reciente: 2 minutos). */
export function takePrefill(tab: CreateTab): Prefill | null {
  if (!pending || pending.tab !== tab || Date.now() - pending.at > 120_000) return null;
  const p = pending; pending = null; return p;
}
export function peekPrefill(tab: CreateTab): boolean { return !!pending && pending.tab === tab && Date.now() - pending.at <= 120_000; }

/** Busca la conversación cuyo título se parece más a lo dicho. */
export function bestChatMatch<T extends { id: string; title?: string }>(chats: T[], query: string): T | null {
  const q = normVoice(query).split(" ").filter(w => w.length > 2 && !["del", "las", "los", "que", "con", "una", "uno", "para", "sobre"].includes(w));
  if (!q.length) return null;
  let best: T | null = null; let score = 0;
  for (const c of chats) {
    const title = normVoice(c.title ?? "");
    const s = q.reduce((n, w) => n + (title.includes(w) ? 1 : 0), 0) / q.length;
    if (s > score) { score = s; best = c; }
  }
  return score >= 0.5 ? best : null;
}
/** Compara nombres de modelos dichos en voz alta («mon seis punto ocho code» → Mon-6.8-Code). */
export function matchModel(models: string[], said: string): string | null {
  const nums: Record<string, string> = { cero: "0", uno: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6", siete: "7", ocho: "8", nueve: "9", punto: "." };
  const sq = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-_]/g, " ").split(/\s+/).map(w => nums[w] ?? w).join("").replace(/[^a-z0-9.]/g, "");
  const want = sq(said); if (!want) return null;
  return models.find(m => sq(m) === want) ?? models.find(m => sq(m).startsWith(want)) ?? models.find(m => sq(m).includes(want)) ?? null;
}
