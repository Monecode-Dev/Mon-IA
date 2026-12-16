// Mon Code ↔ GitHub: abrir un repositorio en el editor, guardar los cambios como commit y crear repositorios.
import { useEffect, useMemo, useState } from "react";
import { ExternalLink, GitBranch, Lock, Plus, Search, Upload, X } from "lucide-react";
import { ApiError, call, type GithubRepo } from "../../lib/api";
import { commitFrom } from "../../lib/actionSteps";
import { baseOf, createProject, githubChanges, linkGithub, type CodeProject } from "../../lib/codeProjects";
import { preflight } from "../../lib/codePreflight";
import ConnectorLogo from "../ConnectorLogo";

const kindOf = (e: unknown) => (e instanceof ApiError ? ((e.details ?? {}) as { kind?: string }).kind : undefined);
const msgOf = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal.");
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "mi-proyecto";
const today = () => new Date().toISOString().slice(0, 10);

export default function GithubPanel({ uid, project, name, files, onOpened, onClose, suggest }: {
  uid: string; project: CodeProject; name: string; files: Record<string, string>; onOpened: (id: string) => void; onClose: () => void;
  /** Lo que pidió la persona al agente (para proponer el mensaje del commit). */ suggest?: string;
}) {
  const link = project.github;
  const [repos, setRepos] = useState<GithubRepo[] | null>(null); const [account, setAccount] = useState("");
  const [missing, setMissing] = useState(false); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState(""); const [done, setDone] = useState<{ text: string; url?: string } | null>(null);
  const [message, setMessage] = useState(() => commitFrom(suggest)); const [branch, setBranch] = useState(link?.branch ?? "main"); const [conflict, setConflict] = useState(false);
  const [newName, setNewName] = useState(slug(name)); const [priv, setPriv] = useState(true); const [desc, setDesc] = useState(""); const [upload, setUpload] = useState(true);
  const [tab, setTab] = useState<"save" | "open" | "create">(link ? "save" : suggest ? "create" : "open");

  useEffect(() => {
    call.githubRepos().then(r => { setRepos(r.repos); setAccount(r.account); })
      .catch(e => { if (kindOf(e) === "github_missing") setMissing(true); else setErr(msgOf(e)); });
  }, []);
  const changes = useMemo(() => (link ? githubChanges(files, link.base ?? {}) : null), [files, link]);
  const nChanges = changes ? Object.keys(changes.upserts).length + changes.deletes.length : 0;
  // Revisión previa (gratis, sin IA): secretos, archivos que no deben subirse y código que no compila.
  const pre = useMemo(() => (changes ? preflight(files, Object.keys(changes.upserts)) : null), [files, changes]);
  const [force, setForce] = useState(false);
  const preCreate = useMemo(() => (upload ? preflight(files, Object.keys(files)) : null), [files, upload]);
  const blockedCreate = !!preCreate?.blocking.length && !force;
  const blocked = !!pre?.blocking.length && !force;
  const shown = (repos ?? []).filter(r => !q.trim() || r.full.toLowerCase().includes(q.trim().toLowerCase()));

  const run = async (key: string, f: () => Promise<void>) => {
    setBusy(key); setErr(null); setDone(null);
    try { await f(); } catch (e) { if (kindOf(e) === "github_missing") setMissing(true); else setErr(msgOf(e)); if (/cambió en GitHub/.test(msgOf(e))) setConflict(true); }
    finally { setBusy(null); }
  };
  const open = (r: GithubRepo) => run(r.full, async () => {
    const o = await call.githubOpen(r.full);
    const id = await createProject(uid, r.full.split("/")[1], Object.keys(o.files).length ? o.files : { "README.md": `# ${r.full.split("/")[1]}\n` }, [], { repo: o.repo, branch: o.branch, sha: o.sha, base: baseOf(o.files) });
    onOpened(id);
    setDone({ text: `Abriste ${o.repo} (${o.branch}) con ${Object.keys(o.files).length} archivos.${o.skipped.length ? ` No se abrieron ${o.skipped.length} (imágenes, binarios o muy grandes); siguen en GitHub sin cambios.` : ""}` });
  });
  const save = (toBranch: string) => run("save", async () => {
    if (!link || !changes) return;
    const r = await call.githubSave(link.repo, toBranch, message.trim() || `Cambios desde Mon Code (${today()})`, changes.upserts, changes.deletes, toBranch === link.branch ? link.sha : undefined);
    await linkGithub(uid, project.id, { repo: link.repo, branch: r.branch, sha: r.sha, base: baseOf(files) });
    setMessage(""); setConflict(false); setBranch(r.branch);
    setDone({ text: `Guardado en ${link.repo} · ${r.branch}.`, url: r.url });
  });
  const create = () => run("create", async () => {
    const r = await call.githubCreate(newName.trim(), priv, desc.trim(), upload ? files : undefined);
    if (upload) await linkGithub(uid, project.id, { repo: r.repo.full, branch: r.repo.branch, sha: r.sha, base: baseOf(files) });
    setDone({ text: `Creaste ${r.repo.full}${upload ? " y subiste este proyecto" : ""}.`, url: `https://github.com/${r.repo.full}` });
    setRepos(x => [r.repo, ...(x ?? [])]);
    if (upload) setTab("save");
  });

  return <div className="modal-wrap" onClick={onClose}><div className="modal gh-panel" onClick={e => e.stopPropagation()} role="dialog" aria-label="GitHub">
    <div className="modal-head"><h2 className="row"><ConnectorLogo id="github" name="GitHub" size={26}/> GitHub{account && <span className="tiny muted">· {account}</span>}</h2>
      <button className="ghost" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
    <div className="modal-body">
      {missing ? <div className="gh-missing">
        <p>Para trabajar con tus repositorios, conecta tu cuenta de GitHub en <b>Conectores</b> con un token que tenga permiso de escritura en «Contents» (y en «Administration» para crear repositorios).</p>
        <button className="primary" onClick={() => window.location.assign("/?tab=connectors")}>Ir a Conectores</button>
      </div> : <>
        <div className="chips" role="tablist">
          <button className={`chip${tab === "save" ? " active" : ""}`} disabled={!link} onClick={() => setTab("save")}>Guardar cambios</button>
          <button className={`chip${tab === "open" ? " active" : ""}`} onClick={() => setTab("open")}>Abrir repositorio</button>
          <button className={`chip${tab === "create" ? " active" : ""}`} onClick={() => setTab("create")}>Crear repositorio</button>
        </div>
        {err && <p className="tiny error-text">{err}</p>}
        {done && <p className="tiny ok-text">✓ {done.text} {done.url && <a href={done.url} target="_blank" rel="noreferrer">Ver en GitHub <ExternalLink size={11}/></a>}</p>}

        {tab === "save" && link && changes && <div className="gh-section">
          <p className="tiny">Este proyecto está enlazado a <a href={`https://github.com/${link.repo}/tree/${link.branch}`} target="_blank" rel="noreferrer"><b>{link.repo}</b></a> <GitBranch size={12}/> {link.branch}.</p>
          {!nChanges ? <p className="tiny muted">No hay cambios respecto a GitHub.</p> : <ul className="gh-changes tiny">
            {Object.keys(changes.upserts).slice(0, 12).map(p => <li key={p}><b className={p in (link.base ?? {}) ? "mod" : "add"}>{p in (link.base ?? {}) ? "M" : "+"}</b> {p}</li>)}
            {changes.deletes.slice(0, 12).map(p => <li key={p}><b className="del">−</b> {p}</li>)}
            {nChanges > 24 && <li className="muted">…y {nChanges - 24} más</li>}
          </ul>}
          {pre && (pre.blocking.length > 0 || pre.warnings.length > 0) && <div className={`gh-pre tiny${pre.blocking.length ? " bad" : ""}`} role="alert">
            <b>{pre.blocking.length ? "Revisé tus cambios antes de subirlos y encontré cosas graves:" : "Revisé tus cambios antes de subirlos:"}</b>
            <ul>{pre.blocking.map(b => <li key={b}>⛔ {b}</li>)}{pre.warnings.map(w => <li key={w}>⚠️ {w}</li>)}</ul>
            {pre.blocking.length > 0 && <label className="check"><input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)}/> Entiendo el riesgo, subir de todos modos</label>}
          </div>}
          <label className="tiny">Mensaje del commit<input value={message} onChange={e => setMessage(e.target.value)} placeholder={`Cambios desde Mon Code (${today()})`} maxLength={300}/></label>
          <label className="tiny">Rama<input value={branch} onChange={e => setBranch(e.target.value.replace(/\s+/g, "-"))} maxLength={100}/></label>
          <div className="row">
            <button className="primary small" disabled={!nChanges || !!busy || !branch.trim() || blocked} onClick={() => void save(branch.trim())}><Upload size={14}/> {busy === "save" ? "Guardando…" : `Guardar en GitHub (${nChanges})`}</button>
            {conflict && <button className="ghost small" disabled={!!busy || blocked} onClick={() => { const b = `mon-code-${today()}`; setBranch(b); void save(b); }}>Guardar en una rama nueva</button>}
          </div>
          <p className="tiny muted">Se guarda como un commit tuyo. Si eliges una rama que no existe, se crea.</p>
        </div>}

        {tab === "open" && <div className="gh-section">
          <label className="search"><Search size={14}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar repositorio" aria-label="Buscar repositorio"/></label>
          {!repos && !err && <p className="tiny muted">Cargando tus repositorios…</p>}
          {repos && !shown.length && <p className="tiny muted">{repos.length ? "Ninguno coincide." : "Tu token no ve ningún repositorio. Crea uno o dale acceso en GitHub."}</p>}
          <div className="gh-repos">{shown.slice(0, 40).map(r => <div key={r.full} className="gh-repo">
            <div><b>{r.full}</b> {r.private && <Lock size={11}/>}{r.description && <div className="tiny muted">{r.description}</div>}</div>
            <button className="ghost small" disabled={!!busy} onClick={() => void open(r)}>{busy === r.full ? "Abriendo…" : "Abrir"}</button>
          </div>)}</div>
          <p className="tiny muted">Se abre como un proyecto nuevo de Mon Code: puedes editarlo, pedirle cambios a la IA y guardarlos en GitHub.</p>
        </div>}

        {tab === "create" && <div className="gh-section">
          <label className="tiny">Nombre<input value={newName} onChange={e => setNewName(e.target.value.replace(/\s+/g, "-"))} maxLength={100}/></label>
          <label className="tiny">Descripción (opcional)<input value={desc} onChange={e => setDesc(e.target.value)} maxLength={300}/></label>
          <label className="studio-toggle"><input type="checkbox" checked={priv} onChange={e => setPriv(e.target.checked)}/> Privado</label>
          <label className="studio-toggle"><input type="checkbox" checked={upload} onChange={e => setUpload(e.target.checked)}/> Subir este proyecto («{name}») y enlazarlo</label>
          {preCreate && (preCreate.blocking.length > 0 || preCreate.warnings.length > 0) && <div className={`gh-pre tiny${preCreate.blocking.length ? " bad" : ""}`} role="alert">
            <b>Revisé tu proyecto antes de subirlo:</b>
            <ul>{preCreate.blocking.map(b => <li key={b}>⛔ {b}</li>)}{preCreate.warnings.map(w => <li key={w}>⚠️ {w}</li>)}</ul>
            {preCreate.blocking.length > 0 && <label className="check"><input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)}/> Entiendo el riesgo, subir de todos modos</label>}
          </div>}
          <button className="primary small" disabled={!!busy || blockedCreate || !/^[A-Za-z0-9._-]{1,100}$/.test(newName.trim())} onClick={() => void create()}><Plus size={14}/> {busy === "create" ? "Creando…" : "Crear repositorio"}</button>
        </div>}
      </>}
    </div>
  </div></div>;
}
