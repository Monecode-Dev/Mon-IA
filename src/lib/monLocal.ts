export type AiMode = "cloud" | "computer" | "phone" | "arduino";
export const MON_LOCAL_URL = "http://127.0.0.1:32145";
const MODE_KEY = "mon-ai-mode-v1";

export function readAiMode(): AiMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === "computer" || v === "phone" || v === "arduino" ? v : "cloud";
  } catch { return "cloud"; }
}
export function saveAiMode(mode: AiMode) {
  try { localStorage.setItem(MODE_KEY, mode); } catch { /* almacenamiento deshabilitado */ }
}

export interface MonLocalStatus {
  ok: boolean;
  name?: string;
  version?: string;
  engine?: string;
  engineVersion?: string | null;
  error?: string;
}
export async function checkMonLocal(timeoutMs = 1800): Promise<MonLocalStatus> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${MON_LOCAL_URL}/health`, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) return { ok: false, error: `MonLocal respondió ${res.status}.` };
    const data = await res.json() as MonLocalStatus;
    return data.ok ? data : { ok: false, error: data.error || "MonLocal no está listo." };
  } catch {
    return { ok: false, error: "No se detectó MonLocal en este dispositivo." };
  } finally { window.clearTimeout(timer); }
}

const LOCAL_MODEL_KEY = "mon-ai-local-model-v1";
const LOCAL_MODEL_CONFIG_KEY = "mon-ai-local-model-config-v1";
const LOCAL_ALIAS_KEY = "mon-ai-local-alias-v1";
export interface LocalModelConfig { context: number; temperature: number; topP: number; maxOutputTokens: number }
export function readLocalModel(): string {
  try { return localStorage.getItem(LOCAL_MODEL_KEY) || ""; } catch { return ""; }
}
export function readLocalModelConfig(): LocalModelConfig {
  const defaults: LocalModelConfig = { context: 2048, temperature: 0.7, topP: 0.9, maxOutputTokens: 1024 };
  try { const d = JSON.parse(localStorage.getItem(LOCAL_MODEL_CONFIG_KEY) || "{}"); return { context: Math.min(131072, Math.max(512, Number(d.context) || defaults.context)), temperature: Math.min(2, Math.max(0, Number(d.temperature ?? defaults.temperature))), topP: Math.min(1, Math.max(0, Number(d.topP ?? defaults.topP))), maxOutputTokens: Math.min(8192, Math.max(64, Number(d.maxOutputTokens) || defaults.maxOutputTokens)) }; } catch { return defaults; }
}
export function readLocalAlias(): string { try { return localStorage.getItem(LOCAL_ALIAS_KEY) || ""; } catch { return ""; } }
export function saveLocalModel(model: string, config?: Partial<LocalModelConfig>, alias?: string) {
  try { localStorage.setItem(LOCAL_MODEL_KEY, model.slice(0, 160)); if (config) localStorage.setItem(LOCAL_MODEL_CONFIG_KEY, JSON.stringify(config)); if (alias !== undefined) localStorage.setItem(LOCAL_ALIAS_KEY, alias.slice(0, 80)); } catch { /* almacenamiento deshabilitado */ }
}

/** Placas que MonLocal acepta para compilar y subir (las mismas que permite su lista de seguridad). */
export const ARDUINO_BOARDS: { label: string; fqbn: string; core: string; coreLabel: string }[] = [
  { label: "Arduino UNO R3", fqbn: "arduino:avr:uno", core: "arduino:avr", coreLabel: "Arduino AVR" },
  { label: "Arduino Mega 2560", fqbn: "arduino:avr:mega", core: "arduino:avr", coreLabel: "Arduino AVR" },
  { label: "Arduino Nano (ATmega328P)", fqbn: "arduino:avr:nano", core: "arduino:avr", coreLabel: "Arduino AVR" },
  { label: "Arduino Nano (Old Bootloader)", fqbn: "arduino:avr:nano:cpu=atmega328old", core: "arduino:avr", coreLabel: "Arduino AVR" },
  { label: "Arduino UNO R4 WiFi", fqbn: "arduino:renesas_uno:unor4wifi", core: "arduino:renesas_uno", coreLabel: "Arduino UNO R4" },
  { label: "Arduino UNO R4 Minima", fqbn: "arduino:renesas_uno:unor4minima", core: "arduino:renesas_uno", coreLabel: "Arduino UNO R4" },
];
