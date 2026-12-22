// Mon en tu escritorio: instalar Mon IA como app en la compu o el teléfono, la ventanita flotante y atajos.
import { useState } from "react";
import { AppWindow, Check, Download, Keyboard, MonitorSmartphone, PictureInPicture2, Smartphone } from "lucide-react";
import { useInstall } from "../lib/installPrompt";
import { floatSupported } from "./MonFloat";
import InstallCenter from "./InstallCenter";
import "./monExtra.css";

const isPhone = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const isIos = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);

export default function MonDesk({ onFloat, onOpenTab }: { onFloat: () => Promise<void>; onOpenTab: (t: string) => void }) {
  const inst = useInstall(); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  return <section className="content-view desk-view">
    <div className="meet-hero"><MonitorSmartphone size={30}/><div><h1 className="pixel">Mon en tu escritorio</h1>
      <p className="muted">Ten a Mon IA a un toque: como app instalada, en una ventanita encima de tus otras apps y con atajos.</p></div></div>

    <div className="panel float-card"><Download size={24}/><div>
      <h3>Instalar Mon IA como app</h3>
      {inst.installed ? <p className="tiny"><Check size={14}/> Ya estás usando Mon IA instalada.</p> : <>
        <p className="muted tiny">Se abre en su propia ventana, con ícono en el escritorio o en la pantalla de inicio, y carga más rápido. Es gratis y no ocupa casi espacio.</p>
        <div className="float-actions">
          {inst.canInstall ? <button className="primary small" onClick={() => void inst.install().then(ok => setMsg(ok ? "¡Listo! Mon IA quedó instalada." : ""))}><Download size={14}/> Instalar ahora</button>
            : <p className="tiny">{isIos ? "En iPhone o iPad: toca Compartir y luego «Agregar a inicio»." : isPhone ? "En el menú ⋮ del navegador elige «Instalar app» o «Agregar a la pantalla principal»." : "En la barra de direcciones toca el ícono de instalar, o en el menú del navegador elige «Instalar Mon IA»."}</p>}
        </div></>}
      {msg && <p className="tiny">{msg}</p>}
    </div></div>

    <div className="panel"><h3>Más cosas para instalar</h3><p className="muted tiny">Todo es gratis y se instala desde aquí.</p><InstallCenter app={false} onOpenTab={onOpenTab}/></div>

    {!isPhone && <div className="panel float-card"><PictureInPicture2 size={24}/><div>
      <h3>Mon flotante</h3>
      <p className="muted tiny">Una ventanita de Mon IA que se queda encima de tus otras apps mientras trabajas, estudias o juegas. Escribes ahí y la respuesta llega a esa misma conversación.</p>
      <div className="float-actions">
        <button className="primary small" disabled={!floatSupported()} onClick={() => { setErr(""); void onFloat().catch(e => setErr((e as Error).message)); }}><AppWindow size={14}/> Abrir Mon flotante</button>
        {!floatSupported() && <span className="tiny muted">Funciona en Chrome o Edge para computadora (versión 116 o más nueva).</span>}
      </div>
      {err && <p className="tiny" style={{ color: "var(--err)" }}>{err}</p>}
    </div></div>}

    <div className="panel float-card"><Smartphone size={24}/><div>
      <h3>Ver tus apps como en el teléfono</h3>
      <p className="muted tiny">En Mon Code, arriba de la vista previa, elige «Teléfono», «Teléfono pequeño» o «Tableta» para ver tu app con el tamaño real de esa pantalla, y gírala con el botón de al lado. Cuando la publicas, tu app se puede instalar igual que Mon IA.</p>
      <div className="float-actions"><button className="secondary small" onClick={() => onOpenTab("code")}>Abrir Mon Code</button></div>
    </div></div>

    {!isPhone && <div className="panel float-card"><Keyboard size={24}/><div>
      <h3>Atajos</h3>
      <ul className="tiny" style={{ margin: "6px 0 0", paddingLeft: 18, lineHeight: 1.8 }}>
        <li><b>Ctrl + K</b>: comandos y buscar apartados.</li>
        <li><b>Ctrl + Z</b> y <b>Ctrl + Y</b> en Mon Pizarra: deshacer y rehacer.</li>
        <li><b>Ctrl + rueda</b> en Mon Pizarra: acercar o alejar.</li>
      </ul>
    </div></div>}
  </section>;
}
