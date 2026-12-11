// Página de Mon IA ⇄ app aislada: recibe las peticiones de window.MonIA y las manda a /api/appAI.
// La app nunca ve la sesión ni claves; el servidor decide de qué plan se cobra.
import { streamCall } from "./api";
import { BRIDGE_TO_APP, BRIDGE_TO_HOST } from "./appAi";

export interface BridgeOptions {
  /** App publicada: el servidor cobra del plan de su creador con el modelo guardado al publicar. */
  appId?: string;
  /** Vista previa de Mon Code: modelo elegido para el proyecto (se cobra de quien la está usando). */
  model?: () => string | undefined;
  appName?: () => string;
  /** Avisa a la interfaz (para mostrar errores o el uso). */
  onEvent?: (e: { kind: "start" | "done" | "error"; message?: string; usage?: unknown }) => void;
}
const MAX_PARALLEL = 2;

/** Escucha en `listen` (la ventana que contiene el marco) los mensajes del marco y responde. Devuelve cómo dejar de escuchar. */
export function attachMonIA(listen: Window, frame: () => Window | null | undefined, opts: BridgeOptions): () => void {
  let running = 0; const aborts = new Set<AbortController>();
  const handler = (e: MessageEvent) => {
    const target = frame();
    const d = e.data as { __monIA?: number; id?: unknown; system?: unknown; messages?: unknown; maxTokens?: unknown };
    if (!d || d.__monIA !== BRIDGE_TO_HOST || !target || e.source !== target || typeof d.id !== "string") return;
    const id = d.id.slice(0, 60);
    const reply = (msg: Record<string, unknown>) => { try { target.postMessage({ __monIA: BRIDGE_TO_APP, id, ...msg }, "*"); } catch { /* la app se cerró */ } };
    if (running >= MAX_PARALLEL) { reply({ error: "Espera a que termine la respuesta anterior de la IA." }); return; }
    const model = opts.model?.();
    if (!opts.appId && !model) { reply({ error: "Este proyecto todavía no tiene IA: elige un modelo en Mon Code («IA del proyecto»)." }); opts.onEvent?.({ kind: "error", message: "Elige el modelo de la IA del proyecto." }); return; }
    const body = {
      ...(opts.appId ? { appId: opts.appId } : { model, appName: opts.appName?.() ?? "" }),
      system: typeof d.system === "string" ? d.system.slice(0, 4000) : "",
      messages: Array.isArray(d.messages) ? d.messages.slice(-30) : [],
      maxTokens: Number(d.maxTokens) || 0
    };
    running++; const ac = new AbortController(); aborts.add(ac);
    opts.onEvent?.({ kind: "start" });
    void streamCall<{ text: string; usage?: unknown }>("appAI", body, delta => reply({ delta }), ac.signal)
      .then(r => { reply({ done: true, text: r.text }); opts.onEvent?.({ kind: "done", usage: r.usage }); })
      .catch((err: unknown) => {
        const message = err instanceof Error && err.name !== "AbortError" ? err.message : "La IA no pudo responder.";
        reply({ error: message }); opts.onEvent?.({ kind: "error", message });
      })
      .finally(() => { running--; aborts.delete(ac); });
  };
  listen.addEventListener("message", handler);
  return () => { listen.removeEventListener("message", handler); aborts.forEach(a => a.abort()); };
}
