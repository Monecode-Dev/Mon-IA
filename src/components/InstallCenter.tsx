// Lo que se puede instalar desde Mon IA, con su estado y un botón cada cosa.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppWindow, Check, Cpu, Download, ExternalLink, HardDrive, Loader2, MonitorDown, Smartphone } from "lucide-react";
import { useInstall } from "../lib/installPrompt";
import { ANDROID_DIVE_DOWNLOAD, ANDROID_MON_DOWNLOAD, MONLOCAL_DOWNLOAD, androidMonReady, isAndroid, isWindows } from "../lib/downloads";
import { checkMonLocal } from "../lib/monLocal";
import { detectEngines } from "../lib/localEngines";
import { installOllama } from "../lib/installs";
import { PHONE_MODELS, downloadPhoneModel, downloadedPhoneModels, phoneSupport, readPhoneModel, savePhoneModel, type PhoneSupport } from "../lib/phoneLocal";

const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const phone = () => isAndroid() || isIos();

function Row({ icon, title, desc, ok, children }: { icon: ReactNode; title: string; desc: ReactNode; ok?: boolean; children?: ReactNode }) {
  return <li className="inst-row"><span className="inst-icon">{icon}</span><span className="inst-text"><b>{title}</b><small>{desc}</small></span>
    <span className="inst-act">{ok ? <span className="inst-ok"><Check size={14}/> Listo</span> : children}</span></li>;
}

export default function InstallCenter({ app = true, onOpenTab }: { app?: boolean; onOpenTab?: (t: string) => void }) {
  const inst = useInstall();
  const [have, setHave] = useState<string[]>([]); const [sup, setSup] = useState<PhoneSupport | null>(null);
  const [mon, setMon] = useState(false); const [ollama, setOllama] = useState(false);
  const [waiting, setWaiting] = useState(false); const [monApk, setMonApk] = useState(false);
  const [busy, setBusy] = useState(""); const [note, setNote] = useState(""); const [msg, setMsg] = useState("");
  const abort = useRef<AbortController | null>(null);
  const desktop = !phone();

  const refresh = useCallback(async () => {
    setHave(await downloadedPhoneModels().catch(() => []));
    if (!desktop) return;
    const [m, e] = await Promise.all([checkMonLocal(2000).catch(() => null), detectEngines().catch(() => [])]);
    setMon(!!m?.ok); setOllama(m?.engine === "Ollama" || e.some(x => x.id === "ollama" && x.ok)); if (m?.ok) setWaiting(false);
  }, [desktop]);
  useEffect(() => { void refresh(); void phoneSupport().then(setSup).catch(() => undefined); return () => abort.current?.abort(); }, [refresh]);
  useEffect(() => { if (isAndroid()) void androidMonReady().then(setMonApk); }, []);
  // Mientras instalas MonLocal, se revisa solo si ya abrió.
  useEffect(() => { if (!waiting) return; const t = setInterval(() => void refresh(), 4000); return () => clearInterval(t); }, [waiting, refresh]);

  async function model(id: string, name: string, sizeMB: number) {
    if (sup?.freeMB != null && sup.freeMB < sizeMB * 1.1) { setMsg(`No hay espacio: «${name}» necesita ${sizeMB} MB y quedan unos ${sup.freeMB} MB.`); return; }
    abort.current = new AbortController(); setBusy(id); setNote("0 %"); setMsg("");
    try { await downloadPhoneModel(id, p => setNote(`${Math.round(p * 100)} %`), abort.current.signal); if (!readPhoneModel()) savePhoneModel(id); setMsg(`«${name}» quedó instalado y funciona sin Internet.`); }
    catch (e) { setMsg((e as Error).name === "AbortError" ? "Descarga pausada: si la repites, sigue donde se quedó." : "No se pudo descargar. Revisa tu conexión e inténtalo otra vez."); }
    finally { setBusy(""); void refresh(); }
  }
  async function engine() {
    setBusy("ollama"); setMsg("");
    const r = await installOllama(setNote).finally(() => setBusy(""));
    setMsg(r.ok ? "Ollama quedó instalado." : r.note); void refresh();
  }
  const wait = <span className="tiny muted"><Loader2 size={13} className="spin"/> {note}</span>;

  return <div className="inst"><ul>
    {app && <Row icon={<AppWindow size={18}/>} title="Mon IA como app" ok={inst.installed} desc={inst.installed ? "Ya la estás usando instalada" : inst.canInstall ? "Con ícono y en su propia ventana" : isIos() ? "Toca Compartir y luego «Agregar a inicio»" : "En el menú del navegador: «Instalar app»"}>
      {inst.canInstall && <button className="secondary small" onClick={() => void inst.install()}><Download size={13}/> Instalar</button>}</Row>}
    {PHONE_MODELS.map(m => <Row key={m.id} icon={<HardDrive size={18}/>} title={m.name} ok={have.includes(m.id)} desc={`IA sin Internet dentro del navegador · ${m.sizeMB} MB`}>
      {busy === m.id ? <>{wait}<button className="ghost small" onClick={() => abort.current?.abort()}>Pausar</button></>
        : <button className="secondary small" disabled={!!busy || sup?.wasm === false} title={sup?.wasm === false ? "Este navegador no puede ejecutar modelos" : undefined} onClick={() => void model(m.id, m.name, m.sizeMB)}><Download size={13}/> Instalar</button>}</Row>)}
    {isWindows() && <Row icon={<MonitorDown size={18}/>} title="MonLocal para Windows" ok={mon} desc={waiting ? "Abre el archivo descargado; aquí se detecta solo" : "Modelos más capaces, Arduino y control del equipo"}>
      {waiting ? <span className="tiny muted"><Loader2 size={13} className="spin"/> Esperando…</span> : <a className="btn secondary small" href={MONLOCAL_DOWNLOAD} onClick={() => setWaiting(true)}><Download size={13}/> Instalar</a>}</Row>}
    {desktop && <Row icon={<Cpu size={18}/>} title="Ollama" ok={ollama} desc="Motor gratis para modelos grandes en tu computadora">
      {busy === "ollama" ? wait : mon ? <button className="secondary small" disabled={!!busy} onClick={() => void engine()}><Download size={13}/> Instalar</button>
        : <a className="btn secondary small" href="https://ollama.com/download" target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/> Descargar</a>}</Row>}
    {monApk && <Row icon={<Smartphone size={18}/>} title="Mon IA asistente" desc="Responde a «Hey Mon» desde cualquier app y controla el teléfono y tu tele Samsung"><a className="btn secondary small" href={ANDROID_MON_DOWNLOAD}><Download size={13}/> Instalar</a></Row>}
    {isAndroid() && <Row icon={<Smartphone size={18}/>} title="Mon Dive para Android" desc="Mon IA ve tu pantalla y te guía"><a className="btn secondary small" href={ANDROID_DIVE_DOWNLOAD}><Download size={13}/> Instalar</a></Row>}
    {desktop && onOpenTab && <Row icon={<Cpu size={18}/>} title="Herramientas de Arduino" desc="Para programar tu placa por USB"><button className="secondary small" onClick={() => onOpenTab("arduino")}>Abrir</button></Row>}
  </ul>{msg && <p className="tiny" role="status">{msg}</p>}</div>;
}
