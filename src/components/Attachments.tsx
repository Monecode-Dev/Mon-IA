import { useState } from "react";
import { Download, FileText, X } from "lucide-react";
import type { Attachment } from "../lib/types";
import { sizeLabel } from "../lib/files";

/** Solo direcciones https o data URL en base64 (lo mismo que acepta el servidor). */
export function safeAttachmentUrl(url: unknown): string {
  if (typeof url !== "string") return "";
  if (/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/i.test(url)) return url;
  try { return new URL(url).protocol === "https:" ? url : ""; } catch { return ""; }
}

/** Descarga un data URL o abre la dirección https (Storage ya envía el archivo con su nombre). */
function download(a: Attachment) {
  const url = safeAttachmentUrl(a.url); if (!url) return;
  const link = document.createElement("a");
  link.href = url; link.download = a.name; link.rel = "noopener noreferrer"; link.target = url.startsWith("data:") ? "_self" : "_blank";
  document.body.appendChild(link); link.click(); link.remove();
}

/** Fotos, audio, video y archivos adjuntos a un mensaje (los envía una persona del equipo desde el modo operador). */
export default function Attachments({ items }: { items?: Attachment[] | null }) {
  const [zoom, setZoom] = useState<Attachment | null>(null);
  const list = (Array.isArray(items) ? items : []).filter(a => a && safeAttachmentUrl(a.url));
  if (!list.length) return null;
  const images = list.filter(a => a.kind === "image");
  const others = list.filter(a => a.kind !== "image");
  return <div className="msg-attachments">
    {images.length > 0 && <div className={`att-images n${Math.min(images.length, 3)}`}>
      {images.map((a, i) => <button key={`${a.url}-${i}`} type="button" className="att-image" onClick={() => setZoom(a)} aria-label={`Ver ${a.name}`}>
        <img src={safeAttachmentUrl(a.url)} alt={a.name} loading="lazy"/></button>)}
    </div>}
    {others.map((a, i) => {
      const url = safeAttachmentUrl(a.url);
      if (a.kind === "audio") return <div key={`${a.url}-${i}`} className="att-media"><small className="muted">{a.name}</small><audio controls preload="none" src={url}>Tu navegador no admite audio.</audio></div>;
      if (a.kind === "video") return <div key={`${a.url}-${i}`} className="att-media"><video controls preload="metadata" src={url}>Tu navegador no admite video.</video><small className="muted">{a.name}</small></div>;
      return <div key={`${a.url}-${i}`} className="file-card att-file">
        <FileText size={18}/><div className="file-meta"><b title={a.name}>{a.name}</b><small className="muted">{(a.name.split(".").pop() ?? "").toUpperCase() || "ARCHIVO"}{a.size ? ` · ${sizeLabel(a.size)}` : ""}</small></div>
        <button type="button" className="ghost small" onClick={() => download(a)} aria-label={`Descargar ${a.name}`}><Download size={14}/></button>
      </div>;
    })}
    {zoom && <div className="modal-wrap" onClick={() => setZoom(null)}><div className="att-zoom" onClick={e => e.stopPropagation()} role="dialog" aria-label={zoom.name}>
      <div className="row between" style={{ marginTop: 0 }}><b className="tiny">{zoom.name}</b><span>
        <button type="button" className="ghost small" onClick={() => download(zoom)} aria-label="Descargar"><Download size={14}/></button>
        <button type="button" className="ghost small" onClick={() => setZoom(null)} aria-label="Cerrar"><X size={14}/></button></span></div>
      <img src={safeAttachmentUrl(zoom.url)} alt={zoom.name}/>
    </div></div>}
  </div>;
}
