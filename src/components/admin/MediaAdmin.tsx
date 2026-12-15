import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { call, explainError, type GeminiModel, type MediaSettings, type MediaStep, type VideoProvider } from "../../lib/api";
import { ALL_MODELS } from "../../lib/plans";
import type { AdminTab } from "../AdminPanel";

const PROVIDERS: [VideoProvider, string][] = [["fal", "fal.ai"], ["runway", "Runway"], ["veo", "Google Veo (Gemini)"]];
const MAX = 5;
/** Modelos sugeridos (se pueden escribir otros). El primero de cada lista es el recomendado. */
const SUGGEST: Record<string, [string, string][]> = {
  fal: [["fal-ai/veo3.1/fast", "Veo 3.1 rápido (con sonido)"], ["fal-ai/veo3.1", "Veo 3.1 (mejor calidad)"], ["fal-ai/veo3/fast", "Veo 3 rápido"], ["fal-ai/kling-video/v2.1/standard/text-to-video", "Kling 2.1"], ["fal-ai/minimax/hailuo-02/standard/text-to-video", "Hailuo 02"]],
  runway: [["gen4.5", "Gen-4.5"], ["gen4_turbo", "Gen-4 Turbo"]],
  veo: [["veo-3.0-fast-generate-001", "Veo 3 rápido"], ["veo-3.0-generate-001", "Veo 3"], ["veo-2.0-generate-001", "Veo 2"]],
  edit: [["google/gemini-omni-flash/edit", "Gemini Omni Flash (editar video)"]],
  image: [["fal-ai/veo3.1/fast/image-to-video", "Veo 3.1 rápido: foto a video"], ["fal-ai/veo3.1/image-to-video", "Veo 3.1: foto a video"], ["fal-ai/kling-video/v2.1/standard/image-to-video", "Kling 2.1: foto a video"]],
  music: [["fal-ai/lyria2", "Lyria 2"], ["fal-ai/stable-audio-25/text-to-audio", "Stable Audio 2.5"], ["fal-ai/ace-step", "ACE-Step (con letra)"]],
  remix: [["fal-ai/ace-step/audio-to-audio", "ACE-Step: remezclar o editar canción"]],
  research: [["gemini-2.5-flash", "Gemini 2.5 Flash"], ["gemini-2.5-pro", "Gemini 2.5 Pro"], ["gemini-2.0-flash", "Gemini 2.0 Flash"]]
};
/** Campo con lista para elegir (o escribir otro modelo). */
function Pick({ list, value, onChange, extra }: { list: string; value: string; onChange: (v: string) => void; extra?: [string, string][] }) {
  const opts = [...(extra ?? []), ...(SUGGEST[list] ?? []).filter(([v]) => !(extra ?? []).some(e => e[0] === v))];
  const id = `sug-${list}`;
  return <>
    <input list={id} value={value} onChange={e => onChange(e.target.value)} placeholder={opts[0]?.[0] ?? "id del modelo"} title="Elige de la lista o escribe otro"/>
    <datalist id={id}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</datalist>
  </>;
}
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
  const [gemini, setGemini] = useState<GeminiModel[]>([]); const [gMsg, setGMsg] = useState(""); const [gAll, setGAll] = useState(false);
  useEffect(() => { call.adminMedia().then(r => { setS(r.settings); setKeys(r.keys); setChat(r.chat ?? {}); setImages(r.images ?? {}); setGemini(r.gemini ?? []); }).catch(e => setMsg(explainError(e))); }, []);
  const loadGemini = async () => { setGMsg("Leyendo los modelos de tu clave de Gemini…"); try { const r = await call.adminGeminiModels(); setGemini(r.models); setGMsg(`Tu clave ve ${r.models.length} modelos; ${r.models.filter(m => m.video).length} hacen video.`); } catch (e) { setGMsg(explainError(e)); } };
  const veoOptions: [string, string][] = gemini.filter(m => gAll || m.video).map(m => [m.id, `${m.name}${m.video ? " · video" : ""}`]);
  if (!s) return <p className="muted">{msg || "Cargando…"}</p>;
  const save = async () => {
    setBusy(true); setMsg("");
    const clean = (l: string[]) => l.map(x => x.trim()).filter(Boolean);
    const body: MediaSettings = { ...s, videoChain: s.videoChain.map(x => ({ ...x, model: x.model.trim() })).filter(x => x.model), editChain: clean(s.editChain), musicChain: clean(s.musicChain), imageChain: clean(s.imageChain ?? []), remixChain: clean(s.remixChain ?? []),
      music: { ...s.music, falModel: clean(s.musicChain)[0] ?? s.music.falModel } };
    try { setS((await call.adminSetMedia(body)).settings); setMsg("Guardado. Ya se usa en Mon IA."); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); }
  };
  const keyLine = (p: VideoProvider) => { const k = keys[p]; return k ? <span className={k.set ? "ok-text" : "warn"}>{k.set ? `Clave ${k.name} lista` : `Falta ${k.name}`}</span> : null; };
  const usedProviders = [...new Set(s.videoChain.map(x => x.provider))];
  const pick = (list: string) => (x: string, set: (v: string) => void) => <Pick list={list} value={x} onChange={set}/>;
  const recommended = () => setS({ ...s, videoChain: keys.veo?.set ? (gemini.filter(m => m.video).slice(0, 3).map(m => ({ provider: "veo" as const, model: m.id })).concat(gemini.some(m => m.video) ? [] : [{ provider: "veo" as const, model: "veo-3.0-fast-generate-001" }])) : [{ provider: "fal", model: "fal-ai/veo3.1/fast" }, { provider: "fal", model: "fal-ai/veo3/fast" }],
    editChain: ["google/gemini-omni-flash/edit"], imageChain: ["fal-ai/veo3.1/fast/image-to-video", "fal-ai/kling-video/v2.1/standard/image-to-video"], musicChain: ["fal-ai/lyria2", "fal-ai/stable-audio-25/text-to-audio"],
    remixChain: ["fal-ai/ace-step/audio-to-audio"], tools: { ...s.tools, research: s.tools.research.length ? s.tools.research : ["gemini-2.5-flash", "gemini-2.0-flash"] } });
  const tools = (k: keyof MediaSettings["tools"], v: string[]) => setS({ ...s, tools: { ...s.tools, [k]: v } });

  return <div className="media-admin">
    <div className="row between"><b>¿Sin ganas de configurar?</b><button className="secondary small" onClick={recommended}>Poner los recomendados</button></div>
    <p className="muted tiny">Pone modelos ya probados en cada función, con respaldos. Revisa y pulsa «Guardar». Mon Videos y Mon Música cobran en tu cuenta de fal.ai: necesita saldo.</p>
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
      <p className="tiny muted">Mon Videos siempre puede crear videos como animación con música y voz, gratis. Si enciendes «Video real», las personas también pueden elegir un video hecho por el modelo de video de esta lista (Veo y otros cobran por segundo en tu cuenta de Google o del proveedor).</p>
      <label className="studio-toggle"><input type="checkbox" checked={s.video.enabled} onChange={e => setS({ ...s, video: { ...s.video, enabled: e.target.checked } })}/> Activado</label>
      <label className="studio-toggle"><input type="checkbox" checked={!!s.video.real} onChange={e => setS({ ...s, video: { ...s.video, real: e.target.checked } })}/> Video real con el modelo de video (de pago)</label>
      <ChainList<MediaStep> items={s.videoChain} onChange={v => setS({ ...s, videoChain: v })} label="Añadir modelo" blank={() => ({ provider: "fal", model: "" })}
        render={(x, set) => <><select value={x.provider} onChange={e => set({ provider: e.target.value as VideoProvider, model: "" })}>{PROVIDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <Pick list={x.provider} value={x.model} onChange={m => set({ ...x, model: m })} extra={x.provider === "veo" ? veoOptions : undefined}/></>}/>
      <p className="tiny">{usedProviders.map(p => <span key={p}>{keyLine(p)} </span>)}</p>
      <div className="gem-models">
        <div className="row between"><b className="tiny">Modelos de tu clave de Gemini</b><button className="secondary small" onClick={() => void loadGemini()}>{gemini.length ? "Actualizar lista" : "Cargar la lista"}</button></div>
        <p className="tiny muted">{gMsg || (gemini.length ? `Tu clave ve ${gemini.length} modelos; ${gemini.filter(m => m.video).length} hacen video. Elige «Google Veo (Gemini)» arriba y escoge cualquiera de la lista.` : "Pulsa «Cargar la lista» para ver todos los modelos que permite tu clave GEMINI_API_KEY y elegir el de video.")}</p>
        {gemini.length > 0 && <><label className="studio-toggle tiny"><input type="checkbox" checked={gAll} onChange={e => setGAll(e.target.checked)}/> Mostrar todos los modelos en la lista, no solo los de video</label>
          <div className="gem-list">{gemini.filter(m => gAll || m.video).map(m => <button key={m.id} type="button" className={`chip${s.videoChain.some(x => x.provider === "veo" && x.model === m.id) ? " active" : ""}`} title={m.methods.join(", ")}
            onClick={() => { const has = s.videoChain.some(x => x.provider === "veo" && x.model === m.id); if (!has && s.videoChain.length < MAX) setS({ ...s, videoChain: [...s.videoChain.filter(x => x.model), { provider: "veo", model: m.id }] }); }}>{m.name}</button>)}</div>
          <p className="tiny muted">Toca un modelo para añadirlo como respaldo; súbelo con la flecha para que sea el principal.</p></>}
      </div>
    </div>

    <div className="panel">
      <h3>Mon Videos · editar</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.editEnabled} onChange={e => setS({ ...s, editEnabled: e.target.checked })}/> Activado</label>
      <ChainList<string> items={s.editChain} onChange={v => setS({ ...s, editChain: v })} label="Añadir modelo" blank={() => ""} render={pick("edit")}/>
      <p className="tiny muted">Modelos de fal.ai que cambian un video con una instrucción, como Gemini Omni Flash (google/gemini-omni-flash/edit, unos US$0.13 por segundo a 720p). Videos de hasta 10 segundos. {keyLine("fal")}</p>
    </div>

    <div className="panel">
      <h3>Mon Música</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.music.enabled} onChange={e => setS({ ...s, music: { ...s.music, enabled: e.target.checked } })}/> Activado</label>
      <ChainList<string> items={s.musicChain} onChange={v => setS({ ...s, musicChain: v })} label="Añadir modelo" blank={() => ""} render={pick("music")}/>
      <p className="tiny">{keyLine("fal")}</p>
    </div>

    <div className="panel">
      <h3>Mon Videos · desde una foto de referencia</h3>
      <ChainList<string> items={s.imageChain} onChange={v => setS({ ...s, imageChain: v })} label="Añadir modelo" blank={() => ""} render={pick("image")}/>
      <p className="tiny muted">Cuando la persona sube una foto al crear, el video empieza desde ella. {keyLine("fal")}</p>
    </div>

    <div className="panel">
      <h3>Mon Música · con canción de referencia o editar</h3>
      <ChainList<string> items={s.remixChain} onChange={v => setS({ ...s, remixChain: v })} label="Añadir modelo" blank={() => ""} render={pick("remix")}/>
      <p className="tiny muted">Para «Editar canción» y para crear a partir de un MP3 subido. {keyLine("fal")}</p>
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
      <ChainList<string> items={s.tools.research} onChange={v => tools("research", v)} label="Añadir modelo" blank={() => ""} render={pick("research")}/>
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
