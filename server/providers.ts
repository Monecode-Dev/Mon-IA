import { defineSecret } from "./shim.js";

// Las claves viven SOLO en las variables de entorno del servidor en Vercel (nunca en el navegador ni en VITE_*).
// Si un proveedor no se usa, no crees su variable (o ponle DISABLED).
const SECRETS = {
  gemini: defineSecret("GEMINI_API_KEY"),
  groq: defineSecret("GROQ_API_KEY"),
  cerebras: defineSecret("CEREBRAS_API_KEY"),
  sambanova: defineSecret("SAMBANOVA_API_KEY"),
  openrouter: defineSecret("OPENROUTER_API_KEY")
};
export const ALL_SECRETS = Object.values(SECRETS);

export interface ProviderDef { id: keyof typeof SECRETS; name: string; baseUrl: string; capability: string }

// URL base por defecto: ES UNA SUGERENCIA y el admin puede corregirla. Se comprueba
// de verdad con "Verificar" (llama a /models con la clave real).
export const PROVIDER_DEFS: ProviderDef[] = [
  { id: "gemini", name: "Google Gemini API", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", capability: "texto, visión" },
  { id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", capability: "texto, código" },
  { id: "cerebras", name: "Cerebras", baseUrl: "https://api.cerebras.ai/v1", capability: "texto, código" },
  { id: "sambanova", name: "SambaNova", baseUrl: "https://api.sambanova.ai/v1", capability: "texto, código" },
  { id: "openrouter", name: "OpenRouter (solo modelos :free)", baseUrl: "https://openrouter.ai/api/v1", capability: "texto, código" }
];

/** Nombre de la variable de la clave de un proveedor (p. ej. gemini → GEMINI_API_KEY). */
export function secretNameFor(id: string): string | null { return (SECRETS as Record<string, { name: string }>)[id]?.name ?? null; }
export function getApiKey(id: string): string | null {
  const s = (SECRETS as Record<string, { value(): string }>)[id];
  if (!s) return null;
  const v = s.value().trim();
  return !v || v.toUpperCase() === "DISABLED" ? null : v;
}

export function defaultProviderDoc(def: ProviderDef) {
  return {
    name: def.name,
    baseUrl: def.baseUrl,
    capability: def.capability,
    enabled: false,
    freeTierConfirmed: false,
    requiresBilling: false,
    limits: {} as Record<string, number>,
    status: "ok",
    models: [] as string[],
    restrictions: "",
    freeLimitNote: "Sin verificar. Copia aquí los límites reales de la consola del proveedor.",
    lastFreeTermsCheckAt: null,
    lastModelCheckAt: null,
    cooldownUntilMs: null
  };
}
