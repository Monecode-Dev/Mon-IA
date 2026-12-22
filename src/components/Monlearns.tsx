// Monlearns: habilidades para tu Mon IA. Enciéndelas aquí y úsalas en cualquier chat escribiendo @nombre.
import { AtSign, LogIn } from "lucide-react";
import { useMonlearns } from "../lib/monlearns";
import { PLANS } from "../lib/plans";

const KIND: Record<string, string> = { router: "Elige el modelo", coop: "Equipo de modelos", prompt: "Habilidad" };
export default function Monlearns({ uid, signedIn, onLogin }: { uid: string | null; signedIn: boolean; onLogin: () => void }) {
  const { all, isOn, toggle, error } = useMonlearns(signedIn ? uid : null);
  return <section className="content-view monlearns">
    <h1>Monlearns</h1>
    <p className="muted">Habilidades que le pones a tu Mon IA. Enciende las que quieras y, en cualquier conversación, escribe <b>@</b> y su nombre (por ejemplo <code>@tutor</code>) para usarla. Queda activa en esa conversación hasta que la quites.</p>
    {!signedIn && <div className="panel row between"><span>Inicia sesión para activar Monlearns.</span><button className="primary small" onClick={onLogin}><LogIn size={14}/> Iniciar sesión</button></div>}
    {error && <p className="warn">No se pudo cargar la lista. Recarga la página.</p>}
    {!all.length && !error && <p className="muted">Cargando…</p>}
    <div className="learn-grid">{all.map(l => <article key={l.id} className={`panel learn-card${isOn(l.id) ? " on" : ""}`}>
      <div className="row between"><b className="learn-handle"><AtSign size={14}/>{l.handle}</b>
        {signedIn && <label className="switch" title={isOn(l.id) ? "Apagar" : "Encender"}><input type="checkbox" checked={isOn(l.id)} onChange={() => void toggle(l.id)}/><span/></label>}</div>
      <h3>{l.name}</h3>
      <p className="tiny">{l.description}</p>
      <p className="tiny muted">{KIND[l.kind] ?? "Habilidad"}{l.plan !== "free" ? ` · Plan ${PLANS.find(p => p.id === l.plan)?.name ?? l.plan} o superior` : ""}{!l.builtIn ? " · Creado por Mon IA para ti" : ""}</p>
    </article>)}</div>
  </section>;
}
