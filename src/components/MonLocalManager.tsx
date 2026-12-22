import { useCallback, useEffect, useRef, useState } from "react";
import { Cpu, Download, HardDrive, Play, RefreshCw, Trash2, Square } from "lucide-react";
import { MON_LOCAL_URL, readLocalAlias, readLocalModel, saveLocalModel } from "../lib/monLocal";
import { doc, onSnapshot } from "firebase/firestore";
import AutoSetup from "./AutoSetup";
import { db } from "../lib/firebase";

type Model = { name: string; size: number; modifiedAt?: string; running?: boolean };
type AliasInfo = { enabled?: boolean; availabilityVerified?: boolean; verificationSource?: string; ollamaModel?: string; context?: number; minRamGb?: number; minStorageGb?: number; quantization?: string; modalities?: string; description?: string; temperature?: number; topP?: number; maxOutputTokens?: number };
type LocalCatalogCache = { enabled: boolean; lightMode: boolean; models: Record<string, AliasInfo> };
function readCatalogCache(): LocalCatalogCache { try { const c = JSON.parse(localStorage.getItem("mon-ai-local-catalog-v1") || "{}"); return { enabled: c.enabled === true, lightMode: c.lightMode !== false, models: c.models && typeof c.models === "object" ? c.models : {} }; } catch { return { enabled: false, lightMode: true, models: {} }; } }
type Resources = { cpu?: string; cpuCores?: number | null; totalRamBytes?: number; freeRamBytes?: number; storage?: { path?: string; freeBytes?: number; totalBytes?: number; available?: boolean }; gpu?: { detected: boolean; note?: string } };
const fmt = (n?: number) => n == null || !Number.isFinite(n) ? "No disponible" : n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${(n / 1024 ** 2).toFixed(0)} MB`;
const supportsText = (a: AliasInfo) => (a.modalities || "").split(/[;,\s]+/).some(x => ["texto", "text"].includes(x.toLowerCase()));
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${MON_LOCAL_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store" });
  const d = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(d.error || `MonLocal respondió ${r.status}`);
  return d;
}
export default function MonLocalManager() {
  const [models, setModels] = useState<Model[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false); // hasta leer la lista real no se toca el modelo guardado
  const [aliases, setAliases] = useState<Record<string, AliasInfo>>(() => readCatalogCache().models);
  const [catalogEnabled, setCatalogEnabled] = useState(() => readCatalogCache().enabled);
  const [catalogLightMode, setCatalogLightMode] = useState(() => readCatalogCache().lightMode);
  const [resources, setResources] = useState<Resources | null>(null);
  const [engine, setEngine] = useState("Sin comprobar");
  const [modelId, setModelId] = useState("");
  const [selectedModel, setSelectedModel] = useState(() => readLocalModel());
  const [selectedAlias, setSelectedAlias] = useState(() => readLocalAlias());
  const [busy, setBusy] = useState(false);
  const [pulling, setPulling] = useState(false);
  const pullAbort = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    setBusy(true); setMessage("");
    try {
      const [h, r] = await Promise.all([api<{ engine: string; engineVersion?: string }>('/health'), api<Resources>('/system/resources')]);
      setEngine(h.engine === "Ollama" ? `Ollama ${h.engineVersion || "conectado"}` : "Ollama no está iniciado"); setResources(r);
      if (h.engine === "Ollama") { const m = await api<{ models: Model[] }>('/models'); setModels(m.models || []); setModelsLoaded(true); } else { setModels([]); setModelsLoaded(false); }
    } catch (e) { setModelsLoaded(false); setEngine("MonLocal no detectado"); setMessage(e instanceof TypeError ? "MonLocal no está abierto en esta computadora. Ábrelo, o pulsa «Configurar todo»: si no lo tienes, Mon IA busca otro motor o usa un modelo dentro del navegador." : e instanceof Error ? e.message : "No se pudo consultar MonLocal."); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "config", "monLocalCatalog"), snap => {
      const d = snap.data(); const isEnabled = d?.enabled === true; const isLight = d?.lightMode !== false;
      const nextAliases = d?.models && typeof d.models === "object" ? d.models as Record<string, AliasInfo> : {};
      setCatalogEnabled(isEnabled); setCatalogLightMode(isLight); setAliases(nextAliases);
      try { localStorage.setItem("mon-ai-local-catalog-v1", JSON.stringify({ enabled: isEnabled, lightMode: isLight, models: nextAliases })); } catch { /* cache local opcional */ }
      // La selección se valida en un efecto cuando también esté disponible la lista de modelos instalados.
    }, () => { setMessage("No se pudo actualizar el catálogo remoto; se conserva la última copia local disponible."); });
  }, []);
  useEffect(() => {
    if (!selectedAlias) return; // modelo elegido sin alias (p. ej. por «Configurar todo»): se respeta
    if (!modelsLoaded) return;   // MonLocal cerrado o aún cargando: no borrar lo que la persona eligió
    const alias = aliases[selectedAlias];
    const installed = alias?.ollamaModel && models.some(m => m.name === alias.ollamaModel);
    if (alias?.enabled && installed) { setSelectedModel(alias.ollamaModel || ""); saveLocalModel(alias.ollamaModel || "", { context: alias.context, temperature: alias.temperature, topP: alias.topP, maxOutputTokens: alias.maxOutputTokens }, selectedAlias); }
    else { setSelectedModel(""); saveLocalModel("", undefined, selectedAlias); }
  }, [aliases, models, modelsLoaded, selectedAlias]);
  const configuredAliases = Object.entries(aliases).filter(([, a]) => a.enabled && a.availabilityVerified === true && Boolean(a.ollamaModel) && supportsText(a) && (a.verificationSource || "").startsWith("https://ollama.com/library/"));
  const compatibleAliases = configuredAliases.filter(([, a]) => (a.minRamGb || 0) > 0 && (a.minStorageGb || 0) > 0 && resources?.freeRamBytes != null && resources.storage?.freeBytes != null && resources.freeRamBytes >= a.minRamGb! * 1024 ** 3 && resources.storage.freeBytes >= a.minStorageGb! * 1024 ** 3);
  const recommendedAlias = [...compatibleAliases].sort((a, b) => catalogLightMode ? (a[1].minRamGb || 1) - (b[1].minRamGb || 1) : (b[1].context || 2048) - (a[1].context || 2048))[0];
  async function openOllamaDownload() {
    try { await api("/open/ollama", { method: "POST" }); } catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo abrir el sitio oficial."); }
  }
  async function engineAction(action: "start" | "stop") {
    setBusy(true); setMessage("");
    try { const r = await api<{ message?: string }>(`/engine/${action}`, { method: "POST", body: "{}" }); setMessage(r.message || "Solicitud enviada."); await refresh(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo cambiar el estado del motor."); }
    finally { setBusy(false); }
  }
  function chooseAlias(aliasId: string) {
    if (!aliasId) { setSelectedAlias(""); setSelectedModel(""); saveLocalModel("", undefined, ""); return; }
    const alias = aliases[aliasId]; if (!alias?.ollamaModel || !supportsText(alias) || alias.availabilityVerified !== true) { setMessage("Este alias no tiene disponibilidad y modalidad de texto verificadas por el administrador."); return; }
    const ramNeed = (alias.minRamGb || 0) * 1024 ** 3;
    const warnings: string[] = [];
    if (!ramNeed) warnings.push("el administrador no ha configurado un requisito de RAM verificado");
    else if (resources?.freeRamBytes == null) warnings.push("no se pudo medir la RAM libre");
    else if (resources.freeRamBytes < ramNeed) warnings.push(`RAM libre ${fmt(resources.freeRamBytes)} menor que el requisito estimado ${fmt(ramNeed)}`);
    if (!(alias.minStorageGb || 0)) warnings.push("el administrador no ha configurado un requisito de almacenamiento verificado");
    else if (resources?.storage?.freeBytes == null) warnings.push("no se pudo medir el espacio libre");
    else if (resources.storage.freeBytes < alias.minStorageGb! * 1024 ** 3) warnings.push(`espacio libre ${fmt(resources.storage.freeBytes)} menor que el requisito estimado ${alias.minStorageGb} GB`);
    if (warnings.length && !window.confirm(`Advertencia de compatibilidad para ${aliasId}: ${warnings.join("; ")}. El modelo podría no iniciar o afectar a otras aplicaciones. ¿Quieres seleccionarlo de todas formas?`)) return;
    setSelectedAlias(aliasId); setSelectedModel(alias.ollamaModel);
    saveLocalModel(alias.ollamaModel, { context: alias.context, temperature: alias.temperature, topP: alias.topP, maxOutputTokens: alias.maxOutputTokens }, aliasId);
  }
  async function pull() {
    const name = modelId.trim();
    if (!name || !/^[a-zA-Z0-9._:/-]{1,160}$/.test(name) || name.includes("..")) { setMessage("Escribe un identificador válido del catálogo oficial de Ollama."); return; }
    const configured = Object.entries(aliases).find(([, a]) => a.enabled && a.availabilityVerified === true && a.ollamaModel === name && supportsText(a) && (a.verificationSource || "").startsWith("https://ollama.com/library/"))?.[1];
    if (!configured) { setMessage("Este identificador no está en el catálogo local verificado. Pide al administrador que confirme la ficha oficial de Ollama antes de descargarlo."); return; }
    const warnings: string[] = [];
    {
      if (!(configured.minRamGb || 0)) warnings.push("El administrador no configuró un requisito de RAM verificado.");
      else if (resources?.freeRamBytes == null) warnings.push("No se pudo medir la RAM libre.");
      else if (resources.freeRamBytes < configured.minRamGb! * 1024 ** 3) warnings.push(`RAM libre ${fmt(resources.freeRamBytes)} menor que el requisito estimado de ${configured.minRamGb} GB.`);
      if (!(configured.minStorageGb || 0)) warnings.push("El administrador no configuró un requisito de almacenamiento verificado.");
      else if (resources?.storage?.freeBytes == null) warnings.push("No se pudo medir el espacio libre.");
      else if (resources.storage.freeBytes < configured.minStorageGb! * 1024 ** 3) warnings.push(`Espacio libre ${fmt(resources.storage.freeBytes)} menor que el requisito estimado de ${configured.minStorageGb} GB.`);
    }
    const warningText = warnings.length ? `\n\nADVERTENCIA:\n${warnings.join("\n")}\nEl modelo podría no iniciar o afectar al equipo. ` : "";
    if (!window.confirm(`Se descargará «${name}». Puede ocupar varios GB y consumir datos de Internet.${warningText}Ollama informará el tamaño real durante la descarga; MonLocal la cancelará si supera el espacio libre detectado. ¿Continuar?`)) return;
    setBusy(true); setPulling(true); setProgress("Preparando descarga…"); setMessage(""); pullAbort.current = new AbortController();
    try {
      const response = await fetch(`${MON_LOCAL_URL}/models/pull`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: name, confirm: true }), signal: pullAbort.current.signal, cache: "no-store" });
      if (!response.ok || !response.body) { const d = await response.json().catch(() => ({})); throw new Error(d.error || `Ollama respondió ${response.status}`); }
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
      for (;;) {
        const { done, value } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true });
        let i; while ((i = buffer.indexOf("\n")) >= 0) { const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); if (!line.trim()) continue; const p = JSON.parse(line) as { status?: string; completed?: number; total?: number; error?: string }; if (p.error) throw new Error(p.error); if (p.total && resources?.storage?.freeBytes != null && p.total > resources.storage.freeBytes) { await reader.cancel(); throw new Error(`Espacio insuficiente: el modelo informa ${fmt(p.total)} y solo hay ${fmt(resources.storage.freeBytes)} libres. No se continuará la descarga.`); } setProgress(p.total ? `${p.status || "Descargando"} · ${Math.min(100, Math.round((p.completed || 0) / p.total * 100))}% (${fmt(p.completed)} / ${fmt(p.total)})` : p.status || "Descargando…"); }
      }
      setProgress("Descarga completada."); setModelId(""); await refresh();
    } catch (e) { setMessage((e as Error).name === "AbortError" ? "Descarga cancelada. Ollama puede reanudarla si vuelves a solicitar el mismo modelo." : e instanceof Error ? e.message : "La descarga no se completó."); }
    finally { setBusy(false); setPulling(false); pullAbort.current = null; }
  }
  async function chooseDirectory() {
    setBusy(true); setMessage("");
    try { const r = await api<{ canceled?: boolean; message?: string }>("/settings/choose-model-directory", { method: "POST", body: "{}" }); if (!r.canceled) setMessage(`${r.message || "Ubicación guardada."} Cierra y vuelve a iniciar el motor para aplicar el cambio.`); await refresh(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo cambiar la carpeta."); }
    finally { setBusy(false); }
  }
  async function remove(name: string) {
    if (!window.confirm(`¿Eliminar «${name}» del almacenamiento local? Esta acción no se puede deshacer.`)) return;
    setBusy(true); try { await api('/models/delete', { method: 'POST', body: JSON.stringify({ model: name, confirm: true }) }); if (selectedModel === name) { setSelectedModel(""); setSelectedAlias(""); saveLocalModel("", undefined, ""); } setMessage(`Modelo ${name} eliminado.`); await refresh(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo eliminar el modelo."); } finally { setBusy(false); }
  }
  return <div className="panel">
    <div className="row between"><h3><Cpu size={18}/> MonLocal · modelos locales</h3><button className="secondary small" onClick={() => void refresh()} disabled={busy}><RefreshCw size={14}/> Actualizar</button></div>
    <p className="tiny muted">La inferencia se ejecuta en este equipo mediante Ollama (software de terceros). Este panel nunca cambia automáticamente a proveedores en la nube.</p>
    <AutoSetup mode="computer" onDone={() => { setSelectedAlias(readLocalAlias()); setSelectedModel(readLocalModel()); void refresh(); }}/>
    <p className="tiny"><b>Motor:</b> {engine}</p>
    <div className="row wrap"><button className="secondary small" onClick={() => void engineAction("start")} disabled={busy}><Play size={14}/> Iniciar motor</button><button className="secondary small" onClick={() => void engineAction("stop")} disabled={busy}><Square size={14}/> Detener motor iniciado por MonLocal</button><button className="ghost small" onClick={() => void openOllamaDownload()}>Instalar Ollama desde su web oficial</button></div>
    {resources && <div className="grid2"><div className="notice"><b>Memoria RAM</b><p className="tiny">{fmt(resources.totalRamBytes)} total · {fmt(resources.freeRamBytes)} libre</p></div><div className="notice"><b>Procesador</b><p className="tiny">{resources.cpu || "No disponible"} · {resources.cpuCores ?? "?"} núcleos</p></div><div className="notice"><b><HardDrive size={14}/> Almacenamiento de modelos</b><p className="tiny">{fmt(resources.storage?.freeBytes)} libre / {fmt(resources.storage?.totalBytes)} total</p><p className="tiny muted">{resources.storage?.path}</p><button className="secondary small" onClick={() => void chooseDirectory()} disabled={busy}>Cambiar carpeta…</button></div><div className="notice"><b>GPU</b><p className="tiny">{resources.gpu?.note || "Detección no disponible"}</p></div></div>}
    <label className="field">Identificador de descarga seleccionado desde el catálogo verificado<input value={modelId} readOnly placeholder="Elige un alias verificado arriba" maxLength={160}/></label>
    <p className="tiny muted">No se muestran modelos ficticios. Consulta el catálogo oficial y verifica su licencia, tamaño, cuantización y requisitos antes de descargar. Ollama reanuda descargas interrumpidas cuando el registro y el motor lo permiten.</p>
    <button className="primary" onClick={() => void pull()} disabled={busy || !modelId.trim()}><Download size={15}/> Descargar modelo elegido</button>
    {progress && <p className="tiny" role="status">{progress}</p>}
    {pulling && <button className="ghost small" onClick={() => pullAbort.current?.abort()}>Cancelar descarga</button>}
    <h4>Modo adaptativo</h4>
    <p className="tiny muted">{catalogLightMode ? "Modo Ligero activo: se priorizan alias con menor requisito de RAM entre los compatibles." : "Modo Adaptativo: se prioriza el mayor contexto configurado entre los alias que caben en los recursos libres."}</p>
    {recommendedAlias ? <div className="notice"><b>Recomendación: {recommendedAlias[0]}</b><p className="tiny">Modelo asignado: {recommendedAlias[1].ollamaModel} · RAM mínima configurada: {recommendedAlias[1].minRamGb} GB · almacenamiento mínimo: {recommendedAlias[1].minStorageGb} GB · contexto solicitado: {recommendedAlias[1].context || 2048}</p>{!models.some(m => m.name === recommendedAlias[1].ollamaModel) && <button className="secondary small" onClick={() => setModelId(recommendedAlias[1].ollamaModel || "")}>Preparar descarga de este alias</button>}</div> : <p className="tiny muted">No hay un alias habilitado que cumpla los requisitos de RAM y almacenamiento configurados, o todavía no se detectan los recursos.</p>}
    {configuredAliases.map(([alias, a]) => !models.some(m => m.name === a.ollamaModel) && <div className="row between" key={alias}><span className="tiny">{alias} · {a.ollamaModel} · {/^https?:\/\//i.test(a.verificationSource ?? "") ? <a href={a.verificationSource} target="_blank" rel="noopener noreferrer">ficha verificada</a> : "sin ficha"}</span><button className="ghost small" onClick={() => setModelId(a.ollamaModel || "")}>Preparar</button></div>)}
    <h4>Modelo para el chat local</h4>
    <label className="field">Alias Mon asignado por el administrador<select value={selectedAlias} onChange={e => chooseAlias(e.target.value)}><option value="">Selecciona un alias instalado…</option>{catalogEnabled && Object.entries(aliases).filter(([, a]) => a.enabled && a.availabilityVerified === true && a.ollamaModel && supportsText(a) && models.some(m => m.name === a.ollamaModel) && (a.verificationSource || "").startsWith("https://ollama.com/library/")).map(([alias, a]) => <option key={alias} value={alias}>{alias} → {a.ollamaModel} · {fmt(models.find(m => m.name === a.ollamaModel)?.size)}</option>)}</select></label>
    {!catalogEnabled && <p className="tiny muted">El administrador todavía no ha publicado un catálogo local habilitado. Configura primero los alias en el panel de Mon IA.</p>}
    {catalogEnabled && !Object.entries(aliases).some(([, a]) => a.enabled && a.availabilityVerified === true && a.ollamaModel && supportsText(a) && models.some(m => m.name === a.ollamaModel) && (a.verificationSource || "").startsWith("https://ollama.com/library/")) && <p className="tiny muted">No hay alias de texto verificados cuyo modelo esté instalado. Pide al administrador que publique el identificador y su ficha oficial; luego descarga y actualiza.</p>}
    <p className="tiny muted">La selección se guarda solo en este dispositivo. Las conversaciones se almacenan en localStorage de este navegador y no se sincronizan a Firestore. No hay cambio automático a Nube.</p>
    <h4>Modelos instalados ({models.length})</h4>
    {models.length ? models.map(m => <div className="row between" key={m.name} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}><div><b>{m.name}</b><p className="tiny muted">{fmt(m.size)} · {m.running ? "En ejecución" : "Instalado"}</p></div><button className="ghost small" onClick={() => void remove(m.name)} disabled={busy} aria-label={`Eliminar ${m.name}`}><Trash2 size={15}/> Eliminar</button></div>) : <p className="tiny muted">No hay modelos instalados o el motor no está disponible.</p>}
    {message && <p className="tiny" role="status">{message}</p>}
  </div>;
}
