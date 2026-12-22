import { Bitcoin, CalendarDays, CloudSun, DollarSign, Hash, Mail, type LucideIcon } from "lucide-react";
import { BRAND_ICONS } from "../lib/brandIcons";

/** Color estable por conector para su inicial (si no tiene logo). */
const hue = (id: string) => [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
/** Servicios sin logo libre (la marca pidió quitarlo de simple-icons) o sin marca propia: un ícono con su color. */
const GLYPHS: Record<string, { icon: LucideIcon; color: string }> = {
  outlook: { icon: Mail, color: "#0078D4" }, slack: { icon: Hash, color: "#4A154B" }, weather: { icon: CloudSun, color: "#F59E0B" },
  currency: { icon: DollarSign, color: "#16A34A" },
  holidays: { icon: CalendarDays, color: "#DC2626" }, crypto: { icon: Bitcoin, color: "#F7931A" }
};
/** Logo de Moncom (el hosting de Mon IA): la «M» blanca sobre su degradado azul-violeta. */
const MONCOM = (size: number) => <span className="connector-badge" style={{ width: size, height: size, borderRadius: size * 0.3, background: "linear-gradient(135deg,#3b82f6,#8b5cf6)" }} title="Moncom" aria-hidden>
  <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><path d="M4 18V7l8 6 8-6v11"/></svg>
</span>;
/** Logo real del servicio (o su ícono) en un cuadrito. */
export default function ConnectorLogo({ id, name, size = 36 }: { id: string; name: string; size?: number }) {
  if (id === "moncom") return MONCOM(size);
  const brand = BRAND_ICONS[id];
  if (brand) return <span className="connector-badge logo" style={{ width: size, height: size, borderRadius: size * 0.3 }} title={brand.title} aria-hidden>
    <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill={`#${brand.hex}`}><path d={brand.path}/></svg>
  </span>;
  const g = GLYPHS[id]; const Icon = g?.icon;
  return <span className="connector-badge" style={{ width: size, height: size, borderRadius: size * 0.3, background: g?.color ?? `hsl(${hue(id)} 62% 46%)` }} aria-hidden>{Icon ? <Icon size={size * 0.55}/> : name[0]}</span>;
}

