import { useState } from "react";
import { AlertTriangle, ChevronDown, Info, LogIn, RefreshCw, Sparkles, WifiOff, X } from "lucide-react";
import { describeError } from "../lib/api";

/**
 * Aviso de error para clientes: título y explicación sencilla, un botón para resolverlo
 * y, en letra pequeña y plegado, la causa técnica.
 */
export default function ErrorCard({ error, onClose, onRetry, onLogin, onPlans, compact }: {
  error: unknown; onClose?: () => void; onRetry?: () => void; onLogin?: () => void; onPlans?: () => void; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!error) return null;
  const info = describeError(error);
  const Icon = info.tone === "info" ? Info : /conexión/i.test(info.title) ? WifiOff : AlertTriangle;
  const action = info.action === "login" && onLogin ? <button className="primary small" onClick={onLogin}><LogIn size={14}/> Continuar con Google</button>
    : info.action === "plans" && onPlans ? <button className="primary small" onClick={onPlans}><Sparkles size={14}/> Ver planes</button>
    : info.action === "retry" && onRetry ? <button className="secondary small" onClick={onRetry}><RefreshCw size={14}/> Reintentar</button> : null;
  return <div className={`err-card tone-${info.tone}${compact ? " compact" : ""}`} role="alert">
    <div className="err-icon"><Icon size={18}/></div>
    <div className="err-body">
      <b className="err-title">{info.title}</b>
      <p className="err-msg">{info.message}</p>
      {(action || info.detail) && <div className="err-actions">
        {action}
        {info.detail && <button className="err-more" onClick={() => setOpen(o => !o)} aria-expanded={open}>Detalles técnicos <ChevronDown size={12} className={open ? "rot" : ""}/></button>}
      </div>}
      {open && <code className="err-detail">{info.detail}</code>}
    </div>
    {onClose && <button className="ghost err-close" onClick={onClose} aria-label="Cerrar aviso"><X size={15}/></button>}
  </div>;
}
