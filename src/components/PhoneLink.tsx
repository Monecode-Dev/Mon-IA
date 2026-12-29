// Vincular la app Mon IA de Android con esta cuenta. La app abre la web con ?vincular=<reto>; aquí la persona acepta.
import { useState } from "react";
import { Smartphone } from "lucide-react";
import { post } from "../lib/api";
import ErrorCard from "./ErrorCard";

export default function PhoneLink({ challenge, account, onLogin, onClose }: { challenge: string; account: string; onLogin: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [back, setBack] = useState("");
  async function accept() {
    setBusy(true); setError(null);
    try {
      const { code } = await post<{ code: string }>("phoneLinkStart", { challenge });
      const to = `monia://vinculado?code=${encodeURIComponent(code)}`; setBack(to); window.location.href = to;
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="modal-wrap"><div className="modal phone-link" role="dialog" aria-modal="true" aria-labelledby="phone-link-title">
    <h3 id="phone-link-title"><Smartphone size={18}/> Vincular la app Mon IA</h3>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {back ? <><p>Listo. Si no volviste sola a la app, toca el botón.</p><div className="row"><a className="primary button-link" href={back}>Volver a la app</a><button className="ghost" onClick={onClose}>Cerrar</button></div></>
      : account ? <><p>La app Mon IA de este teléfono podrá hablar con Mon IA usando la cuenta <b>{account}</b> y los mensajes de tu plan.</p>
        <p className="muted tiny">Acepta solo si acabas de tocar «Vincular» en la app de este teléfono.</p>
        <div className="row"><button className="primary" disabled={busy} onClick={() => void accept()}>{busy ? "Vinculando…" : "Vincular"}</button><button className="ghost" onClick={onClose}>Cancelar</button></div></>
        : <><p>Inicia sesión para vincular la app con tu cuenta.</p><div className="row"><button className="primary" onClick={onLogin}>Iniciar sesión</button><button className="ghost" onClick={onClose}>Cancelar</button></div></>}
  </div></div>;
}
