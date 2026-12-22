/**
 * Mon Code ↔ GitHub con el token del conector GitHub de la persona:
 * listar repositorios, abrir uno en el editor, guardar los cambios como un commit y crear repositorios.
 * El token nunca sale del servidor.
 */
const API = "https://api.github.com";
const UA = "Mon-IA (+https://mon-ia-system.vercel.app)";

export class GithubError extends Error {
  constructor(message: string, public status = 0, public auth = false) { super(message); }
}

/** Límites: los mismos que un proyecto de Mon Code (~750 KB, 300 archivos). */
export const MAX_FILES = 300;
export const MAX_CHARS = 750_000;
export const MAX_FILE_BYTES = 200_000;

export const REPO_RE = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
export const BRANCH_RE = /^(?![-/.]|.*(?:\/\/|\.\.|@\{|\\|\/\.|\.lock$))[A-Za-z0-9._\/-]{1,100}(?<![./])$/;
export const NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;
/** Ruta segura dentro del repositorio (sin «..», sin rutas absolutas, sin .git). */
export function safeRepoPath(p: unknown): string | null {
  if (typeof p !== "string") return null;
  const v = p.replace(/\\/g, "/").replace(/^\.\//, "").trim();
  if (!v || v.length > 200 || v.startsWith("/") || v.split("/").some(x => !x || x === "." || x === ".." || x === ".git") || /[\u0000-\u001f]/.test(v)) return null;
  return v;
}
/** Archivos que se pueden abrir en el editor (texto). */
const BINARY = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|psd|mp[34]|mov|avi|webm|wav|ogg|flac|zip|gz|tgz|rar|7z|tar|pdf|docx?|xlsx?|pptx?|exe|dll|so|dylib|bin|class|jar|wasm|woff2?|ttf|otf|eot|lock)$/i;
export const isTextPath = (p: string) => !BINARY.test(p) && !/(^|\/)(node_modules|dist|build|\.next|vendor|\.venv|__pycache__)\//.test(p);
/** Carpetas que se generan solas: no se abren en Mon Code. */
const GENERATED = /(^|\/)(node_modules|dist|build|\.next|vendor|\.venv|__pycache__|target)\//;
/** Binarios pesados o que no sirven en el editor (se dejan en GitHub tal cual). */
const SKIP_BINARY = /\.(zip|gz|tgz|rar|7z|tar|exe|dll|so|dylib|bin|class|jar|psd|mov|avi|mp4|lock)$/i;
const DATA_URL = /^data:[\w.+-]+\/[\w.+-]+;base64,[A-Za-z0-9+/]*={0,2}$/;
/** ¿Es un binario guardado por Mon Code como data URL? Se sube a GitHub con sus bytes originales. */
export const isDataUrl = (s: string) => s.startsWith("data:") && DATA_URL.test(s);
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon", bmp: "image/bmp",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", pdf: "application/pdf", wasm: "application/wasm", glb: "model/gltf-binary" };
/** Bytes de un archivo del repositorio → contenido para Mon Code: texto (UTF-8 o Windows-1252) o data URL si es binario. */
export function blobToContent(path: string, buf: Buffer): string {
  const sample = buf.subarray(0, 16000); let ctrl = 0; let nul = false;
  for (const b of sample) { if (b === 0) { nul = true; break; } if (b < 9 || (b > 13 && b < 32 && b !== 27)) ctrl++; }
  if (!nul && !(sample.length && ctrl / sample.length > 0.02) && !BINARY.test(path)) {
    try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(buf); }
    catch { return new TextDecoder("windows-1252").decode(buf); }
  }
  return `data:${MIME[path.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream"};base64,${buf.toString("base64")}`;
}
const contentBytes = (s: string) => (isDataUrl(s) ? Buffer.from(s.slice(s.indexOf(",") + 1), "base64") : Buffer.from(s, "utf8"));

const sleep = (ms: number) => new Promise(res => setTimeout(res, ms));
/** GitHub tarda un instante en tener listo un repositorio recién creado: reintenta los 404 un par de veces. */
async function ghRetry(token: string, path: string, init: { method?: string; body?: unknown } = {}, tries = 3): Promise<unknown> {
  for (let i = 0; ; i++) {
    try { return await gh(token, path, init); }
    catch (e) { if (!(e instanceof GithubError) || (e.status !== 404 && e.status !== 403) || i >= tries - 1) throw e; await sleep(1200 * (i + 1)); }
  }
}

