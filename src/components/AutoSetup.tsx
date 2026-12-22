import { MONLOCAL_DOWNLOAD } from "../lib/downloads";
import { useRef, useState } from "react";
import { Check, Circle, Download, Loader2, Sparkles, X } from "lucide-react";
import { MON_LOCAL_URL, checkMonLocal, saveLocalModel } from "../lib/monLocal";
import { PHONE_MODELS, downloadPhoneModel, downloadedPhoneModels, phoneChat, phoneSupport, savePhoneConfig, savePhoneModel } from "../lib/phoneLocal";
import { COMPUTER_MODELS, initialSteps, pickComputerModel, pickPhoneModel, type SetupStep } from "../lib/autoSetup";
import { installOllama } from "../lib/installs";
import { detectEngines, pickOllamaModel, saveEnginePref } from "../lib/localEngines";

const GB = 1024 ** 3;
const gb = (n?: number | null) => (n == null ? "?" : `${(n / GB).toFixed(1)} GB`);
type Health = { engine: string; engineVersion?: string };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function local<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${MON_LOCAL_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) }, cache: "no-store" });
  const d = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(d.error || `MonLocal respondió ${r.status}`);
  return d;
}

/** El alias Mon del catálogo del administrador que usa este modelo de Ollama (para que el panel lo muestre elegido). */
function aliasFor(tag: string): string {
  try {
    const c = JSON.parse(localStorage.getItem("mon-ai-local-catalog-v1") || "{}") as { enabled?: boolean; models?: Record<string, { enabled?: boolean; availabilityVerified?: boolean; ollamaModel?: string }> };
    if (c.enabled !== true || !c.models) return "";
    return Object.entries(c.models).find(([, a]) => a.enabled && a.availabilityVerified === true && a.ollamaModel === tag)?.[0] ?? "";
  } catch { return ""; }
}

function Steps({ steps }: { steps: SetupStep[] }) {
  return <ul className="tiny" style={{ listStyle: "none", padding: 0, margin: "8px 0" }}>
    {steps.map(s => <li key={s.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "3px 0" }}>
      {s.state === "run" ? <Loader2 size={14} className="spin"/> : s.state === "ok" ? <Check size={14}/> : s.state === "fail" ? <X size={14}/> : <Circle size={14} style={{ opacity: .4 }}/>}
      <span><b>{s.label}</b>{s.note ? <> · <span className={s.state === "fail" ? "warn" : "muted"}>{s.note}</span></> : null}</span></li>)}
  </ul>;
}

