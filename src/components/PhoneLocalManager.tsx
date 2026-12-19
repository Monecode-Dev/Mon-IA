import { useEffect, useRef, useState } from "react";
import { Check, Download, Trash2, Zap } from "lucide-react";
import AutoSetup from "./AutoSetup";
import {
  PHONE_MODELS, deletePhoneModel, downloadPhoneModel, downloadedPhoneModels, phoneChat, phoneSupport, readPhoneConfig, readPhoneModel,
  savePhoneConfig, savePhoneModel, type PhoneConfig, type PhoneSupport
} from "../lib/phoneLocal";

/** Configuración del modo «Local Teléfono»: descargar, elegir, probar y borrar modelos que corren dentro del navegador. */
export default function PhoneLocalManager({ computer = false }: { computer?: boolean }) {
  const [support, setSupport] = useState<PhoneSupport | null>(null);
  const [have, setHave] = useState<string[]>([]);
  const [selected, setSelected] = useState(readPhoneModel());
  const [cfg, setCfg] = useState<PhoneConfig>(readPhoneConfig());
  const [dl, setDl] = useState<{ id: string; p: number; loaded: number; total: number } | null>(null);
  const [msg, setMsg] = useState(""); const [test, setTest] = useState(""); const [testing, setTesting] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const refresh = async () => { setHave(await downloadedPhoneModels()); };
  useEffect(() => { void phoneSupport().then(setSupport); void refresh(); return () => abort.current?.abort(); }, []);

  async function download(id: string) {
    const pm = PHONE_MODELS.find(m => m.id === id)!;
    if (support?.freeMB !== null && support?.freeMB !== undefined && support.freeMB < pm.sizeMB * 1.1) { setMsg(`No hay espacio suficiente: «${pm.name}» necesita ${pm.sizeMB} MB y quedan unos ${support.freeMB} MB.`); return; }
    abort.current = new AbortController(); setMsg(""); setDl({ id, p: 0, loaded: 0, total: pm.sizeMB });
    try {
      await downloadPhoneModel(id, (p, loaded, total) => setDl({ id, p, loaded, total }), abort.current.signal);
      await refresh(); pick(id); setMsg(`«${pm.name}» descargado. Ya funciona sin Internet.`);
    } catch (e) {
      setMsg((e as Error).name === "AbortError" ? "Descarga pausada. Si vuelves a pulsar Descargar, continúa donde se quedó." : (e as Error).name === "SpaceError" ? (e as Error).message : "No se pudo descargar. Revisa tu conexión (mejor con Wi-Fi) y vuelve a intentarlo: continúa donde se quedó.");
    } finally { setDl(null); }
  }
  function pick(id: string) { savePhoneModel(id); setSelected(id); }
  async function remove(id: string) {
    const pm = PHONE_MODELS.find(m => m.id === id)!;
    if (!confirm(`¿Borrar «${pm.name}» de este teléfono? Libera ${pm.sizeMB} MB.`)) return;
    await deletePhoneModel(id); await refresh();
    if (selected === id) pick("");
  }
  function setConfig(c: Partial<PhoneConfig>) { savePhoneConfig(c); setCfg(readPhoneConfig()); }
  async function runTest() {
    setTesting(true); setTest(""); const t0 = performance.now(); let first = 0;
    try {
      const answer = await phoneChat("Eres Mon IA. Responde en español en una sola frase.", [{ role: "user", content: "Preséntate en una frase." }], d => { if (!first) first = performance.now(); setTest(v => v + d); }, undefined, s => setTest(`${s}…`));
      const secs = (performance.now() - t0) / 1000;
      setTest(`${answer}\n\n✓ Funcionó en ${secs.toFixed(1)} s${first ? ` (primera palabra a los ${((first - t0) / 1000).toFixed(1)} s)` : ""}.`);
    } catch (e) { setTest(`✗ ${(e as Error).message || "No se pudo ejecutar el modelo."}`); }
    setTesting(false);
  }

  const ready = !!selected && have.includes(selected);
  return <div className="phone-local">
    {!computer && <AutoSetup mode="phone" onDone={() => { void refresh(); setSelected(readPhoneModel()); setCfg(readPhoneConfig()); }}/>}
    {computer ? <div className="notice"><div>
      <b>Modelo dentro del navegador (sin instalar nada)</b>
      <p className="tiny">Respaldo para cuando no tienes MonLocal, Ollama ni LM Studio: el modelo se descarga una vez y corre dentro de este navegador, sin Internet. Es más lento y sabe menos que un modelo instalado.</p>
    </div></div> : <div className="notice"><div>
      <b>Mon IA sin Internet, dentro de este teléfono</b>
      <p className="tiny">No hay que instalar nada: descargas un modelo una vez (mejor con Wi-Fi) y queda guardado en el navegador. Después funciona en modo avión. Las conversaciones se quedan solo en este teléfono y nunca se envían a la nube.</p>
      <p className="tiny">Es un modelo pequeño: sirve para charlar, explicar y resumir, pero sabe menos que el modo Nube, <b>puede equivocarse o inventar detalles</b> y no ve imágenes ni crea fotos. Solo conoce un resumen del canon de Clan Peluche; para datos exactos usa el modo Nube.</p>
      <p className="tiny">La primera respuesta tarda más (carga el modelo en memoria). En las pruebas, una respuesta con datos del canon tardó entre 30 y 90 segundos; depende mucho del teléfono.</p>
      <p className="tiny">Si al cargar falta memoria, Mon IA reintenta sola sin aceleración gráfica, con menos memoria de conversación y, si lo tienes descargado, con el modelo más ligero.</p>
    </div></div>}
    {support && <p className="tiny muted">
      Este navegador: {support.wasm ? "✓ puede ejecutar modelos" : "✗ no puede ejecutar modelos (actualiza Chrome)"}
      {" · "}{support.webgpu ? "aceleración gráfica disponible" : "solo procesador"}
      {support.ramGB ? ` · ${support.ramGB >= 8 ? "8 GB o más" : `~${support.ramGB} GB`} de RAM` : ""}
      {support.freeMB !== null ? ` · ${(support.freeMB / 1000).toFixed(1)} GB libres para modelos` : ""}
    </p>}
    {PHONE_MODELS.map(m => {
      const got = have.includes(m.id); const busy = dl?.id === m.id;
      const tight = support?.ramGB ? support.ramGB < m.minRamGB : false;
      return <div className={`phone-model${selected === m.id && got ? " on" : ""}`} key={m.id}>
        <div className="row between wrap">
          <div><b>{m.name}</b> <small className="muted">{m.sizeMB} MB · {m.license}</small><br/><small className="muted">{m.note}</small>
            {tight && <><br/><small className="warn">Tu teléfono podría tener poca memoria para este modelo.</small></>}</div>
          <div className="row">
            {got && (selected === m.id ? <span className="badge"><Check size={12}/> En uso</span> : <button className="secondary small" onClick={() => pick(m.id)}>Usar</button>)}
            {!got && !busy && <button className="primary small" disabled={!!dl || support?.wasm === false} onClick={() => void download(m.id)}><Download size={14}/> Descargar</button>}
            {busy && <button className="ghost small" onClick={() => abort.current?.abort()}>Pausar</button>}
            {got && <button className="ghost small" onClick={() => void remove(m.id)} aria-label={`Borrar ${m.name}`}><Trash2 size={14}/></button>}
          </div>
        </div>
        {busy && <div className="phone-progress"><div style={{ width: `${Math.round(dl!.p * 100)}%` }}/><span>{Math.round(dl!.p * 100)}% · {dl!.loaded} de {dl!.total} MB</span></div>}
      </div>;
    })}
    <div className="grid3">
      <label className="field">Memoria de la conversación
        <select value={cfg.context} onChange={e => setConfig({ context: Number(e.target.value) })}>
          <option value={2048}>Corta (más rápido)</option><option value={4096}>Media</option><option value={8192}>Larga (más memoria)</option></select></label>
      <label className="field">Largo de las respuestas
        <select value={cfg.maxOutputTokens} onChange={e => setConfig({ maxOutputTokens: Number(e.target.value) })}>
          <option value={256}>Cortas</option><option value={512}>Normales</option><option value={1024}>Largas</option></select></label>
      <label className="field">Creatividad
        <select value={cfg.temperature} onChange={e => setConfig({ temperature: Number(e.target.value) })}>
          <option value={0.3}>Precisa (inventa menos)</option><option value={0.7}>Normal</option><option value={1}>Creativa</option></select></label>
    </div>
    <div className="row"><button className="secondary" disabled={!ready || testing} onClick={() => void runTest()}><Zap size={14}/> {testing ? "Probando…" : "Probar el modelo"}</button>
      {!ready && <small className="muted">Descarga y elige un modelo para empezar.</small>}</div>
    {test && <div className="notice"><div style={{ whiteSpace: "pre-wrap" }}>{test}</div></div>}
    {msg && <div className="notice"><div>{msg}</div></div>}
  </div>;
}
