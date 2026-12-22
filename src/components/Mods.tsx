// Mods: cambia cómo se ve y cómo se comporta tu Mon IA. Temas, paneles al lado del chat, barra de estado,
// comandos con «/» y avisos. Se encienden y se apagan aquí; los temas van de uno en uno.
import { Blocks } from "lucide-react";
import { FONTS, useMods, type ModKind, type MonMod } from "../lib/mods";

const KIND: Record<ModKind, string> = { tema: "Tema", fuente: "Tipografía", panel: "Panel al lado del chat", barra: "Barra de estado", comando: "Comandos con /", aviso: "Aviso", ajuste: "Ajuste de lectura" };
const ORDER: ModKind[] = ["tema", "fuente", "comando", "panel", "barra", "ajuste", "aviso"];

function Swatch({ mod }: { mod: MonMod }) {
  const v = mod.theme?.vars ?? {};
  return <span className="mod-swatch" aria-hidden>{["--bg", "--panel", "--accent", "--accent2", "--text"].map(k => <i key={k} style={{ background: v[k] ?? "transparent" }}/>)}</span>;
}

export default function Mods({ uid, signedIn }: { uid: string | null; signedIn: boolean }) {
  const { all, isOn, toggle } = useMods(signedIn ? uid : null);
  return <section className="content-view mods">
    <h1>Mods</h1>
    <p className="muted">Cambia cómo se ve y cómo se comporta tu Mon IA. Enciende los que quieras: los temas cambian los colores (uno a la vez), los paneles se quedan al lado del chat y los comandos se usan escribiendo <b>/</b> en el chat.{!signedIn && " Sin cuenta, tus mods se guardan solo en este dispositivo."}</p>
    {ORDER.map(kind => {
      const list = all.filter(m => m.kind === kind);
      if (!list.length) return null;
      return <div key={kind}><h3 className="mods-group">{KIND[kind]}{kind === "tema" ? "s" : kind === "fuente" ? "s" : ""}</h3>
        <div className="learn-grid">{list.map(m => <article key={m.id} className={`panel learn-card${isOn(m.id) ? " on" : ""}`}>
          <div className="row between"><b className="learn-handle">{m.kind === "tema" ? <Swatch mod={m}/> : m.kind === "fuente" ? <span className="mod-aa" style={{ fontFamily: FONTS[m.tweak ?? ""] }} aria-hidden>Aa</span> : <Blocks size={14}/>}{m.name}</b>
            <label className="switch" title={isOn(m.id) ? "Apagar" : "Encender"}><input type="checkbox" checked={isOn(m.id)} onChange={() => void toggle(m.id)}/><span/></label></div>
          <p className="tiny">{m.description}</p>
          {m.kind === "fuente" && <p className="mod-sample" style={{ fontFamily: FONTS[m.tweak ?? ""] }}>Hola, soy Mon IA. ¿Qué aprendemos hoy?</p>}
          {m.commands && <p className="tiny muted">{m.commands.map(c => `/${c.name}`).join(" · ")}</p>}
          {!m.builtIn && <p className="tiny muted">Creado por Mon IA para ti</p>}
        </article>)}</div></div>;
    })}
  </section>;
}
