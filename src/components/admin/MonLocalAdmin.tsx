import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../../lib/firebase";
import AutoConfigBar from "./AutoConfigBar";
import { Smartphone } from "lucide-react";

const ALIASES = [
  ["Mon-5.5", "Rápido y equilibrado"], ["Mon-5.3-flash", "Respuestas rápidas"], ["Mon-6.3-smart", "Explicaciones cuidadosas"],
  ["Mon-7.5", "Modelo avanzado"], ["Mon-2.4-Picture", "Alias de imagen; visión local aún no está habilitada"], ["Mon-7.7", "Tareas complejas"],
  ["Mon-6.8-Code", "Programación"], ["Mon-10.2-Thinking", "Razonamiento avanzado"], ["Mon-9.8-code", "Programación avanzada"]
] as const;
type AliasConfig = { enabled: boolean; availabilityVerified: boolean; verificationSource: string; ollamaModel: string; context: number; minRamGb: number; minStorageGb: number; quantization: string; modalities: string; description: string; temperature: number; topP: number; maxOutputTokens: number };
type ModelMap = Record<string, AliasConfig>;
const emptyAlias = (): AliasConfig => ({ enabled: false, availabilityVerified: false, verificationSource: "", ollamaModel: "", context: 2048, minRamGb: 0, minStorageGb: 0, quantization: "", modalities: "", description: "", temperature: 0.7, topP: 0.9, maxOutputTokens: 1024 });
const defaults = (): ModelMap => Object.fromEntries(ALIASES.map(([id]) => [id, emptyAlias()]));

