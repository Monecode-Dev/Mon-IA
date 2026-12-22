import { useEffect, useState } from "react";
import { CheckCircle2, CircleSlash, Cloud, RefreshCw } from "lucide-react";
import { ENGINE_NAMES, detectEngines, readCloudBackup, readEnginePref, saveCloudBackup, saveEnginePref, type EnginePref, type EngineStatus } from "../lib/localEngines";

const ORIGIN = typeof location !== "undefined" ? location.origin : "https://mon-ia-system.vercel.app";

/**
 * Respaldos de los modos locales: qué motores hay en este equipo, cuál se prueba primero
 * y si se permite responder con la nube cuando nada local funciona (apagado por defecto).
 */
export default function LocalBackups({ mode }: { mode: "computer" | "phone" }) {
  const [list, setList] = useState<EngineStatus[] | null>(null); const [busy, setBusy] = useState(false);
  const [pref, setPref] = useState<EnginePref>(readEnginePref());
  const [cloud, setCloud] = useState(readCloudBackup());
  const [help, setHelp] = useState<"ollama" | "lmstudio" | null>(null);
  const refresh = async () => { setBusy(true); try { setList(await detectEngines()); } finally { setBusy(false); } };
  useEffect(() => { if (mode === "computer") void refresh(); }, [mode]);
  const pick = (v: EnginePref) => { saveEnginePref(v); setPref(v); };
  const toggleCloud = (on: boolean) => { saveCloudBackup(on); setCloud(on); };

  return <div className="notice local-backups"><div>
    {mode === "computer" && <>
      <b>Motores en esta computadora</b>
      <p className="tiny">Mon IA prueba en orden y, si uno no responde, pasa al siguiente sin que tengas que hacer nada. Todo se queda en tu equipo.</p>
      {list ? <ul className="engine-list tiny">{list.map(e => <li key={e.id}>
        {e.ok ? <CheckCircle2 size={14} className="mb-ok"/> : <CircleSlash size={14} className="muted"/>}
        <b>{ENGINE_NAMES[e.id]}</b> <span className="muted">· {e.note}</span>
        {!e.ok && e.id === "ollama" && <button className="link tiny" onClick={() => setHelp(help === "ollama" ? null : "ollama")}>Cómo conectarlo</button>}
        {!e.ok && e.id === "lmstudio" && <button className="link tiny" onClick={() => setHelp(help === "lmstudio" ? null : "lmstudio")}>Cómo conectarlo</button>}
      </li>)}</ul> : <p className="tiny muted">Revisando…</p>}
      {help === "ollama" && <ol className="tiny">
        <li>Instala Ollama (gratis) desde <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">ollama.com/download</a>. Sirve en Windows, Mac y Linux.</li>
        <li>Permite que esta página lo use: crea la variable de entorno <code>OLLAMA_ORIGINS</code> con el valor <code>{ORIGIN}</code> y vuelve a abrir Ollama.</li>
        <li>Descarga un modelo, por ejemplo <code>ollama pull qwen2.5:1.5b</code>, y pulsa «Revisar de nuevo».</li>
      </ol>}
      {help === "lmstudio" && <ol className="tiny">
        <li>En LM Studio, abre «Developer» y activa «Start server» (puerto 1234).</li>
        <li>En la configuración del servidor activa «Enable CORS» y carga un modelo.</li>
        <li>Pulsa «Revisar de nuevo».</li>
      </ol>}
      <div className="row wrap">
        <label className="field" style={{ margin: 0 }}>Probar primero
          <select value={pref} onChange={e => pick(e.target.value as EnginePref)}>
            <option value="auto">Automático (el que funcionó la última vez)</option>
            {(["monlocal", "ollama", "lmstudio", "browser"] as const).map(id => <option key={id} value={id}>{ENGINE_NAMES[id]}</option>)}
          </select></label>
        <button className="secondary small" onClick={() => void refresh()} disabled={busy}><RefreshCw size={14}/> {busy ? "Revisando…" : "Revisar de nuevo"}</button>
      </div>
      <p className="tiny muted">«En el navegador» no necesita instalar nada: usa los modelos que descargas abajo en «Modelo dentro del navegador».</p>
    </>}
    <label className="row" style={{ gap: 8, marginTop: mode === "computer" ? 10 : 0 }}>
      <input type="checkbox" checked={cloud} onChange={e => toggleCloud(e.target.checked)}/>
      <span><b><Cloud size={13}/> Respaldo en la nube</b><br/><small className="muted">Si {mode === "computer" ? "ningún motor de este equipo" : "este teléfono"} puede responder (poca memoria, navegador antiguo o sin modelo), contesta un modelo Mon en la nube y gasta un mensaje de tu plan. Viene apagado: sin esto, tus conversaciones nunca salen del dispositivo.</small></span>
    </label>
  </div></div>;
}
