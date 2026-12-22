/**
 * Moncom (el hosting de Mon IA) desde el servidor de Mon IA, con el token personal (mcu_…) que la persona guardó en Conectores.
 * Lo usan el chat (conector «Moncom») y Mon Code («Publicar en Moncom»). Solo se llama a la dirección fija de Moncom.
 */
import { createHash } from "node:crypto";

export const MONCOM_URL = (process.env.MONCOM_URL || "https://moncom-lake.vercel.app").replace(/\/+$/, "");
export const MONCOM_TOKEN_RE = /^mcu_[A-Za-z0-9_-]{20,}$/;
export const PROJECT_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
/** Límites para publicar desde Mon IA: los de un proyecto de Mon Code. */
export const MAX_FILES = 300;
export const MAX_BYTES = 4_000_000;

export class MoncomError extends Error {
  constructor(message: string, public status = 0, public auth = false) { super(message); }
}

type Fetch = typeof fetch;
async function call(token: string, path: string, init: { method?: string; json?: unknown; raw?: Buffer; contentType?: string } = {}, f: Fetch = fetch): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": "MonIA-Moncom/1.0" };
  let body: string | Uint8Array | undefined;
  if (init.json !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(init.json); }
  else if (init.raw) { headers["Content-Type"] = init.contentType ?? "application/octet-stream"; body = new Uint8Array(init.raw); }
  let r: Response;
  try { r = await f(`${MONCOM_URL}${path}`, { method: init.method ?? (body !== undefined ? "POST" : "GET"), headers, body, signal: AbortSignal.timeout(30_000), redirect: "error" }); }
  catch { throw new MoncomError("Moncom no respondió. Inténtalo de nuevo en un momento."); }
  const text = await r.text();
  let j: Record<string, unknown> = {};
  try { j = text ? JSON.parse(text) : {}; } catch { /* respuesta sin JSON */ }
  const msg = typeof j.error === "string" ? j.error : typeof j.message === "string" ? j.message : "";
  if (r.status === 401) throw new MoncomError("Moncom rechazó el token. Crea uno nuevo en Moncom (Ajustes → Tokens) y vuelve a conectarlo.", 401, true);
  if (!r.ok) throw new MoncomError(msg ? `Moncom: ${msg.slice(0, 200)}` : `Moncom respondió con un error (${r.status}).`, r.status);
  return j;
}
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const s = (v: unknown, n = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const when = (ms: unknown) => (typeof ms === "number" && ms > 0 ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "");

export async function whoamiMoncom(token: string, f?: Fetch): Promise<string> {
  const me = await call(token, "/api/me", {}, f);
  return s(me.email ?? me.name, 120) || "Moncom";
}
export interface MoncomProject { name: string; url: string; production: string | null; createdAt: number }
export async function listProjects(token: string, f?: Fetch): Promise<MoncomProject[]> {
  const j = await call(token, "/api/projects", {}, f);
  return arr(j.projects).slice(0, 50).map(p => ({ name: s(p.name, 40), url: s(p.url, 300), production: typeof p.production === "string" ? p.production : null, createdAt: Number(p.createdAt) || 0 }));
}
export async function listDeployments(token: string, project?: string, f?: Fetch) {
  const q = project ? `?project=${encodeURIComponent(project)}` : "";
  const j = await call(token, `/api/deployments${q}`, {}, f);
  return arr(j.deployments).slice(0, 15).map(d => ({ id: s(d.id, 20), project: s(d.project, 40), url: s(d.url, 300), target: s(d.target, 20), production: !!d.production, createdAt: Number(d.createdAt) || 0, files: Number(d.fileCount) || 0 }));
}

/** Sube los archivos (los que Moncom no tenga) y crea un despliegue. Devuelve la dirección pública. */
export async function publishFiles(token: string, project: string, files: Record<string, string | Buffer>, opts: { production?: boolean; message?: string } = {}, f?: Fetch): Promise<{ id: string; url: string; projectUrl: string; files: number }> {
  if (!PROJECT_RE.test(project)) throw new MoncomError("Nombre de proyecto no válido: usa minúsculas, números y guiones (máx. 40).", 400);
  const entries = Object.entries(files);
  if (!entries.length) throw new MoncomError("No hay archivos que publicar.", 400);
  if (entries.length > MAX_FILES) throw new MoncomError(`Demasiados archivos (máx. ${MAX_FILES}).`, 400);
  const bufs = entries.map(([p, c]) => [p, typeof c === "string" ? Buffer.from(c, "utf8") : c] as const);
  if (bufs.reduce((n, [, b]) => n + b.length, 0) > MAX_BYTES) throw new MoncomError("Los archivos pesan demasiado para publicarlos desde Mon IA (máx. 4 MB).", 400);
  const map: Record<string, string> = {}; const bySha = new Map<string, Buffer>();
  for (const [p, b] of bufs) { const sha = createHash("sha1").update(b).digest("hex"); map[p] = sha; bySha.set(sha, b); }
  const shas = [...bySha.keys()];
  let missing = shas;
  try { const m = await call(token, "/api/files/missing", { json: { shas } }, f); if (Array.isArray(m.missing)) missing = (m.missing as unknown[]).filter((x): x is string => typeof x === "string" && bySha.has(x)); } catch (e) { if (e instanceof MoncomError && e.auth) throw e; }
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < missing.length) { const sha = missing[next++]; await call(token, `/api/files/${sha}`, { method: "PUT", raw: bySha.get(sha)! }, f); }
  }));
  const d = await call(token, "/api/deployments", { json: { project, files: map, target: opts.production === false ? "preview" : "production", ...(opts.message ? { commitMessage: opts.message.slice(0, 200) } : {}) } }, f);
  const dep = (d.deployment && typeof d.deployment === "object" ? d.deployment : d) as Record<string, unknown>;
  return { id: s(dep.id, 20), url: s(dep.url, 300), projectUrl: `${MONCOM_URL}/s/${project}/`, files: entries.length };
}

/** Texto para el chat. */
export function describeProjects(ps: MoncomProject[]): string {
  if (!ps.length) return "No tiene proyectos en Moncom todavía.";
  return ps.map(p => `- ${p.name}: ${p.url}${p.production ? "" : " (sin publicar)"}${p.createdAt ? ` · creado ${when(p.createdAt)}` : ""}`).join("\n");
}
export function describeDeployments(ds: Awaited<ReturnType<typeof listDeployments>>): string {
  if (!ds.length) return "No hay despliegues.";
  return ds.map(d => `- ${d.id} (${d.project}) ${d.production ? "EN PRODUCCIÓN" : d.target} · ${d.files} archivos · ${when(d.createdAt)} · ${d.url}`).join("\n");
}