export default function MonLocalAdmin() {
  const [models, setModels] = useState<ModelMap>(defaults());
  const [enabled, setEnabled] = useState(false);
  const [lightMode, setLightMode] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("Cargando configuración…");
  useEffect(() => {
    if (!db) { setMessage("Firebase no está configurado."); return; }
    return onSnapshot(doc(db, "config", "monLocal"), snap => {
      const d = snap.data();
      if (!d) { setMessage("Aún no hay modelos locales asignados."); return; }
      setEnabled(d.enabled === true); setLightMode(d.lightMode !== false);
      const incoming = d.models && typeof d.models === "object" ? d.models as Partial<ModelMap> : {};
      setModels(Object.fromEntries(ALIASES.map(([id]) => [id, { ...emptyAlias(), ...(incoming[id] || {}) }])));
      setMessage("Configuración cargada.");
    }, () => setMessage("No se pudo leer config/monLocal."));
  }, []);
  function update(id: string, patch: Partial<AliasConfig>) { setModels(old => ({ ...old, [id]: { ...old[id], ...patch } })); }
  async function save() {
    if (!db) return;
    setSaving(true); setMessage("");
    try {
      for (const [id, m] of Object.entries(models)) {
        if (!m.enabled) continue;
        if (typeof m.ollamaModel !== "string" || !m.ollamaModel.trim() || !m.availabilityVerified || typeof m.verificationSource !== "string" || !m.verificationSource.startsWith("https://ollama.com/library/")) throw new Error(`${id}: confirma el identificador exacto y agrega su ficha oficial de Ollama antes de habilitarlo.`);
      }
      const publicModels = Object.fromEntries(ALIASES.map(([id]) => { const m = models[id]; return [id, { enabled: m.enabled, availabilityVerified: m.availabilityVerified, verificationSource: m.verificationSource, ollamaModel: m.ollamaModel, context: m.context, minRamGb: m.minRamGb, minStorageGb: m.minStorageGb, quantization: m.quantization, modalities: m.modalities, description: m.description, temperature: m.temperature, topP: m.topP, maxOutputTokens: m.maxOutputTokens }]; }));
      const batch = writeBatch(db);
      batch.set(doc(db, "config", "monLocal"), { enabled, lightMode, engine: "ollama", models, updatedAt: serverTimestamp() });
      batch.set(doc(db, "config", "monLocalCatalog"), { enabled, lightMode, models: publicModels, updatedAt: serverTimestamp() });
      await batch.commit();
      setMessage("Guardado. Los alias habilitados requieren un identificador y una ficha oficial de Ollama confirmados por el administrador.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo guardar. Comprueba que tu cuenta sea administradora."); }
    finally { setSaving(false); }
  }
  return <div>
    <AutoConfigBar zone="monlocal" canUndo/>
    <div className="notice"><b>MonLocal · administración central</b><p className="tiny">Mon-5.5, Mon-5.3-flash, Mon-6.3-smart, Mon-7.5, Mon-2.4-Picture, Mon-7.7, Mon-6.8-Code, Mon-10.2-Thinking y Mon-9.8-code son alias comerciales de Mon IA, no identificadores de modelos reales. El motor local seleccionado es Ollama (tercero). No se ofrece una descarga hasta que el administrador introduzca un identificador real comprobado en el catálogo.</p></div>
    <div className="panel">
      <label className="toggle-row"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)}/><span><b>Habilitar MonLocal</b><small className="muted">Habilita el uso de asignaciones locales verificadas.</small></span></label>
      <label className="toggle-row"><input type="checkbox" checked={lightMode} onChange={e => setLightMode(e.target.checked)}/><span><b>Permitir Modo Ligero</b><small className="muted">Prioriza modelos y contextos de menor consumo según los datos configurados.</small></span></label>
    </div>
    {ALIASES.map(([id, description]) => {
      const m = models[id] || emptyAlias();
      return <div className="panel" key={id}>
        <label className="toggle-row"><input type="checkbox" checked={m.enabled} onChange={e => update(id, { enabled: e.target.checked })}/><span><b>{id}</b><small className="muted">{description}</small></span></label>
        <label className="field">Identificador real exacto en Ollama<input value={m.ollamaModel} maxLength={160} placeholder="No asignado · nombre:tag" onChange={e => update(id, { ollamaModel: e.target.value.trim(), availabilityVerified: false })}/></label>
        <label className="field">Ficha oficial del modelo<input value={m.verificationSource} maxLength={300} placeholder="https://ollama.com/library/..." onChange={e => update(id, { verificationSource: e.target.value.trim(), availabilityVerified: false })}/></label>
        <label className="check"><input type="checkbox" checked={m.availabilityVerified} onChange={e => update(id, { availabilityVerified: e.target.checked })}/> Confirmo que el identificador y la etiqueta exacta aparecen en la ficha oficial de Ollama</label>
        <div className="grid2">
          <label className="field">Contexto solicitado (tokens)<input type="number" min={512} max={131072} step={512} value={m.context} onChange={e => update(id, { context: Math.min(131072, Math.max(512, Number(e.target.value) || 512)) })}/></label>
          <label className="field">RAM mínima estimada (GB; 0 = sin dato verificado)<input type="number" min={0} max={512} value={m.minRamGb} onChange={e => update(id, { minRamGb: Math.min(512, Math.max(0, Number(e.target.value) || 0)) })}/></label>
          <label className="field">Almacenamiento mínimo estimado (GB; 0 = sin dato verificado)<input type="number" min={0} max={2048} value={m.minStorageGb} onChange={e => update(id, { minStorageGb: Math.min(2048, Math.max(0, Number(e.target.value) || 0)) })}/></label>
          <label className="field">Cuantización<input value={m.quantization} maxLength={40} placeholder="Pendiente de verificar" onChange={e => update(id, { quantization: e.target.value })}/></label>
          <label className="field">Modalidades declaradas por el administrador<input value={m.modalities} maxLength={80} placeholder="Pendiente de verificar" onChange={e => update(id, { modalities: e.target.value })}/></label>
          <label className="field">Temperatura<input type="number" min={0} max={2} step={0.05} value={m.temperature} onChange={e => update(id, { temperature: Math.min(2, Math.max(0, Number(e.target.value) || 0)) })}/></label>
          <label className="field">Top P<input type="number" min={0} max={1} step={0.05} value={m.topP} onChange={e => update(id, { topP: Math.min(1, Math.max(0, Number(e.target.value) || 0)) })}/></label>
          <label className="field">Máximo de tokens de salida<input type="number" min={64} max={8192} step={64} value={m.maxOutputTokens} onChange={e => update(id, { maxOutputTokens: Math.min(8192, Math.max(64, Number(e.target.value) || 64)) })}/></label>
        </div>
        <label className="field">Descripción y capacidades verificadas<textarea value={m.description} maxLength={1200} rows={3} onChange={e => update(id, { description: e.target.value })} placeholder="Declara texto/imagen solo después de comprobarlo con el modelo real. El panel no verifica las capacidades automáticamente; Local Computadora admite solo texto."/></label>
        <p className="tiny muted">Proveedor/motor: Ollama · Modalidad local: computadora. La disponibilidad e instalación se comprueban en el dispositivo; esta ficha no prueba compatibilidad por sí sola.</p>
      </div>;
    })}
    <div className="panel"><b><Smartphone size={15}/> Local Teléfono</b>
      <p className="tiny muted">No hay nada que configurar aquí: el modelo corre dentro del navegador de cada teléfono. En Configuración → Modos de IA → Local Teléfono, el botón «Configurar todo» elige Qwen2.5 0.5B o 1.5B según la memoria del teléfono, lo descarga, lo deja elegido y lo prueba. El botón de arriba revisa que esas descargas funcionen.</p></div>
    <div className="cfg-save"><button className="primary" disabled={saving} onClick={() => void save()}>{saving ? "Guardando…" : "Guardar MonLocal"}</button></div>
    {message && <p className="tiny muted" role="status">{message}</p>}
  </div>;
}
