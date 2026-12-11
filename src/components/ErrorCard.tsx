import { useState } from "react";
import { AlertTriangle, ChevronDown, Info, LifeBuoy, LogIn, RefreshCw, Sparkles, WifiOff, X } from "lucide-react";
import { call, describeError } from "../lib/api";

export type SupportArea = "chat" | "pics" | "code" | "stickys" | "duet" | "other";

/**
 * Aviso de error para clientes: título y explicación sencilla, un botón para resolverlo
 * y, en letra pequeña y plegado, la causa técnica.
 */
export default function ErrorCard({ error, onClose, onRetry, onLogin, onPlans, compact, support }: {
  error: unknown; onClose?: () => void; onRetry?: () => void; onLogin?: () => void; onPlans?: () => void; compact?: boolean;
  /** Si se indica, la tarjeta ofrece avisar al soporte (área de la app y conversación). */
  support?: { area: SupportArea; chatId?: string };
}) {
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState<{ state: "idle" | "sending" | "sent" | "fail"; msg?: string }>({ state: "idle" });
  if (!error) return null;
  const info = describeError(error);
  // Solo para errores de verdad: no cuando la solución es iniciar sesión o ver los planes.
  const canAskHelp = !!support && info.tone !== "info" && info.action !== "login" && info.action !== "plans";
  const askHelp = async () => {
    if (!support) return;
    setHelp({ state: "sending" });
    const e = (error ?? {}) as { code?: string };
    try {
      await call.supportRequest({ area: support.area, chatId: support.chatId, errorCode: typeof e.code === "string" ? e.code : "", errorMessage: `${info.title}. ${info.message}`.slice(0, 400) });
      setHelp({ state: "sent" });
    } catch (err) { setHelp({ state: "fail", msg: describeError(err).message }); }
  };
  const Icon = info.tone === "info" ? Info : /conexión/i.test(info.title) ? WifiOff : AlertTriangle;
  const action = info.action === "login" && onLogin ? <button className="primary small" onClick={onLogin}><LogIn size={14}/> Continuar con Google</button>
    : info.action === "plans" && onPlans ? <button className="primary small" onClick={onPlans}><Sparkles size={14}/> Ver planes</button>
    : info.action === "retry" && onRetry ? <button className="secondary small" onClick={onRetry}><RefreshCw size={14}/> Reintentar</button> : null;
  return <div className={`err-card tone-${info.tone}${compact ? " compact" : ""}`} role="alert">
    <div className="err-icon"><Icon size={18}/></div>
    <div className="err-body">
      <b className="err-title">{info.title}</b>
      <p className="err-msg">{info.message}</p>
      {help.state === "sent" && <p className="err-help-ok">
        {support?.area === "pics" ? "El soporte ya recibió tu aviso y te dará una compensación por el error." : "El soporte ya recibió tu aviso y te va a ayudar."}
      </p>}
      {help.state === "fail" && <p className="err-help-fail">{help.msg}</p>}
      {(action || info.detail || canAskHelp) && <div className="err-actions">
        {action}
        {canAskHelp && <button className="secondary small" onClick={() => void askHelp()} disabled={help.state === "sending"}>
          <LifeBuoy size={14}/> {help.state === "sending" ? "Avisando…" : help.state === "sent" ? "Llamar al Soporte otra vez" : "Llamar al Soporte"}
        </button>}
        {info.detail && <button className="err-more" onClick={() => setOpen(o => !o)} aria-expanded={open}>Detalles técnicos <ChevronDown size={12} className={open ? "rot" : ""}/></button>}
      </div>}
      {open && <code className="err-detail">{info.detail}</code>}
    </div>
    {onClose && <button className="ghost err-close" onClick={onClose} aria-label="Cerrar aviso"><X size={15}/></button>}
  </div>;
}
