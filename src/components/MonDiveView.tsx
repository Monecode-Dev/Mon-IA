import { useEffect, useState } from "react";
import { Check, Download, Globe, MonitorUp, MousePointer2, RefreshCw, Smartphone, X } from "lucide-react";
import { canShareScreen } from "../lib/screenShare";
import { monChromePing } from "../lib/monChrome";
import { ANDROID_DIVE_DOWNLOAD, MONLOCAL_DOWNLOAD, isAndroid } from "../lib/downloads";

/** Archivo que se genera en cada build con scripts/pack-monchrome.mjs. */
export const MON_CHROME_ZIP = "/downloads/mon-chrome.zip";

/** ¿Es un teléfono o una tableta? Ahí no se puede compartir pantalla ni instalar extensiones. */
export const isTouchDevice = () => typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Pasos para instalar la extensión (también se muestran en el modo voz cuando no responde). */
export function MonChromeSteps() {
  return <ol className="dive-steps">
    <li>Descarga el archivo y descomprímelo. Queda una carpeta <b>mon-chrome</b>.</li>
    <li>En Chrome abre <code>chrome://extensions</code> (en Edge: <code>edge://extensions</code>).</li>
    <li>Activa <b>Modo de desarrollador</b>, arriba a la derecha.</li>
    <li>Pulsa <b>Cargar descomprimida</b> y elige la carpeta <b>mon-chrome</b>.</li>
    <li>Vuelve a esta pestaña de Mon IA y recárgala.</li>
    <li>Toca el icono de Mon Chrome en la barra de extensiones y confirma <b>Conectar este sitio</b>.</li>
  </ol>;
}

type ChromeState = "checking" | "missing" | "unlinked" | "ready";

export default function MonDiveView({ onVoice }: { onVoice?: () => void }) {
  const phone = isTouchDevice();
  const canDive = canShareScreen();
  const [chrome, setChrome] = useState<ChromeState>(phone ? "missing" : "checking");
  async function check() {
    if (phone) return;
    setChrome("checking");
    try { const r = await monChromePing(); setChrome(r.configured ? "ready" : "unlinked"); }
    catch { setChrome("missing"); }
  }
  useEffect(() => { void check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <section className="content-view mon-dive-view">
    <header className="connectors-head"><div className="connectors-icon"><MonitorUp size={26}/></div><div>
      <h1>Mon Dive y Mon Chrome</h1>
      <p className="muted">Habla con Mon IA mientras ve tu pantalla y te guía paso a paso. Con Mon Chrome también puede manejar una pestaña web que tú elijas, y cada acción te pide permiso.</p>
    </div></header>

    {phone && <div className="panel dive-phone"><Smartphone size={20}/><div>
      <b>En el teléfono</b>
      <p className="tiny">{isAndroid()
        ? <>Abre el modo voz y muéstrale algo a Mon con la cámara o sube una captura. Para que Mon vea tu pantalla en vivo, instala la app Mon Dive para Android (gratis).</>
        : <>Abre el modo voz y muéstrale algo a Mon con la cámara, comparte la pantalla si tu iPhone lo permite o sube una captura.</>}</p>
      {isAndroid() && <a className="primary small button-link" href={ANDROID_DIVE_DOWNLOAD}><Download size={15}/> Descargar app Mon Dive (.apk)</a>}
    </div></div>}

    <div className="dive-cards">
      <article className="panel dive-card">
        <h3><MonitorUp size={18}/> Mon Dive</h3>
        <p className="tiny">Compartes tu pantalla, una ventana o una pestaña, y cada vez que hablas Mon IA recibe una captura de ese momento. No se instala nada.</p>
        <ol className="dive-steps">
          <li>Abre el modo voz.</li>
          <li>Toca el botón de la <b>pantalla</b>, arriba.</li>
          <li>Elige qué compartir y háblale a Mon.</li>
        </ol>
        {onVoice && (canDive || phone)
          ? <button className="primary small" onClick={onVoice}><MonitorUp size={15}/> Abrir modo voz</button>
          : <p className="tiny muted">El modo voz no está disponible ahora mismo.</p>}
      </article>

      <article className="panel dive-card">
        <h3><Globe size={18}/> Mon Chrome <small className="muted">extensión 1.0.2</small></h3>
        <p className="tiny">Mon lee y controla solo la pestaña web que eliges: clics, escribir, teclas y desplazarse. Te pide aprobar cada paso y nunca escribe contraseñas ni datos de pago. Atajo para detener todo: <b>Ctrl + Shift + Y</b>.</p>
        {!phone && <p className={`tiny dive-status ${chrome}`}>
          {chrome === "checking" ? "Revisando si está instalada…"
            : chrome === "ready" ? <><Check size={14}/> Instalada y conectada a Mon IA. Úsala desde el botón del globo en el modo voz.</>
            : chrome === "unlinked" ? <>Instalada, falta conectarla: toca su icono en la barra de extensiones y confirma «Conectar este sitio».</>
            : <><X size={14}/> Todavía no está instalada en este navegador.</>}
          {chrome !== "checking" && <button className="ghost small" onClick={() => void check()} aria-label="Volver a revisar"><RefreshCw size={13}/></button>}
        </p>}
        {!phone && chrome !== "ready" && <>
          <a className="primary small button-link" href={MON_CHROME_ZIP} download="mon-chrome.zip"><Download size={15}/> Descargar Mon Chrome (.zip)</a>
          <MonChromeSteps/>
        </>}
        {phone && <p className="tiny muted">Disponible en Chrome o Edge de computadora.</p>}
      </article>

      <article className="panel dive-card">
        <h3><MousePointer2 size={18}/> Control del equipo <small className="muted">Windows</small></h3>
        <p className="tiny">Con MonLocal abierto en tu PC, Mon puede mover el ratón y escribir por ti, siempre con tu aprobación en MonLocal. Se activa con el botón del cursor en el modo voz. Para detenerlo: <b>Ctrl + Alt + Esc</b>.</p>
        {!phone && <>
          <ol className="dive-steps">
            <li>Descarga MonLocal y ábrelo. Se instala solo, sin pasos extra.</li>
            <li>Si Windows avisa que la app no es conocida, toca <b>Más información</b> y luego <b>Ejecutar de todas formas</b>.</li>
            <li>En el modo voz toca el botón del cursor. MonLocal te pide permiso una vez.</li>
          </ol>
          <a className="primary small button-link" href={MONLOCAL_DOWNLOAD}><Download size={15}/> Descargar MonLocal para Windows</a>
        </>}
      </article>
    </div>
  </section>;
}
