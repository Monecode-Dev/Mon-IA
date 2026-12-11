import { useEffect, useRef, useState, type PointerEvent as RPE } from "react";
import { Brush, Crop, Download, Eraser, FlipHorizontal, FlipVertical, Redo2, RotateCw, Save, SlidersHorizontal, Sparkles, Type, Undo2, Wand2, X } from "lucide-react";
import { call } from "../lib/api";
import { CROPS, FILTERS, NEW_STATE, NO_ADJUST, fromModel, render, toModelInputs, toSavable, type Adjust, type EditState } from "../lib/photo";
import { downloadBlob } from "../lib/files";
import ErrorCard from "./ErrorCard";
import Mascot from "./Mascot";
import VoiceButton from "./VoiceButton";

type Tool = "ajustes" | "filtros" | "recortar" | "texto" | "ia";
const SLIDERS: [keyof Adjust, string, number, number][] = [["brightness", "Brillo", 40, 160], ["contrast", "Contraste", 40, 180], ["saturate", "Saturación", 0, 220], ["warmth", "Temperatura", -60, 60], ["hue", "Tono", -180, 180], ["sepia", "Sepia", 0, 100], ["grayscale", "Blanco y negro", 0, 100], ["blur", "Desenfoque", 0, 8]];
const load = (src: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("No se pudo abrir la imagen.")); i.src = src; });

