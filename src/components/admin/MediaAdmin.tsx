import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { call, explainError, type MediaSettings, type MediaStep, type VideoProvider } from "../../lib/api";
import { ALL_MODELS } from "../../lib/plans";
import type { AdminTab } from "../AdminPanel";

const PROVIDERS: [VideoProvider, string][] = [["fal", "fal.ai"], ["runway", "Runway"], ["veo", "Google Veo (Gemini)"]];
const VIDEO_HINT: Record<VideoProvider, string> = { fal: "fal-ai/veo3/fast", runway: "gen4.5", veo: "veo-3.1-fast-generate-preview" };
const MAX = 5;
const IMAGE_TASK: Record<string, string> = { create: "Crear imágenes", edit: "Editar fotos", inpaint: "Cambiar una parte" };

/** Lista ordenada: el primero es el principal y los demás son respaldos, en ese orden. */
function ChainList<T>({ items, onChange, render, blank, label }: { items: T[]; onChange: (v: T[]) => void; render: (x: T, set: (v: T) => void) => ReactNode; blank: () => T; label: string }) {
  const move = (i: number, d: number) => { const v = [...items]; const [x] = v.splice(i, 1); v.splice(i + d, 0, x); onChange(v); };
  return <div className="chain">
    {items.map((x, i) => <div key={i} className="chain-row">
      <span className={`chain-tag${i === 0 ? " main" : ""}`}>{i === 0 ? "Principal" : `Respaldo ${i}`}</span>
      <div className="chain-input">{render(x, v => onChange(items.map((y, j) => j === i ? v : y)))}</div>
      <button className="ghost small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir"><ArrowUp size={14}/></button>
      <button className="ghost small" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Bajar"><ArrowDown size={14}/></button>
      <button className="ghost small" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Quitar"><X size={14}/></button>
    </div>)}
    {items.length < MAX && <button className="ghost small" onClick={() => onChange([...items, blank()])}><Plus size={14}/> {items.length ? "Añadir respaldo" : label}</button>}
  </div>;
}

function MonSelect({ value, onChange, routes }: { value: string; onChange: (v: string) => void; routes: Record<string, string[]> }) {
  return <><select value={value} onChange={e => onChange(e.target.value)}>{ALL_MODELS.filter(m => m !== "Mon-2.4-Picture").map(m => <option key={m} value={m}>{m}</option>)}</select>
    <small className="muted chain-real">{routes[value]?.[0] ? `Real: ${routes[value][0]}` : "Sin modelo real asignado en «Modelos Mon»"}</small></>;
}

