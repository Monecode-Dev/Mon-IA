// Avisos de «Ayuda y soporte»: cuando alguien pide ayuda, el administrador y las cuentas de soporte
// reciben una notificación en la campana (y en el navegador, si la activaron).
import { useEffect, useRef } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { call } from "./api";
import { notify } from "./notify";

const SEEN = "mon-support-seen";
const AREA: Record<string, string> = { chat: "el chat", duet: "Mon Duet", pics: "Mon Pics", code: "Mon Code", stickys: "Mon Stickys", other: "Mon IA" };
interface Lite { id: string; name: string; area: string; errorMessage: string; lastAtMs: number; repeats: number; status?: string }

function announce(list: Lite[], first: boolean) {
  const seen = Number(localStorage.getItem(SEEN) || 0);
  const fresh = list.filter(t => (t.status ?? "open") === "open" && t.lastAtMs > seen);
  const newest = Math.max(seen, ...list.map(t => t.lastAtMs));
  if (newest > seen) localStorage.setItem(SEEN, String(newest));
  // La primera lectura del dispositivo solo marca lo que ya había, para no llenar la campana.
  if (first && !seen) return;
  fresh.slice(0, 3).forEach(t => notify({
    kind: "support", tab: "support",
    title: t.repeats > 1 ? `${t.name} llamó al soporte otra vez` : `${t.name} pidió ayuda al soporte`,
    body: `En ${AREA[t.area] ?? "Mon IA"}${t.errorMessage ? `: ${t.errorMessage}` : ""}`
  }));
}

/** El administrador escucha la lista en vivo; las cuentas de soporte la consultan cada 2 minutos. */
export function useSupportAlerts(opts: { isAdmin: boolean; member: boolean; uid: string | null }) {
  const first = useRef(true);
  useEffect(() => {
    first.current = true;
    if (!opts.uid || !db) return;
    if (opts.isAdmin) {
      return onSnapshot(doc(db, "config", "supportQueue"), s => {
        const t = s.data()?.tickets;
        announce(Array.isArray(t) ? t as Lite[] : [], first.current); first.current = false;
      }, () => undefined);
    }
    if (!opts.member) return;
    let stop = false;
    const tick = () => call.supportPending().then(r => { if (!stop) { announce(r.tickets, first.current); first.current = false; } }).catch(() => undefined);
    void tick();
    const iv = window.setInterval(() => { if (!document.hidden) void tick(); }, 120_000);
    return () => { stop = true; window.clearInterval(iv); };
  }, [opts.isAdmin, opts.member, opts.uid]);
}
