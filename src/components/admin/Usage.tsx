import { useEffect, useState } from "react";
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { dayKey, minuteKey, pct, useModelMap, useProfiles, useProviders } from "../../lib/adminData";
import { useNow } from "../../lib/operator";
import { ALL_MODELS, DEFAULT_PLAN_LIMITS, ORDER, PLANS, mergePlanLimits, type PlanLimits } from "../../lib/plans";

interface ModelUsage { key: string; providerId: string; modelId: string; requests: number; tokens: number }
interface UserRow { id: string; uid: string; messages: number }

function Meter({ label, used, max }: { label: string; used: number; max?: number }) {
  const p = pct(used, max);
  return <div style={{ minWidth: 130, flex: 1 }}>
    <div className="tiny">{label}: <b>{used.toLocaleString("es-GT")}</b>{max ? ` / ${max.toLocaleString("es-GT")} (${p}%)` : " · sin límite declarado"}</div>
    {max ? <div className={`meter ${p >= 100 ? "full" : p >= 80 ? "warn" : ""}`}><i style={{ width: `${p}%` }}/></div> : null}
  </div>;
}

/** Pestaña «Consumo»: cuánto se ha usado hoy de cada límite gratuito, por modelo y por usuario. */
export default function UsageAdmin({ onOpenUserChats }: { onOpenUserChats: (uid: string) => void }) {
  const providers = useProviders(); const [routes] = useModelMap();
  const [day, setDay] = useState<ModelUsage[]>([]); const [minute, setMinute] = useState<Record<string, number>>({});
  const [users, setUsers] = useState<UserRow[]>([]); const [err, setErr] = useState("");
  const now = useNow(15_000);
  const today = dayKey(now); const thisMinute = minuteKey(now);
  const profiles = useProfiles(users.map(u => u.uid));

  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "providerUsage"), where("day", "==", today)), s => setDay(s.docs.map(d => ({
      key: d.id, providerId: String(d.data().providerId ?? ""), modelId: String(d.data().modelId ?? ""),
      requests: Number(d.data().requests ?? 0), tokens: Number(d.data().tokens ?? 0)
    }))), () => setErr("No se pudo leer el consumo de proveedores."));
  }, [today]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "providerUsage"), where("minute", "==", thisMinute)), s => setMinute(Object.fromEntries(
      s.docs.map(d => [`${d.data().providerId}|${d.data().modelId}`, Number(d.data().requests ?? 0)]))), () => undefined);
  }, [thisMinute]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(query(collection(db, "userUsage"), where("day", "==", today), orderBy("messages", "desc"), limit(25)),
      s => setUsers(s.docs.map(d => ({ id: d.id, uid: String(d.data().uid ?? ""), messages: Number(d.data().messages ?? 0) }))),
      () => setErr("No se pudo leer el consumo de usuarios (¿desplegaste los índices? firebase deploy --only firestore:indexes)."));
  }, [today]);

  const usageOf = (providerId: string, modelId: string) => day.find(u => u.providerId === providerId && u.modelId === modelId);
  // Modelos que tienen consumo hoy o están asignados a algún Mon-*.
  const pairs = new Map<string, { providerId: string; modelId: string }>();
  Object.values(routes).flat().filter(r => r.providerId && r.modelId).forEach(r => pairs.set(`${r.providerId}|${r.modelId}`, r));
  day.forEach(u => pairs.set(`${u.providerId}|${u.modelId}`, u));

  return <div>
    <div className="notice"><span>Tú (administrador) no tienes tope de mensajes y puedes usar todos los modelos. Los límites de abajo son los <b>gratuitos de cada proveedor</b>: esos no se pueden quitar sin pagar, así que Mon IA los respeta siempre y pasa al siguiente modelo cuando uno se agota. Los contadores se reinician a las 00:00 UTC.</span></div>
    {err && <div className="error">{err}</div>}

    <div className="panel"><h3>Modelos reales · hoy</h3>
      {!pairs.size && <p className="muted tiny">Todavía no hay modelos asignados ni consumo registrado.</p>}
      {[...pairs.values()].map(({ providerId, modelId }) => {
        const p = providers.find(x => x.id === providerId); const u = usageOf(providerId, modelId);
        const ck = modelId.replace(/[^a-zA-Z0-9-]/g, "_").slice(0, 120);
        const modelPause = p?.modelCooldowns?.[ck] ?? 0;
        const fails = p?.modelFails?.[ck]; const failsN = fails && now - (fails.atMs ?? 0) < 2 * 3600_000 ? fails.n ?? 0 : 0;
        const cooldown = Math.max(p?.cooldownUntilMs ?? 0, modelPause) || null;
        const monNames = ALL_MODELS.filter(m => (routes[m] ?? []).some(r => r.providerId === providerId && r.modelId === modelId));
        return <div key={`${providerId}|${modelId}`} className="search-hit">
          <div><b>{p?.name ?? providerId}</b> · <code>{modelId}</code>
            {p && !p.enabled && <span className="badge bad">inactivo</span>}{p?.status === "disabled_billing" && <span className="badge bad">bloqueado por cobro</span>}
            {cooldown && cooldown > now ? <span className="badge bad" title="Estaba saturado: mientras tanto responde su respaldo.">en pausa hasta {new Date(cooldown).toLocaleTimeString("es-GT", { timeStyle: "medium" })}</span> : null}
            {failsN >= 2 && <span className="badge bad" title="Falló varias veces seguidas sin responder bien: cada vez se pausa más tiempo (hasta 6 horas) para no hacer esperar a la gente. Vuelve solo cuando responda bien.">falló {failsN} veces seguidas</span>}</div>
          <div className="muted tiny">{monNames.length ? `Usado por: ${monNames.join(", ")}` : "No asignado a ningún Mon-*"}</div>
          <div className="row">
            <Meter label="Solicitudes hoy" used={u?.requests ?? 0} max={p?.limits.rpd}/>
            <Meter label="Tokens hoy" used={u?.tokens ?? 0} max={p?.limits.tpd}/>
            <Meter label="Este minuto" used={minute[`${providerId}|${modelId}`] ?? 0} max={p?.limits.rpm}/>
          </div>
        </div>;
      })}
    </div>

    <div className="panel"><h3>Usuarios con más mensajes hoy</h3>
      {!users.length && <p className="muted tiny">Nadie ha escrito hoy.</p>}
      {users.map(u => { const prof = profiles[u.uid]; const plan = (prof?.plan ?? "free") as keyof typeof DEFAULT_PLAN_LIMITS;
        return <div key={u.id} className="search-hit row between" style={{ marginTop: 0 }}>
          <div style={{ flex: 1 }}><b>{prof?.displayName || "—"}</b> · {prof?.email || u.uid} · {PLANS.find(p => p.id === plan)?.name ?? plan}{prof?.unlimited ? " · sin límite" : ""}
            <Meter label="Mensajes hoy" used={u.messages} max={prof?.unlimited || DEFAULT_PLAN_LIMITS[plan]?.unlimitedMessages ? undefined : DEFAULT_PLAN_LIMITS[plan]?.messagesPerDay}/></div>
          <button className="secondary small" onClick={() => onOpenUserChats(u.uid)}>Conversaciones</button></div>; })}
      <p className="muted tiny">La barra usa los límites iniciales del plan; si los cambiaste abajo, el servidor aplica los tuyos.</p>
    </div>

    <PlanLimitsEditor/>
  </div>;
}

