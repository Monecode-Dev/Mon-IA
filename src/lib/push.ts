// Avisos al teléfono (Web Push): cuando Mon IA termina una respuesta larga o una rutina, llega un aviso aunque la hayas cerrado.
import { post } from "./api";

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** En iPhone y iPad solo funciona con Mon IA instalada en la pantalla de inicio. */
export const pushNeedsInstall = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) && !window.matchMedia?.("(display-mode: standalone), (display-mode: fullscreen)").matches;
const toKey = (b64: string) => { const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const deviceName = () => /Android/i.test(navigator.userAgent) ? "Android" : /iPhone|iPad/i.test(navigator.userAgent) ? "iPhone o iPad" : /Windows/i.test(navigator.userAgent) ? "Windows" : /Mac/i.test(navigator.userAgent) ? "Mac" : "Computadora";

export async function pushState(): Promise<"on" | "off" | "denied" | "unsupported"> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}
export async function enablePush(): Promise<void> {
  if (!pushSupported()) throw new Error("Este navegador no permite avisos.");
  if (pushNeedsInstall()) throw new Error("En iPhone y iPad primero instala Mon IA: botón Compartir y «Agregar a inicio». Luego actívalos desde la app instalada.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("No diste permiso para los avisos. Puedes activarlo en los ajustes del navegador.");
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await post<{ publicKey: string }>("monPush", { op: "key" });
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) });
  await post("monPush", { op: "subscribe", endpoint: sub.endpoint, device: deviceName() });
}
export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await post("monPush", { op: "unsubscribe", endpoint: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}
export const testPush = () => post<{ sent: number }>("monPush", { op: "test" });
