// Ajustes en vivo (config/public, visible para todos) y catálogo de claves que se pueden guardar en el panel.
// Lógica pura: sin Firebase, para poder probarla.
import { normalizeCustomModels, type CustomMonModel } from "./plans.js";

export interface SpecialInteraction {
  id: string; enabled: boolean; trigger: string; match: "contains" | "question" | "starts";
  title: string; note: string; appearance: "card" | "sticky" | "paper"; imagePosition: "top" | "side"; imageUrl: string; audioUrl: string; videoUrl: string; audioFadeInMs: number; audioFadeOutMs: number; videoFadeInMs: number; videoFadeOutMs: number;
  buttons: { label: string; prompt: string }[];
}
export interface PublicConfig {
  announcement: { active: boolean; text: string; level: "info" | "warn" | "ok" };
  maintenance: { active: boolean; message: string };
  suggestions: { label: string; prompt: string }[];
  interactions: SpecialInteraction[];
  imageLibrary: { id: string; name: string; url: string; description?: string; subject?: string }[];
  images: { enabled: boolean; stickys: boolean; perDayGlobal: number; defaultModel: "Mon-2.4-Picture" | "Mon-2.4-Picture-Edit"; promptGuidance: string };
  guests: { enabled: boolean; messages: number; ipPerDay: number };
  code: { agent: boolean; instructions: string };
  apps: { publish: boolean; /** IA dentro de las apps y juegos de Mon Code (window.MonIA). */ ai: boolean };
  /** Modo demostración (presentation.guestFull con la presentación activa): los invitados usan todo con límites propios. */
  demo: { enabled: boolean; plan: "pro" | "coding" | "max"; messages: number; images: number; perDay: number };
  /** Modelos Mon creados por el dueño en el panel (nombre comercial, descripción y plan desde el que se usan). */
  customModels: CustomMonModel[];
}
export const DEFAULT_CONFIG: PublicConfig = {
  announcement: { active: false, text: "", level: "info" },
  maintenance: { active: false, message: "Estamos mejorando Mon IA. Vuelve en unos minutos." },
  suggestions: [],
  interactions: [],
  imageLibrary: [],
  images: { enabled: true, stickys: true, perDayGlobal: 150, defaultModel: "Mon-2.4-Picture", promptGuidance: "" },
  guests: { enabled: true, messages: 15, ipPerDay: 30 },
  code: { agent: true, instructions: "" },
  apps: { publish: true, ai: true },
  demo: { enabled: false, plan: "max", messages: 40, images: 5, perDay: 1500 },
  customModels: []
};
const num = (v: unknown, def: number, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def; };
const bool = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);
const text = (v: unknown, def: string, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : def);

