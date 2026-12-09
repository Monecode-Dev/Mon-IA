import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, FlaskConical, RotateCcw, X } from "lucide-react";
import { call, explainError, type ImageModelsInfo, type ImageModelSettings, type ImageTask, type ImageTestResult } from "../../lib/api";

const TASKS: { task: ImageTask; title: string; help: string }[] = [
  { task: "create", title: "Mon-2.4-Picture · crear imágenes y Mon Stickys", help: "Crea una imagen desde un texto. También la usan los stickers." },
  { task: "edit", title: "Mon-2.4-Picture-Edit · transformar una foto", help: "Recibe la foto adjunta y la cambia según el texto." },
  { task: "inpaint", title: "Mon-2.4-Picture-Edit con selección · cambiar solo la zona pintada", help: "Recibe la foto y una máscara: solo cambia lo pintado." }
];
const MODEL_ID = /^@cf\/[a-z0-9._-]{1,60}\/[a-z0-9._-]{1,80}$/i;
const ago = (ms: number | null) => {
  if (!ms) return "";
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
};

/** Foto y máscara de prueba dibujadas en el navegador (512×512): un círculo en el centro sobre un fondo de cielo. */
function testImages(): { image: string; mask: string } {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, "#7ec8f5"); sky.addColorStop(1, "#f7e8c8");
  g.fillStyle = sky; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#5a9a4a"; g.fillRect(0, 380, 512, 132);
  g.fillStyle = "#e05a47"; g.beginPath(); g.arc(256, 280, 90, 0, Math.PI * 2); g.fill();
  const image = c.toDataURL("image/jpeg", 0.85);
  g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#fff"; g.beginPath(); g.arc(256, 280, 110, 0, Math.PI * 2); g.fill();
  return { image, mask: c.toDataURL("image/png") };
}

