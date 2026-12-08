import { useEffect, useState } from "react";
import { collection, collectionGroup, doc, getDoc, limit, onSnapshot, orderBy, query, type QueryDocumentSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import type { ChatMeta, ProviderDoc, Route, UserProfile } from "./types";

/** Claves de fecha iguales a las del servidor (UTC). */
export const dayKey = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
export const minuteKey = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 16).replace(/[-:T]/g, "");

export function useProviders() {
  const [items, setItems] = useState<ProviderDoc[]>([]);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, "aiProviders"), s => setItems(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<ProviderDoc, "id">) }))), () => undefined);
  }, []);
  return items;
}

export function useModelMap() {
  const [routes, setRoutes] = useState<Record<string, Route[]>>({});
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, "config", "modelMap"), s => setRoutes((s.data()?.routes as Record<string, Route[]>) ?? {}), () => undefined);
  }, []);
  return [routes, setRoutes] as const;
}

/** Conversación vista desde el panel: además del chat, de quién es. */
export interface AdminChat extends ChatMeta { uid: string }
export const toAdminChat = (d: QueryDocumentSnapshot): AdminChat =>
  ({ id: d.id, uid: d.ref.parent.parent?.id ?? "", ...(d.data() as Omit<ChatMeta, "id">) });

/** Conversaciones más recientes de todos los usuarios, o solo las de uno. */
export function useAdminChats(uid: string, max = 40) {
  const [items, setItems] = useState<AdminChat[]>([]); const [error, setError] = useState("");
  useEffect(() => {
    if (!db) return;
    setError("");
    const q = uid ? query(collection(db, "users", uid, "chats"), orderBy("updatedAt", "desc"), limit(max))
      : query(collectionGroup(db, "chats"), orderBy("updatedAt", "desc"), limit(max));
    return onSnapshot(q, s => setItems(s.docs.map(toAdminChat)),
      () => setError("No se pudieron cargar las conversaciones (¿desplegaste los índices? firebase deploy --only firestore:indexes)."));
  }, [uid, max]);
  return { items, error };
}

/** Caché de perfiles para mostrar el correo junto al UID. */
const profileCache = new Map<string, Promise<UserProfile | null>>();
export function getProfile(uid: string): Promise<UserProfile | null> {
  if (!db || !uid) return Promise.resolve(null);
  if (!profileCache.has(uid)) profileCache.set(uid, getDoc(doc(db, "users", uid)).then(s => (s.data() as UserProfile) ?? null).catch(() => null));
  return profileCache.get(uid)!;
}
export function useProfiles(uids: string[]) {
  const [map, setMap] = useState<Record<string, UserProfile | null>>({});
  const key = [...new Set(uids)].sort().join(",");
  useEffect(() => {
    let alive = true;
    void Promise.all(key.split(",").filter(Boolean).map(async u => [u, await getProfile(u)] as const))
      .then(rows => { if (alive) setMap(Object.fromEntries(rows)); });
    return () => { alive = false; };
  }, [key]);
  return map;
}

export function pct(used: number, max?: number) { return max && max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0; }
