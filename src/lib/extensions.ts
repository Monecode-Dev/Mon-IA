// Mon Extensions: catálogo (del servidor) y extensiones instaladas por cada persona (users/{uid}.settings.extensions).
import { useCallback, useEffect, useState } from "react";
import { doc, onSnapshot, updateDoc } from "firebase/firestore";
import { db } from "./firebase";
import { sys, type Extension } from "./systems";

/** Las que vienen instaladas si la persona nunca eligió. */
export const DEFAULT_INSTALLED = ["resumir", "correo", "notas"];
const LOCAL = "mon-extensions";
let catalogCache: Extension[] | null = null;

export function useExtensions(uid: string | null, enabled: boolean) {
  const [catalog, setCatalog] = useState<Extension[]>(catalogCache ?? []);
  const [installed, setInstalled] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(LOCAL) || "null") ?? DEFAULT_INSTALLED; } catch { return DEFAULT_INSTALLED; } });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled || catalogCache) return;
    let alive = true;
    void sys.extensions().then(r => { catalogCache = r.extensions; if (alive) setCatalog(r.extensions); }).catch(e => alive && setError((e as Error).message));
    return () => { alive = false; };
  }, [enabled]);
  useEffect(() => {
    if (!uid || !db) return;
    return onSnapshot(doc(db, "users", uid), s => { const v = s.data()?.settings?.extensions; if (Array.isArray(v)) setInstalled(v.map(String)); }, () => undefined);
  }, [uid]);
  const save = useCallback(async (ids: string[]) => {
    setInstalled(ids);
    try { localStorage.setItem(LOCAL, JSON.stringify(ids)); } catch { /* sin almacenamiento */ }
    if (uid && db) await updateDoc(doc(db, "users", uid), { "settings.extensions": ids }).catch(() => undefined);
  }, [uid]);
  const toggle = (id: string) => save(installed.includes(id) ? installed.filter(x => x !== id) : [...installed, id].slice(0, 30));
  const mine = catalog.filter(e => installed.includes(e.id));
  return { catalog, installed, mine, commands: mine.filter(e => e.kind === "comando"), panels: mine.filter(e => e.kind === "panel"), toggle, error };
}
