// Llenar la caja del chat desde otro lugar (compartir desde otra app, «seguir en otro dispositivo», notas de voz…).
import { useEffect, useRef } from "react";

export interface ComposeReq { text: string; file?: File | null; at: number }
let pending: ComposeReq | null = null;
export function requestCompose(text: string, file?: File | null) {
  pending = { text, file: file ?? null, at: Date.now() };
  window.dispatchEvent(new CustomEvent("mon:compose"));
}
export function useCompose(onCompose: (r: ComposeReq) => void) {
  const ref = useRef(onCompose); ref.current = onCompose;
  useEffect(() => {
    const take = () => { if (pending && Date.now() - pending.at < 120_000) { const r = pending; pending = null; ref.current(r); } };
    take();
    const f = () => setTimeout(take, 0);
    window.addEventListener("mon:compose", f); return () => window.removeEventListener("mon:compose", f);
  }, []);
}

/** Lo que otra app compartió con Mon IA (lo guarda el service worker y se lee una vez). */
export async function readShared(): Promise<{ text: string; file: File | null } | null> {
  if (typeof caches === "undefined") return null;
  try {
    const c = await caches.open("mon-share");
    const meta = await c.match("/__share/meta"); if (!meta) return null;
    const m = await meta.json() as { title?: string; text?: string; url?: string; fileName?: string; fileType?: string };
    const fr = m.fileName ? await c.match("/__share/file") : undefined;
    const file = fr ? new File([await fr.blob()], m.fileName || "archivo", { type: m.fileType || "application/octet-stream" }) : null;
    await c.delete("/__share/meta"); await c.delete("/__share/file");
    const text = [m.title, m.text, m.url].map(x => (x ?? "").trim()).filter((x, i, a) => x && a.indexOf(x) === i).join("\n");
    return { text, file };
  } catch { return null; }
}
