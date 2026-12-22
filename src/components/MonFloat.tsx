// Mon flotante: una ventanita de Mon IA que se queda encima de tus otras apps en la compu (Chrome y Edge).
// Usa la ventana flotante del navegador (Document Picture-in-Picture): no se instala nada.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import type { ChatMessage } from "../lib/types";
import "./monExtra.css";

type PipApi = { requestWindow: (o?: { width?: number; height?: number }) => Promise<Window>; window: Window | null };
const pipApi = (): PipApi | null => (typeof window !== "undefined" ? (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture ?? null : null);
export const floatSupported = () => !!pipApi();

/** Abre la ventana flotante y copia los estilos de Mon IA para que se vea igual. */
export async function openFloatWindow(): Promise<Window> {
  const api = pipApi(); if (!api) throw new Error("Tu navegador no tiene ventanas flotantes. Usa Chrome o Edge en la compu.");
  if (api.window) return api.window;
  const w = await api.requestWindow({ width: 380, height: 560 });
  for (const sheet of [...document.styleSheets]) {
    try { const style = w.document.createElement("style"); style.textContent = [...sheet.cssRules].map(r => r.cssText).join("\n"); w.document.head.appendChild(style); }
    catch { if (sheet.href) { const link = w.document.createElement("link"); link.rel = "stylesheet"; link.href = sheet.href; w.document.head.appendChild(link); } }
  }
  const root = document.documentElement; for (const k of Object.keys(root.dataset)) w.document.documentElement.dataset[k] = root.dataset[k] ?? "";
  w.document.title = "Mon IA"; w.document.body.style.margin = "0";
  return w;
}

export default function MonFloat({ win, messages, streaming, sending, onSend, onClose }: { win: Window; messages: ChatMessage[]; streaming: string; sending: boolean; onSend: (t: string) => Promise<boolean>; onClose: () => void }) {
  const [text, setText] = useState(""); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = () => onClose(); win.addEventListener("pagehide", f); return () => win.removeEventListener("pagehide", f); }, [win, onClose]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length, streaming]);
  const last = messages.slice(-8);
  async function send() { const t = text.trim(); if (!t || sending) return; setText(""); if (!(await onSend(t))) setText(t); }
  return createPortal(<div className="pip-root">
    <div className="pip-head"><img src={`${location.origin}/brand/mon-ia-mark.webp`} alt="" width={20} height={20}/><b>Mon IA</b>
      <button className="ghost small" onClick={() => win.close()} aria-label="Cerrar la ventana flotante"><X size={15}/></button></div>
    <div className="pip-msgs">
      {!last.length && !streaming && <p className="muted tiny">Pregúntale algo a Mon sin salir de lo que estás haciendo. La conversación también queda en Mon IA.</p>}
      {last.map(m => <div key={m.id} className={`pip-msg ${m.role}`}>{m.content.replace(/```mon-[\s\S]*?```/g, "[gráfica o tarjeta: ábrela en Mon IA]").slice(0, 4000)}</div>)}
      {streaming && <div className="pip-msg assistant">{streaming.slice(-4000)}</div>}
      {sending && !streaming && <div className="pip-msg assistant muted">Mon está pensando…</div>}
      <div ref={end}/>
    </div>
    <div className="pip-form"><textarea rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="Escríbele a Mon" aria-label="Mensaje para Mon"
      onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}/>
      <button className="primary small" onClick={() => void send()} disabled={!text.trim() || sending} aria-label="Enviar"><Send size={15}/></button></div>
  </div>, win.document.body);
}
