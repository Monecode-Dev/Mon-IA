import { useEffect } from "react";
import { CalendarClock, Image, MessageSquare, RefreshCw, Users, X } from "lucide-react";
import { PLANS } from "../lib/plans";
import type { ChatMessage, MyUsage, UsageSummary } from "../lib/types";

function resetLabel(value?: number) {
  return value ? new Date(value).toLocaleString("es-GT", { dateStyle: "medium", timeStyle: "short" }) : "No disponible";
}

function nextUtcMidnight() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
}

function Progress({ label, value, limit, unlimited = false }: { label: string; value: number; limit: number; unlimited?: boolean }) {
  const percent = unlimited ? 0 : limit > 0 ? Math.min(100, Math.max(0, value / limit * 100)) : 0;
  return <div className="usage-meter">
    <div className="row between"><b>{label}</b><span>{unlimited ? "Ilimitado" : `${value.toLocaleString("es-GT")} / ${limit.toLocaleString("es-GT")}`}</span></div>
    <div className="usage-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
      <span style={{ width: `${percent}%` }}/>
    </div>
  </div>;
}

export default function UsagePanel({ usage, summary, messages, streaming, model, loading, error, onRefresh, onClose, onPlans }: {
  usage: MyUsage | null; summary: UsageSummary | null; messages: ChatMessage[]; streaming: string; model: string;
  loading: boolean; error: string; onRefresh: () => void; onClose: () => void; onPlans: () => void;
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const chars = messages.reduce((total, message) => total + message.content.length, 0) + streaming.length;
  const tokens = Math.ceil(chars / 4);
  const contextReference = usage?.limits.maxInputChars ?? 0;
  const contextPercent = contextReference > 0 ? Math.min(100, chars / contextReference * 100) : 0;
  const dayUsed = summary?.day ?? usage?.messagesToday ?? 0;
  const dayLimit = summary?.perDay ?? usage?.limits.messagesPerDay ?? 0;
  const monthUsed = summary?.month ?? usage?.messagesThisMonth ?? 0;
  const monthLimit = summary?.perMonth ?? usage?.limits.messagesPerMonth ?? 0;
  const plan = usage?.family?.plan ?? usage?.plan;
  const planName = PLANS.find(item => item.id === plan)?.name ?? "Sin datos";

  return <div className="modal-wrap usage-panel-wrap" onClick={onClose}>
    <section className="modal usage-panel" role="dialog" aria-modal="true" aria-labelledby="usage-panel-title" onClick={event => event.stopPropagation()}>
      <header className="modal-head">
        <div><h2 id="usage-panel-title">Uso y contexto</h2><span className="tiny muted">{planName}{model ? ` · ${model}` : ""}</span></div>
        <div className="row">
          <button className="ghost small" onClick={onRefresh} disabled={loading} aria-label="Actualizar uso" title="Actualizar uso"><RefreshCw size={16} className={loading ? "spin" : ""}/></button>
          <button className="ghost small" onClick={onClose} aria-label="Cerrar uso"><X size={18}/></button>
        </div>
      </header>
      <div className="modal-body usage-panel-body">
        <section className="usage-card">
          <div className="usage-card-title"><MessageSquare size={17}/><div><b>Contexto de este chat</b><small>{messages.length.toLocaleString("es-GT")} mensajes cargados</small></div><strong>~{tokens.toLocaleString("es-GT")} tokens</strong></div>
          <div className="usage-track context-track" role="progressbar" aria-label="Carga textual estimada del chat" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(contextPercent)}>
            <span style={{ width: `${contextPercent}%` }}/>
          </div>
          <p className="tiny muted">Estimación local a partir del texto visible (~4 caracteres por token). La barra compara con el máximo de entrada de un mensaje; no es la ventana real del modelo ni el límite del chat.</p>
        </section>

        <section className="usage-card">
          <div className="usage-card-title"><CalendarClock size={17}/><div><b>Consumo de mensajes</b><small>{usage?.family ? `Compartido entre ${usage.family.members.length} cuenta(s)` : "Límites de tu plan"}</small></div></div>
          {usage || summary ? <>
            <Progress label="Hoy" value={dayUsed} limit={dayLimit} unlimited={summary?.unlimited ?? usage?.unlimited}/>
            <Progress label="Este mes" value={monthUsed} limit={monthLimit} unlimited={summary?.unlimited ?? usage?.unlimited}/>
            <p className="tiny muted">Próximo reinicio de mensajes: {resetLabel(summary?.resetAtMs)}</p>
          </> : <p className="tiny muted">Inicia sesión y actualiza para consultar tus límites.</p>}
        </section>

        {usage?.imageLimit !== undefined && <section className="usage-card">
          <div className="usage-card-title"><Image size={17}/><div><b>Imágenes</b><small>Uso de hoy</small></div></div>
          <Progress label="Imágenes hoy" value={usage.imagesToday ?? 0} limit={usage.imageLimit}/>
          <p className="tiny muted">Reinicio diario: {resetLabel(nextUtcMidnight())}</p>
        </section>}

        {usage?.family && <section className="usage-card">
          <div className="usage-card-title"><Users size={17}/><div><b>Plan Familiar</b><small>{usage.family.isOwner ? "Titular" : "Integrante"} · {usage.family.members.length} cuenta(s)</small></div></div>
          <p className="tiny muted">Mensajes e imágenes se descuentan de los mismos límites compartidos.</p>
        </section>}

        {error && <div className="error usage-error" role="alert">{error}</div>}
        <div className="row between usage-footer">
          <span className="tiny muted">Los límites disponibles dependen del plan y del proveedor.</span>
          <button className="secondary small" onClick={() => { onClose(); onPlans(); }}>Ver planes</button>
        </div>
      </div>
    </section>
  </div>;
}
