import { useEffect, useState } from "react";
import { collection, getDocs, limit, query, type Timestamp } from "firebase/firestore";
import { ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { call } from "../../lib/api";
import { sizeLabel } from "../../lib/files";
import ErrorCard from "../ErrorCard";

/** Apps publicadas por los usuarios: revisar y quitar las que no deban estar. */
export default function AppsAdmin() {
  const [items, setItems] = useState<{ id: string; name: string; ownerName: string; owner: string; size: number; updatedAt?: Timestamp }[]>([]);
  const [q, setQ] = useState(""); const [error, setError] = useState<unknown>(null);
  const load = () => { if (db) void getDocs(query(collection(db, "publishedApps"), limit(300))).then(s => setItems(s.docs.map(d => ({ id: d.id, name: String(d.data().name), ownerName: String(d.data().ownerName ?? ""), owner: String(d.data().owner), size: Number(d.data().size ?? 0), updatedAt: d.data().updatedAt }))
    .sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0)))).catch(setError); };
  useEffect(load, []);
  const t = q.trim().toLowerCase(); const shown = items.filter(a => !t || [a.name, a.ownerName, a.owner, a.id].some(v => v.toLowerCase().includes(t)));
  return <div>
    <div className="row"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre, autor o UID"/><button className="ghost small" onClick={load}><RefreshCw size={13}/> Actualizar</button></div>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    <p className="tiny muted">{items.length} apps publicadas. Cada una corre aislada; quítala si incumple las normas (por ejemplo, si pide contraseñas).</p>
    {shown.map(a => <div key={a.id} className="row between kb-trash"><span><b>{a.name}</b> <small className="muted">· {a.ownerName || a.owner} · {sizeLabel(a.size)} · {a.updatedAt?.toDate().toLocaleString("es-GT")}</small></span>
      <span className="row" style={{ margin: 0 }}><a className="btn secondary" href={`/a/${a.id}`} target="_blank" rel="noopener"><ExternalLink size={13}/> Abrir</a>
        <button className="ghost small" aria-label={`Quitar ${a.name}`} onClick={() => { if (confirm(`¿Quitar «${a.name}»? Su enlace dejará de funcionar.`)) void call.unpublishApp(a.id).then(load).catch(setError); }}><Trash2 size={13}/></button></span></div>)}
  </div>;
}
