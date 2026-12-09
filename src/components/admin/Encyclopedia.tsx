import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, type Timestamp } from "firebase/firestore";
import { Archive, BookOpen, Download, History, ImagePlus, Plus, RefreshCw, Save, Search, Trash2, Upload, X } from "lucide-react";
import { db } from "../../lib/firebase";
import { call } from "../../lib/api";
import { CATEGORIES, STATUSES, slugify, type KStatus } from "../../lib/knowledge";
import { compressImage, kb } from "../../lib/image";
import ErrorCard from "../ErrorCard";
import LearnCard from "../LearnCard";
import VoiceButton from "../VoiceButton";

interface Rel { targetId: string; type: string; note?: string }
interface Entry {
  id: string; name: string; aliases: string[]; description: string; category: string; status: KStatus; tags: string[]; relations: Rel[];
  sources: string; imageIds: string[]; version?: number; updatedAt?: Timestamp; updatedBy?: string;
}
const empty = (category = "Personajes"): Entry => ({ id: "", name: "", aliases: [], description: "", category, status: "pendiente", tags: [], relations: [], sources: "", imageIds: [] });
const statusName = (s: string) => STATUSES.find(x => x.id === s)?.name ?? s;
const csv = (s: string) => s.split(",").map(v => v.trim()).filter(Boolean);

