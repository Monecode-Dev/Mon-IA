// Seguir en otro dispositivo: Mon IA recuerda en qué conversación ibas (en tu cuenta) para que, al abrirla en otro
// teléfono o computadora, te ofrezca seguir justo ahí. También hay un código QR para pasar la conversación al instante.
import { useEffect, useRef, useState } from "react";
import { post } from "./api";

export interface Handoff { chatId: string; tab: string; device: string; label: string; title: string; atMs: number }
export function deviceId(): string {
  try { let id = localStorage.getItem("mon-device"); if (!id) { id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem("mon-device", id); } return id; }
  catch { return "sinalmacen0"; }
}
export const deviceLabel = () => /Android|iPhone|iPad/i.test(navigator.userAgent) ? "tu teléfono" : "tu computadora";
export const handoffLink = (chatId: string) => `${window.location.origin}/?chat=${encodeURIComponent(chatId)}`;

/** Guarda dónde vas (con una pausa para no escribir a cada rato) y ofrece seguir lo del otro dispositivo al abrir. */
export function useHandoff(signedIn: boolean, chatId: string | null, title: string, temp: boolean) {
  const [offer, setOffer] = useState<Handoff | null>(null);
  const checked = useRef(false);
  useEffect(() => {
    if (!signedIn || checked.current) return; checked.current = true;
    void post<Handoff | null>("monHandoff", { op: "get" }).then(h => {
      if (h && h.chatId && h.device !== deviceId() && Date.now() - h.atMs < 3 * 3_600_000) setOffer(h);
    }).catch(() => undefined);
  }, [signedIn]);
  useEffect(() => {
    if (!signedIn || !chatId || temp) return;
    const t = setTimeout(() => { void post("monHandoff", { op: "set", chatId, tab: "chat", device: deviceId(), label: deviceLabel(), title }).catch(() => undefined); }, 4000);
    return () => clearTimeout(t);
  }, [signedIn, chatId, title, temp]);
  return { offer, dismiss: () => setOffer(null) };
}
