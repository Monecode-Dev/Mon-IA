/** Cliente del puente de la extensión Mon Chrome. No accede a chrome.* desde la página. */
export interface MonChromeTab { id: number; title: string; url: string; active: boolean }
export interface MonChromeSession { token: string; targetTabId: number; title: string; url: string; expiresAtMs: number; maxActions: number }
export interface MonChromePage { title: string; url: string; viewport: { width: number; height: number }; text: string; interactive: { id: number; tag: string; role: string; type: string; label: string; x: number; y: number }[] }
export interface MonChromeCapture { image: string; page: MonChromePage; targetTabId: number }
export type MonChromeAction = (
  | { type: "click"; x: number; y: number; label: string }
  | { type: "type"; text: string }
  | { type: "key"; combo: string }
  | { type: "scroll"; direction: "up" | "down"; amount: number }
) & { humanApproved?: boolean };

const PAGE_CHANNEL = "monchrome-app-v1";
const EXT_CHANNEL = "monchrome-extension-v1";
let sequence = 0;

function request<T>(type: string, payload: Record<string, unknown> = {}, timeoutMs = 12_000): Promise<T> {
  if (typeof window === "undefined" || window.top !== window) return Promise.reject(new Error("Mon Chrome solo funciona desde la pestaña principal de Mon IA."));
  return new Promise((resolve, reject) => {
    const id = `${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", receive);
      reject(new Error("No respondió Mon Chrome. Comprueba que la extensión esté instalada y habilitada en Chrome."));
    }, timeoutMs);
    function receive(event: MessageEvent) {
      if (event.source !== window || event.origin !== location.origin || event.data?.channel !== EXT_CHANNEL || event.data?.id !== id) return;
      window.clearTimeout(timer);
      window.removeEventListener("message", receive);
      if (event.data.error) { reject(new Error(String(event.data.error))); return; }
      const result = event.data.result as { ok?: boolean; error?: string; data?: T } | undefined;
      if (!result?.ok) { reject(new Error(result?.error || "Mon Chrome no pudo completar la orden.")); return; }
      resolve(result.data as T);
    }
    window.addEventListener("message", receive);
    window.postMessage({ channel: PAGE_CHANNEL, id, type, payload }, location.origin);
  });
}

export const monChromePing = () => request<{ connected: boolean; configured: boolean; active: boolean }>("ping", {}, 5000);
export const monChromeTabs = () => request<{ tabs: MonChromeTab[] }>("list-tabs");
export const monChromeStart = (targetTabId: number) => request<MonChromeSession>("start", { targetTabId });
export const monChromeStatus = (token: string) => request<{ active: boolean; title?: string; url?: string; expiresAtMs?: number; actionsLeft?: number }>("status", { token });
export const monChromeStop = () => request<{ stopped: boolean }>("stop", {}, 5000);
export const monChromeCapture = (token: string) => request<MonChromeCapture>("capture", { token }, 25000);
export const monChromeAct = (token: string, action: MonChromeAction) => request<MonChromeCapture & { done: string; actionsLeft: number }>("act", { token, action }, 30000);