export default function MonPicsAdmin() {
  const [info, setInfo] = useState<ImageModelsInfo | null>(null);
  const [draft, setDraft] = useState<ImageModelSettings | null>(null);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState<Record<ImageTask, string>>({ create: "", edit: "", inpaint: "" });
  const [prompt, setPrompt] = useState("");
  const [tests, setTests] = useState<Record<string, ImageTestResult | "running">>({});

  const load = useCallback(async () => {
    try { const r = await call.adminImageModels(); setInfo(r); setDraft(r.settings); setMsg(""); }
    catch (e) { setMsg(explainError(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!info || !draft) return <div className="notice">{msg || "Cargando modelos de Mon Pics…"}</div>;
  const nameOf = (id: string) => info.catalog.find(m => m.id === id)?.name ?? id.split("/").pop() ?? id;
  const noteOf = (id: string) => info.catalog.find(m => m.id === id)?.note ?? "Modelo escrito a mano: pruébalo antes de confiar en él.";
  const statusOf = (id: string) => info.status.find(s => s.model === id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(info.settings);
  const setChain = (t: ImageTask, list: string[]) => setDraft(d => d ? { ...d, chains: { ...d.chains, [t]: list } } : d);
  const move = (t: ImageTask, i: number, by: number) => {
    const list = [...draft.chains[t]]; const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; setChain(t, list);
  };
  const add = (t: ImageTask, id: string) => {
    const v = id.trim();
    if (!MODEL_ID.test(v)) { setMsg("El identificador debe ser como @cf/autor/modelo."); return; }
    if (draft.chains[t].includes(v)) { setMsg("Ese modelo ya está en la lista."); return; }
    if (draft.chains[t].length >= 6) { setMsg("Máximo 6 modelos por tarea."); return; }
    setChain(t, [...draft.chains[t], v]); setCustom(c => ({ ...c, [t]: "" })); setMsg("");
  };

  async function save(reset = false) {
    setBusy(true);
    try {
      const r = await call.adminSetImageModels(reset ? { reset: true } : { chains: draft!.chains, fluxSteps: draft!.fluxSteps, editSteps: draft!.editSteps });
      setDraft(r.settings); setInfo(i => i ? { ...i, settings: r.settings, customized: !reset } : i);
      setMsg(reset ? "Se restauraron los modelos normales." : "Modelos de Mon Pics guardados. Se aplican en menos de 30 segundos.");
    } catch (e) { setMsg(explainError(e)); }
    setBusy(false);
  }
  async function test(t: ImageTask, model: string) {
    const key = `${t}|${model}`;
    setTests(s => ({ ...s, [key]: "running" }));
    try {
      const imgs = t === "create" ? null : testImages();
      const r = await call.adminTestImageModel({ model, task: t, ...(prompt.trim() ? { prompt: prompt.trim() } : {}), ...(imgs ? { image: imgs.image, ...(t === "inpaint" ? { mask: imgs.mask } : {}) } : {}) });
      setTests(s => ({ ...s, [key]: r }));
    } catch (e) { setTests(s => ({ ...s, [key]: { ok: false, ms: 0, status: 0, error: explainError(e) } })); }
    void call.adminImageModels().then(r => setInfo(i => i ? { ...i, status: r.status } : r)).catch(() => undefined);
  }

  return <div className="pics-admin">
    <div className="notice"><div>
      Cada tarea de Mon Pics tiene un <b>modelo normal</b> (el primero) y <b>respaldos</b> que se usan en orden si el anterior falla, está ocupado o tarda demasiado.
      Todos son modelos de Cloudflare Workers AI con la misma cuenta. Usa <b>Probar</b> antes de dejar un respaldo: no todos los modelos aceptan fotos.
    </div></div>
    <div className="row wrap">
      <span className={`badge ${info.configured ? "" : "bad"}`}>{info.configured ? "Cloudflare conectado" : "Faltan las claves de Cloudflare"}</span>
      <span className={`badge ${info.enabled ? "" : "bad"}`}>{info.enabled ? "Mon Pics activado" : "Mon Pics desactivado (Configuración)"}</span>
      <span className="badge">Hoy: {info.usedToday} de {info.perDayGlobal} imágenes</span>
      <span className="badge">{info.customized ? "Cadena personalizada" : "Modelos normales"}</span>
    </div>
    <label className="field">Texto para las pruebas (opcional)<input value={prompt} maxLength={300} placeholder="a cute plush penguin toy on a wooden table, soft light" onChange={e => setPrompt(e.target.value)}/></label>

    {TASKS.map(({ task, title, help }) => {
      const list = draft.chains[task]; const normal = info.defaults.chains[task][0];
      const options = info.catalog.filter(m => m.tasks.includes(task) && !list.includes(m.id));
      return <div className="panel" key={task}>
        <h3>{title}</h3><small className="muted">{help} Modelo normal: <b>{nameOf(normal)}</b> <code>{normal}</code></small>
        {list.map((id, i) => {
          const st = statusOf(id); const tr = tests[`${task}|${id}`];
          return <div className="pics-model" key={id}>
            <div className="row between wrap">
              <div><span className={`badge ${i === 0 ? "" : "soft"}`}>{i === 0 ? "Principal" : `Respaldo ${i}`}</span>{id === normal && <span className="badge soft">normal</span>} <b>{nameOf(id)}</b><br/>
                <code className="tiny">{id}</code><br/><small className="muted">{noteOf(id)}</small></div>
              <div className="row">
                <button className="ghost small" disabled={i === 0} onClick={() => move(task, i, -1)} aria-label="Subir"><ArrowUp size={14}/></button>
                <button className="ghost small" disabled={i === list.length - 1} onClick={() => move(task, i, 1)} aria-label="Bajar"><ArrowDown size={14}/></button>
                <button className="secondary small" disabled={tr === "running" || !info.configured} onClick={() => void test(task, id)}><FlaskConical size={14}/> {tr === "running" ? "Probando…" : "Probar"}</button>
                <button className="ghost small" disabled={list.length === 1} onClick={() => setChain(task, list.filter(x => x !== id))} aria-label="Quitar"><X size={14}/></button>
              </div>
            </div>
            <small className="muted">{st ? <>
              Funcionó {st.ok} {st.ok === 1 ? "vez" : "veces"} · falló {st.fail}{st.lastOkAtMs ? ` · último éxito ${ago(st.lastOkAtMs)}` : ""}{st.lastMs ? ` · ${(st.lastMs / 1000).toFixed(1)} s` : ""}
              {st.lastFailAtMs && (!st.lastOkAtMs || st.lastFailAtMs > st.lastOkAtMs) ? <span className="danger"> · último error {ago(st.lastFailAtMs)}: {st.lastError}</span> : null}
            </> : "Aún sin uso registrado."}</small>
            {tr && tr !== "running" && (tr.ok
              ? <div className="pics-test"><img src={tr.image} alt="Resultado de la prueba"/><small>✓ Funcionó en {(tr.ms / 1000).toFixed(1)} s · {Math.round(tr.chars / 1024)} KB{tr.fits ? "" : " · demasiado grande para la galería: Mon Pics pasará al siguiente modelo"}</small></div>
              : <div className="notice bad">✗ Falló{tr.status ? ` (HTTP ${tr.status})` : ""}: {tr.error}</div>)}
          </div>;
        })}
        <div className="row wrap">
          {options.length > 0 && <select value="" onChange={e => e.target.value && add(task, e.target.value)}>
            <option value="">+ Añadir respaldo del catálogo…</option>
            {options.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}
          <input placeholder="o escribe @cf/autor/modelo" value={custom[task]} onChange={e => setCustom(c => ({ ...c, [task]: e.target.value }))}/>
          <button className="secondary small" disabled={!custom[task].trim()} onClick={() => add(task, custom[task])}>Añadir</button>
        </div>
      </div>;
    })}

    <div className="panel"><h3>Calidad</h3>
      <div className="grid3">
        <label className="field">Pasos de FLUX (1–8, normal 4)<input type="number" min={1} max={8} value={draft.fluxSteps} onChange={e => setDraft({ ...draft, fluxSteps: Math.min(8, Math.max(1, Number(e.target.value) || 4)) })}/></label>
        <label className="field">Pasos al transformar fotos (5–20, normal 20)<input type="number" min={5} max={20} value={draft.editSteps} onChange={e => setDraft({ ...draft, editSteps: Math.min(20, Math.max(5, Number(e.target.value) || 20)) })}/></label>
      </div>
      <small className="muted">Más pasos = más detalle, pero más lento y gasta más neuronas gratuitas de Cloudflare.</small>
    </div>

    <div className="row">
      <button className="primary" disabled={busy || !dirty} onClick={() => void save()}>Guardar modelos</button>
      <button className="secondary" disabled={busy || !info.customized} onClick={() => void save(true)}><RotateCcw size={14}/> Restaurar modelos normales</button>
      {dirty && <button className="ghost" onClick={() => setDraft(info.settings)}>Descartar cambios</button>}
    </div>
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
