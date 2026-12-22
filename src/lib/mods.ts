// Mods: el gancho que lee el catálogo (config/public.mods) y los mods que encendió cada persona.
import { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { cleanModsConfig, modCatalog, toggleMod, type ModsConfig } from "./modsCore";
export * from "./modsCore";

const LOCAL = "mon-mods";
const readLocal = (): string[] => { try { const v = JSON.parse(localStorage.getItem(LOCAL) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };

/** Catálogo, los mods que encendió la persona (en su cuenta o, sin cuenta, en este dispositivo) y cómo cambiarlos. */
export function useMods(uid: string | null | undefined) {
  const [cfg, setCfg] = useState<ModsConfig>({ custom: [], disabled: [] });
  const [on, setOn] = useState<string[]>(() => (uid ? [] : readLocal()));
  useEffect(() => { if (!db) return; return onSnapshot(doc(db, "config", "public"), s => setCfg(cleanModsConfig(s.data()?.mods)), () => undefined); }, []);
  useEffect(() => {
    if (!uid || !db) { setOn(readLocal()); const f = (e: StorageEvent) => { if (e.key === LOCAL) setOn(readLocal()); }; addEventListener("storage", f); return () => removeEventListener("storage", f); }
    return onSnapshot(doc(db, "users", uid), s => { const v = (s.data()?.settings as { mods?: unknown } | undefined)?.mods; setOn(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []); }, () => undefined);
  }, [uid]);
  const all = modCatalog(cfg);
  const active = all.filter(m => on.includes(m.id));
  const toggle = async (id: string) => {
    const next = toggleMod(on.filter(x => all.some(m => m.id === x)), id, all);
    setOn(next);
    if (uid && db) await setDoc(doc(db, "users", uid), { settings: { mods: next } }, { merge: true });
    else { try { localStorage.setItem(LOCAL, JSON.stringify(next)); } catch { /* sin espacio */ } }
  };
  return { all, active, isOn: (id: string) => on.includes(id), toggle, commands: active.flatMap(m => m.commands ?? []) };
}
