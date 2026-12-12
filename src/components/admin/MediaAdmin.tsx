import { useEffect, useState } from "react";
import { call, explainError, type MediaSettings } from "../../lib/api";

const PROVIDERS: [MediaSettings["video"]["provider"], string][] = [["fal", "fal.ai (Veo 3, Kling, Wan y más)"], ["runway", "Runway"], ["veo", "Google Veo (API de Gemini)"]];

/** Panel: modelos de Mon Videos y Mon Música. Las claves se guardan en «Manual y instalación». */
export default function MediaAdmin() {
  const [s, setS] = useState<MediaSettings | null>(null);
  const [keys, setKeys] = useState<Record<string, { name: string; set: boolean }>>({});
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { call.adminMedia().then(r => { setS(r.settings); setKeys(r.keys); }).catch(e => setMsg(explainError(e))); }, []);
  if (!s) return <p className="muted">{msg || "Cargando…"}</p>;
  const save = async () => { setBusy(true); setMsg(""); try { setS((await call.adminSetMedia(s)).settings); setMsg("Guardado."); } catch (e) { setMsg(explainError(e)); } finally { setBusy(false); } };
  const keyLine = (p: string) => { const k = keys[p]; return k ? <span className={k.set ? "ok-text" : "warn"}>{k.set ? `Clave ${k.name} lista` : `Falta la clave ${k.name}`}</span> : null; };
  const setV = (patch: Partial<MediaSettings["video"]>) => setS({ ...s, video: { ...s.video, ...patch } });
  return <div className="media-admin">
    <p className="muted tiny">Las claves (FAL_KEY, RUNWAY_API_KEY y GEMINI_API_KEY para Veo) se guardan en «Manual y instalación». Aquí eliges el proveedor, los modelos y cuántos se pueden crear al día.</p>
    <div className="panel">
      <h3>Mon Videos</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.video.enabled} onChange={e => setV({ enabled: e.target.checked })}/> Activado</label>
      <div className="field">Proveedor</div>
      <select value={s.video.provider} onChange={e => setV({ provider: e.target.value as MediaSettings["video"]["provider"] })}>{PROVIDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <p className="tiny">{keyLine(s.video.provider)}</p>
      <div className="field">Modelo de fal.ai</div><input value={s.video.falModel} onChange={e => setV({ falModel: e.target.value })} placeholder="fal-ai/veo3/fast"/>
      <div className="field">Modelo de Runway</div><input value={s.video.runwayModel} onChange={e => setV({ runwayModel: e.target.value })} placeholder="gen4.5"/>
      <div className="field">Modelo de Google Veo</div><input value={s.video.veoModel} onChange={e => setV({ veoModel: e.target.value })} placeholder="veo-3.1-fast-generate-preview"/>
    </div>
    <div className="panel">
      <h3>Mon Música</h3>
      <label className="studio-toggle"><input type="checkbox" checked={s.music.enabled} onChange={e => setS({ ...s, music: { ...s.music, enabled: e.target.checked } })}/> Activado</label>
      <div className="field">Modelo de fal.ai</div><input value={s.music.falModel} onChange={e => setS({ ...s, music: { ...s.music, falModel: e.target.value } })} placeholder="fal-ai/lyria2"/>
      <p className="tiny">{keyLine("fal")}</p>
    </div>
    <div className="panel">
      <h3>Límite por día (videos y canciones, cada uno)</h3>
      <div className="grid3">{(["guest", "free", "paid"] as const).map(k => <label key={k}><div className="field">{k === "guest" ? "Sin cuenta (demostración)" : k === "free" ? "Plan Gratis" : "Planes de pago"}</div>
        <input type="number" min={0} max={100} value={s.perDay[k]} onChange={e => setS({ ...s, perDay: { ...s.perDay, [k]: Number(e.target.value) } })}/></label>)}</div>
      <p className="tiny muted">Cada video o canción se cobra en tu cuenta del proveedor. Los administradores no tienen límite.</p>
    </div>
    <div className="row"><button className="primary" disabled={busy} onClick={() => void save()}>{busy ? "Guardando…" : "Guardar"}</button>{msg && <span className="muted tiny">{msg}</span>}</div>
  </div>;
}
