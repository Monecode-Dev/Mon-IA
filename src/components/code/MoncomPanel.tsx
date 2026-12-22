// Mon Code → Moncom: publica el proyecto del editor en tu hosting Moncom (gratis) con el token del conector Moncom.
import { useEffect, useState } from "react";
import { ExternalLink, Rocket, X } from "lucide-react";
import { ApiError, call } from "../../lib/api";
import ConnectorLogo from "../ConnectorLogo";

type MoncomProject = { name: string; url: string; production: string | null; createdAt: number };
const kindOf = (e: unknown) => (e instanceof ApiError ? ((e.details ?? {}) as { kind?: string }).kind : undefined);
const msgOf = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal.");
/** Nombre válido en Moncom: minúsculas, números y guiones (máx. 40). */
export const moncomSlug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "mi-proyecto";
const NAME_OK = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const KEY = (id: string) => `moncom.project.${id}`;

export default function MoncomPanel({ projectId, name, files, onClose }: { projectId: string; name: string; files: Record<string, string>; onClose: () => void }) {
  const [projects, setProjects] = useState<MoncomProject[] | null>(null); const [account, setAccount] = useState("");
  const [missing, setMissing] = useState(false); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(() => { try { return localStorage.getItem(KEY(projectId)) || moncomSlug(name); } catch { return moncomSlug(name); } });
  const [done, setDone] = useState<{ url: string; files: number } | null>(null);
  const nFiles = Object.keys(files).length; const hasIndex = "index.html" in files || Object.keys(files).some(f => /(^|\/)index\.html$/.test(f));

  useEffect(() => {
    call.moncomProjects().then(r => { setProjects(r.projects); setAccount(r.account); })
      .catch(e => { if (kindOf(e) === "moncom_missing") setMissing(true); else setErr(msgOf(e)); });
  }, []);
  const publish = async () => {
    setBusy(true); setErr(null); setDone(null);
    try {
      const r = await call.moncomPublish(target, files);
      try { localStorage.setItem(KEY(projectId), target); } catch { /* sin almacenamiento */ }
      setDone({ url: r.projectUrl, files: r.files });
      setProjects(p => (p && !p.some(x => x.name === target) ? [{ name: target, url: r.projectUrl, production: r.id, createdAt: Date.now() }, ...p] : p));
    } catch (e) { if (kindOf(e) === "moncom_missing") setMissing(true); else setErr(msgOf(e)); }
    finally { setBusy(false); }
  };
  const exists = projects?.some(p => p.name === target);

  return <div className="modal-wrap" onClick={onClose}><div className="modal gh-panel" onClick={e => e.stopPropagation()} role="dialog" aria-label="Moncom">
    <div className="modal-head"><h2 className="row"><ConnectorLogo id="moncom" name="Moncom" size={26}/> Publicar en Moncom{account && <span className="tiny muted">· {account}</span>}</h2>
      <button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body">
      {missing ? <div className="gh-missing">
        <p>Para publicar en tu hosting <b>Moncom</b>, conecta Moncom en <b>Conectores</b>: en tu panel de Moncom ve a «Ajustes» → «Tokens», crea un token (empieza con «mcu_») y pégalo en Conectores.</p>
        <div className="row"><button className="primary" onClick={() => window.location.assign("/?tab=connectors")}>Ir a Conectores</button>
          <a className="ghost small" href="https://moncom-lake.vercel.app/dashboard" target="_blank" rel="noreferrer">Abrir Moncom <ExternalLink size={11}/></a></div>
      </div> : <div className="gh-section">
        {err && <p className="tiny error-text">{err}</p>}
        {done && <p className="tiny ok-text">✓ Publicado ({done.files} archivos): <a href={done.url} target="_blank" rel="noreferrer">{done.url} <ExternalLink size={11}/></a></p>}
        <label className="tiny">Proyecto en Moncom
          <input value={target} onChange={e => setTarget(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40))} list="moncom-projects" maxLength={40} aria-label="Proyecto en Moncom"/></label>
        <datalist id="moncom-projects">{(projects ?? []).map(p => <option key={p.name} value={p.name}/>)}</datalist>
        <p className="tiny muted">{!NAME_OK.test(target) ? "Usa minúsculas, números y guiones." : exists ? `Actualizará «${target}» (su versión anterior queda en el historial de Moncom).` : `Se creará el proyecto «${target}».`} Quedará en <b>moncom-lake.vercel.app/s/{target || "…"}/</b></p>
        {!hasIndex && <p className="tiny error-text">Este proyecto no tiene index.html: la web no tendría página de inicio.</p>}
        <button className="primary small" disabled={busy || !NAME_OK.test(target) || !nFiles} onClick={() => void publish()}><Rocket size={14}/> {busy ? "Publicando…" : `Publicar ${nFiles} archivo${nFiles === 1 ? "" : "s"}`}</button>
        {!!projects?.length && <div className="gh-repos">{projects.slice(0, 12).map(p => <div key={p.name} className="gh-repo">
          <div><b>{p.name}</b><div className="tiny muted">{p.production ? p.url : "sin publicar"}</div></div>
          <button className="ghost small" onClick={() => setTarget(p.name)}>Usar</button>
        </div>)}</div>}
      </div>}
    </div>
  </div></div>;
}