/** Botón «Configurar todo por mí» para Local Computadora (MonLocal + Ollama) y Local Teléfono (dentro del navegador). */
export default function AutoSetup({ mode, onDone, quick = false }: { mode: "computer" | "phone"; /** true = quedó funcionando. */ onDone?: (ok: boolean) => void; /** Dentro de «Mon Local»: un solo botón y usa lo que ya esté instalado. */ quick?: boolean }) {
  const [steps, setSteps] = useState<SetupStep[]>([]); const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState<"monlocal" | "ollama" | null>(null); const [done, setDone] = useState("");
  const abort = useRef<AbortController | null>(null);
  const upd = (id: string, p: Partial<SetupStep>) => setSteps(a => a.map(s => (s.id === id ? { ...s, ...p } : s)));

  async function runComputer(): Promise<boolean> {
    setSteps(initialSteps([["monlocal", "Programa MonLocal"], ["motor", "Motor Ollama"], ["equipo", "Tu equipo"], ["modelo", "Descargar el modelo"], ["listo", "Dejarlo listo"]]));
    // 1) MonLocal
    upd("monlocal", { state: "run" });
    const st = await checkMonLocal(2500);
    if (!st.ok) return runComputerBackup();
    upd("monlocal", { state: "ok", note: `versión ${st.version || "activa"}` });
    // 2) Ollama
    upd("motor", { state: "run" });
    let h = await local<Health>("/health").catch((): Health => ({ engine: "" }));
    if (h.engine !== "Ollama") {
      try { await local("/engine/start", { method: "POST", body: "{}" }); }
      catch {
        // MonLocal nuevo lo instala con tu permiso; si no puede, se sigue con el modelo del navegador para no dejarte a medias.
        const ins = await installOllama(note => upd("motor", { note }));
        if (!ins.ok) { if (quick) return runComputerBackup(); upd("motor", { state: "fail", note: ins.note }); setGuide("ollama"); if (ins.unsupported) void local("/open/ollama", { method: "POST" }).catch(() => undefined); return false; }
        await local("/engine/start", { method: "POST", body: "{}" }).catch(() => undefined);
      }
      for (let i = 0; i < 14 && h.engine !== "Ollama"; i++) { await sleep(2000); h = await local<Health>("/health").catch((): Health => ({ engine: "" })); }
      if (h.engine !== "Ollama") { upd("motor", { state: "fail", note: "no respondió a tiempo; ábrelo y vuelve a intentar" }); return false; }
    }
    upd("motor", { state: "ok", note: `Ollama ${h.engineVersion || ""}`.trim() });
    // Ya hay un modelo descargado: se usa ese y no se baja otro.
    if (quick) {
      const mine = pickOllamaModel((await local<{ models: { name: string }[] }>("/models").catch(() => ({ models: [] }))).models.map(m => m.name), "");
      if (mine) {
        saveLocalModel(mine, { context: 4096, temperature: 0.7, topP: 0.9, maxOutputTokens: 1024 }, aliasFor(mine)); saveEnginePref("auto");
        upd("equipo", { state: "skip", note: "no hace falta" }); upd("modelo", { state: "ok", note: `ya tenías ${mine}` }); upd("listo", { state: "ok" });
        setDone("Listo: Mon IA usará el modelo que ya tenías en esta computadora."); return true;
      }
    }
    // 3) Equipo → modelo
    upd("equipo", { state: "run" });
    const r = await local<{ freeRamBytes?: number; totalRamBytes?: number; storage?: { freeBytes?: number } }>("/system/resources");
    const pick = pickComputerModel(r.freeRamBytes ?? null, r.storage?.freeBytes ?? null);
    if (!pick) { upd("equipo", { state: "fail", note: `solo hay ${gb(r.storage?.freeBytes)} libres; libera espacio (hacen falta unos ${(COMPUTER_MODELS[COMPUTER_MODELS.length - 1].sizeMB * 1.3 / 1024).toFixed(1)} GB)` }); return false; }
    upd("equipo", { state: "ok", note: `${gb(r.freeRamBytes)} de RAM libre → ${pick.name} (${pick.license})` });
    // 4) Descarga (gratis; Ollama reanuda si se corta)
    upd("modelo", { state: "run" });
    const have = await local<{ models: { name: string }[] }>("/models").catch(() => ({ models: [] }));
    if (have.models.some(m => m.name === pick.tag)) upd("modelo", { state: "ok", note: "ya estaba descargado" });
    else {
      abort.current = new AbortController();
      const res = await fetch(`${MON_LOCAL_URL}/models/pull`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: pick.tag, confirm: true }), signal: abort.current.signal, cache: "no-store" });
      if (!res.ok || !res.body) { const d = await res.json().catch(() => ({})) as { error?: string }; throw new Error(d.error || `Ollama respondió ${res.status}`); }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { done: end, value } = await reader.read(); if (end) break; buf += dec.decode(value, { stream: true });
        let i: number; while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue;
          const p = JSON.parse(line) as { status?: string; completed?: number; total?: number; error?: string }; if (p.error) throw new Error(p.error);
          if (p.total) upd("modelo", { note: `${Math.min(100, Math.round((p.completed || 0) / p.total * 100))} % de ${gb(p.total)}` });
        }
      }
      upd("modelo", { state: "ok", note: "descargado" });
    }
    // 5) Dejarlo listo
    upd("listo", { state: "run" });
    const alias = aliasFor(pick.tag);
    saveLocalModel(pick.tag, { context: 4096, temperature: 0.7, topP: 0.9, maxOutputTokens: 1024 }, alias); saveEnginePref("auto");
    upd("listo", { state: "ok", note: alias ? `elegido como ${alias}` : "modelo elegido y guardado" });
    setDone("Listo. Ahora, arriba en «Modos de IA», deja elegido «Local Computadora» y abre un chat.");
    return true;
  }

  /** Sin MonLocal: Ollama directo, LM Studio o, si no hay nada instalado, un modelo dentro del navegador. */
  async function runComputerBackup(): Promise<boolean> {
    setSteps(initialSteps([["monlocal", "Programa MonLocal"], ["otros", "Ollama o LM Studio"], ["navegador", "Modelo dentro del navegador"], ["prueba", "Probarlo"]]));
    upd("monlocal", { state: "skip", note: "sin motor listo; busco otra opción" });
    upd("otros", { state: "run" });
    const eng = await detectEngines();
    const ol = eng.find(e => e.id === "ollama"); const lm = eng.find(e => e.id === "lmstudio");
    const olModel = ol?.ok ? pickOllamaModel(ol.models, "") : null;
    if (olModel) {
      saveLocalModel(olModel, { context: 4096, temperature: 0.7, topP: 0.9, maxOutputTokens: 1024 }, aliasFor(olModel)); saveEnginePref("auto");
      upd("otros", { state: "ok", note: `Ollama con ${olModel}` }); upd("navegador", { state: "skip", note: "no hace falta" }); upd("prueba", { state: "skip" });
      setDone("Listo: Mon IA usará Ollama de esta computadora. Elige «Local Computadora» y abre un chat."); return true;
    }
    if (lm?.ok) {
      saveEnginePref("auto"); upd("otros", { state: "ok", note: `LM Studio con ${lm.models[0]}` }); upd("navegador", { state: "skip", note: "no hace falta" }); upd("prueba", { state: "skip" });
      setDone("Listo: Mon IA usará LM Studio de esta computadora. Elige «Local Computadora» y abre un chat."); return true;
    }
    upd("otros", { state: "skip", note: "no hay ninguno abierto" });
    upd("navegador", { state: "run" });
    const s = await phoneSupport();
    const id = pickPhoneModel(s, PHONE_MODELS);
    if (!id) { upd("navegador", { state: "fail", note: s.wasm ? `espacio insuficiente (${s.freeMB ?? "?"} MB libres)` : "este navegador no puede ejecutar modelos; usa Chrome o Edge actualizado" }); setGuide("monlocal"); return false; }
    const pm = PHONE_MODELS.find(m => m.id === id)!;
    if (!(await downloadedPhoneModels()).includes(id)) {
      abort.current = new AbortController();
      await downloadPhoneModel(id, (p, l, t) => upd("navegador", { note: `${pm.name}: ${Math.round(p * 100)} % · ${l} de ${t} MB` }), abort.current.signal);
    }
    savePhoneModel(id); saveEnginePref("browser");
    upd("navegador", { state: "ok", note: `${pm.name} (${pm.license}), sin instalar nada` });
    upd("prueba", { state: "run" });
    const t0 = performance.now();
    try { await phoneChat("Eres Mon IA. Responde en español en una sola frase.", [{ role: "user", content: "Di hola." }], () => undefined); upd("prueba", { state: "ok", note: `respondió en ${((performance.now() - t0) / 1000).toFixed(1)} s` }); }
    catch (e) { upd("prueba", { state: "fail", note: (e as Error).message || "no se pudo probar" }); return false; }
    setDone("Listo: funciona sin instalar nada, dentro de este navegador. Para modelos más capaces instala MonLocal u Ollama (guía abajo en «Motores»).");
    return true;
  }

  async function runPhone(): Promise<boolean> {
    setSteps(initialSteps([["tel", "Tu teléfono"], ["modelo", "Descargar el modelo"], ["prueba", "Probarlo"]]));
    upd("tel", { state: "run" });
    const s = await phoneSupport();
    const id = pickPhoneModel(s, PHONE_MODELS);
    if (!id) { upd("tel", { state: "fail", note: s.wasm ? `espacio insuficiente (${s.freeMB ?? "?"} MB libres)` : "este navegador no puede ejecutar modelos; actualiza Chrome" }); return false; }
    const pm = PHONE_MODELS.find(m => m.id === id)!;
    upd("tel", { state: "ok", note: `${s.ramGB ? `~${s.ramGB} GB de RAM → ` : ""}${pm.name}` });
    upd("modelo", { state: "run" });
    if ((await downloadedPhoneModels()).includes(id)) upd("modelo", { state: "ok", note: "ya estaba descargado" });
    else {
      abort.current = new AbortController();
      await downloadPhoneModel(id, (p, l, t) => upd("modelo", { note: `${Math.round(p * 100)} % · ${l} de ${t} MB` }), abort.current.signal);
      upd("modelo", { state: "ok", note: "descargado" });
    }
    savePhoneModel(id); savePhoneConfig({ context: 4096, maxOutputTokens: 512, temperature: 0.3 });
    upd("prueba", { state: "run" });
    const t0 = performance.now();
    try { await phoneChat("Eres Mon IA. Responde en español en una sola frase.", [{ role: "user", content: "Di hola." }], () => undefined); upd("prueba", { state: "ok", note: `respondió en ${((performance.now() - t0) / 1000).toFixed(1)} s` }); }
    catch (e) { upd("prueba", { state: "fail", note: (e as Error).message || "no se pudo probar" }); return false; }
    setDone("Listo: ya funciona sin Internet. Elige «Local Teléfono» y abre un chat.");
    return true;
  }

  async function start() {
    setBusy(true); setGuide(null); setDone("");
    try { onDone?.(await (mode === "computer" ? runComputer() : runPhone())); }
    catch (e) {
      const msg = (e as Error).name === "AbortError" ? "Pausado. Pulsa otra vez para continuar donde se quedó." : (e as Error).message || "Algo falló.";
      setSteps(a => { const i = a.findIndex(s => s.state === "run"); return i < 0 ? a : a.map((s, k) => (k === i ? { ...s, state: "fail", note: msg } : s)); });
    } finally { setBusy(false); abort.current = null; }
  }

  return <div className={quick ? "auto-quick" : "notice"} style={quick ? undefined : { margin: "10px 0" }}><div>
    {!quick && <b><Sparkles size={14}/> Configurar todo por mí</b>}
    {!quick && <p className="tiny">{mode === "computer"
      ? "Revisa tu equipo, inicia el motor, elige y descarga el mejor modelo gratis que le cabe. No cuesta nada ni pide tarjeta."
      : "Elige el mejor modelo gratis para este teléfono, lo descarga (mejor con Wi-Fi), lo deja elegido y lo prueba. No cuesta nada ni pide tarjeta."}</p>}
    <div className="row wrap"><button className={quick ? "primary" : "primary small"} onClick={() => void start()} disabled={busy}>{busy ? (quick ? "Preparando…" : "Configurando…") : quick ? <><Download size={16}/> {steps.length ? "Intentar otra vez" : "Instalar y activar"}</> : "Configurar todo"}</button>
      {busy && <button className="ghost small" onClick={() => abort.current?.abort()}>Pausar</button>}</div>
    {steps.length > 0 && <Steps steps={steps}/>}
    {guide === "monlocal" && <div className="notice"><div>
      <b>Primero instala MonLocal (solo Windows)</b>
      <ol className="tiny"><li>Instálalo <b>en tu computadora con Windows</b>, la misma donde abres Mon IA. No sirve en celular.</li>
        <li><a href={MONLOCAL_DOWNLOAD} target="_blank" rel="noopener noreferrer">Descarga MonLocal para Windows</a> y ábrelo: se instala solo. Si Windows avisa que la app no es conocida, toca «Más información» y «Ejecutar de todas formas».</li>
        <li>Deja MonLocal abierto y vuelve aquí a pulsar «Configurar todo». Ya no hace falta escribir el dominio de Mon IA.</li></ol></div></div>}
    {guide === "ollama" && <div className="notice"><div>
      <b>Falta Ollama (es gratis)</b>
      <p className="tiny">Abrí su página oficial de descarga. Instálalo en tu computadora, ábrelo una vez y vuelve a pulsar «Configurar todo». Si no se abrió: <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">ollama.com/download</a>.</p></div></div>}
    {done && !quick && <p className="tiny" role="status"><b>{done}</b></p>}
  </div></div>;
}
