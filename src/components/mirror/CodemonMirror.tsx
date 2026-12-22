// Codemon Mirror: estudio de creación de Mon IA. Editor de video sin límite de duración, código para archivos largos,
// empaquetado de juegos y apps con el Mon SDK, y un estudio de IA para probar prompts. Todo gratis y en el navegador.
import { lazy, Suspense, useState } from "react";
import { Clapperboard, Code2, FlaskConical, LogIn, Package } from "lucide-react";
import type { MirrorProject } from "./MirrorCode";

const MirrorVideo = lazy(() => import("./MirrorVideo"));
const MirrorCode = lazy(() => import("./MirrorCode"));
const MirrorPack = lazy(() => import("./MirrorPack"));
const MirrorStudio = lazy(() => import("./MirrorStudio"));

type Part = "video" | "code" | "pack" | "studio";
const PARTS: { id: Part; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: "video", label: "Video", icon: <Clapperboard size={15}/>, desc: "Edita videos de cualquier duración: recortes, transiciones, textos, música y subtítulos." },
  { id: "code", label: "Código", icon: <Code2 size={15}/>, desc: "Proyectos y archivos enormes, con una IA que los cambia por partes." },
  { id: "pack", label: "Empacar", icon: <Package size={15}/>, desc: "Convierte tu juego o app en una app instalable, un solo HTML o un paquete para Android, con el Mon SDK." },
  { id: "studio", label: "Estudio IA", icon: <FlaskConical size={15}/>, desc: "Prueba instrucciones, respuestas en JSON y compara modelos antes de ponerlos en tu app." }
];

export default function CodemonMirror({ uid, plan, dark, onLogin, onPlans, onOpenTab }: { uid: string | null; plan: string; dark: boolean; onLogin: () => void; onPlans: () => void; onOpenTab: (t: string) => void }) {
  const [part, setPart] = useState<Part>(() => { const v = localStorage.getItem("mirror-part"); return PARTS.some(p => p.id === v) ? v as Part : "video"; });
  const [seen, setSeen] = useState<Set<Part>>(() => new Set([part]));
  const [packing, setPacking] = useState<MirrorProject | null>(null);
  const go = (p: Part) => { setPart(p); setSeen(s => new Set(s).add(p)); try { localStorage.setItem("mirror-part", p); } catch { /* sin almacenamiento */ } };

  if (!uid) return <section className="content-view feature-locked"><div className="mirror-logo" aria-hidden><span>CM</span></div><h1>Codemon Mirror</h1>
    <p>Edita videos sin límite de duración, programa en archivos largos y empaca tus juegos y apps como apps instalables. Inicia sesión para empezar.</p>
    <button className="primary" onClick={onLogin}><LogIn size={15}/> Continuar con Google</button></section>;

  const current = PARTS.find(p => p.id === part)!;
  return <section className="content-view mirror">
    <header className="mirror-head">
      <div className="mirror-logo" aria-hidden><span>CM</span></div>
      <div><h1>Codemon Mirror</h1><p className="muted tiny">{current.desc}</p></div>
    </header>
    <div className="mirror-parts" role="tablist" aria-label="Partes de Codemon Mirror">
      {PARTS.map(p => <button key={p.id} role="tab" aria-selected={part === p.id} className={part === p.id ? "on" : ""} onClick={() => go(p.id)}>{p.icon}<span>{p.label}</span></button>)}
    </div>
    <Suspense fallback={<p className="tiny muted">Cargando…</p>}>
      {seen.has("video") && <div hidden={part !== "video"}><MirrorVideo plan={plan} onPlans={onPlans}/></div>}
      {seen.has("code") && <div hidden={part !== "code"}><MirrorCode uid={uid} plan={plan} dark={dark} onPlans={onPlans} onOpenTab={onOpenTab} onPack={p => { setPacking({ ...p }); go("pack"); }}/></div>}
      {seen.has("pack") && <div hidden={part !== "pack"}><MirrorPack initial={packing} onPlans={onPlans}/></div>}
      {seen.has("studio") && <div hidden={part !== "studio"}><MirrorStudio plan={plan} onPlans={onPlans}/></div>}
    </Suspense>
  </section>;
}
