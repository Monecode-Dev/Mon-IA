// Monlearns: habilidades que activas en tu Mon IA y usas en un chat escribiendo @nombre.
import { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { call } from "./api";

export interface MonLearnInfo { id: string; handle: string; name: string; description: string; icon: string; kind: "prompt" | "router" | "coop"; plan: string; builtIn: boolean; enabled: boolean }
let cache: Promise<MonLearnInfo[]> | null = null;
export function loadMonlearns(fresh = false): Promise<MonLearnInfo[]> {
  if (!cache || fresh) cache = call.monlearnsList().then(r => r.learns).catch(e => { cache = null; throw e; });
  return cache;
}
/** Catálogo y cuáles encendió la persona (null = todos encendidos, el valor por defecto). */
export function useMonlearns(uid: string | null | undefined) {
  const [all, setAll] = useState<MonLearnInfo[]>([]); const [on, setOn] = useState<string[] | null>(null); const [error, setError] = useState(false);
  useEffect(() => { loadMonlearns().then(setAll).catch(() => setError(true)); }, []);
  useEffect(() => {
    if (!uid || !db) return;
    return onSnapshot(doc(db, "users", uid), s => { const v = (s.data()?.settings as { monlearns?: unknown } | undefined)?.monlearns; setOn(Array.isArray(v) ? v.map(String) : null); }, () => undefined);
  }, [uid]);
  const isOn = (id: string) => !on || on.includes(id);
  const toggle = async (id: string) => {
    if (!uid || !db) return;
    const now = all.filter(l => isOn(l.id)).map(l => l.id);
    const next = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
    await setDoc(doc(db, "users", uid), { settings: { monlearns: next } }, { merge: true });
  };
  return { all, usable: all.filter(l => isOn(l.id)), isOn, toggle, error };
}
/** Sugerencias al escribir @ en el chat. */
export function mentionAt(text: string): { start: number; q: string } | null {
  const m = /(^|\s)@([a-z0-9_-]*)$/i.exec(text);
  return m ? { start: m.index + m[1].length, q: m[2].toLowerCase() } : null;
}
