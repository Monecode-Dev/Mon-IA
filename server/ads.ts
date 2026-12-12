// Anuncios: las personas con cuenta los solicitan; el administrador los acepta, rechaza o suspende.
// Solo los aceptados se muestran, y solo a quien usa el plan Gratis.
export type AdStatus = "pending" | "approved" | "rejected" | "suspended";
export const AD_STATUSES: AdStatus[] = ["pending", "approved", "rejected", "suspended"];
export const MAX_PENDING_ADS = 3;
export interface AdInput { title: string; text: string; imageUrl: string; url: string; cta: string }

export function httpsUrl(v: unknown, max = 500): string {
  if (typeof v !== "string") return "";
  const s = v.trim();
  if (!s || s.length > max) return "";
  try { const u = new URL(s); return u.protocol === "https:" && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Valida lo que manda la persona. Devuelve el anuncio limpio o el motivo en español. */
export function cleanAdInput(raw: unknown): AdInput | string {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = txt(r.title, 60), text = txt(r.text, 220), cta = txt(r.cta, 24);
  const imageUrl = httpsUrl(r.imageUrl), url = httpsUrl(r.url);
  if (title.length < 3) return "Escribe un título de al menos 3 letras.";
  if (text.length < 10) return "Describe tu anuncio en al menos 10 letras.";
  if (typeof r.imageUrl === "string" && r.imageUrl.trim() && !imageUrl) return "La imagen debe ser un enlace que empiece con https://";
  if (typeof r.url === "string" && r.url.trim() && !url) return "La página debe ser un enlace que empiece con https://";
  return { title, text, imageUrl, url, cta };
}
export const isAdStatus = (v: unknown): v is AdStatus => typeof v === "string" && (AD_STATUSES as string[]).includes(v);
