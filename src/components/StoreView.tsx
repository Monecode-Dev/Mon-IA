// Tienda Mon (Mon Ecosystem): extensiones para instalar, y atajos a Monlearns, mods, espacios y personalización.
import { useState } from "react";
import { AtSign, Blocks, Check, LayoutGrid, Link2, Palette, Plus, Store, Users } from "lucide-react";
import ErrorCard from "./ErrorCard";
import { ExtensionPanel } from "./ChatExtras";
import { useExtensions } from "../lib/extensions";
import { planLabel, type Extension } from "../lib/systems";

export default function StoreView({ uid, signedIn, onLogin, onOpenTab }: { uid: string | null; signedIn: boolean; onLogin: () => void; onOpenTab: (t: string) => void }) {
  const ext = useExtensions(signedIn ? uid : null, true);
  const [kind, setKind] = useState<"todo" | "comando" | "panel">("todo"); const [q, setQ] = useState("");
  const [tryExt, setTryExt] = useState<Extension | null>(null);
  const shown = ext.catalog.filter(e => (kind === "todo" || e.kind === kind) && (e.name + " " + e.description).toLowerCase().includes(q.trim().toLowerCase()));
  return <section className="content-view store-view"><h1><Store size={22}/> Tienda Mon</h1>
    <p className="muted">Instala extensiones para el chat: <b>comandos</b> que preparan un pedido (como <code>/resumir</code>) y <b>paneles</b>, mini apps que se abren al lado del chat. Las encuentras en el botón de herramientas del chat.</p>
    <div className="store-links">
      <button className="store-link" onClick={() => onOpenTab("monlearns")}><AtSign size={18}/><b>Monlearns</b><small>Habilidades que activas con @nombre, como @tutor o @hu-mon</small></button>
      <button className="store-link" onClick={() => onOpenTab("mods")}><Blocks size={18}/><b>Mods</b><small>Temas, paneles y comandos para cambiar cómo se ve Mon IA</small></button>
      <button className="store-link" onClick={() => onOpenTab("spaces")}><Users size={18}/><b>Espacios compartidos</b><small>Trabaja con otras personas y Mon IA</small></button>
      <button className="store-link" onClick={() => onOpenTab("settings")}><Palette size={18}/><b>Personalización</b><small>Colores, diseño, letra, Mon Ligero y voz</small></button>
    </div>
    <div className="row wrap"><div className="seg" role="tablist">
      {(["todo", "comando", "panel"] as const).map(k => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "todo" ? "Todas" : k === "comando" ? "Comandos" : "Paneles"}</button>)}</div>
      <input className="flow-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar extensiones" aria-label="Buscar extensiones"/></div>
    <ErrorCard error={ext.error || null} onClose={() => undefined} compact/>
    <div className="store-grid">{shown.map(e => { const on = ext.installed.includes(e.id);
      return <div key={e.id} className={`store-card${on ? " on" : ""}`}>
        <div className="row">{e.kind === "panel" ? <LayoutGrid size={18}/> : <Link2 size={18}/>}<b>{e.name}</b>{e.plan !== "free" && <span className="nav-pro">{planLabel(e.plan)}</span>}</div>
        <p className="tiny">{e.description}</p>
        <small className="muted">{e.kind === "comando" ? `Comando /${e.command}` : "Panel al lado del chat"} · de {e.author}</small>
        <div className="row">{signedIn ? <button className={on ? "secondary small" : "primary small"} onClick={() => void ext.toggle(e.id)}>{on ? <><Check size={13}/> Instalada</> : <><Plus size={13}/> Instalar</>}</button>
          : <button className="secondary small" onClick={onLogin}>Inicia sesión para instalar</button>}
          {e.kind === "panel" && <button className="ghost small" onClick={() => setTryExt(e)}>Probar</button>}</div>
      </div>; })}
      {!shown.length && <p className="muted">{ext.catalog.length ? "Sin resultados." : "Cargando la tienda…"}</p>}</div>
    {tryExt && <ExtensionPanel ext={tryExt} onClose={() => setTryExt(null)}/>}
  </section>;
}
