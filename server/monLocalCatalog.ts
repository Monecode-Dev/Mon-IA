// «Configurar todo por mí» del apartado MonLocal del panel.
// Llena los alias Mon con modelos REALES y gratis de Ollama (licencia Apache-2.0), con RAM y disco
// pensados para que no se trabe la compu. Cada etiqueta se comprueba en la ficha oficial de ollama.com.
// Tamaños revisados en ollama.com el 20 dic 2026 (cuantización por defecto, Q4_K_M).

export interface MonLocalPreset {
  alias: string; family: string; tag: string; sizeGB: number; minRamGb: number; context: number;
  maxOutputTokens: number; temperature: number; description: string;
}
export interface AliasConfig {
  enabled: boolean; availabilityVerified: boolean; verificationSource: string; ollamaModel: string; context: number;
  minRamGb: number; minStorageGb: number; quantization: string; modalities: string; description: string;
  temperature: number; topP: number; maxOutputTokens: number;
}

export const MONLOCAL_CHECKED = "20 dic 2026";
export const MONLOCAL_PRESETS: MonLocalPreset[] = [
  { alias: "Mon-5.3-flash", family: "qwen2.5", tag: "0.5b", sizeGB: 0.4, minRamGb: 2, context: 4096, maxOutputTokens: 1024, temperature: 0.7, description: "Qwen2.5 0.5B (Apache-2.0). El más ligero: responde rápido hasta en equipos modestos. Solo texto." },
  { alias: "Mon-5.5", family: "qwen2.5", tag: "1.5b", sizeGB: 1, minRamGb: 4, context: 4096, maxOutputTokens: 1024, temperature: 0.7, description: "Qwen2.5 1.5B (Apache-2.0). Rápido y equilibrado, bastante bueno en español. Solo texto." },
  { alias: "Mon-6.3-smart", family: "qwen2.5", tag: "7b", sizeGB: 4.7, minRamGb: 10, context: 8192, maxOutputTokens: 1536, temperature: 0.6, description: "Qwen2.5 7B (Apache-2.0). Explica con más cuidado. Para equipos con 10 GB de RAM libres. Solo texto." },
  { alias: "Mon-7.5", family: "qwen2.5", tag: "14b", sizeGB: 9, minRamGb: 16, context: 8192, maxOutputTokens: 2048, temperature: 0.6, description: "Qwen2.5 14B (Apache-2.0). Modelo avanzado para equipos con 16 GB de RAM libres. Solo texto." },
  { alias: "Mon-7.7", family: "qwen2.5", tag: "32b", sizeGB: 20, minRamGb: 32, context: 8192, maxOutputTokens: 2048, temperature: 0.6, description: "Qwen2.5 32B (Apache-2.0). Tareas complejas; solo para equipos potentes con 32 GB de RAM libres. Solo texto." },
  { alias: "Mon-6.8-Code", family: "qwen2.5-coder", tag: "7b", sizeGB: 4.7, minRamGb: 10, context: 8192, maxOutputTokens: 2048, temperature: 0.2, description: "Qwen2.5-Coder 7B (Apache-2.0). Programación en casi cualquier lenguaje. Solo texto." },
  { alias: "Mon-9.8-code", family: "qwen2.5-coder", tag: "14b", sizeGB: 9, minRamGb: 16, context: 8192, maxOutputTokens: 2048, temperature: 0.2, description: "Qwen2.5-Coder 14B (Apache-2.0). Programación avanzada para equipos con 16 GB de RAM libres. Solo texto." },
  { alias: "Mon-10.2-Thinking", family: "qwen3", tag: "8b", sizeGB: 5.2, minRamGb: 10, context: 8192, maxOutputTokens: 3072, temperature: 0.6, description: "Qwen3 8B (Apache-2.0). Piensa antes de responder (Mon IA oculta ese borrador). Para 10 GB de RAM libres. Solo texto." }
];
/** Alias que se quedan apagados en local (y por qué). */
export const MONLOCAL_OFF: Record<string, string> = {
  "Mon-2.4-Picture": "Mon-2.4-Picture se queda apagado: Local Computadora solo trabaja con texto por ahora."
};
export const ALL_ALIASES = [...MONLOCAL_PRESETS.map(p => p.alias), ...Object.keys(MONLOCAL_OFF)];

