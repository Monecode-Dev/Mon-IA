// Ajustes en vivo (config/public): los cambia el administrador en el panel y se aplican al momento, sin desplegar.
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { applyCustomModels, cleanCustomModels, type CustomModel } from "./plans";

export interface SpecialInteraction {
  id: string; enabled: boolean; trigger: string; match: "contains" | "question" | "starts";
  title: string; note: string; appearance: "card" | "sticky" | "paper"; imagePosition: "top" | "side"; imageUrl: string; audioUrl: string; videoUrl: string; audioFadeInMs: number; audioFadeOutMs: number; videoFadeInMs: number; videoFadeOutMs: number;
  buttons: { label: string; prompt: string }[];
}
export interface LibraryImage { id: string; name: string; url: string; /** Qué se ve en la imagen (lo lee Mon IA). */ description?: string; /** Quién o qué aparece: nombre de la ficha o personaje. */ subject?: string }
export interface PublicConfig {
  announcement: { active: boolean; text: string; level: "info" | "warn" | "ok" };
  maintenance: { active: boolean; message: string };
  suggestions: { label: string; prompt: string }[];
  interactions: SpecialInteraction[];
  imageLibrary: LibraryImage[];
  images: { enabled: boolean; stickys: boolean; perDayGlobal: number; defaultModel: "Mon-2.4-Picture" | "Mon-2.4-Picture-Edit"; promptGuidance: string };
  guests: { enabled: boolean; messages: number; ipPerDay: number };
  code: { agent: boolean; instructions: string };
  apps: { publish: boolean; ai: boolean };
}
export const DEFAULT_PUBLIC: PublicConfig = {
  announcement: { active: false, text: "", level: "info" }, maintenance: { active: false, message: "Estamos mejorando Mon IA. Vuelve en unos minutos." },
  suggestions: [], interactions: [], imageLibrary: [], images: { enabled: true, stickys: true, perDayGlobal: 150, defaultModel: "Mon-2.4-Picture", promptGuidance: "" }, guests: { enabled: true, messages: 15, ipPerDay: 30 }, code: { agent: true, instructions: "" }, apps: { publish: true, ai: true }
};
export function mergePublic(d: Partial<PublicConfig> | undefined): PublicConfig {
  const D = DEFAULT_PUBLIC; const x = d ?? {};
  const interactions = (Array.isArray(x.interactions) ? x.interactions : []).slice(0, 20).map((v, i) => {
    const r = (v && typeof v === "object" ? v : {}) as Partial<SpecialInteraction>;
    const buttons = Array.isArray(r.buttons) ? r.buttons.slice(0, 4).filter(b => b && typeof b.label === "string" && typeof b.prompt === "string") : [];
    return { id: typeof r.id === "string" ? r.id : `interaction-${i}`, enabled: r.enabled !== false, trigger: typeof r.trigger === "string" ? r.trigger : "", match: r.match === "question" || r.match === "starts" ? r.match : "contains", title: typeof r.title === "string" ? r.title : "", note: typeof r.note === "string" ? r.note : "", appearance: r.appearance === "sticky" || r.appearance === "paper" ? r.appearance : "card", imagePosition: r.imagePosition === "side" ? "side" : "top", imageUrl: typeof r.imageUrl === "string" ? r.imageUrl : "", audioUrl: typeof r.audioUrl === "string" ? r.audioUrl : "", videoUrl: typeof r.videoUrl === "string" ? r.videoUrl : "", audioFadeInMs: Number.isFinite(r.audioFadeInMs) ? Math.min(30000, Math.max(0, Number(r.audioFadeInMs))) : 0, audioFadeOutMs: Number.isFinite(r.audioFadeOutMs) ? Math.min(30000, Math.max(0, Number(r.audioFadeOutMs))) : 0, videoFadeInMs: Number.isFinite(r.videoFadeInMs) ? Math.min(30000, Math.max(0, Number(r.videoFadeInMs))) : 0, videoFadeOutMs: Number.isFinite(r.videoFadeOutMs) ? Math.min(30000, Math.max(0, Number(r.videoFadeOutMs))) : 0,  buttons } as SpecialInteraction;
  }).filter(r => r.trigger.trim());
  return { announcement: { ...D.announcement, ...x.announcement }, maintenance: { ...D.maintenance, ...x.maintenance }, suggestions: Array.isArray(x.suggestions) ? x.suggestions : [], interactions, imageLibrary: Array.isArray(x.imageLibrary) ? x.imageLibrary.filter((v): v is LibraryImage => !!v && typeof v.id === "string" && typeof v.name === "string" && typeof v.url === "string" && /^https:\/\//i.test(v.url)).slice(0, 100) : [],
    images: { ...D.images, ...x.images }, guests: { ...D.guests, ...x.guests }, code: { ...D.code, ...x.code }, apps: { ...D.apps, ...x.apps } };
}
const PUBLIC_CACHE = "mon-public-config-cache";
/** Última configuración pública vista en este dispositivo: la app arranca con ella y no salta cuando llega la de internet. */
function cachedPublic(): PublicConfig {
  try {
    const v = localStorage.getItem(PUBLIC_CACHE); if (!v) return DEFAULT_PUBLIC;
    const raw = JSON.parse(v) as Partial<PublicConfig> & { customModels?: unknown };
    applyCustomModels(cleanCustomModels(raw.customModels));
    return mergePublic(raw);
  } catch { return DEFAULT_PUBLIC; }
}
export function usePublicConfig(): PublicConfig {
  const [c, setC] = useState(cachedPublic); const [, setModelsVersion] = useState(0);
  useEffect(() => { if (!db) return; return onSnapshot(doc(db, "config", "public"), s => {
    // Los modelos Mon del panel se suman a las listas de planes; si cambian, la app se vuelve a dibujar.
    if (applyCustomModels(cleanCustomModels(s.data()?.customModels))) setModelsVersion(v => v + 1);
    try { const json = JSON.stringify(s.data() ?? {}); if (json.length < 300_000) localStorage.setItem(PUBLIC_CACHE, json); } catch { /* sin almacenamiento */ }
    setC(mergePublic(s.data() as Partial<PublicConfig>));
  }, () => undefined); }, []);
  return c;
}
/** Modelos Mon creados en el panel (para editarlos). */
export function useCustomModels(): CustomModel[] | null {
  const [list, setList] = useState<CustomModel[] | null>(null);
  useEffect(() => { if (!db) return; return onSnapshot(doc(db, "config", "public"), s => setList(cleanCustomModels(s.data()?.customModels)), () => undefined); }, []);
  return list;
}
/** El panel recuerda en este dispositivo que ya escribiste la frase (el servidor sigue exigiendo ser administrador). */
const KEY = (uid: string) => `mon-admin-ok-${uid}`;
export const adminRemembered = (uid?: string) => !!uid && Number(localStorage.getItem(KEY(uid)) ?? 0) > Date.now() - 30 * 86400_000;
export const rememberAdmin = (uid?: string) => { if (uid) localStorage.setItem(KEY(uid), String(Date.now())); };
export const forgetAdmin = (uid?: string) => { if (uid) localStorage.removeItem(KEY(uid)); };