/** Editor de Mon Pics: ajustes, filtros, recortes para redes, giro, texto y cambios con IA en la zona que pintes. */
export default function PicEditor({ src, prompt, aiLeft, onClose, onSaved, onPlans }: { src: string; prompt: string; aiLeft: number | null; onClose: () => void; onSaved: () => void; onPlans: () => void }) {
  const [base, setBase] = useState(src); const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [st, setSt] = useState<EditState>(NEW_STATE); const [tool, setTool] = useState<Tool>("ajustes");
  const [undo, setUndo] = useState<{ base: string; st: EditState }[]>([]); const [redo, setRedo] = useState<typeof undo>([]);
  const [busy, setBusy] = useState(""); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  const [brush, setBrush] = useState(36); const [aiText, setAiText] = useState(""); const [strength, setStrength] = useState(0.75); const [hasMask, setHasMask] = useState(false);
  const view = useRef<HTMLCanvasElement>(null); const mask = useRef<HTMLCanvasElement>(null); const painting = useRef(false);
  useEffect(() => { let ok = true; void load(base).then(i => { if (ok) setImg(i); }).catch(setError); return () => { ok = false; }; }, [base]);
  // Vista: se dibuja la imagen con todas las ediciones (en IA se muestra sin recorte para pintar sobre la foto real).
  useEffect(() => {
    if (!img || !view.current) return;
    const c = tool === "ia" ? render(img, NEW_STATE) : render(img, st);
    const v = view.current; v.width = c.width; v.height = c.height; v.getContext("2d")!.drawImage(c, 0, 0);
    if (mask.current && (mask.current.width !== c.width || mask.current.height !== c.height)) { mask.current.width = c.width; mask.current.height = c.height; setHasMask(false); }
  }, [img, st, tool]);
  const commit = (next: Partial<EditState>) => { setUndo(u => [...u.slice(-14), { base, st }]); setRedo([]); setSt(s => ({ ...s, ...next })); };
  const flatten = async (): Promise<string> => { if (!img) return base; return toSavable(render(img, st)); };
  // Pincel de selección
  function paint(e: RPE<HTMLCanvasElement>) {
    if (!painting.current || !mask.current) return;
    const r = mask.current.getBoundingClientRect(); const k = mask.current.width / r.width;
    const ctx = mask.current.getContext("2d")!; ctx.fillStyle = "rgba(255,255,255,1)";
    ctx.beginPath(); ctx.arc((e.clientX - r.left) * k, (e.clientY - r.top) * k, brush * k / 2, 0, Math.PI * 2); ctx.fill(); setHasMask(true);
  }
  const clearMask = () => { mask.current?.getContext("2d")!.clearRect(0, 0, mask.current.width, mask.current.height); setHasMask(false); };
  async function aiEdit(whole: boolean) {
    if (!img || aiText.trim().length < 3) { setError("Escribe qué quieres que haga la IA (al menos unas palabras)."); return; }
    if (!whole && !hasMask) { setError("Pinta primero la zona que quieres cambiar."); return; }
    setBusy(whole ? "Transformando toda la imagen…" : "Cambiando la zona seleccionada…"); setError(null);
    try {
      const flat = render(img, NEW_STATE); const inputs = toModelInputs(flat, whole ? null : mask.current);
      const r = await call.generatePicture(aiText.trim(), undefined, { image: inputs.image, strength: whole ? strength : Math.max(strength, 0.7), ...(inputs.mask ? { mask: inputs.mask } : {}) });
      // La imagen nueva ya está en la galería; se trae para seguir editándola aquí.
      const { doc, getDoc } = await import("firebase/firestore"); const { db, auth } = await import("../lib/firebase");
      const snap = await getDoc(doc(db!, "users", auth!.currentUser!.uid, "pics", r.id));
      const out = await fromModel(String(snap.data()?.image), flat.width, flat.height, inputs.mask ? { original: flat, mask: inputs.mask } : undefined);
      setUndo(u => [...u.slice(-14), { base, st }]); setRedo([]); setBase(out); setSt(NEW_STATE); clearMask(); setMsg("¡Listo! La versión con IA también quedó en tu galería.");
    } catch (e) { setError(e); } finally { setBusy(""); }
  }
  async function saveCopy() {
    setBusy("Guardando copia…"); setError(null);
    try { await call.savePicture(await flatten(), `${prompt} (editada)`); setMsg("Copia guardada en tu galería."); onSaved(); } catch (e) { setError(e); } finally { setBusy(""); }
  }
  function download(type: "image/png" | "image/jpeg" | "image/webp") {
    if (!img) return; render(img, st).toBlob(b => { if (b) downloadBlob(b, `mon-pics.${type.split("/")[1].replace("jpeg", "jpg")}`); }, type, 0.92);
  }
  const ratioOk = (r: number | null) => r === null;
  return <div className="modal-wrap" onClick={onClose}><div className="modal pic-editor" onClick={e => e.stopPropagation()} role="dialog" aria-label="Editor de imagen">
    <div className="modal-head"><h2>Editar imagen</h2>
      <div className="row" style={{ margin: 0 }}>
        <button className="ghost small" disabled={!undo.length || !!busy} onClick={() => { const u = undo[undo.length - 1]; setRedo(r => [...r, { base, st }]); setUndo(undo.slice(0, -1)); setBase(u.base); setSt(u.st); }} title="Deshacer" aria-label="Deshacer"><Undo2 size={16}/></button>
        <button className="ghost small" disabled={!redo.length || !!busy} onClick={() => { const r = redo[redo.length - 1]; setUndo(u => [...u, { base, st }]); setRedo(redo.slice(0, -1)); setBase(r.base); setSt(r.st); }} title="Rehacer" aria-label="Rehacer"><Redo2 size={16}/></button>
        <button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div></div>
    <div className="pe-body">
      <div className="pe-stage">
        <div className="pe-canvas-wrap">
          <canvas ref={view} className="pe-view checker"/>
          <canvas ref={mask} className={`pe-mask${tool === "ia" ? " on" : ""}`} style={{ cursor: tool === "ia" ? "crosshair" : "default" }}
            onPointerDown={e => { if (tool !== "ia") return; painting.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); paint(e); }}
            onPointerMove={paint} onPointerUp={() => { painting.current = false; }}/>
          {busy && <div className="pe-busy"><Mascot kind="pics" size={80} busy/><b>{busy}</b></div>}
        </div>
      </div>
      <div className="pe-panel">
        <div className="pe-tools" role="tablist">{([["ajustes", <SlidersHorizontal size={15}/>, "Ajustes"], ["filtros", <Sparkles size={15}/>, "Filtros"], ["recortar", <Crop size={15}/>, "Recortar"], ["texto", <Type size={15}/>, "Texto"], ["ia", <Wand2 size={15}/>, "IA"]] as const).map(([id, icon, label]) =>
          <button key={id} role="tab" aria-selected={tool === id} className={tool === id ? "on" : ""} onClick={() => setTool(id)}>{icon}<span>{label}</span></button>)}</div>
        {tool === "ajustes" && <div className="pe-sec">{SLIDERS.map(([k, label, min, max]) => <label key={k} className="pe-slider">
          <span>{label}<b>{st.adjust[k]}</b></span><input type="range" min={min} max={max} value={st.adjust[k]} onChange={e => setSt(s => ({ ...s, adjust: { ...s.adjust, [k]: Number(e.target.value) } }))} onPointerUp={() => commit({})}/></label>)}
          <button className="ghost small" onClick={() => commit({ adjust: NO_ADJUST })}>Restablecer ajustes</button></div>}
        {tool === "filtros" && <div className="pe-sec pe-filters">{FILTERS.map(f => <button key={f.id} className="chip" onClick={() => commit({ adjust: { ...NO_ADJUST, ...f.adjust } })}>{f.name}</button>)}</div>}
        {tool === "recortar" && <div className="pe-sec">
          <div className="field">Formato</div><div className="chips">{CROPS.map(c => <button key={c.id} className={`chip${st.crop === c.id ? " on" : ""}`} onClick={() => commit({ crop: c.id })} title={ratioOk(c.ratio) ? "Sin recortar" : `Recorte centrado ${c.id}`}>{c.name}</button>)}</div>
          <div className="field">Girar y voltear</div>
          <div className="row"><button className="secondary small" onClick={() => commit({ rotate: (((st.rotate + 90) % 360) as EditState["rotate"]) })}><RotateCw size={14}/> Girar 90°</button>
            <button className={`secondary small${st.flipX ? " on" : ""}`} onClick={() => commit({ flipX: !st.flipX })}><FlipHorizontal size={14}/> Horizontal</button>
            <button className={`secondary small${st.flipY ? " on" : ""}`} onClick={() => commit({ flipY: !st.flipY })}><FlipVertical size={14}/> Vertical</button></div></div>}
        {tool === "texto" && <div className="pe-sec">
          <label className="field">Texto<input value={st.text.text} maxLength={120} onChange={e => setSt(s => ({ ...s, text: { ...s.text, text: e.target.value } }))} onBlur={() => commit({})} placeholder="Ej.: ¡NUEVO VIDEO!"/></label>
          <label className="pe-slider"><span>Tamaño<b>{st.text.size}</b></span><input type="range" min={4} max={20} value={st.text.size} onChange={e => setSt(s => ({ ...s, text: { ...s.text, size: Number(e.target.value) } }))}/></label>
          <div className="seg">{(["top", "center", "bottom"] as const).map(p => <button key={p} className={st.text.position === p ? "on" : ""} onClick={() => commit({ text: { ...st.text, position: p } })}>{p === "top" ? "Arriba" : p === "center" ? "Centro" : "Abajo"}</button>)}</div>
          <div className="swatches small">{["#ffffff", "#ffd23f", "#34d399", "#3b9cff", "#ff6fae", "#ff4d4d", "#0b1020"].map(c => <button key={c} className={`swatch${st.text.color === c ? " on" : ""}`} style={{ background: c }} onClick={() => commit({ text: { ...st.text, color: c } })} aria-label={`Color ${c}`}/>)}</div></div>}
        {tool === "ia" && <div className="pe-sec">
          <p className="tiny muted"><Brush size={12}/> Pinta sobre la imagen la zona que quieres cambiar y escribe qué poner ahí. También puedes transformar la imagen completa.{aiLeft !== null && <> Te quedan <b>{aiLeft}</b> usos de IA hoy.</>}</p>
          <label className="pe-slider"><span>Tamaño del pincel<b>{brush}</b></span><input type="range" min={8} max={120} value={brush} onChange={e => setBrush(Number(e.target.value))}/></label>
          <button className="ghost small" onClick={clearMask} disabled={!hasMask}><Eraser size={14}/> Borrar selección</button>
          <label className="field">¿Qué quieres que haga la IA?<span className="voice-field"><textarea rows={3} value={aiText} maxLength={500} onChange={e => setAiText(e.target.value)} placeholder="Ej.: un sombrero de pirata · cielo de atardecer · quitar el objeto"/><VoiceButton value={aiText} onChange={v => setAiText(v.slice(0, 500))}/></span></label>
          <label className="pe-slider"><span>Cuánto cambiar<b>{strength < 0.45 ? "poco" : strength < 0.75 ? "medio" : "mucho"}</b></span><input type="range" min={0.2} max={0.9} step={0.05} value={strength} onChange={e => setStrength(Number(e.target.value))}/></label>
          <div className="row">
            <button className="primary small" disabled={!!busy || !hasMask || aiLeft === 0} onClick={() => void aiEdit(false)}><Wand2 size={14}/> Cambiar zona</button>
            <button className="secondary small" disabled={!!busy || aiLeft === 0} onClick={() => void aiEdit(true)}><Sparkles size={14}/> Toda la imagen</button></div>
          {aiLeft === 0 && <button className="linkish tiny" onClick={onPlans}>Sin usos de IA hoy · Ver planes</button>}</div>}
        <ErrorCard error={error} onClose={() => setError(null)} compact onPlans={onPlans} support={{ area: "pics" }}/>
        {msg && <div className="cmd-toast" onClick={() => setMsg("")}>{msg}</div>}
        <div className="pe-actions">
          <button className="primary" disabled={!!busy} onClick={() => void saveCopy()}><Save size={15}/> Guardar copia</button>
          <button className="secondary small" onClick={() => download("image/png")}><Download size={13}/> PNG</button>
          <button className="secondary small" onClick={() => download("image/jpeg")}><Download size={13}/> JPG</button>
          <button className="secondary small" onClick={() => download("image/webp")}><Download size={13}/> WebP</button>
        </div>
      </div>
    </div>
  </div></div>;
}