function PlanLimitsEditor() {
  const [limits, setLimits] = useState<Record<string, PlanLimits>>(DEFAULT_PLAN_LIMITS); const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!db) return;
    void getDoc(doc(db, "config", "planLimits")).then(s => {
      const over = (s.data() ?? {}) as Record<string, Partial<PlanLimits>>;
      setLimits(Object.fromEntries(ORDER.map(p => [p, mergePlanLimits(DEFAULT_PLAN_LIMITS[p], over[p])])));
    }).catch(() => undefined);
  }, []);
  const fields: [Exclude<keyof PlanLimits, "unlimitedMessages">, string][] = [["messagesPerDay", "Mensajes/día"], ["messagesPerWeek", "Mensajes/semana"], ["maxInputChars", "Caracteres por mensaje"], ["maxOutputTokens", "Tokens por respuesta"], ["imagesPerDay", "Imágenes/día (Mon Pics)"]];
  async function save() {
    if (!db) return;
    try { await setDoc(doc(db, "config", "planLimits"), { ...limits, updatedAt: serverTimestamp() }); setMsg("Límites guardados. Se aplican en el siguiente mensaje."); }
    catch { setMsg("No se pudo guardar."); }
  }
  return <div className="panel"><h3>Límites de mensajes por plan</h3>
    <p className="muted tiny">Para quitar el tope a una persona concreta usa «Sin límite de mensajes» en la pestaña Usuarios.</p>
    {ORDER.map(p => <div key={p}><div className="row between"><b className="tiny">{PLANS.find(x => x.id === p)?.name}</b>
      <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={limits[p].unlimitedMessages === true}
        onChange={e => setLimits(o => ({ ...o, [p]: { ...o[p], unlimitedMessages: e.target.checked } }))}/> Mensajes ilimitados</label></div><div className="grid3">
      {fields.map(([k, l]) => <label className="field" key={k}>{l}<input type="number" min={1} value={limits[p][k]}
        disabled={limits[p].unlimitedMessages === true && (k === "messagesPerDay" || k === "messagesPerWeek")}
        onChange={e => setLimits(o => ({ ...o, [p]: { ...o[p], [k]: Math.max(1, Number(e.target.value) || 1) } }))}/></label>)}
    </div></div>)}
    <div className="row"><button className="primary" onClick={() => void save()}>Guardar límites</button></div>
    {msg && <div className="notice">{msg}</div>}
  </div>;
}
