import { useEffect, useMemo, useRef, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Download, Info, Share2, X } from "lucide-react";
import { db } from "../lib/firebase";
import { injectMonIA } from "../lib/appAi";
import { attachMonIA } from "../lib/appBridge";

interface PublishedApp { name: string; color: string; html: string; ownerName?: string; display?: string; aiModel?: string; aliasOf?: string }
interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/**
 * Página de una app publicada (/a/{id}). La app corre en un marco aislado (sin «allow-same-origin»),
 * así que nunca puede leer la sesión ni los datos de Mon IA de quien la abre.
 */
export default function AppShell({ id }: { id: string }) {
  const [app, setApp] = useState<PublishedApp | null>(null); const [err, setErr] = useState("");
  const [info, setInfo] = useState(false); const [install, setInstall] = useState<InstallEvent | null>(null); const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // window.MonIA: la app pregunta a esta página y esta a Mon IA; paga el plan de quien publicó la app (con su tope diario).
  const html = useMemo(() => (app ? injectMonIA(app.html) : ""), [app]);
  useEffect(() => attachMonIA(window, () => frame.current?.contentWindow, { appId: id }), [id]);
  const installed = window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  useEffect(() => {
    if (!db) { setErr("La app no está disponible."); return; }
    void getDoc(doc(db, "publishedApps", id)).then(s => {
      if (!s.exists()) { setErr("Esta app no existe o su creador la quitó."); return; }
      const a = s.data() as PublishedApp;
      // Enlace antiguo de una app que ahora tiene nombre: lleva a la dirección nueva.
      if (a.aliasOf && /^[A-Za-z0-9-]{3,40}$/.test(a.aliasOf)) { location.replace(`/a/${a.aliasOf}`); return; }
      setApp(a);
      document.title = a.name;
      document.querySelector('link[rel="manifest"]')?.setAttribute("href", `/api/appManifest?id=${encodeURIComponent(id)}`);
      document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute("content", a.color));
      document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", a.name);
      const ic = `/api/appIcon?id=${encodeURIComponent(id)}&k=192`; // ícono propio de la app (o el de Mon IA si no tiene)
      document.querySelector('link[rel="icon"]')?.setAttribute("href", ic); document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", ic);
    }).catch(() => setErr("No se pudo abrir la app. Revisa tu conexión."));
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", onPrompt); return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [id]);
  if (err) return <div className="appshell-msg"><img src="/brand/mon-ia-mark.webp" alt="" width={64} height={64}/><p>{err}</p><a className="btn primary" href="/">Ir a Mon IA</a></div>;
  if (!app) return <div className="appshell-msg"><p className="muted">Abriendo…</p></div>;
  return <div className="appshell" style={{ background: app.color }}>
    <iframe ref={frame} title={app.name} sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock allow-popups" allow="fullscreen; gamepad" srcDoc={html}/>
    <button className="appshell-info" onClick={() => setInfo(true)} aria-label="Información de la app"><Info size={16}/></button>
    {info && <div className="appshell-panel" role="dialog" aria-label={app.name}>
      <div className="row between" style={{ marginTop: 0 }}><b>{app.name}</b><button className="ghost small" onClick={() => setInfo(false)} aria-label="Cerrar"><X size={15}/></button></div>
      <p className="tiny muted">App creada con Mon Code por {app.ownerName || "un usuario de Mon IA"}. Funciona aislada: no puede ver tus cuentas ni tus datos. No escribas aquí contraseñas.{app.aiModel ? ` Su IA usa ${app.aiModel} de Mon IA, con un límite de respuestas por día.` : ""}</p>
      {!installed && (install ? <button className="primary small" onClick={() => { void install.prompt(); void install.userChoice.then(() => setInstall(null)); }}><Download size={14}/> Instalar app</button>
        : <p className="tiny">Para instalarla: en el menú del navegador elige <b>«Instalar app»</b> o <b>«Agregar a pantalla de inicio»</b> (en iPhone: Compartir → Agregar a inicio).</p>)}
      <button className="secondary small" onClick={() => { void navigator.clipboard.writeText(location.href); setCopied(true); }}><Share2 size={14}/> {copied ? "Enlace copiado" : "Copiar enlace"}</button>
      <a className="tiny" href="/">Crear mi propia app con Mon IA</a>
    </div>}
  </div>;
}
