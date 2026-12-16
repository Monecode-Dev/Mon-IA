// Mon Dive Fase 2: cliente del control del equipo de MonLocal (solo Windows, con permiso nativo y atajo Ctrl+Alt+Esc).
import { MON_LOCAL_URL } from "./monLocal";
import type { DiveAction } from "./divePointer";

export interface ControlSession { token: string; expiresAtMs: number; maxActions: number }
export interface ControlStatus { ok: boolean; supported?: boolean; active?: boolean; expiresAtMs?: number | null; actionsLeft?: number | null; error?: string }

async function call<T>(path: string, init?: RequestInit, timeoutMs = 20000): Promise<T> {
  const controller = new AbortController(); const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${MON_LOCAL_URL}${path}`, { ...init, signal: controller.signal, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const data = await res.json().catch(() => ({})) as T & { ok?: boolean; error?: string; code?: string };
    if (!res.ok || data.ok === false) { const e = new Error(data.error || `MonLocal respondió ${res.status}.`) as Error & { code?: string }; e.code = data.code; throw e; }
    return data;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error("MonLocal tardó demasiado en responder.");
    if (e instanceof TypeError) throw new Error("No se detectó MonLocal. Ábrelo en tu PC con Windows (y revisa que esta web esté permitida en MonLocal).");
    throw e;
  } finally { window.clearTimeout(timer); }
}

export const controlStatus = () => call<ControlStatus>("/control/status", undefined, 2500);
/** Abre un diálogo en MonLocal: la persona debe aceptar ahí, frente al equipo. Espera hasta 2 min. */
export const startControl = () => call<ControlSession & { ok: true }>("/control/start", { method: "POST", body: JSON.stringify({ confirm: true }) }, 120000);
export const controlShot = (token: string) => call<{ image: string; width: number; height: number }>(`/control/screenshot?token=${encodeURIComponent(token)}`, undefined, 15000);
export function controlAct(token: string, a: DiveAction) {
  const action = a.type === "click" ? { type: "click", x: a.x, y: a.y, button: a.button, double: a.double }
    : a.type === "type" ? { type: "type", text: a.text } : a.type === "key" ? { type: "key", combo: a.combo } : { type: "scroll", direction: a.direction, amount: a.amount };
  return call<{ done: string; actionsLeft: number }>("/control/act", { method: "POST", body: JSON.stringify({ token, action }) });
}
export const controlMarks = (token: string, marks: { x: number; y: number; label?: string }[]) => call<{ shown: number }>("/control/overlay", { method: "POST", body: JSON.stringify({ token, marks }) }, 5000).catch(() => undefined);
export const stopControl = () => call<{ stopped: boolean }>("/control/stop", { method: "POST", body: "{}" }, 4000).catch(() => undefined);
