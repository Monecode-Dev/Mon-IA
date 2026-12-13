// Publicaciones de Mon IA: nombres cortos para las apps de Mon Code y la galería pública
// (Juegos y apps, Videos Mon, Pinturas Mon, Música Mon). Solo funciones puras: el acceso a Firestore está en handlers.ts.

export const PUB_KINDS = ["app", "video", "pic", "music"] as const;
export type PubKind = (typeof PUB_KINDS)[number];
export const isPubKind = (v: unknown): v is PubKind => typeof v === "string" && (PUB_KINDS as readonly string[]).includes(v);
export const APP_CATEGORIES = ["juego", "app", "web"] as const;
export type AppCategory = (typeof APP_CATEGORIES)[number];

/** Una entrada de la galería (todas viven en un solo documento por tipo: 1 lectura para ver la lista). */
export interface PubEntry {
  id: string; title: string; owner: string; ownerName: string; at: number;
  /** Juego, app o web (solo apps). */ cat?: AppCategory;
  /** Video vertical. */ v?: boolean;
  /** Tamaño del archivo en bytes (videos e imágenes). */ size?: number; mime?: string;
  /** Oculta por reportes o por el administrador. */ hidden?: boolean; reports?: number;
}
export const MAX_INDEX = 600;
/** Bytes por trozo guardado (un documento de Firestore admite ~1 MiB). */
export const PUB_CHUNK = 900_000;
export const MAX_VIDEO_BYTES = 8 * 1024 * 1024;
export const MAX_PIC_BYTES = 1_500_000;
export const MAX_THUMB_CHARS = 120_000;
/** Cuántas publicaciones de cada tipo puede tener una persona (el administrador no tiene límite). */
export const PER_USER: Record<Exclude<PubKind, "app">, number> = { video: 15, pic: 40, music: 40 };
export const REPORTS_TO_HIDE = 3;

const RESERVED = new Set(["api", "admin", "login", "logout", "mon", "mon-ia", "monia", "nuevo", "new", "null", "undefined", "app", "apps", "assets", "static", "index", "oficial", "official", "soporte", "support", "staff", "equipo", "ayuda", "help", "widget", "mon-widget"]);

/** «Mi Juego Épico!» → «mi-juego-epico» (máx. 40). */
export function slugify(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}
/** Nombre corto válido para el enlace /a/{nombre}: 3–40 letras minúsculas, números y guiones. */
export function validSlug(s: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(s) && !s.includes("--") && !RESERVED.has(s);
}
/** Nombre con forma válida pero reservado por Mon IA (api, admin…): se ofrece otro parecido en vez de decir que está mal escrito. */
export const isReservedSlug = (s: string) => RESERVED.has(s);
/** Otros nombres parecidos para sugerir cuando uno ya existe. */
export function slugCandidates(base: string, n = 6): string[] {
  const b = (validSlug(base) ? base : slugify(base) || "mi-app").slice(0, 36).replace(/-+$/, "");
  const out: string[] = [];
  for (let i = 2; out.length < n && i < 40; i++) { const c = `${b}-${i}`; if (validSlug(c)) out.push(c); }
  return out;
}
/** Id de una app publicada en la dirección (enlaces nuevos con nombre y antiguos con letras al azar). */
export const validAppId = (id: string) => /^[A-Za-z0-9-]{3,40}$/.test(id);

/** Quita textos raros del título que se ve en la galería. */
export function cleanTitle(v: unknown, fallback: string): string {
  const t = typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 70) : "";
  return t || fallback;
}
/** Agrega o reemplaza una entrada (la más nueva primero) sin pasar del máximo. */
export function upsertEntry(items: PubEntry[], e: PubEntry, max = MAX_INDEX): PubEntry[] {
  const old = items.find(x => x.id === e.id);
  const merged: PubEntry = old ? { ...old, ...e, ...(old.reports ? { reports: old.reports } : {}), ...(old.hidden ? { hidden: true } : {}) } : e;
  return [clean(merged), ...items.filter(x => x.id !== e.id)].slice(0, max);
}
/** Firestore no acepta campos «undefined». */
export function clean(e: PubEntry): PubEntry {
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)) as unknown as PubEntry;
}
/** Datos públicos de una entrada: nunca se envía el UID de quien publicó. */
export function publicEntry(e: PubEntry, viewer: string | null, admin: boolean) {
  const { owner, reports, hidden, ...rest } = e;
  return { ...rest, mine: !!viewer && viewer === owner, ...(admin ? { owner, reports: reports ?? 0, hidden: !!hidden } : {}) };
}
/** Imagen pequeña en JPEG/PNG/WebP (vista previa) → bytes. */
export function thumbBytes(v: unknown): { type: string; body: Buffer } | null {
  if (typeof v !== "string" || v.length > MAX_THUMB_CHARS) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(v);
  return m ? { type: m[1], body: Buffer.from(m[2], "base64") } : null;
}
/** «bytes=a-b» → [a, b] dentro del archivo, o null si no es válido. */
export function parseRange(h: string | undefined, size: number): [number, number] | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec((h ?? "").trim());
  if (!m || size <= 0) return null;
  let a: number, b: number;
  if (m[1] === "") { const n = Number(m[2]); if (!n) return null; a = Math.max(0, size - n); b = size - 1; }
  else { a = Number(m[1]); b = m[2] === "" ? size - 1 : Math.min(size - 1, Number(m[2])); }
  return a <= b && a < size ? [a, b] : null;
}
