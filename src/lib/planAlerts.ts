// Avisos personales: cuando el administrador acepta (o rechaza) tu solicitud de plan o pago, y recordatorios
// amistosos de vez en cuando para volver a Mon IA (solo si activaste las notificaciones).
import { useEffect } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { browserEnabled, notify } from "./notify";
import { PLANS } from "./plans";

const KEY = (uid: string) => `mon-pay-seen-${uid}`;
const readSeen = (uid: string): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY(uid)) || "{}") ?? {}; } catch { return {}; } };

/** Te avisa cuando una de tus solicitudes cambia de «pendiente» a confirmada o rechazada. */
export function usePaymentAlerts(uid: string | null, onAccepted?: () => void) {
  useEffect(() => {
    if (!uid || !db) return;
    return onSnapshot(query(collection(db, "manualPaymentRequests"), where("uid", "==", uid)), s => {
      const seen = readSeen(uid); const first = Object.keys(seen).length === 0 && !localStorage.getItem(KEY(uid));
      const next: Record<string, string> = {};
      let accepted = false;
      s.docs.forEach(d => {
        const st = String(d.get("status") ?? "pending"); next[d.id] = st;
        if (first || seen[d.id] === st || st === "pending") return;
        const plan = PLANS.find(p => p.id === d.get("requestedPlan"))?.name ?? "tu plan";
        const fam = d.get("isFamily") === true ? " Familiar" : "";
        if (st === "confirmed") { accepted = true; notify({ kind: "info", title: `¡Tu plan ${plan}${fam} está activo! 🎉`, body: "El equipo de Mon IA aceptó tu solicitud. Ya puedes usar todo lo que incluye.", tab: "plans" }); }
        if (st === "rejected") notify({ kind: "info", title: `Tu solicitud del plan ${plan}${fam} no se aprobó`, body: "Revisa los detalles en Planes o escribe a Ayuda y soporte.", tab: "plans" });
      });
      try { localStorage.setItem(KEY(uid), JSON.stringify(next)); } catch { /* sin espacio */ }
      if (accepted) onAccepted?.();
    }, () => undefined);
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const REMINDERS = [
  "Vamos, menos trabajo y más respuestas.",
  "¿Una idea dando vueltas? Cuéntasela a Mon IA.",
  "Tus conejitos te extrañan 🐰 Pasa a saludar.",
  "Mon Pics está listo para dibujar lo que imagines.",
  "¿Tarea pendiente? Mon Duet te ayuda a ordenarla.",
  "Crea una página o un juego en minutos con Mon Code.",
  "Pregunta lo que quieras: Mon IA responde en segundos.",
  "Hoy es buen día para aprender algo nuevo con Mon IA."
];
const LAST = "mon-reminder-last";
const GAP_MS = 6 * 3600_000;

/** Recordatorio aleatorio (máximo uno cada 6 horas) cuando Mon IA queda abierta en segundo plano. */
export function useRandomReminders(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (!browserEnabled() || !document.hidden) return;
      const last = Number(localStorage.getItem(LAST) || 0);
      if (Date.now() - last < GAP_MS) return;
      localStorage.setItem(LAST, String(Date.now()));
      notify({ kind: "info", title: "Mon IA", body: REMINDERS[Math.floor(Math.random() * REMINDERS.length)], tab: "chat", toast: false });
    };
    const t = setInterval(tick, 10 * 60_000);
    // Al volver después de mucho tiempo, un saludo dentro de la app.
    const last = Number(localStorage.getItem(LAST) || 0);
    if (last && Date.now() - last > 2 * 86400_000) { localStorage.setItem(LAST, String(Date.now())); notify({ kind: "info", title: "¡Qué bueno verte de nuevo!", body: REMINDERS[0] }); }
    else if (!last) localStorage.setItem(LAST, String(Date.now()));
    return () => clearInterval(t);
  }, [enabled]);
}