async function gh(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  let r: Response;
  try {
    r = await fetch(`${API}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": UA, ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(20_000), redirect: "follow"
    });
  } catch { throw new GithubError("GitHub no respondió. Inténtalo de nuevo en un momento."); }
  const text = await r.text();
  let j: unknown = {}; try { j = text ? JSON.parse(text) : {}; } catch { j = {}; }
  if (r.ok) return j;
  const msg = String((j as { message?: unknown }).message ?? "").replace(/\s+/g, " ").trim();
  const said = msg ? ` (GitHub dice: «${msg.slice(0, 140)}»)` : "";
  if (r.status === 401) throw new GithubError("GitHub rechazó tu token: venció o lo borraron. Crea uno nuevo y vuelve a conectarlo en Conectores.", 401, true);
  if ((r.status === 403 || r.status === 429) && (/rate limit|secondary/i.test(msg) || r.headers.get("x-ratelimit-remaining") === "0")) throw new GithubError("GitHub pide esperar un momento (demasiadas solicitudes). Inténtalo en un minuto.", 429);
  if (r.status === 403 || (r.status === 404 && init.method && init.method !== "GET")) throw new GithubError(`Tu token de GitHub no tiene permiso para esto${said}. En GitHub, edita el token: en «Repository access» elige «All repositories» y en permisos da «Contents: Read and write» (y «Administration: Read and write» para crear repositorios). Luego vuelve a conectarlo en Conectores.`, 403);
  if (r.status === 404) throw new GithubError("No encontré ese repositorio o rama, o tu token no tiene acceso a él (en el token, «Repository access» debe incluir ese repositorio).", 404);
  if (r.status === 409) throw new GithubError(/empty/i.test(msg) ? "El repositorio está vacío." : `El repositorio cambió mientras guardabas. Inténtalo de nuevo.${said}`, 409);
  if (r.status === 422) throw new GithubError(/already exists|name already/i.test(text) ? "Ya tienes un repositorio con ese nombre." : `GitHub no aceptó el cambio${said || "."}`, 422);
  throw new GithubError(`GitHub respondió con un error (${r.status})${said}.`, r.status);
}
const o = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

export interface RepoInfo { full: string; private: boolean; branch: string; description: string; updatedAt: string; canPush: boolean }
export async function listRepos(token: string): Promise<RepoInfo[]> {
  const list = await gh(token, "/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member");
  return (Array.isArray(list) ? list : []).map(x => o(x)).map(x => ({
    full: String(x.full_name ?? ""), private: x.private === true, branch: String(x.default_branch ?? "main"),
    description: String(x.description ?? "").slice(0, 160), updatedAt: String(x.pushed_at ?? ""), canPush: o(x.permissions).push === true
  })).filter(x => REPO_RE.test(x.full));
}

export interface Opened { repo: string; branch: string; sha: string; files: Record<string, string>; skipped: string[] }
/** Abre un repositorio: trae los archivos de texto de la rama (hasta los límites de Mon Code). */
export async function openRepo(token: string, repo: string, branch?: string): Promise<Opened> {
  if (!REPO_RE.test(repo)) throw new GithubError("Repositorio inválido (usa dueño/nombre).");
  const info = o(await gh(token, `/repos/${repo}`));
  const br = branch && BRANCH_RE.test(branch) ? branch : String(info.default_branch ?? "main");
  let head: Record<string, unknown>;
  try { head = o(await gh(token, `/repos/${repo}/commits/${encodeURIComponent(br)}`)); }
  catch (e) { if (e instanceof GithubError && (e.status === 409 || e.status === 404) && info.size === 0) return { repo, branch: br, sha: "", files: {}, skipped: [] }; throw e; }
  const sha = String(head.sha ?? "");
  const tree = o(await gh(token, `/repos/${repo}/git/trees/${sha}?recursive=1`));
  const entries = (Array.isArray(tree.tree) ? tree.tree : []).map(o).filter(e => e.type === "blob");
  const files: Record<string, string> = {}; const skipped: string[] = []; let chars = 0;
  const wanted = entries.filter(e => {
    const p = safeRepoPath(e.path);
    if (!p || GENERATED.test(p) || SKIP_BINARY.test(p) || Number(e.size ?? 0) > MAX_FILE_BYTES) { if (p) skipped.push(p); return false; }
    return true;
  });
  // Se descargan de 8 en 8 para no saturar la API.
  for (let i = 0; i < wanted.length; i += 8) {
    const batch = wanted.slice(i, i + 8);
    const got = await Promise.all(batch.map(async e => {
      const b = o(await gh(token, `/repos/${repo}/git/blobs/${e.sha}`));
      const buf = Buffer.from(String(b.content ?? ""), "base64");
      // Textos en cualquier codificación común y binarios (imágenes, sonidos…) tal cual, como data URL.
      return { path: String(e.path), text: blobToContent(String(e.path), buf) };
    }));
    for (const [k, g] of got.entries()) {
      if (!g) { skipped.push(String(batch[k].path)); continue; }
      if (Object.keys(files).length >= MAX_FILES || chars + g.path.length + g.text.length > MAX_CHARS) { skipped.push(g.path); continue; }
      files[g.path] = g.text; chars += g.path.length + g.text.length;
    }
  }
  if (tree.truncated === true) skipped.push("(el repositorio tiene más archivos de los que GitHub lista de una vez)");
  return { repo, branch: br, sha, files, skipped };
}

/** Qué cambió respecto a lo que se abrió: archivos nuevos o modificados, y los que se borraron. */
export function diffFiles(base: Record<string, string>, now: Record<string, string>): { upserts: Record<string, string>; deletes: string[] } {
  const upserts: Record<string, string> = {};
  for (const [p, c] of Object.entries(now)) if (base[p] !== c) upserts[p] = c;
  return { upserts, deletes: Object.keys(base).filter(p => !(p in now)) };
}

/** Guarda cambios como UN commit encima de la rama (crea la rama si no existe). */
export async function commitFiles(token: string, repo: string, branch: string, message: string, upserts: Record<string, string>, deletes: string[], expectSha?: string): Promise<{ sha: string; url: string; branch: string }> {
  if (!REPO_RE.test(repo)) throw new GithubError("Repositorio inválido.");
  if (!BRANCH_RE.test(branch)) throw new GithubError("Nombre de rama inválido.");
  const paths = [...Object.keys(upserts), ...deletes];
  if (!paths.length) throw new GithubError("No hay cambios que guardar.");
  if (paths.length > MAX_FILES) throw new GithubError("Demasiados archivos en un solo guardado.");
  for (const p of paths) if (safeRepoPath(p) !== p) throw new GithubError(`Ruta inválida: ${String(p).slice(0, 80)}`);
  const msg = message.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 500) || "Cambios desde Mon Code";
  // Rama actual (o la rama por defecto si es una rama nueva).
  let parent = ""; let isNew = false;
  try { parent = String(o(o(await gh(token, `/repos/${repo}/git/ref/heads/${branch.split("/").map(encodeURIComponent).join("/")}`)).object).sha ?? ""); }
  catch (e) {
    if (!(e instanceof GithubError) || (e.status !== 404 && e.status !== 409)) throw e;
  }
  // Un repositorio recién creado (vacío) responde 409 «Git Repository is empty»: se guarda con un primer commit.
  if (!parent) {
    const info = o(await ghRetry(token, `/repos/${repo}`));
    const def = String(info.default_branch ?? "main");
    if (def !== branch) try { parent = String(o(o(await gh(token, `/repos/${repo}/git/ref/heads/${encodeURIComponent(def)}`)).object).sha ?? ""); }
    catch (e2) { if (!(e2 instanceof GithubError) || (e2.status !== 404 && e2.status !== 409)) throw e2; }
    isNew = true;
  }
  if (expectSha && parent && !isNew && parent !== expectSha) throw new GithubError("La rama cambió en GitHub desde que la abriste (alguien más guardó). Vuelve a abrirla o guarda en una rama nueva.", 409);
  if (!parent) {
    // Repositorio vacío: GitHub no deja crear árboles sin un primer commit; se crea uno con la API de contenidos.
    const first = Object.keys(upserts)[0] ?? "README.md";
    await ghRetry(token, `/repos/${repo}/contents/${first.split("/").map(encodeURIComponent).join("/")}`, { method: "PUT", body: { message: msg, content: contentBytes(upserts[first] ?? "").toString("base64"), branch } });
    const rest = { ...upserts }; delete rest[first];
    if (!Object.keys(rest).length && !deletes.length) {
      const ref = o(o(await ghRetry(token, `/repos/${repo}/git/ref/heads/${branch.split("/").map(encodeURIComponent).join("/")}`)).object);
      return { sha: String(ref.sha ?? ""), url: `https://github.com/${repo}/tree/${branch}`, branch };
    }
    return commitFiles(token, repo, branch, msg, rest, deletes);
  }
  const baseTree = String(o(o(await gh(token, `/repos/${repo}/git/commits/${parent}`)).tree).sha ?? "");
  // Los binarios (imágenes, sonidos…) se suben como blob con sus bytes originales; los textos, tal cual.
  const binSha: Record<string, string> = {};
  for (const [path, content] of Object.entries(upserts)) if (isDataUrl(content)) binSha[path] = String(o(await gh(token, `/repos/${repo}/git/blobs`, { body: { content: contentBytes(content).toString("base64"), encoding: "base64" } })).sha ?? "");
  const tree = [
    ...Object.entries(upserts).map(([path, content]) => (binSha[path] ? { path, mode: "100644", type: "blob", sha: binSha[path] } : { path, mode: "100644", type: "blob", content })),
    ...deletes.map(path => ({ path, mode: "100644", type: "blob", sha: null }))
  ];
  const newTree = String(o(await gh(token, `/repos/${repo}/git/trees`, { body: { base_tree: baseTree, tree } })).sha ?? "");
  const commit = String(o(await gh(token, `/repos/${repo}/git/commits`, { body: { message: msg, tree: newTree, parents: [parent] } })).sha ?? "");
  if (isNew) await gh(token, `/repos/${repo}/git/refs`, { body: { ref: `refs/heads/${branch}`, sha: commit } });
  else await gh(token, `/repos/${repo}/git/refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, { method: "PATCH", body: { sha: commit, force: false } });
  return { sha: commit, url: `https://github.com/${repo}/commit/${commit}`, branch };
}

/** Crea un repositorio en la cuenta de la persona. */
export async function createRepo(token: string, name: string, priv: boolean, description: string): Promise<RepoInfo> {
  if (!NAME_RE.test(name) || /^\.+$/.test(name)) throw new GithubError("Nombre inválido: usa letras, números, guiones o puntos (sin espacios).");
  const r = o(await gh(token, "/user/repos", { body: { name, private: priv, description: description.replace(/[\u0000-\u001f]/g, " ").slice(0, 300), auto_init: false } }));
  return { full: String(r.full_name ?? ""), private: r.private === true, branch: String(r.default_branch ?? "main"), description: String(r.description ?? ""), updatedAt: String(r.pushed_at ?? ""), canPush: true };
}

/** Repositorio de la persona con ese nombre, si existe y está vacío (por ejemplo, uno que se creó y no se llegó a subir). */
export async function emptyRepoNamed(token: string, name: string): Promise<RepoInfo | null> {
  if (!NAME_RE.test(name)) return null;
  const login = String(o(await gh(token, "/user")).login ?? "");
  if (!login) return null;
  let r: Record<string, unknown>;
  try { r = o(await gh(token, `/repos/${login}/${name}`)); } catch (e) { if (e instanceof GithubError && e.status === 404) return null; throw e; }
  const branch = String(r.default_branch ?? "main");
  try { await gh(token, `/repos/${login}/${name}/git/ref/heads/${encodeURIComponent(branch)}`); return null; }
  catch (e) { if (!(e instanceof GithubError) || (e.status !== 409 && e.status !== 404)) throw e; }
  return { full: String(r.full_name ?? `${login}/${name}`), private: r.private === true, branch, description: String(r.description ?? ""), updatedAt: String(r.pushed_at ?? ""), canPush: o(r.permissions).push !== false };
}
