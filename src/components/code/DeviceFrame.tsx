// Vista de dispositivos en Mon Code: muestra tu app en la compu tal como se vería en un teléfono o una tableta
// (tamaño real de la pantalla, girar, y se achica para caber sin moverse sola).
import { useEffect, useRef, useState, type ReactNode } from "react";
import "../monExtra.css";

export type DevicePreset = "small" | "phone" | "tablet";
export const DEVICES: Record<DevicePreset, { name: string; w: number; h: number }> = {
  small: { name: "Teléfono pequeño", w: 360, h: 740 },
  phone: { name: "Teléfono", w: 390, h: 844 },
  tablet: { name: "Tableta", w: 820, h: 1180 }
};

export default function DeviceFrame({ preset, land, children }: { preset: DevicePreset; land: boolean; children: (w: number, h: number) => ReactNode }) {
  const d = DEVICES[preset] ?? DEVICES.phone;
  const w = land ? d.h : d.w, h = land ? d.w : d.h;
  const pad = preset === "tablet" ? 18 : preset === "small" ? 12 : 14;
  const outerW = w + pad * 2, outerH = h + pad * 2;
  const box = useRef<HTMLDivElement>(null); const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; setScale(Math.min(1, (r.width - 24) / outerW, (r.height - 40) / outerH)); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [outerW, outerH]);
  return <div className="dv-stage" ref={box}>
    <div style={{ width: outerW * scale, height: outerH * scale + 22 }}>
      <div className="dv-scaler" style={{ width: outerW, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <div className={`dv-device ${preset}${land ? " land" : ""}`} style={{ padding: pad }}><span className="dv-notch"/>{children(w, h)}</div>
      </div>
      <div className="dv-label">{d.name} · {w} × {h}{scale < 0.999 ? ` · se ve al ${Math.round(scale * 100)} %` : ""}</div>
    </div>
  </div>;
}
