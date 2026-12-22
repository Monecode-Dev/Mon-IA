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
/** Logo de MonBase (el conejito de fuego de Monecode), a todo color. */
function MonBaseMark({ size }: { size: number }) {
  return <svg viewBox="0 0 256 256" width={size} height={size} aria-hidden>
    <defs>
      <linearGradient id="cl-mb-body" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stopColor="#FFC22B"/><stop offset="0.6" stopColor="#FF8420"/><stop offset="1" stopColor="#F04A72"/></linearGradient>
      <linearGradient id="cl-mb-back" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stopColor="#FF8A1E"/><stop offset="1" stopColor="#E23B3B"/></linearGradient>
      <linearGradient id="cl-mb-front" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stopColor="#FFE15A"/><stop offset="1" stopColor="#FFA316"/></linearGradient>
    </defs>
    <path d="M138 128 C134 92 150 52 190 16 C200 40 198 82 170 132 Z" fill="url(#cl-mb-back)"/>
    <path d="M84 132 C66 96 66 50 96 8 C116 40 128 88 118 134 Z" fill="url(#cl-mb-front)"/>
    <path d="M128 100 C184 100 224 140 224 184 C224 226 184 246 128 246 C72 246 32 226 32 184 C32 140 72 100 128 100 Z" fill="url(#cl-mb-body)"/>
    <path d="M128 246 C88 246 66 224 72 196 C78 170 100 160 112 140 C118 168 150 176 156 206 C160 228 150 246 128 246 Z" fill="#FFD447" opacity="0.55"/>
    <ellipse cx="166" cy="168" rx="8" ry="6.5" fill="#FFF4E2"/>
  </svg>;
}
/** Logo de MonPlays (el mando con orejas de peluche de Monecode). */
function MonPlaysMark({ size }: { size: number }) {
  return <svg viewBox="0 0 256 256" width={size} height={size} aria-hidden>
    <defs><linearGradient id="cl-mp-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8CF5DA"/><stop offset="1" stopColor="#3FC9A8"/></linearGradient></defs>
    <path d="M70 96 C56 60 58 30 78 20 C96 14 108 42 108 84 Z" fill="#FF5FA2"/>
    <path d="M186 96 C200 60 198 30 178 20 C160 14 148 42 148 84 Z" fill="#FF5FA2"/>
    <path d="M64 84 H192 C226 84 246 112 246 150 C246 196 224 226 196 226 C174 226 162 206 150 192 H106 C94 206 82 226 60 226 C32 226 10 196 10 150 C10 112 30 84 64 84 Z" fill="url(#cl-mp-body)"/>
    <rect x="52" y="132" width="48" height="16" rx="5" fill="#121A33"/>
    <rect x="68" y="116" width="16" height="48" rx="5" fill="#121A33"/>
    <circle cx="186" cy="124" r="13" fill="#FF5FA2"/>
    <circle cx="162" cy="152" r="13" fill="#FFD447"/>
    <circle cx="114" cy="122" r="6" fill="#121A33"/>
    <circle cx="142" cy="122" r="6" fill="#121A33"/>
  </svg>;
}
/** Logo real del servicio (o su ícono) en un cuadrito. */
export default function ConnectorLogo({ id, name, size = 36 }: { id: string; name: string; size?: number }) {
  if (id === "monbase") return <span className="connector-badge logo" style={{ width: size, height: size, borderRadius: size * 0.3 }} title="MonBase" aria-hidden><MonBaseMark size={size * 0.7}/></span>;
  if (id === "moncom") return MONCOM(size);
  if (id === "monplays") return <span className="connector-badge logo" style={{ width: size, height: size, borderRadius: size * 0.3 }} title="MonPlays" aria-hidden><MonPlaysMark size={size * 0.74}/></span>;
  const brand = BRAND_ICONS[id];
  if (brand) return <span className="connector-badge logo" style={{ width: size, height: size, borderRadius: size * 0.3 }} title={brand.title} aria-hidden>
    <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill={`#${brand.hex}`}><path d={brand.path}/></svg>
  </span>;
  const g = GLYPHS[id]; const Icon = g?.icon;
  return <span className="connector-badge" style={{ width: size, height: size, borderRadius: size * 0.3, background: g?.color ?? `hsl(${hue(id)} 62% 46%)` }} aria-hidden>{Icon ? <Icon size={size * 0.55}/> : name[0]}</span>;
}