/** Mezcla lo guardado con los valores por defecto y lo valida (nunca confía en el documento). */
export function normalizeConfig(raw: unknown, env: Partial<Record<string, string | undefined>> = {}): PublicConfig {
  const r = (raw ?? {}) as Record<string, Record<string, unknown> | unknown[] | undefined>;
  const o = <T extends object>(k: string) => ((r[k] && !Array.isArray(r[k]) ? r[k] : {}) as Record<string, unknown>) as T & Record<string, unknown>;
  const D = DEFAULT_CONFIG;
  const a = o<object>("announcement"), m = o<object>("maintenance"), i = o<object>("images"), g = o<object>("guests"), c = o<object>("code"), p = o<object>("apps"), pr = o<object>("presentation");
  return {
    announcement: { active: bool(a.active, false), text: text(a.text, "", 300), level: (["info", "warn", "ok"] as const).includes(a.level as "info") ? (a.level as "info") : "info" },
    maintenance: { active: bool(m.active, false), message: text(m.message, D.maintenance.message, 300) || D.maintenance.message },
    suggestions: (Array.isArray(r.suggestions) ? r.suggestions : []).map(s => ({ label: text((s as Record<string, unknown>)?.label, "", 60), prompt: text((s as Record<string, unknown>)?.prompt, "", 400) })).filter(s => s.label && s.prompt).slice(0, 6),
    imageLibrary: (Array.isArray(r.imageLibrary) ? r.imageLibrary : []).slice(0, 100).map(v => { const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>; const url = text(x.url, "", 1000); return { id: text(x.id, "", 80), name: text(x.name, "Imagen", 100), url: /^https:\/\//i.test(url) ? url : "", ...(text(x.description, "", 300) ? { description: text(x.description, "", 300) } : {}), ...(text(x.subject, "", 100) ? { subject: text(x.subject, "", 100) } : {}) }; }).filter(x => x.id && x.url),
    interactions: (Array.isArray(r.interactions) ? r.interactions : []).slice(0, 20).map((v, n) => {
      const x = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const buttons = Array.isArray(x.buttons) ? x.buttons.slice(0, 4).map(b => { const z = (b && typeof b === "object" ? b : {}) as Record<string, unknown>; return { label: text(z.label, "", 40), prompt: text(z.prompt, "", 300) }; }).filter(b => b.label && b.prompt) : [];
      return { id: text(x.id, `interaction-${n}`, 60), enabled: bool(x.enabled, true), trigger: text(x.trigger, "", 120), match: (x.match === "question" || x.match === "starts" ? x.match : "contains") as SpecialInteraction["match"], title: text(x.title, "", 100), note: text(x.note, "", 1000), appearance: (x.appearance === "sticky" || x.appearance === "paper" ? x.appearance : "card") as SpecialInteraction["appearance"], imagePosition: (x.imagePosition === "side" ? "side" : "top") as SpecialInteraction["imagePosition"], imageUrl: text(x.imageUrl, "", 1000), audioUrl: text(x.audioUrl, "", 1000), videoUrl: text(x.videoUrl, "", 1000), audioFadeInMs: num(x.audioFadeInMs, 0, 0, 30000), audioFadeOutMs: num(x.audioFadeOutMs, 0, 0, 30000), videoFadeInMs: num(x.videoFadeInMs, 0, 0, 30000), videoFadeOutMs: num(x.videoFadeOutMs, 0, 0, 30000),  buttons };
    }).filter(x => x.trigger),
    images: { enabled: bool(i.enabled, true), stickys: bool(i.stickys, true), perDayGlobal: num(i.perDayGlobal, Number(env.MON_IMAGES_PER_DAY ?? D.images.perDayGlobal), 0, 5000), defaultModel: i.defaultModel === "Mon-2.4-Picture-Edit" ? "Mon-2.4-Picture-Edit" : "Mon-2.4-Picture", promptGuidance: text(i.promptGuidance, "", 1200) },
    guests: { enabled: bool(g.enabled, true), messages: num(g.messages, Number(env.MON_GUEST_MESSAGES ?? D.guests.messages), 0, 200), ipPerDay: num(g.ipPerDay, Number(env.MON_GUEST_IP_PER_DAY ?? D.guests.ipPerDay), 0, 2000) },
    code: { agent: bool(c.agent, true), instructions: text(c.instructions, "", 3000) },
    apps: { publish: bool(p.publish, true), ai: bool(p.ai, true) },
    demo: {
      enabled: bool(pr.active, false) && bool(pr.guestFull, false),
      plan: (["pro", "coding", "max"] as const).includes(pr.guestPlan as "max") ? (pr.guestPlan as "max") : D.demo.plan,
      messages: num(pr.guestMessages, D.demo.messages, 1, 500), images: num(pr.guestImages, D.demo.images, 0, 50), perDay: num(pr.guestPerDay, D.demo.perDay, 10, 20000)
    },
    customModels: normalizeCustomModels(r.customModels)
  };
}

/** Claves que se pueden guardar desde el panel (además de en Vercel). Las de Firebase y el UID de creador NO: son la raíz de la seguridad. */
export const PANEL_SECRETS: { name: string; label: string; help: string; url: string; steps?: string[] }[] = [
  { name: "GEMINI_API_KEY", label: "Google Gemini", help: "La IA principal (texto e imágenes que se analizan).", url: "https://aistudio.google.com/apikey", steps: ["Entra a Google AI Studio con tu cuenta de Google.", "Pulsa «Create API key» (Crear clave de API) y elige un proyecto o crea uno nuevo.", "Copia la clave (empieza con «AIza») y pégala aquí. Tiene nivel gratuito; también hace que el chat vea videos, audios y PDF."] },
  { name: "MISTRAL_API_KEY", label: "Mistral AI", help: "API de modelos de Mistral AI; revisa sus cuotas y condiciones antes de activarla.", url: "https://console.mistral.ai/api-keys", steps: ["Crea tu cuenta en la consola de Mistral AI.", "En «API Keys» pulsa «Create new key».", "Copia la clave y pégala aquí (solo se muestra una vez)."] },
  { name: "GROQ_API_KEY", label: "Groq", help: "Proveedor extra gratuito, muy rápido.", url: "https://console.groq.com/keys", steps: ["Entra a la consola de Groq con Google o tu correo.", "Ve a «API Keys» y pulsa «Create API Key».", "Ponle un nombre, copia la clave (empieza con «gsk_») y pégala aquí. También activa el dictado por voz."] },
  { name: "CEREBRAS_API_KEY", label: "Cerebras", help: "Prueba con 5 USD de crédito (no es gratis para siempre); cuando se acabe, Mon IA lo bloquea solo sin cobrar.", url: "https://cloud.cerebras.ai", steps: ["Crea tu cuenta en Cerebras Cloud.", "Abre «API Keys» en el menú y genera una clave.", "Cópiala y pégala aquí."] },
  { name: "SAMBANOVA_API_KEY", label: "SambaNova", help: "Desde agosto de 2026 ya no tiene nivel gratis (pide comprar créditos): no hace falta ponerla.", url: "https://cloud.sambanova.ai", steps: ["Crea tu cuenta en SambaNova Cloud.", "Abre «APIs» o «API Keys» y genera una clave.", "Cópiala y pégala aquí."] },
  { name: "OPENROUTER_API_KEY", label: "OpenRouter", help: "Solo se usan sus modelos «:free».", url: "https://openrouter.ai/keys", steps: ["Crea tu cuenta en OpenRouter.", "Ve a «Keys» y pulsa «Create Key».", "Copia la clave (empieza con «sk-or-») y pégala aquí. Mon IA solo usa sus modelos gratuitos."] },
  { name: "ZAI_API_KEY", label: "Z.ai (GLM Flash gratis)", help: "Modelos GLM-4.7-Flash, GLM-4.5-Flash y GLM-4.6V-Flash (ve imágenes), gratis y sin tarjeta. Mon IA solo usa esos tres.", url: "https://z.ai/manage-apikey/apikey-list", steps: ["Crea tu cuenta en z.ai (con Google o tu correo).", "Abre «API Keys» y pulsa «Create a new API key».", "Copia la clave y pégala aquí. No recargues saldo: los modelos Flash son gratis y Mon IA nunca usa los de pago.", "Luego, en «Proveedores IA», pulsa «Configurar todo por mí»."] },
  { name: "TAVILY_API_KEY", label: "Tavily (búsqueda web gratis)", help: "1000 búsquedas al mes gratis, sin tarjeta, para Mon Sources y Mon Pulse.", url: "https://app.tavily.com", steps: ["Crea tu cuenta en Tavily (plan Researcher, gratis).", "En el panel copia tu clave (empieza con «tvly-»).", "Pégala aquí. No elijas un plan de pago."] },
  { name: "EXA_API_KEY", label: "Exa (búsqueda web gratis)", help: "10 USD gratis cada mes, sin tarjeta; respaldo de Tavily para Mon Sources y Mon Pulse.", url: "https://dashboard.exa.ai/api-keys", steps: ["Crea tu cuenta en Exa (plan Starter, gratis).", "Abre «API Keys» y crea una clave.", "Cópiala y pégala aquí. No agregues tarjeta: así nunca cobra."] },
  { name: "FAL_KEY", label: "fal.ai", help: "Para Mon Videos y Mon Música (Veo 3, Kling, Lyria y más).", url: "https://fal.ai/dashboard/keys", steps: ["Crea tu cuenta en fal.ai.", "En «Billing» recarga saldo: Mon Videos y Mon Música cobran por cada video o canción. Sin saldo, fal.ai rechaza todo.", "Ve a «Keys», pulsa «Add key» con permiso «API», copia la clave y pégala aquí."] },
  { name: "RUNWAY_API_KEY", label: "Runway", help: "Para Mon Videos con modelos de Runway.", url: "https://dev.runwayml.com", steps: ["Crea tu cuenta de desarrollador en Runway.", "Compra créditos en «Billing» (es de pago).", "En «API Keys» crea una clave, cópiala y pégala aquí."] },
  { name: "CLOUDFLARE_ACCOUNT_ID", label: "Cloudflare: Account ID", help: "Para Mon Pics y Mon Stickys (imágenes).", url: "https://dash.cloudflare.com", steps: ["Entra al panel de Cloudflare.", "Abre «Workers AI» o cualquier dominio: el «Account ID» aparece en la columna derecha.", "Cópialo y pégalo aquí."] },
  { name: "CLOUDFLARE_AI_TOKEN", label: "Cloudflare: token de Workers AI", help: "Para Mon Pics y Mon Stickys (imágenes).", url: "https://dash.cloudflare.com/profile/api-tokens", steps: ["En Cloudflare ve a «My Profile» → «API Tokens» → «Create Token».", "Usa la plantilla «Workers AI» (permiso de lectura y edición de Workers AI).", "Crea el token, cópialo y pégalo aquí (solo se muestra una vez)."] },
  // Conectores: apps OAuth que registra el propietario de Mon IA (una vez). Cada persona luego conecta SU cuenta.
  { name: "GOOGLE_OAUTH_CLIENT_ID", label: "Conectores: Google (Client ID)", help: "Para conectar Gmail, Google Calendar, Google Drive y YouTube.", url: "https://console.cloud.google.com/apis/credentials", steps: ["En Google Cloud Console crea un proyecto (o usa el de Mon IA) y activa las API de Gmail, Google Calendar, Google Drive y YouTube Data v3 en «APIs y servicios → Biblioteca».", "En «Pantalla de consentimiento de OAuth» elige «Externo», pon el nombre Mon IA y tu correo, y agrega los permisos de Gmail (lectura y envío), Calendar (eventos), Drive (lectura) y YouTube (lectura).", "En «Público» (Audience) pulsa «Publicar app» para pasarla a «En producción»: así las conexiones no vencen a los 7 días. Sin verificación, Google muestra «Google no verificó esta app» (la persona pulsa «Configuración avanzada → Ir a Mon IA») y admite hasta 100 cuentas; para más, pide la verificación (Gmail exige una revisión de seguridad).", "En «Credenciales → Crear credenciales → ID de cliente de OAuth» elige «Aplicación web» y en «URI de redireccionamiento autorizados» pega: https://mon-ia-system.vercel.app/api/connectorCallback", "Copia el «ID de cliente» y pégalo aquí; el «Secreto del cliente» va en el campo siguiente."] },
  { name: "GOOGLE_OAUTH_CLIENT_SECRET", label: "Conectores: Google (Client secret)", help: "El secreto del mismo ID de cliente de Google.", url: "https://console.cloud.google.com/apis/credentials", steps: ["Abre el ID de cliente que creaste en el paso anterior.", "Copia el «Secreto del cliente» (empieza con «GOCSPX-») y pégalo aquí."] },
  { name: "MICROSOFT_CLIENT_ID", label: "Conectores: Microsoft (Application ID)", help: "Para conectar Outlook (correo y calendario).", url: "https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade", steps: ["En Microsoft Entra abre «Registros de aplicaciones → Nuevo registro».", "Elige «Cuentas de cualquier directorio organizativo y cuentas personales de Microsoft».", "En «URI de redirección» elige «Web» y pega: https://mon-ia-system.vercel.app/api/connectorCallback", "En «Permisos de API» agrega de Microsoft Graph (delegados): User.Read, Mail.Read, Mail.Send, Calendars.Read y offline_access.", "Copia el «Id. de aplicación (cliente)» y pégalo aquí."] },
  { name: "MICROSOFT_CLIENT_SECRET", label: "Conectores: Microsoft (secreto)", help: "Secreto de la app de Microsoft.", url: "https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade", steps: ["En tu app abre «Certificados y secretos → Nuevo secreto de cliente».", "Copia el «Valor» (no el Id.) y pégalo aquí. Anota cuándo vence para renovarlo."] },
  { name: "SPOTIFY_CLIENT_ID", label: "Conectores: Spotify (Client ID)", help: "Para conectar Spotify.", url: "https://developer.spotify.com/dashboard", steps: ["En el panel de desarrolladores de Spotify pulsa «Create app».", "En «Redirect URIs» pega: https://mon-ia-system.vercel.app/api/connectorCallback y marca «Web API».", "En «User Management» agrega los correos de quienes van a conectar (en modo desarrollo hay un máximo de usuarios).", "Copia el «Client ID» y pégalo aquí."] },
  { name: "SPOTIFY_CLIENT_SECRET", label: "Conectores: Spotify (Client secret)", help: "Secreto de la app de Spotify.", url: "https://developer.spotify.com/dashboard", steps: ["En tu app de Spotify abre «Settings» y pulsa «View client secret».", "Cópialo y pégalo aquí."] },
  { name: "DROPBOX_APP_KEY", label: "Conectores: Dropbox (App key)", help: "Para conectar Dropbox.", url: "https://www.dropbox.com/developers/apps", steps: ["En Dropbox Developers pulsa «Create app», elige «Scoped access» y «Full Dropbox».", "En «Permissions» marca account_info.read y files.metadata.read y guarda.", "En «Settings → OAuth 2 → Redirect URIs» agrega: https://mon-ia-system.vercel.app/api/connectorCallback", "Copia la «App key» y pégala aquí."] },
  { name: "DROPBOX_APP_SECRET", label: "Conectores: Dropbox (App secret)", help: "Secreto de la app de Dropbox.", url: "https://www.dropbox.com/developers/apps", steps: ["En la misma página de tu app pulsa «Show» junto a «App secret».", "Cópialo y pégalo aquí."] },
];
export const isPanelSecret = (n: unknown): n is string => typeof n === "string" && PANEL_SECRETS.some(s => s.name === n);
/** «AIzaSy…» → «••••••••3f9K»: nunca se devuelve una clave completa al navegador. */
export const mask = (v: string) => (v ? `••••••••${v.slice(-4)}` : "");
