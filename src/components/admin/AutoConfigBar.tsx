import { useState } from "react";
import { Loader2, RotateCcw, Sparkles } from "lucide-react";
import { call, explainError, type AutoZone } from "../../lib/api";

const TEXT: Record<AutoZone, { what: string; wait: string }> = {
  providers: { what: "Pone los límites reales (o seguros) de cada proveedor gratis, verifica las claves que ya tienes y activa solo lo que es 100 % gratis. Lo que ya no tiene nivel gratis queda apagado para que nunca cobre.", wait: "Revisando proveedores y claves…" },
  models: { what: "Prueba de verdad los modelos gratis que tienes y asigna a cada modelo Mon el mejor, con respaldos de otros proveedores para repartir la carga. La visión solo se marca si el modelo vio una imagen de prueba.", wait: "Probando modelos (tarda unos segundos)…" },
  monlocal: { what: "Asigna a cada modelo Mon un modelo gratis y real de Ollama (comprobado en ollama.com), con la RAM y el disco que necesita, y habilita MonLocal. También revisa que las descargas de Local Teléfono funcionen. No instala nada en ninguna compu.", wait: "Comprobando los modelos en ollama.com…" },
  platform: { what: "Enciende las funciones gratis. Mon Sources y Mon Pulse se encienden solo si hay búsqueda gratis (Tavily o Exa). Lo que cobra se queda apagado.", wait: "Configurando funciones…" }
};

/** «¿Sin ganas de configurar?»: un botón que deja la zona lista sola (y, donde se puede, deshacer). */
export default function AutoConfigBar({ zone, canUndo = false, onDone }: { zone: AutoZone; canUndo?: boolean; onDone?: () => void }) {
  const [busy, setBusy] = useState(false); const [lines, setLines] = useState<string[]>([]); const [err, setErr] = useState("");
  async function run(undo = false) {
    setBusy(true); setErr(""); setLines([]);
    try { const r = await call.autoConfig(zone, undo); setLines(r.lines); onDone?.(); }
    catch (e) { setErr(explainError(e)); } finally { setBusy(false); }
  }
  return <div className="panel auto-config">
    <div className="row between"><b><Sparkles size={15}/> ¿Sin ganas de configurar?</b>
      <div className="row">
        {canUndo && <button className="ghost small" disabled={busy} onClick={() => void run(true)}><RotateCcw size={13}/> Deshacer</button>}
        <button className="primary small" disabled={busy} onClick={() => void run()}>{busy ? <><Loader2 size={13} className="spin"/> Configurando…</> : "Configurar todo por mí"}</button>
      </div></div>
    <p className="muted tiny">{busy ? TEXT[zone].wait : TEXT[zone].what}</p>
    {err && <div className="error">{err}</div>}
    {lines.length > 0 && <ul className="tiny auto-config-lines">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
  </div>;
}
