import { useState } from "react";
import { collection, collectionGroup, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { Search } from "lucide-react";
import { db } from "../../lib/firebase";
import { dayKey, toAdminChat, useModelMap, useProfiles, useProviders, type AdminChat } from "../../lib/adminData";
import { useGames } from "../../lib/games";
import { ALL_MODELS } from "../../lib/plans";
import type { UserProfile } from "../../lib/types";
import type { AdminTab } from "../AdminPanel";

interface Results {
  users: (UserProfile & { id: string })[]; chats: AdminChat[];
  audit: { id: string; action: string; actor: string; at?: Date; data: string }[];
  codes: { id: string; plan: string; active: boolean }[];
  usage: Record<string, { requests: number; tokens: number }>;
}

const has = (term: string, ...vals: unknown[]) => vals.some(v => (Array.isArray(v) ? v.join(" ") : String(v ?? "")).toLowerCase().includes(term));

/**
 * Buscador global del panel: proveedores, modelos reales y Mon-*, consumo de hoy, usuarios, conversaciones,
 * juegos, códigos y registro de auditoría. Firestore no tiene búsqueda de texto completo, así que los usuarios
 * se buscan por inicio de correo/usuario/nombre o UID exacto, y el resto se filtra entre los registros recientes.
 */
export default function AdminSearch({ onOpenChat, onOpenUserChats, onGo }: {
  onOpenChat: (uid: string, chatId: string) => void; onOpenUserChats: (uid: string) => void; onGo: (t: AdminTab) => void;
}) {
  const providers = useProviders(); const [routes] = useModelMap(); const { games } = useGames(true);
  const [q, setQ] = useState(""); const [term, setTerm] = useState(""); const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Results | null>(null); const [err, setErr] = useState("");
  const profiles = useProfiles(res?.chats.map(c => c.uid) ?? []);

  async function run() {
    const raw = q.trim(); const t = raw.toLowerCase();
    if (!db || !t) return;
    setBusy(true); setErr(""); setTerm(t);
    const users = collection(db, "users");
    const prefix = (field: string, v: string) => getDocs(query(users, where(field, ">=", v), where(field, "<=", v + ""), limit(15)));
    const safe = <T,>(p: Promise<T>) => p.catch(() => null);
    try {
      const [byEmail, byUser, byName, byUid, chats, audit, codes, usage] = await Promise.all([
        safe(prefix("email", t)), safe(prefix("username", t)), safe(prefix("displayName", raw)),
        raw.includes("/") ? null : safe(getDoc(doc(users, raw))),
        safe(getDocs(query(collectionGroup(db, "chats"), orderBy("updatedAt", "desc"), limit(200)))),
        safe(getDocs(query(collection(db, "auditLogs"), orderBy("at", "desc"), limit(200)))),
        safe(getDocs(collection(db, "promotionalCodes"))),
        safe(getDocs(query(collection(db, "providerUsage"), where("day", "==", dayKey()))))
      ]);
      const userMap = new Map<string, UserProfile & { id: string }>();
      for (const s of [byEmail, byUser, byName]) s?.docs.forEach(d => userMap.set(d.id, { id: d.id, ...(d.data() as UserProfile) }));
      if (byUid?.exists()) userMap.set(byUid.id, { id: byUid.id, ...(byUid.data() as UserProfile) });
      const uids = new Set(userMap.keys());
      const usageMap: Results["usage"] = {};
      usage?.docs.forEach(d => { const k = `${d.data().providerId}|${d.data().modelId}`; usageMap[k] = { requests: Number(d.data().requests ?? 0), tokens: Number(d.data().tokens ?? 0) }; });
      setRes({
        users: [...userMap.values()],
        chats: (chats?.docs.map(toAdminChat) ?? []).filter(c => uids.has(c.uid) || has(t, c.title, c.model, c.id, c.uid)).slice(0, 30),
        audit: (audit?.docs ?? []).map(d => ({ id: d.id, action: String(d.data().action), actor: String(d.data().actor), at: d.data().at?.toDate?.(), data: JSON.stringify(d.data().data ?? {}) }))
          .filter(a => has(t, a.action, a.actor, a.data)).slice(0, 20),
        codes: (codes?.docs ?? []).map(d => ({ id: d.id, plan: String(d.data().plan), active: d.data().active === true })).filter(c => has(t, c.id, c.plan)),
        usage: usageMap
      });
      if (!chats) setErr("No se pudieron buscar conversaciones (¿desplegaste los índices?).");
    } finally { setBusy(false); }
  }

  const prov = term ? providers.filter(p => has(term, p.id, p.name, p.models, p.status, p.restrictions, p.freeLimitNote, p.baseUrl, p.capability)) : [];
  const mon = term ? ALL_MODELS.filter(m => has(term, m) || (routes[m] ?? []).some(r => has(term, r.providerId, r.modelId))) : [];
  const gameHits = term ? games.filter(g => has(term, g.title, g.tagline, g.genres, g.platforms, g.description)) : [];
  const total = res ? prov.length + mon.length + gameHits.length + res.users.length + res.chats.length + res.audit.length + res.codes.length : 0;

  return <div>
    <div className="row" style={{ marginTop: 0 }}>
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void run(); }}
        placeholder="Busca un proveedor, modelo (llama, gemini…), Mon-7.5, correo, UID, conversación, juego, código…"/>
      <button className="primary" disabled={busy || !q.trim()} onClick={() => void run()}><Search size={14}/> {busy ? "Buscando…" : "Buscar"}</button>
    </div>
    <p className="muted tiny">Usuarios: por inicio de correo, usuario o nombre, o UID exacto. Conversaciones y auditoría: entre las 200 más recientes.</p>
    {err && <div className="error">{err}</div>}
    {res && !total && <p className="muted">Sin resultados para «{term}».</p>}

    {prov.length > 0 && <div className="panel"><h3>Proveedores IA</h3>{prov.map(p => {
      const models = p.models.filter(m => has(term, m)); const list = models.length ? models : p.models.slice(0, 5);
      return <div className="search-hit" key={p.id}><b>{p.name}</b> <span className={`badge ${p.status === "ok" && p.enabled ? "" : "bad"}`}>{p.status !== "ok" ? "bloqueado por cobro" : p.enabled ? "activo" : "inactivo"}</span>
        <div className="muted tiny">Límites: {p.limits.rpm ?? "—"}/min · {p.limits.rpd ?? "—"}/día · {p.limits.tpd ?? "—"} tokens/día · {p.models.length} modelo(s) verificados{p.restrictions ? ` · ${p.restrictions}` : ""}</div>
        <div className="tiny">{list.map(m => { const u = res?.usage[`${p.id}|${m}`]; return <div key={m}><code>{m}</code>{u ? ` · hoy ${u.requests} solicitudes, ${u.tokens.toLocaleString("es-GT")} tokens` : ""}</div>; })}</div>
        <button className="linkish tiny" onClick={() => onGo("providers")}>Editar proveedor</button> · <button className="linkish tiny" onClick={() => onGo("usage")}>Ver consumo</button></div>;
    })}</div>}

    {mon.length > 0 && <div className="panel"><h3>Modelos Mon</h3>{mon.map(m => <div className="search-hit" key={m}><b>{m}</b>
      <div className="tiny">{(routes[m] ?? []).length ? (routes[m] ?? []).map((r, i) => <div key={i}>{i + 1}. {r.providerId} · <code>{r.modelId || "sin modelo"}</code></div>) : <span className="muted">Sin proveedor asignado: el chat no responde con este modelo.</span>}</div>
      <button className="linkish tiny" onClick={() => onGo("models")}>Cambiar asignación</button></div>)}</div>}

    {res && res.users.length > 0 && <div className="panel"><h3>Usuarios</h3>{res.users.map(u => <div className="search-hit" key={u.id}>
      <b>{u.displayName || "—"}</b> · {u.email}{u.username ? ` · @${u.username}` : ""} {u.suspended && <span className="badge bad">suspendido</span>}{u.unlimited && <span className="badge">sin límite</span>}
      <div className="muted tiny">UID: {u.id} · plan {u.plan ?? "free"}</div>
      <button className="linkish tiny" onClick={() => onOpenUserChats(u.id)}>Ver conversaciones</button> · <button className="linkish tiny" onClick={() => onGo("users")}>Gestionar plan</button></div>)}</div>}

    {res && res.chats.length > 0 && <div className="panel"><h3>Conversaciones</h3>{res.chats.map(c => <div className="search-hit" key={`${c.uid}/${c.id}`}>
      <button className="linkish" onClick={() => onOpenChat(c.uid, c.id)}>{c.title || "Sin título"}</button>
      <div className="muted tiny">{profiles[c.uid]?.email || c.uid} · modelo {c.model ?? "—"} · {c.updatedAt?.toDate().toLocaleString("es-GT")}</div></div>)}</div>}

    {gameHits.length > 0 && <div className="panel"><h3>Juegos</h3>{gameHits.map(g => <div className="search-hit" key={g.id}><b>{g.title}</b>{!g.published && <span className="badge bad">borrador</span>}
      <div className="muted tiny">{g.genres.join(", ")}</div><button className="linkish tiny" onClick={() => onGo("games")}>Editar</button></div>)}</div>}

    {res && res.codes.length > 0 && <div className="panel"><h3>Códigos</h3>{res.codes.map(c => <div className="search-hit" key={c.id}><b>{c.id}</b> · {c.plan} · {c.active ? "activo" : "desactivado"}</div>)}</div>}

    {res && res.audit.length > 0 && <div className="panel"><h3>Registro de auditoría</h3>{res.audit.map(a => <div className="search-hit tiny" key={a.id}>
      <b>{a.action}</b> · {a.at?.toLocaleString("es-GT") ?? ""} · por {a.actor}<div className="muted">{a.data}</div></div>)}</div>}
  </div>;
}