/** Panel: qué modelo real usa cada función, con principal y respaldos. Las claves se guardan en «Manual y instalación». */
export default function MediaAdmin({ onGo }: { onGo?: (t: AdminTab) => void }) {
  const [s, setS] = useState<MediaSettings | null>(null);
  const [keys, setKeys] = useState<Record<string, { name: string; set: boolean }>>({});
  const [chat, setChat] = useState<Record<string, string[]>>({}); const [images, setImages] = useState<Record<string, string[]>>({});
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { call.adminMedia().then(r => { setS(r.settings); setKeys(r.keys); setChat(r.chat ?? {}); setImages(r.images ?? {}); }).catch(e => setMsg(explainError(e))); }, []);
  if (!s) return <p className="muted">{msg || "Cargando…"}</p>;
  const save = async () => {
    setBusy(true); setMsg("");
    const clean = (l: string[]) => l.map(x => x.trim()).filter(Boolean);
    const body: MediaSettings = { ...s, videoChain: s.videoChain.map(x => ({ ...x, model: x.model.trim() })).filter(x => x.model), editChain: clean(s.editChain), musicChain: clean(s.musicChain),
      music: { ...s.music, falModel: clean(s.musicChain)[0] ?? s.music.falModel } };
    try { setS((await call.adminSetMedia(body)).settings); setMsg("Guardado. Ya se usa en Mon IA."); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  };
  const keyLine = (p: VideoProvider) => { const k = keys[p]; return k ? <span className={k.set ? "ok-text" : "warn"}>{k.set ? `Clave ${k.name} lista` : `Falta ${k.name}`}</span> : null; };
  const usedProviders = [...new Set(s.videoChain.map(x => x.provider))];
  const text = (placeholder: string) => (x: string, set: (v: string) => void) => <input value={x} onChange={e => set(e.target.value)} placeholder={placeholder}/>;
  const tools = (k: keyof MediaSettings["tools"], v: string[]) => setS({ ...s, tools: { ...s.tools, [k]: v } });

  return <div className="media-admin">
    <p className="muted tiny">Aquí eliges el modelo real de cada función. El primero es el principal; si falla, se queda sin saldo o le falta la clave, Mon IA usa el siguiente respaldo sin que la persona lo note. Las claves (FAL_KEY, RUNWAY_API_KEY y GEMINI_API_KEY) se guardan en «Manual y instalación».</p>

    <div className="panel">
      <div className="row between"><h3>Chat, Mon Duet y Mon Code</h3>{onGo && <button className="ghost small" onClick={() => onGo("models")}>Cambiar en Modelos Mon</button>}</div>
      <p className="tiny muted">Cada modelo Mon apunta a modelos reales, y los de abajo de la lista son sus respaldos.</p>
      <div className="func-grid">{ALL_MODELS.map(m => <div key={m} className="func-row"><b>{m}</b><span className="muted tiny">{chat[m]?.length ? chat[m].join("  →  ") : "Sin asignar"}</span></div>)}</div>
    </div>

    <div className="panel">
      <div className="row between"><h3>Fotos (Mon Pics y Mon Stickys)</h3>{onGo && <button className="ghost small" onClick={() => onGo("pics")}>Cambiar en Mon Pics</button>}</div>
      <div className="func-grid">{Object.entries(IMAGE_TASK).map(([k, l]) => <div key={k} className="func-row"><b>{l}</b><span className="muted tiny">{images[k]?.length ? images[k].join("  →  ") : "Modelos normales"}</span></div>)}</div>
    </div>

    <div className="panel">
      <h3>Mon Videos · crear</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.video.enabled} onChange={e => setS({ ...s, video: { ...s.video, enabled: e.target.checked } })}/> Activado</label>
      <ChainList<MediaStep> items={s.videoChain} onChange={v => setS({ ...s, videoChain: v })} label="Añadir modelo" blank={() => ({ provider: "fal", model: "" })}
        render={(x, set) => <><select value={x.provider} onChange={e => set({ provider: e.target.value as VideoProvider, model: "" })}>{PROVIDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input value={x.model} onChange={e => set({ ...x, model: e.target.value })} placeholder={VIDEO_HINT[x.provider]}/></>}/>
      <p className="tiny">{usedProviders.map(p => <span key={p}>{keyLine(p)} </span>)}</p>
    </div>

    <div className="panel">
      <h3>Mon Videos · editar</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.editEnabled} onChange={e => setS({ ...s, editEnabled: e.target.checked })}/> Activado</label>
      <ChainList<string> items={s.editChain} onChange={v => setS({ ...s, editChain: v })} label="Añadir modelo" blank={() => ""} render={text("google/gemini-omni-flash/edit")}/>
      <p className="tiny muted">Modelos de fal.ai que cambian un video con una instrucción, como Gemini Omni Flash (google/gemini-omni-flash/edit, unos US$0.13 por segundo a 720p). Videos de hasta 10 segundos. {keyLine("fal")}</p>
    </div>

    <div className="panel">
      <h3>Mon Música</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.music.enabled} onChange={e => setS({ ...s, music: { ...s.music, enabled: e.target.checked } })}/> Activado</label>
      <ChainList<string> items={s.musicChain} onChange={v => setS({ ...s, musicChain: v })} label="Añadir modelo" blank={() => ""} render={text("fal-ai/lyria2")}/>
      <p className="tiny">{keyLine("fal")}</p>
    </div>

    <div className="panel">
      <h3>Mon 3D</h3>
      <p className="tiny muted">Sin elegir, usa Mon-5.5 y los modelos del plan de cada persona.</p>
      <ChainList<string> items={s.tools.model3d} onChange={v => tools("model3d", v)} label="Elegir modelo" blank={() => "Mon-5.5"} render={(x, set) => <MonSelect value={x} onChange={set} routes={chat}/>}/>
    </div>

    <div className="panel">
      <h3>/judge (los 5 Mons y el juez)</h3>
      <p className="tiny muted">Sin elegir, usa el modelo que la persona tiene seleccionado.</p>
      <ChainList<string> items={s.tools.judge} onChange={v => tools("judge", v)} label="Elegir modelo" blank={() => "Mon-5.5"} render={(x, set) => <MonSelect value={x} onChange={set} routes={chat}/>}/>
    </div>

    <div className="panel">
      <h3>/investigar (búsqueda en internet)</h3>
      <p className="tiny muted">Modelos de Gemini con Búsqueda de Google (usa GEMINI_API_KEY). Sin elegir, usa el Gemini de «Modelos Mon» y luego gemini-2.5-flash.</p>
      <ChainList<string> items={s.tools.research} onChange={v => tools("research", v)} label="Añadir modelo" blank={() => ""} render={text("gemini-2.5-flash")}/>
    </div>

    <div className="panel">
      <h3>Límite por día (videos y canciones, cada uno)</h3>
      <div className="grid3">{(["guest", "free", "paid"] as const).map(k => <label key={k}><div className="field">{k === "guest" ? "Sin cuenta (demostración)" : k === "free" ? "Plan Gratis" : "Planes de pago"}</div>
        <input type="number" min={0} max={100} value={s.perDay[k]} onChange={e => setS({ ...s, perDay: { ...s.perDay, [k]: Number(e.target.value) } })}/></label>)}</div>
      <p className="tiny muted">Cada video o canción se cobra en tu cuenta del proveedor. Editar un video cuenta como un video. Los administradores no tienen límite.</p>
    </div>
    <div className="row"><button className="primary" disabled={busy} onClick={() => void save()}>{busy ? "Guardando…" : "Guardar"}</button>{msg && <span className="muted tiny">{msg}</span>}</div>
  </div>;
}
