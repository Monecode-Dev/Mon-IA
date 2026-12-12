import type { UsageSummary } from "../lib/types";
import type { CSSProperties } from "react";

export default function UsageOrb({ usage, imageUsage, onClick, compact = false }: {
  usage: UsageSummary | null | undefined; imageUsage?: { used?: number; limit?: number }; onClick?: () => void; compact?: boolean;
}) {
  const dayPct = usage && usage.perDay > 0 ? usage.day / usage.perDay : 0;
  const monthPct = usage && usage.perMonth > 0 ? usage.month / usage.perMonth : 0;
  const pct = usage?.unlimited ? 0 : Math.min(1, Math.max(dayPct, monthPct));
  const label = !usage ? "—" : usage.unlimited ? "∞" : `${Math.round(pct * 100)}%`;
  const imageLabel = imageUsage?.limit === undefined ? "" : ` · imágenes hoy ${imageUsage.used ?? 0}/${imageUsage.limit}`;
  const title = usage
    ? `Uso compartido: hoy ${usage.day}/${usage.perDay} mensajes · mes ${usage.month}/${usage.perMonth}${imageLabel}${usage.unlimited ? " · mensajes ilimitados" : ` · quedan ${usage.left}`}`
    : "Ver el uso y los límites de tu plan";
  const style = { ["--usage-pct" as string]: `${pct * 100}%` } as CSSProperties;
  return <button type="button" className={`usage-orb${compact ? " compact" : ""}${usage ? ` lvl-${usage.level}` : ""}`} style={style} title={title} aria-label={title} onClick={onClick}>
    <span className="usage-orb-ring"><span className="usage-orb-value">{label}</span></span>
    {!compact && <span className="usage-orb-caption">uso</span>}
  </button>;
}
