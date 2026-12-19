// Mon Dive en Android: la app «Mon Dive» (APK) comparte la pantalla y la deja lista en 127.0.0.1 (solo en este teléfono).
// La página se vincula una vez con el código de 6 cifras que muestra la app; después pide imágenes con esa clave.
const URL_BASE = "http://127.0.0.1:47610";
const KEY = "mon-dive-android";
export const savedToken = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
const saveToken = (t: string) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ } };

async function req<T>(path: string, init: RequestInit = {}, ms = 2500): Promise<{ status: number; data: T }> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(`${URL_BASE}${path}`, { ...init, signal: c.signal, cache: "no-store" }); return { status: r.status, data: await r.json().catch(() => ({})) as T }; }
  finally { clearTimeout(t); }
}
/** ¿Está abierta la app y compartiendo? null = no se encontró la app. */
export async function divePing(): Promise<{ sharing: boolean } | null> {
  try { const r = await req<{ ok?: boolean; sharing?: boolean }>("/ping"); return r.data.ok ? { sharing: !!r.data.sharing } : null; } catch { return null; }
}
export async function divePair(code: string): Promise<string> {
  const r = await req<{ token?: string }>("/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code.replace(/\D/g, "").slice(0, 6) }) });
  if (r.status !== 200 || !r.data.token) throw new Error("Ese código no coincide. Revisa el que muestra la app Mon Dive.");
  saveToken(r.data.token); return r.data.token;
}
/** Imagen actual de la pantalla. Lanza "pair" si hay que volver a vincular. */
export async function diveFrame(token: string): Promise<string> {
  const r = await req<{ image?: string; error?: string }>("/frame", { headers: { "X-Mon-Token": token } }, 6000);
  if (r.status === 401) { saveToken(""); throw new Error("pair"); }
  if (r.status !== 200 || !r.data.image) throw new Error(r.data.error === "sin-imagen" ? "La app aún no tiene la imagen de tu pantalla. Espera un segundo." : "No pude ver tu pantalla. Revisa que la app Mon Dive siga compartiendo.");
  return r.data.image;
}