export const presetTag = (p: MonLocalPreset) => `${p.family}:${p.tag}`;
export const presetSource = (p: MonLocalPreset) => `https://ollama.com/library/${p.family}`;
/** Disco que hace falta: el tamaño del modelo con 30 % de margen, redondeado hacia arriba. */
export const storageFor = (sizeGB: number) => Math.max(1, Math.ceil(sizeGB * 1.3));

/** ¿La página de etiquetas de ollama.com muestra esta etiqueta exacta (y no solo una que empieza igual)? */
export function tagListed(html: string, family: string, tag: string): boolean {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9._-])${esc(family)}:${esc(tag)}(?![a-z0-9._-])`, "i").test(html);
}

export const emptyAlias = (): AliasConfig => ({ enabled: false, availabilityVerified: false, verificationSource: "", ollamaModel: "", context: 2048, minRamGb: 0, minStorageGb: 0, quantization: "", modalities: "", description: "", temperature: 0.7, topP: 0.9, maxOutputTokens: 1024 });

export function presetConfig(p: MonLocalPreset): AliasConfig {
  return {
    enabled: true, availabilityVerified: true, verificationSource: presetSource(p), ollamaModel: presetTag(p), context: p.context,
    minRamGb: p.minRamGb, minStorageGb: storageFor(p.sizeGB), quantization: "Q4_K_M (la de Ollama por defecto)", modalities: "texto",
    description: p.description, temperature: p.temperature, topP: 0.9, maxOutputTokens: p.maxOutputTokens
  };
}

/**
 * Arma la configuración completa. `check` dice, por familia, qué etiquetas existen en ollama.com:
 * null = no se pudo abrir ollama.com (se usa la lista revisada); Set = etiquetas encontradas.
 * Lo que no se encuentre se deja como estaba (apagado si no tenía nada).
 */
export function buildMonLocal(prev: Record<string, Partial<AliasConfig>>, check: Record<string, string[] | null>): { models: Record<string, AliasConfig>; lines: string[]; ok: number } {
  const models: Record<string, AliasConfig> = {}; const lines: string[] = []; let ok = 0;
  for (const p of MONLOCAL_PRESETS) {
    const found = check[p.family];
    if (found && !found.includes(p.tag)) {
      models[p.alias] = { ...emptyAlias(), ...(prev[p.alias] || {}) };
      lines.push(`${p.alias}: ${presetTag(p)} ya no aparece en ollama.com; se dejó como estaba.`);
      continue;
    }
    models[p.alias] = presetConfig(p); ok++;
    lines.push(`${p.alias} → ${presetTag(p)} · ${storageFor(p.sizeGB)} GB de disco y ${p.minRamGb} GB de RAM libres.`);
  }
  for (const [alias, why] of Object.entries(MONLOCAL_OFF)) { models[alias] = { ...emptyAlias(), ...(prev[alias] || {}), enabled: false }; lines.push(why); }
  return { models, lines, ok };
}

/** Catálogo público (lo que ve cada persona en su compu): lo mismo sin nada privado. */
export function publicCatalog(models: Record<string, AliasConfig>): Record<string, AliasConfig> {
  return Object.fromEntries(Object.entries(models).map(([id, m]) => [id, { ...emptyAlias(), ...m }]));
}

/** Modelos de Local Teléfono (se descargan de Hugging Face dentro del navegador). Deben coincidir con src/lib/phoneLocal.ts. */
export const PHONE_FILES = [
  { name: "Qwen2.5 0.5B", url: "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf", sizeMB: 491 },
  { name: "Qwen2.5 1.5B", url: "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf", sizeMB: 1117 }
];
