import { useEffect, useState } from "react";
import { deleteField, doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { Crop, Download, ExternalLink, Eye, ImagePlus, RotateCcw, Save, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { call } from "../../lib/api";
import { LIB_MAX_CHARS } from "../../lib/libraryImage";
import { DEFAULT_PRESENTATION, mergePresentation, qrTarget, safeImage, safeLink, usePresentation, type Presentation } from "../../lib/presentation";
import { PresentationScreen, QrImage, qrPng } from "../Presentation";
import ErrorCard from "../ErrorCard";
import LogoEditor from "./LogoEditor";

const Toggle = ({ on, set, label, help }: { on: boolean; set: (v: boolean) => void; label: string; help?: string }) =>
  <label className="toggle-row"><input type="checkbox" role="switch" checked={on} onChange={e => set(e.target.checked)}/><span className="toggle-ui" aria-hidden/><span><b>{label}</b>{help && <small className="muted">{help}</small>}</span></label>;

/** «Presentación»: logos, «Elaborado por» y QR para presentar Mon IA. Todo se apaga o se quita desde aquí. */
export default function PresentationAdmin() {
  const live = usePresentation();
  const [p, setP] = useState<Presentation>(DEFAULT_PRESENTATION); const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState(""); const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState<{ which: "logo1" | "logo2"; src: string; blob?: boolean } | null>(null);
  useEffect(() => { if (!dirty) { const { saved: _s, ...rest } = live; void _s; setP(rest); } }, [live, dirty]);
  const up = (patch: Partial<Presentation>) => { setP(o => ({ ...o, ...patch })); setDirty(true); };
  const setLogo = (k: "logo1" | "logo2", v: string) => up(k === "logo1" ? { logo1: v } : { logo2: v });

  async function save(next = p) {
    if (!db) return;
    if (next.qrUrl.trim() && !safeLink(next.qrUrl)) { setError(new Error("El enlace del QR debe empezar con https://")); return; }
    setBusy("save"); setError(null);
    try {
      // Solo se escribe el campo «presentation»: el resto de config/public queda igual.
      await setDoc(doc(db, "config", "public"), { presentation: { ...mergePresentation(next), updatedAt: serverTimestamp() } }, { merge: true });
      setDirty(false); setMsg(next.active ? "Guardado. El modo presentación se ve en Mon IA en unos segundos." : "Guardado. El modo presentación está apagado.");
    } catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function removeAll() {
    if (!db || !confirm("¿Quitar el modo presentación? Se borran los logos, textos y QR de aquí y Mon IA queda como antes. El resto de la configuración no cambia.")) return;
    setBusy("remove"); setError(null);
    try { await updateDoc(doc(db, "config", "public"), { presentation: deleteField() }); setDirty(false); setP(DEFAULT_PRESENTATION); setMsg("Listo: Mon IA quedó como antes de la presentación."); }
    catch (e) { setError(e); } finally { setBusy(""); }
  }
  function editFile(which: "logo1" | "logo2", file: File) {
    if (!file.type.startsWith("image/")) { setError(new Error("Elige un archivo de imagen (PNG, JPG, WEBP…).")); return; }
    setEditing({ which, src: URL.createObjectURL(file), blob: true });
  }
  function closeEditor() { if (editing?.blob) URL.revokeObjectURL(editing.src); setEditing(null); }
  async function uploadLogo(which: "logo1" | "logo2", data: string) {
    setBusy(which); setError(null);
    try {
      const { data: { id } } = await call.adminAddLibraryImage({ name: `Logo presentación ${which === "logo1" ? 1 : 2}`, data });
      // Ruta relativa: funciona igual en la vista previa y en el dominio principal.
      setLogo(which, `/api/libraryImage?id=${id}`); closeEditor(); setMsg("Logo listo. Pulsa «Guardar» para que se vea.");
    } finally { setBusy(""); } // si falla, el editor muestra el error y sigue abierto
  }
  function download() {
    const a = document.createElement("a"); a.href = qrPng(qrTarget(p)); a.download = "qr-mon-ia.png"; a.click();
  }
  const url = qrTarget(p);

  return <div className="cfg">
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {msg && <div className="cmd-toast" onClick={() => setMsg("")}>{msg}</div>}
    <div className="notice">Para presentar Mon IA (por ejemplo, a la Municipalidad de Villanueva). Muestra tus logos, «Elaborado por» y un código QR para que la gente lo pruebe. Es reversible: apágalo con el interruptor o pulsa «Quitar todo» y Mon IA vuelve a verse como antes.</div>

    <div className="panel"><h3>Modo presentación</h3>
      <Toggle on={p.active} set={v => up({ active: v })} label="Activar modo presentación" help={live.active ? "Ahora mismo está ACTIVO para todos." : "Ahora mismo está apagado: nadie lo ve."}/>
      <Toggle on={p.showBand} set={v => up({ showBand: v })} label="Franja con logos arriba de la app" help="Logos, título y créditos en todas las pantallas."/>
      <Toggle on={p.showQrButton} set={v => up({ showQrButton: v })} label="Botón «Pruébalo» con el QR" help="Abre el QR en grande. Va en la franja; si apagas la franja, queda flotando en la pantalla."/>
    </div>

    <div className="panel"><h3>Probar sin cuenta (demostración)</h3>
      <Toggle on={p.guestFull} set={v => up({ guestFull: v })} label="Dejar que quien no tiene cuenta use todo"
        help={live.active && live.guestFull ? "Ahora mismo está ENCENDIDO: los invitados pueden usar todo con su cupo." : "Apagado: sin cuenta solo se puede chatear con Mon-5.5, como siempre."}/>
      <p className="tiny muted">Solo funciona mientras el modo presentación está activo. Aparece el botón «Probar sin cuenta» y los invitados pueden usar el chat con todos los modelos, Mon Duet, Mon Code, Mon Pics, Mon Stickys y el Sandbox. Al apagarlo vuelven al chat limitado al instante.</p>
      <div className="grid2">
        <label className="field">Plan que se presta<select value={p.guestPlan} onChange={e => up({ guestPlan: e.target.value as Presentation["guestPlan"] })}>
          <option value="max">Max (todo)</option><option value="coding">Coding (incluye Mon Code)</option><option value="pro">Pro</option></select></label>
        <label className="field">Mensajes por persona al día<input type="number" min={1} max={500} value={p.guestMessages} onChange={e => up({ guestMessages: Number(e.target.value) })}/></label>
        <label className="field">Imágenes por persona al día<input type="number" min={0} max={50} value={p.guestImages} onChange={e => up({ guestImages: Number(e.target.value) })}/></label>
        <label className="field">Tope de mensajes de todos los invitados al día<input type="number" min={10} max={20000} value={p.guestPerDay} onChange={e => up({ guestPerDay: Number(e.target.value) })}/></label>
      </div>
      <p className="tiny muted">El tope total cuida que la demostración no gaste toda la cuota gratuita de la IA. Las imágenes también respetan el tope diario de Mon Pics.</p>
    </div>

    <div className="panel"><h3>Logos</h3>
      <p className="tiny muted">Hasta 2 logos (por ejemplo, el de Mon IA y el de la municipalidad). Al subir una imagen puedes recortarla, acercarla y quitarle el fondo blanco antes de ponerla. «Editar» sirve para retocar un logo que ya está puesto.</p>
      <div className="grid2">{(["logo1", "logo2"] as const).map((k, i) => <div key={k} className="pres-logo-edit">
        <b>Logo {i + 1}</b>
        <div className="pres-logo-slot">{p[k] ? <img src={p[k]} alt={`Logo ${i + 1}`}/> : <span className="muted tiny">Sin logo</span>}</div>
        <input value={p[k]} placeholder="https://… o súbelo" onChange={e => setLogo(k, e.target.value)} aria-label={`URL del logo ${i + 1}`}/>
        {p[k].trim() && !safeImage(p[k]) && <small className="warn tiny">Usa una URL que empiece con https://</small>}
        <div className="row"><label className="secondary small file-upload"><ImagePlus size={13}/> {busy === k ? "Subiendo…" : "Subir imagen"}<input type="file" accept="image/*" hidden disabled={!!busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) editFile(k, f); }}/></label>
          {p[k] && safeImage(p[k]) && <button className="secondary small" disabled={!!busy} onClick={() => setEditing({ which: k, src: p[k] })}><Crop size={13}/> Editar</button>}
          {p[k] && <button className="ghost small" onClick={() => setLogo(k, "")}><Trash2 size={13}/> Quitar</button>}
          {k === "logo1" && p.logo1 !== "/brand/mon-ia-logo.webp" && <button className="ghost small" onClick={() => up({ logo1: "/brand/mon-ia-logo.webp" })}>Usar logo de Mon IA</button>}</div>
      </div>)}</div>
    </div>

    <div className="panel"><h3>Textos</h3>
      <label className="field">Título<input value={p.title} maxLength={80} onChange={e => up({ title: e.target.value })} placeholder="Mon IA"/></label>
      <label className="field">Frase corta (opcional)<input value={p.subtitle} maxLength={160} onChange={e => up({ subtitle: e.target.value })} placeholder="Ej.: Inteligencia artificial para tu comunidad"/></label>
      <div className="grid2">
        <label className="field">Elaborado por<input value={p.madeBy} maxLength={120} onChange={e => up({ madeBy: e.target.value })} placeholder="Tu nombre o equipo"/></label>
        <label className="field">Presentado a<input value={p.presentedTo} maxLength={120} onChange={e => up({ presentedTo: e.target.value })} placeholder="Municipalidad de Villanueva"/></label>
      </div>
      <p className="tiny muted">Deja un campo vacío para que no aparezca.</p>
    </div>

    <div className="panel"><h3>Código QR</h3>
      <label className="field">El QR lleva a (vacío = esta misma dirección de Mon IA)<input value={p.qrUrl} onChange={e => up({ qrUrl: e.target.value })} placeholder={typeof window !== "undefined" ? `${window.location.origin}/` : "https://"}/></label>
      <label className="field">Texto debajo del QR<input value={p.qrLabel} maxLength={120} onChange={e => up({ qrLabel: e.target.value })}/></label>
      <div className="row" style={{ alignItems: "center", gap: 16 }}><QrImage value={url} size={150} className="pres-qr-small"/>
        <div><p className="tiny">Abre: <b>{url}</b></p>
          <div className="row wrap"><button className="secondary small" onClick={download}><Download size={13}/> Descargar QR (PNG)</button>
            <button className="secondary small" onClick={() => setPreview(true)}><Eye size={13}/> Vista previa</button>
            <button className="secondary small" onClick={() => window.open("/?presentacion", "_blank", "noopener")} disabled={!live.active} title={live.active ? "" : "Primero activa y guarda el modo presentación"}><ExternalLink size={13}/> Abrir pantalla para proyectar</button></div>
          <p className="tiny muted">El PNG sirve para imprimirlo o ponerlo en tus diapositivas.</p></div></div>
    </div>

    <div className="cfg-save"><button className="primary" disabled={!dirty || !!busy} onClick={() => void save()}><Save size={15}/> {busy === "save" ? "Guardando…" : dirty ? "Guardar" : "Sin cambios"}</button>
      {dirty && <button className="ghost" onClick={() => setDirty(false)}>Descartar</button>}
      {live.saved && <button className="ghost" disabled={!!busy} onClick={() => void removeAll()}><RotateCcw size={14}/> Quitar todo</button>}</div>
    {preview && <PresentationScreen p={p} onClose={() => setPreview(false)}/>}
    {editing && <LogoEditor src={editing.src} title={`Logo ${editing.which === "logo1" ? 1 : 2}`} maxChars={LIB_MAX_CHARS} onCancel={closeEditor} onDone={d => uploadLogo(editing.which, d)}/>}
  </div>;
}
