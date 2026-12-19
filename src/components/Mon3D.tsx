import { usePrefill } from "../lib/usePrefill";
import { useMemo, useRef, useState } from "react";
import { LogIn, RotateCcw, Sparkles, Upload, Wand2, X } from "lucide-react";
import ErrorCard from "./ErrorCard";
import Mascot from "./Mascot";
import VoiceButton from "./VoiceButton";
import { call } from "../lib/api";

const IDEAS = ["Un conejito de peluche blanco sentado", "Una casa colonial de Antigua Guatemala con techo de teja", "Una nave espacial pequeña y redonda", "Una marimba de madera", "Un robot amigable con antena"];

/** Visor 3D aislado: three.js corre dentro de un iframe sin acceso a Mon IA. */
function viewerHtml(code: string) {
  const safe = JSON.stringify(code).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:radial-gradient(circle at 50% 30%,#1b2346,#070b18);overflow:hidden;font-family:system-ui;color:#dfe7ff}
#bar{position:fixed;right:10px;bottom:10px;display:flex;gap:6px}#bar button{border:1px solid #ffffff33;background:#ffffff14;color:#fff;border-radius:9px;padding:7px 11px;font-size:12px;cursor:pointer}
#err{position:fixed;inset:auto 10px 54px 10px;color:#ffb4c0;font-size:12px}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script></head>
<body><div id="bar"><button id="spin">Girar</button><button id="png">PNG</button><button id="glb">Descargar GLB</button></div><div id="err"></div>
<script type="module">
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true;
document.body.prepend(r.domElement);
const scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(40, 1, 0.05, 100); cam.position.set(2.6, 2, 3.2);
scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 5, 4); sun.castShadow = true; scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshStandardMaterial({ color: 0x1a2240, roughness: .9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const group = new THREE.Group(); scene.add(group);
try { const out = new Function("THREE", "group", ${safe})(THREE, group) || group; if (out !== group) group.add(out); }
catch (e) { document.getElementById("err").textContent = "El modelo tiene un error: " + e.message; }
group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
const box = new THREE.Box3().setFromObject(group); const size = box.getSize(new THREE.Vector3()).length() || 2; const c = box.getCenter(new THREE.Vector3());
const ctl = new OrbitControls(cam, r.domElement); ctl.target.copy(c); ctl.enableDamping = true; ctl.autoRotate = true; ctl.autoRotateSpeed = 1.2;
cam.position.copy(c).add(new THREE.Vector3(size * .9, size * .6, size * 1.1));
const fit = () => { r.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener("resize", fit); fit();
r.setAnimationLoop(() => { ctl.update(); r.render(scene, cam); });
const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); };
document.getElementById("spin").onclick = () => { ctl.autoRotate = !ctl.autoRotate; };
document.getElementById("png").onclick = () => r.domElement.toBlob(b => b && save(b, "mon-3d.png"));
document.getElementById("glb").onclick = () => new GLTFExporter().parse(group, g => save(new Blob([g], { type: "model/gltf-binary" }), "mon-3d.glb"), e => alert(e.message), { binary: true });
</script></body></html>`;
}

export default function Mon3D({ uid, onLogin, onPlans }: { uid: string | null; onLogin: () => void; onPlans: () => void }) {
  if (!uid) return <section className="content-view feature-locked"><div className="studio-hero-mascot"><Mascot kind="build" size={110} title="Conejito constructor de Mon 3D"/></div><h1>Mon 3D</h1>
    <p>Describe un objeto y Mon IA lo construye en 3D. Lo puedes girar, cambiar con palabras y descargar en GLB para Blender, juegos o impresión. Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;
  return <Studio onPlans={onPlans}/>;
}

function Studio({ onPlans }: { onPlans: () => void }) {
  const [prompt, setPrompt] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null);
  usePrefill("model3d", p => setPrompt(p.text));
  const [history, setHistory] = useState<{ prompt: string; code: string }[]>([]);
  const current = history[history.length - 1];
  const [ref, setRef] = useState<{ name: string; data: string } | null>(null); const refInput = useRef<HTMLInputElement>(null);
  /** Foto de referencia: se reduce a 1024 px y se envía como JPG. */
  const pickRef = async (f: File | undefined) => {
    if (refInput.current) refInput.current.value = "";
    if (!f) return; setError(null);
    if (!f.type.startsWith("image/")) { setError("Sube una foto JPG, PNG o WebP del objeto."); return; }
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No pude abrir esa foto.")); i.src = url; });
      const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      setRef({ name: f.name, data: c.toDataURL("image/jpeg", 0.85) });
    } catch (e) { setError(e); } finally { URL.revokeObjectURL(url); }
  };
  const html = useMemo(() => (current ? viewerHtml(current.code) : ""), [current]);
  const run = async (edit: boolean) => {
    const p = prompt.trim(); if (p.length < 4 || busy) return;
    setBusy(true); setError(null);
    try { const r = await call.model3d(p, edit && current ? current.code : undefined, ref?.data); setHistory(h => [...h, { prompt: p, code: r.code }]); setPrompt(""); setRef(null); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  return <section className="content-view studio">
    <header className="studio-head"><div className="studio-hero-mascot"><Mascot kind="build" size={64} busy={busy} title="Conejito constructor de Mon 3D"/></div><div><h1>Mon 3D</h1><p className="muted">Describe un objeto y Mon IA lo arma en 3D. Luego puedes pedir cambios («hazlo rojo», «ponle alas») y descargarlo.</p></div></header>
    <div className="m3d-layout">
      <div className="m3d-view">{html ? <iframe key={history.length} title="Modelo 3D" sandbox="allow-scripts allow-downloads" srcDoc={html}/>
        : <div className="m3d-empty">{busy ? <><Mascot kind="build" size={70} busy/> Construyendo tu modelo…</> : <><Mascot kind="build" size={70}/><span>Tu modelo aparecerá aquí</span></>}</div>}</div>
      <div className="panel studio-form">
        <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} maxLength={900} placeholder={current ? "¿Qué le cambio? Ej.: hazlo azul y más alto" : "¿Qué quieres en 3D?"}
          onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void run(!!current); }}/>
        <div className="row between"><VoiceButton value={prompt} onChange={setPrompt}/>
          <div className="row">
            {current && <button className="secondary" disabled={busy || prompt.trim().length < 4} onClick={() => void run(false)}><Sparkles size={15}/> Nuevo</button>}
            <button className="primary" disabled={busy || prompt.trim().length < 4} onClick={() => void run(!!current)}>{current ? <><Wand2 size={15}/> Cambiar</> : <><Sparkles size={15}/> Crear en 3D</>}</button>
          </div></div>
        <div className="studio-ref">
          {ref ? <span className="studio-ref-chip"><img src={ref.data} alt=""/><span>Referencia: {ref.name}</span><button className="ghost small" onClick={() => setRef(null)} aria-label="Quitar referencia"><X size={14}/></button></span>
            : <button className="ghost small" onClick={() => refInput.current?.click()}><Upload size={14}/> Subir foto de referencia</button>}
          <input ref={refInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => void pickRef(e.target.files?.[0])}/>
          <span className="tiny muted">{ref ? "Mon 3D usará la forma y los colores de tu foto." : "Opcional: una foto del objeto para que se parezca."}</span>
        </div>
        {!current && <div className="studio-ideas">{IDEAS.map(i => <button key={i} className="chip" onClick={() => setPrompt(i)}>{i}</button>)}</div>}
        {history.length > 1 && <button className="ghost small" onClick={() => setHistory(h => h.slice(0, -1))}><RotateCcw size={13}/> Deshacer el último cambio</button>}
        {busy && current && <p className="tiny muted"><span className="typing"><i/><i/><i/></span> Aplicando el cambio…</p>}
        <p className="tiny muted">Cada modelo o cambio gasta 1 mensaje.</p>
      </div>
    </div>
    {error != null && <ErrorCard error={error} onClose={() => setError(null)} onPlans={onPlans}/>}
  </section>;
}
