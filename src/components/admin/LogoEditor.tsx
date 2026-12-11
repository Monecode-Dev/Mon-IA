import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Check, Crop, Move, X } from "lucide-react";

/**
 * Editor de logos para el modo presentación: recortar, acercar, mover y quitar el fondo blanco
 * antes de poner el logo. Devuelve un PNG (o WEBP) con transparencia, sin bordes blancos.
 */
type Shape = "orig" | "trim" | "1" | "4/3" | "2";
const SHAPES: [Shape, string][] = [["trim", "Ajustado al logo"], ["orig", "Imagen completa"], ["1", "Cuadrado"], ["4/3", "4:3"], ["2", "Horizontal"]];
const MAX_IN = 1600; // lado máximo con el que se trabaja
const OUT = 640;     // lado mayor del logo final

interface Box { x: number; y: number; w: number; h: number }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, fail) => {
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => ok(img); img.onerror = () => fail(new Error("No se pudo abrir la imagen."));
    img.src = src;
  });
}

/**
 * Copia la imagen a un lienzo (máx. 1600 px) y, si se pide, vuelve transparente el blanco.
 * Por defecto solo el blanco que toca los bordes (el fondo), para no borrar partes blancas del logo.
 */
function prepare(img: HTMLImageElement, removeWhite: boolean, tol: number, inside: boolean): HTMLCanvasElement {
  const k = Math.min(1, MAX_IN / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  const w = c.width = Math.max(1, Math.round(img.naturalWidth * k)); const h = c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  if (!removeWhite) return c;
  const d = ctx.getImageData(0, 0, w, h); const px = d.data;
  const hard = 255 - tol, soft = Math.max(0, hard - 40);
  const white = (i: number) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  const fade = (i: number) => { const m = white(i); if (m >= hard) px[i * 4 + 3] = 0; else if (m > soft) px[i * 4 + 3] = Math.round(px[i * 4 + 3] * (hard - m) / (hard - soft)); };
  if (inside) { for (let i = 0; i < w * h; i++) fade(i); }
  else {
    // Relleno desde los bordes: solo avanza por píxeles casi blancos; el borde suave se aclara sin avanzar.
    const seen = new Uint8Array(w * h); const stack: number[] = [];
    const push = (i: number) => { if (!seen[i] && white(i) > soft) { seen[i] = 1; stack.push(i); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (stack.length) {
      const i = stack.pop()!; const solid = white(i) >= hard || px[i * 4 + 3] < 24; fade(i);
      if (!solid) continue;
      const x = i % w, y = (i - x) / w;
      if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w);
    }
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

/** Caja que ocupa el dibujo, sin márgenes transparentes ni blancos. */
function contentBox(c: HTMLCanvasElement): Box {
  const { width: w, height: h } = c; const px = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (px[i + 3] > 24 && Math.min(px[i], px[i + 1], px[i + 2]) < 238) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return { x: 0, y: 0, w, h };
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Rectángulo de la imagen que se ve, según la forma, el zoom y la posición. */
function viewRect(base: Box, ratio: number, zoom: number, cx: number, cy: number): Box {
  let w = base.w, h = w / ratio; if (h > base.h) { h = base.h; w = h * ratio; }
  w /= zoom; h /= zoom;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function render(src: HTMLCanvasElement, r: Box, outW: number, outH: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = Math.round(outW); c.height = Math.round(outH);
  const ctx = c.getContext("2d")!; ctx.imageSmoothingQuality = "high";
  const k = c.width / r.w;
  ctx.drawImage(src, -r.x * k, -r.y * k, src.width * k, src.height * k);
  return c;
}

export default function LogoEditor({ src, title, maxChars, onCancel, onDone }: {
  src: string; title: string; maxChars: number; onCancel: () => void; onDone: (dataUrl: string) => Promise<void> | void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null); const [err, setErr] = useState("");
  const [removeWhite, setRemoveWhite] = useState(true); const [tol, setTol] = useState(18); const [inside, setInside] = useState(false);
  const [shape, setShape] = useState<Shape>("trim"); const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null); const [busy, setBusy] = useState(false);
  const view = useRef<HTMLCanvasElement>(null); const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useEffect(() => { let on = true; loadImage(src).then(i => on && setImg(i), e => on && setErr(String((e as Error).message))); return () => { on = false; }; }, [src]);

  const prepared = useMemo(() => {
    if (!img) return null;
    try { const c = prepare(img, removeWhite, tol, inside); return { c, trim: contentBox(c) }; }
    catch { return "tainted" as const; }
  }, [img, removeWhite, tol, inside]);
  const work = prepared === "tainted" ? null : prepared;
  const [sample, setSample] = useState("");

  const base: Box | null = work ? (shape === "orig" ? { x: 0, y: 0, w: work.c.width, h: work.c.height } : work.trim) : null;
  const ratio = !base ? 1 : shape === "1" ? 1 : shape === "4/3" ? 4 / 3 : shape === "2" ? 2 : base.w / base.h;
  // Al cambiar de forma, se vuelve a centrar.
  useEffect(() => { if (base) { setCenter({ x: base.x + base.w / 2, y: base.y + base.h / 2 }); setZoom(1); } }, [shape, img, !work]); // eslint-disable-line react-hooks/exhaustive-deps
  const bx = base?.x ?? 0, by = base?.y ?? 0, bw = base?.w ?? 0, bh = base?.h ?? 0;
  const rect = useMemo(() => bw && center ? viewRect({ x: bx, y: by, w: bw, h: bh }, ratio, zoom, center.x, center.y) : null, [bx, by, bw, bh, ratio, zoom, center]);

  useEffect(() => {
    const v = view.current; if (!v || !work || !rect) return;
    const w = Math.round(Math.min(420, 280 * ratio)), h = Math.round(w / ratio);
    v.width = w; v.height = h; const ctx = v.getContext("2d")!; ctx.clearRect(0, 0, w, h);
    ctx.drawImage(render(work.c, rect, w, h), 0, 0);
    try { setSample(v.toDataURL("image/png")); } catch { setSample(""); }
  }, [work, rect, ratio]);

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => { if (!center) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, cx: center.x, cy: center.y }; };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current; if (!d || !rect || !work) return;
    const k = rect.w / e.currentTarget.getBoundingClientRect().width;
    setCenter({ x: Math.min(work.c.width, Math.max(0, d.cx - (e.clientX - d.x) * k)), y: Math.min(work.c.height, Math.max(0, d.cy - (e.clientY - d.y) * k)) });
  };
  const onUp = () => { drag.current = null; };

  async function apply() {
    if (!work || !rect) return; setBusy(true);
    try {
      let out = "";
      for (const side of [OUT, 480, 360, 256]) {
        const w = ratio >= 1 ? side : side * ratio, h = ratio >= 1 ? side / ratio : side;
        const c = render(work.c, rect, w, h);
        out = c.toDataURL("image/png");
        if (out.length > maxChars) { const webp = c.toDataURL("image/webp", 0.9); if (webp.startsWith("data:image/webp") && webp.length <= maxChars) out = webp; }
        if (out.length <= maxChars) break;
      }
      if (out.length > maxChars) throw new Error("El logo pesa demasiado. Prueba con una imagen más pequeña.");
      await onDone(out);
    } catch (e) { setErr((e as Error).message || "No se pudo preparar el logo."); } finally { setBusy(false); }
  }

  return <div className="modal-wrap pres-editor-wrap" onClick={onCancel}><div className="modal pres-editor" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
    <div className="modal-head"><h2><Crop size={17}/> {title}</h2><button className="ghost" onClick={onCancel} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body">
      {err && <p className="warn tiny">{err}</p>}
      {prepared === "tainted" && <p className="warn tiny">Esta imagen viene de otro sitio y no se puede editar aquí. Descárgala y súbela desde tu equipo.</p>}
      {!work ? !err && prepared !== "tainted" && <p className="muted">Abriendo la imagen…</p> : <>
        <div className="pres-editor-stage"><canvas ref={view} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label="Vista previa del logo. Arrastra para moverlo."/></div>
        <p className="tiny muted" style={{ textAlign: "center" }}><Move size={12}/> Arrastra la imagen para moverla. Los cuadritos grises son transparencia.</p>

        <label className="field">Forma</label>
        <div className="row" style={{ marginTop: 4 }}>{SHAPES.map(([k, l]) => <button key={k} className={shape === k ? "primary small" : "secondary small"} onClick={() => setShape(k)}>{l}</button>)}</div>

        <label className="field">Zoom ({Math.round(zoom * 100)} %)<input type="range" min={0.5} max={4} step={0.01} value={zoom} onChange={e => setZoom(Number(e.target.value))}/></label>

        <label className="toggle-row"><input type="checkbox" role="switch" checked={removeWhite} onChange={e => setRemoveWhite(e.target.checked)}/><span className="toggle-ui" aria-hidden/><span><b>Quitar fondo blanco</b><small className="muted">Vuelve transparente el fondo y los bordes blancos.</small></span></label>
        {removeWhite && <>
          <label className="field">Cuánto blanco quitar<input type="range" min={4} max={60} step={1} value={tol} onChange={e => setTol(Number(e.target.value))}/></label>
          <label className="toggle-row"><input type="checkbox" role="switch" checked={inside} onChange={e => setInside(e.target.checked)}/><span className="toggle-ui" aria-hidden/><span><b>Quitar también el blanco de adentro</b><small className="muted">Apágalo si el logo tiene letras o partes blancas.</small></span></label>
        </>}

        <label className="field">Así se verá en la franja</label>
        <div className="pres-editor-sample">{sample && <span className="pres-logo"><img src={sample} alt=""/></span>}<b>Mon IA</b></div>
      </>}
    </div>
    <div className="cfg-save" style={{ padding: "12px 18px", borderTop: "1px solid var(--line)" }}>
      <button className="primary" disabled={!work || busy} onClick={() => void apply()}><Check size={15}/> {busy ? "Guardando…" : "Usar este logo"}</button>
      <button className="ghost" onClick={onCancel}>Cancelar</button>
    </div>
  </div></div>;
}
