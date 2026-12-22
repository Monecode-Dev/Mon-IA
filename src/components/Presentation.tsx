import { useEffect, useMemo, useState } from "react";
import { Maximize, QrCode, X } from "lucide-react";
import { qrMatrix, qrSvg } from "../lib/qr";
import { qrTarget, type Presentation } from "../lib/presentation";

/** Imagen del QR (SVG nítido a cualquier tamaño). */
export function QrImage({ value, size, className }: { value: string; size?: number | string; className?: string }) {
  const src = useMemo(() => { try { return `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg(value, "M"))}`; } catch { return ""; } }, [value]);
  if (!src) return null;
  return <img className={className} src={src} alt={`Código QR que abre ${value}`} style={size ? { width: size, height: size } : undefined}/>;
}

/** PNG del QR para descargar o imprimir. */
export function qrPng(value: string, px = 1024): string {
  const m = qrMatrix(value, "M"); const n = m.length + 8; const s = Math.max(1, Math.floor(px / n));
  const c = document.createElement("canvas"); c.width = c.height = n * s;
  const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = "#000";
  m.forEach((row, y) => row.forEach((dark, x) => { if (dark) ctx.fillRect((x + 4) * s, (y + 4) * s, s, s); }));
  return c.toDataURL("image/png");
}

/** Logo de la presentación; si la imagen no carga, no deja un ícono roto. */
function Logo({ src, big }: { src: string; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (!src || broken) return null;
  return <span className={big ? "pres-logo big" : "pres-logo"}><img src={src} alt="Logo" onError={() => setBroken(true)}/></span>;
}
const credits = (p: Presentation) => [p.madeBy.trim() && `Elaborado por ${p.madeBy.trim()}`, p.presentedTo.trim() && `Presentado a ${p.presentedTo.trim()}`].filter(Boolean) as string[];

/** Franja arriba de la app con los dos logos y los créditos. */
export function PresentationBand({ p, onOpen, onTry }: { p: Presentation; onOpen: () => void; onTry?: () => void }) {
  const lines = credits(p);
  return <div className="pres-band" role="banner">
    <Logo src={p.logo1}/>
    <div className="pres-band-text"><b>{p.title}</b>{p.subtitle.trim() && <span>{p.subtitle}</span>}{lines.length > 0 && <small>{lines.join(" · ")}</small>}</div>
    <Logo src={p.logo2}/>
    {p.showQrButton && <button className="secondary small" onClick={onOpen} title="Mostrar el código QR en grande"><QrCode size={15}/> Pruébalo</button>}
    {onTry && <button className="primary small" onClick={onTry} title="Probar todas las funciones sin crear una cuenta">Probar sin cuenta</button>}
  </div>;
}

/** Pantalla completa para proyectar: logos, título, QR grande y créditos. */
export function PresentationScreen({ p, onClose }: { p: Presentation; onClose: () => void }) {
  const url = qrTarget(p); const lines = credits(p);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, [onClose]);
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); else void document.documentElement.requestFullscreen?.().catch(() => undefined); };
  return <div className="pres-screen" role="dialog" aria-modal="true" aria-label="Presentación de Mon IA">
    <div className="pres-tools">{document.fullscreenEnabled && <button className="ghost" onClick={full} aria-label="Pantalla completa" title="Pantalla completa"><Maximize size={18}/></button>}
      <button className="ghost" onClick={onClose} aria-label="Cerrar presentación" title="Cerrar (Esc)"><X size={20}/></button></div>
    <div className="pres-logos"><Logo src={p.logo1} big/><Logo src={p.logo2} big/></div>
    <h1>{p.title}</h1>{p.subtitle.trim() && <p className="pres-sub">{p.subtitle}</p>}
    <div className="pres-qr"><QrImage value={url}/></div>
    {p.qrLabel.trim() && <p className="pres-label">{p.qrLabel}</p>}
    <p className="pres-url">{url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</p>
    {lines.length > 0 && <div className="pres-credits">{lines.map(l => <span key={l}>{l}</span>)}</div>}
  </div>;
}