/** Panel «Enciclopedia de Clan Peluche»: buscar, crear, editar, versiones, imágenes, importar/exportar, propuestas y papelera. */
export default function Encyclopedia() {
  const [entries, setEntries] = useState<Entry[]>([]); const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<"entries" | "proposals" | "trash">("entries");
  const [q, setQ] = useState(""); const [cat, setCat] = useState(""); const [st, setSt] = useState("");
  const [editing, setEditing] = useState<{ entry: Entry; isNew: boolean } | null>(null);
  const [extra, setExtra] = useState<string[]>([]); const [msg, setMsg] = useState(""); const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!db) return;
    const a = onSnapshot(collection(db, "knowledge"), s => { setEntries(s.docs.map(d => d.data() as Entry).sort((x, y) => x.name.localeCompare(y.name, "es"))); setLoaded(true); }, e => { setError(e); setLoaded(true); });
    void getDoc(doc(db, "config", "knowledgeCategories")).then(s => setExtra((s.data()?.extra as string[]) ?? [])).catch(() => undefined);
    return a;
  }, []);
  const cats = useMemo(() => [...CATEGORIES, ...extra.filter(c => !CATEGORIES.includes(c))], [extra]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return entries.filter(e => (!cat || e.category === cat) && (!st || e.status === st) &&
      (!t || [e.name, e.id, e.description, ...e.aliases, ...e.tags].some(v => v.toLowerCase().includes(t))));
  }, [entries, q, cat, st]);
  const counts = useMemo(() => Object.fromEntries(STATUSES.map(s => [s.id, entries.filter(e => e.status === s.id).length])), [entries]);

  async function run<T>(fn: () => Promise<T>, ok: (r: T) => string) {
    setBusy(true); setError(null); setMsg("");
    try { setMsg(ok(await fn())); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  function exportJson() {
    const data = { format: "mon-ia-enciclopedia", exportedAt: new Date().toISOString(), categories: extra, entries: entries.map(({ updatedAt: _u, updatedBy: _b, version: _v, ...e }) => { const { searchTokens: _s, chunkCount: _c, chunkVersion: _cv, ...clean } = e as typeof e & { searchTokens?: unknown; chunkCount?: unknown; chunkVersion?: unknown }; return clean; }) };
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    a.download = `enciclopedia-clan-peluche-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function importJson(file: File) {
    let data: { entries?: unknown[] };
    try { data = JSON.parse(await file.text()); } catch { setError("El archivo no es un JSON válido."); return; }
    const list = Array.isArray(data) ? data : data.entries;
    if (!Array.isArray(list)) { setError("El archivo no tiene una lista de entradas."); return; }
    const overwrite = confirm(`El archivo trae ${list.length} entrada(s).\n\nAceptar = actualizar también las que ya existen (se guarda versión anterior).\nCancelar = solo añadir las nuevas.`);
    await run(() => call.knowledge.importEntries(list, overwrite ? "overwrite" : "skip"), r => `Importación: ${r.created} nuevas, ${r.updated} actualizadas, ${r.skipped} sin tocar.${r.errors.length ? ` Errores: ${r.errors.join(" · ")}` : ""}`);
  }

  if (editing) return <EntryEditor key={editing.entry.id || "nuevo"} initial={editing.entry} isNew={editing.isNew} cats={cats} entries={entries} onClose={() => setEditing(null)}/>;
  return <div className="kb">
    <div className="kb-head"><BookOpen size={18}/><h3>Enciclopedia de Clan Peluche</h3><span className="muted tiny">{entries.length} entradas · {counts.canon ?? 0} canon · {counts.teoria ?? 0} teoría · {counts.pendiente ?? 0} pendientes</span></div>
    <div className="seg kb-views">{([["entries", "Entradas"], ["proposals", "Propuestas //learn//"], ["trash", "Papelera"]] as const).map(([v, l]) =>
      <button key={v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{l}</button>)}</div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {msg && <div className="notice">{msg}</div>}
    {view === "entries" && <>
      <div className="row kb-tools">
        <div className="search"><Search size={14}/><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre, alias, etiqueta o texto" aria-label="Buscar en la enciclopedia"/></div>
        <select value={cat} onChange={e => setCat(e.target.value)} aria-label="Categoría"><option value="">Todas las categorías</option>{cats.map(c => <option key={c}>{c}</option>)}</select>
        <select value={st} onChange={e => setSt(e.target.value)} aria-label="Estado"><option value="">Todos los estados</option>{STATUSES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      <div className="row">
        <button className="primary small" onClick={() => setEditing({ entry: empty(cat || "Personajes"), isNew: true })}><Plus size={14}/> Nueva entrada</button>
        <button className="secondary small" disabled={busy} onClick={() => void run(() => call.knowledge.seed(), r => `Canon ${r.total} entradas: ${r.created} creadas, ${r.updated} actualizadas, ${r.unchanged} ya al día, ${r.reindexed} reindexadas.${r.review.length ? ` ${r.review.length} las editaste tú y NO se tocaron; revísalas o impórtalas con «sobrescribir»: ${r.review.join(", ")}.` : ""}`)}
          title="Crea las entradas que falten y actualiza las que siguen con el texto oficial anterior. Nunca pisa lo que editaste."><BookOpen size={14}/> Cargar / actualizar canon oficial</button>
        <button className="secondary small" onClick={exportJson} disabled={!entries.length}><Download size={14}/> Exportar JSON</button>
        <button className="secondary small" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={14}/> Importar JSON</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importJson(f); }}/>
        <button className="secondary small" onClick={() => { const v = prompt("Categorías propias (separadas por comas). Las de serie no se pueden quitar:", extra.join(", ")); if (v !== null) void run(() => call.knowledge.categories(csv(v)), () => { setExtra(csv(v)); return "Categorías guardadas."; }); }}>Categorías</button>
      </div>
      {!loaded ? <p className="muted">Cargando…</p> : !entries.length ? <div className="empty-state tiny-pad"><p>La enciclopedia está vacía. Pulsa <b>«Importar canon inicial»</b> para cargar lo confirmado (Mone, Zorry, Clan Peluche…).</p></div>
        : !shown.length ? <p className="muted">Nada coincide con la búsqueda.</p>
        : <div className="kb-list">{shown.map(e => <button key={e.id} className="kb-item" onClick={() => setEditing({ entry: e, isNew: false })}>
            <span className={`kstatus ${e.status}`}>{statusName(e.status)}</span>
            <b>{e.name}</b><small className="muted">{e.category}{e.aliases.length ? ` · ${e.aliases.join(", ")}` : ""}{e.imageIds?.length ? ` · 🖼 ${e.imageIds.length}` : ""}</small>
            <small className="kb-desc">{e.description || "Pendiente de información del propietario."}</small>
          </button>)}</div>}
    </>}
    {view === "proposals" && <Proposals/>}
    {view === "trash" && <Trash onRestored={m => setMsg(m)} onError={setError}/>}
  </div>;
}

function Proposals() {
  const [items, setItems] = useState<{ id: string; status: string; byName?: string; byOwner?: boolean; text: string; createdAt?: Timestamp }[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "knowledgeProposals"), orderBy("createdAt", "desc"), limit(60)), s => setItems(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<(typeof items)[number], "id">) }))), () => undefined);
  }, []);
  const list = all ? items : items.filter(i => i.status === "pending");
  return <div>
    <label className="check"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)}/> Ver también las ya revisadas</label>
    {!list.length && <p className="muted">No hay propuestas {all ? "" : "pendientes"}. Se crean al escribir <code>//learn//</code> en el chat.</p>}
    {list.map(p => <div className="panel" key={p.id}><p className="tiny muted">De {p.byOwner ? "ti (propietario)" : p.byName || "un usuario"} · {p.createdAt?.toDate().toLocaleString("es-GT")}</p>
      <blockquote className="kb-quote">{p.text}</blockquote><LearnCard proposalId={p.id} canDecide/></div>)}
  </div>;
}

function Trash({ onRestored, onError }: { onRestored: (m: string) => void; onError: (e: unknown) => void }) {
  const [items, setItems] = useState<{ id: string; entryId: string; name: string; deletedAt?: Timestamp }[]>([]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "knowledgeTrash"), orderBy("deletedAt", "desc"), limit(60)), s => setItems(s.docs.map(d => ({ id: d.id, entryId: d.data().entryId, name: d.data().data?.name ?? d.data().entryId, deletedAt: d.data().deletedAt }))), () => undefined);
  }, []);
  return <div>{!items.length ? <p className="muted">La papelera está vacía.</p> : items.map(t => <div className="row between kb-trash" key={t.id}>
    <span><b>{t.name}</b> <small className="muted">· {t.entryId} · borrada {t.deletedAt?.toDate().toLocaleString("es-GT")}</small></span>
    <button className="secondary small" onClick={() => void call.knowledge.restoreTrash(t.id).then(() => onRestored(`«${t.name}» restaurada.`)).catch(onError)}><RefreshCw size={13}/> Restaurar</button></div>)}</div>;
}

function EntryEditor({ initial, isNew, cats, entries, onClose }: { initial: Entry; isNew: boolean; cats: string[]; entries: Entry[]; onClose: () => void }) {
  const [e, setE] = useState<Entry>(initial); const [notes, setNotes] = useState(""); const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState(""); const [idTouched, setIdTouched] = useState(false);
  const [images, setImages] = useState<{ id: string; data: string; caption: string; size: number }[]>([]);
  const [versions, setVersions] = useState<{ version: number; action: string; by: string; at?: Timestamp; entry: Entry }[] | null>(null);
  const imgRef = useRef<HTMLInputElement>(null); const replaceRef = useRef<string>("");
  const live = entries.find(x => x.id === initial.id);
  const set = (p: Partial<Entry>) => setE(o => ({ ...o, ...p }));
  useEffect(() => {
    if (!db || isNew) return;
    void getDoc(doc(db, "knowledgePrivate", initial.id)).then(s => setNotes(String(s.data()?.adminNotes ?? ""))).catch(() => undefined);
  }, [initial.id, isNew]);
  const imageIds = live?.imageIds ?? [];
  useEffect(() => {
    if (!db || !imageIds.length) { setImages([]); return; }
    void Promise.all(imageIds.map(id => getDoc(doc(db!, "knowledgeImages", id)))).then(s => setImages(s.filter(x => x.exists()).map(x => ({ id: x.id, data: x.data()!.data, caption: x.data()!.caption ?? "", size: x.data()!.size ?? 0 })))).catch(setError);
  }, [imageIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    setBusy(true); setError(null); setMsg("");
    try {
      const r = await call.knowledge.save({ entry: { ...e, id: e.id || slugify(e.name) }, isNew, expectedVersion: isNew ? undefined : live?.version ?? initial.version, adminNotes: notes });
      setMsg(`Guardado (versión ${r.version}).`); if (isNew) onClose();
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm(`¿Borrar «${e.name}»? Irá a la papelera y podrás restaurarla.`)) return;
    setBusy(true); try { await call.knowledge.remove(e.id); onClose(); } catch (err) { setError(err); setBusy(false); }
  }
  async function addImage(file: File) {
    setBusy(true); setError(null);
    try {
      const data = await compressImage(file, 340_000, [[900, 0.8], [720, 0.72], [560, 0.65], [420, 0.6]]);
      const caption = prompt("Descripción de la imagen (ayuda a Mon IA a entenderla):", "") ?? "";
      await call.knowledge.addImage({ entryId: e.id, data, caption, replaceId: replaceRef.current || undefined }); setMsg("Imagen guardada.");
    } catch (err) { setError(err instanceof Error && !("code" in err) ? err.message : err); } finally { setBusy(false); replaceRef.current = ""; }
  }
  async function loadVersions() {
    if (!db) return;
    const s = await getDocs(query(collection(db, "knowledge", e.id, "versions"), orderBy("version", "desc"), limit(40))).catch(err => { setError(err); return null; });
    if (s) setVersions(s.docs.map(d => d.data() as NonNullable<typeof versions>[number]));
  }
  const others = entries.filter(x => x.id !== e.id);
  return <div className="kb-editor">
    <div className="row between"><h3 style={{ margin: 0 }}>{isNew ? "Nueva entrada" : e.name}</h3><button className="ghost" onClick={onClose} aria-label="Volver a la lista"><X size={16}/> Volver</button></div>
    {live && live.version !== initial.version && !isNew && <div className="notice">Esta entrada cambió mientras la editabas (versión {live.version}). Si guardas, te avisaremos para no pisar el cambio.</div>}
    <div className="grid2">
      <label className="field">Nombre<input value={e.name} maxLength={100} onChange={x => set({ name: x.target.value, ...(isNew && !idTouched ? { id: slugify(x.target.value) } : {}) })}/></label>
      <label className="field">Identificador único{isNew ? "" : " (no se puede cambiar)"}<input value={e.id} disabled={!isNew} onChange={x => { setIdTouched(true); set({ id: slugify(x.target.value) }); }}/></label>
      <label className="field">Categoría<select value={e.category} onChange={x => set({ category: x.target.value })}>{cats.map(c => <option key={c}>{c}</option>)}</select></label>
      <label className="field">Estado del canon<select value={e.status} onChange={x => set({ status: x.target.value as KStatus })}>{STATUSES.map(s => <option key={s.id} value={s.id}>{s.name}: {s.desc}</option>)}</select></label>
    </div>
    <label className="field">Descripción <small className="muted">({e.description.length.toLocaleString("es")}/100.000 caracteres · los textos largos se dividen en fragmentos para que Mon IA los encuentre)</small><span className="voice-field"><textarea rows={7} value={e.description} maxLength={100000} onChange={x => set({ description: x.target.value })} placeholder={e.status === "pendiente" ? "Pendiente de información del propietario." : ""}/><VoiceButton value={e.description} onChange={v => set({ description: v.slice(0, 100000) })}/></span></label>
    <div className="grid2">
      <label className="field">Alias o variantes (comas)<input value={e.aliases.join(", ")} onChange={x => set({ aliases: csv(x.target.value) })}/></label>
      <label className="field">Etiquetas (comas)<input value={e.tags.join(", ")} onChange={x => set({ tags: csv(x.target.value) })}/></label>
    </div>
    <div className="field">Relaciones</div>
    {e.relations.map((r, i) => <div className="row kb-rel" key={i}>
      <input value={r.type} placeholder="tipo (p. ej. hermana de)" onChange={x => set({ relations: e.relations.map((y, j) => (j === i ? { ...y, type: x.target.value } : y)) })}/>
      <select value={r.targetId} onChange={x => set({ relations: e.relations.map((y, j) => (j === i ? { ...y, targetId: x.target.value } : y)) })}>
        <option value="">Elige la entrada…</option>{others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        {r.targetId && !others.some(o => o.id === r.targetId) && <option value={r.targetId}>{r.targetId} (no existe aún)</option>}</select>
      <button className="ghost small" onClick={() => set({ relations: e.relations.filter((_, j) => j !== i) })} aria-label="Quitar relación"><X size={14}/></button></div>)}
    <button className="secondary small" onClick={() => set({ relations: [...e.relations, { targetId: "", type: "" }] })}><Plus size={13}/> Añadir relación</button>
    <label className="field">Fuentes o referencias internas<textarea rows={2} value={e.sources} maxLength={1000} onChange={x => set({ sources: x.target.value })}/></label>
    <label className="field">Notas privadas del administrador (Mon IA no las ve)<textarea rows={2} value={notes} maxLength={5000} onChange={x => setNotes(x.target.value)}/></label>

    {!isNew && <><div className="field">Imágenes ({images.length}/12)</div>
      <div className="kb-images">{images.map(im => <figure key={im.id}><img src={im.data} alt={im.caption || e.name}/>
        <figcaption>{im.caption || <i className="muted">sin descripción</i>} <small className="muted">· {kb(im.size)}</small></figcaption>
        <div className="row"><button className="ghost small" onClick={() => { replaceRef.current = im.id; imgRef.current?.click(); }}>Reemplazar</button>
          <button className="ghost small" onClick={() => { if (confirm("¿Eliminar esta imagen?")) void call.knowledge.deleteImage(im.id).then(() => setMsg("Imagen eliminada.")).catch(setError); }}><Trash2 size={13}/></button></div></figure>)}
        {images.length < 12 && <button className="kb-addimg" disabled={busy} onClick={() => { replaceRef.current = ""; imgRef.current?.click(); }}><ImagePlus size={20}/> Añadir imagen</button>}</div>
      <input ref={imgRef} type="file" accept="image/*" hidden onChange={x => { const f = x.target.files?.[0]; x.target.value = ""; if (f) void addImage(f); }}/></>}

    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {msg && <div className="notice">{msg}</div>}
    <div className="row">
      <button className="primary" disabled={busy || !e.name.trim()} onClick={() => void save()}><Save size={14}/> {isNew ? "Crear entrada" : "Guardar cambios"}</button>
      {!isNew && <button className="secondary" onClick={() => void loadVersions()}><History size={14}/> Historial</button>}
      {!isNew && <button className="secondary" disabled={busy} onClick={() => void remove()}><Archive size={14}/> Borrar</button>}
    </div>
    {!isNew && live?.updatedAt && <p className="tiny muted">Versión {live.version} · modificada {live.updatedAt.toDate().toLocaleString("es-GT")} · por {live.updatedBy}</p>}
    {versions && <div className="panel"><h3>Historial de versiones</h3>{versions.map(v => <details key={v.version} className="kb-version">
      <summary>v{v.version} · {v.action} · {v.at?.toDate().toLocaleString("es-GT")}</summary>
      <p className="tiny"><b>{v.entry.name}</b> · {statusName(v.entry.status)} · {v.entry.category}</p><p className="tiny muted">{v.entry.description}</p>
      {v.version !== live?.version && <button className="secondary small" onClick={() => { if (confirm(`¿Restaurar la versión ${v.version}? Se guardará como una versión nueva.`)) void call.knowledge.restoreVersion(e.id, v.version).then(() => { setMsg(`Versión ${v.version} restaurada.`); onClose(); }).catch(setError); }}><RefreshCw size={13}/> Restaurar esta versión</button>}
    </details>)}</div>}
  </div>;
}
