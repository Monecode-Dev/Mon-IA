// Acciones de los conectores: llamadas a las API oficiales de cada servicio.
// Solo se llama a direcciones fijas de cada servicio (o al webhook validado): la persona no puede hacer que el servidor visite otras.
import { clip, monplaysUrl, type ConnectorDef } from "./connectors.js";
import { MoncomError, describeDeployments, describeProjects, listDeployments, listProjects, publishFiles, whoamiMoncom } from "./moncom.js";

export interface Credential { access?: string; refresh?: string; expiresAt?: number; fields?: Record<string, string> }
export class ConnectorError extends Error { constructor(message: string, readonly auth = false) { super(message); } }

const UA = "MonIA-Connectors/1.0";
async function http(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; form?: Record<string, string> } = {}): Promise<unknown> {
  const headers: Record<string, string> = { "User-Agent": UA, Accept: "application/json", ...(init.headers ?? {}) };
  let body = init.body;
  if (init.form) { body = new URLSearchParams(init.form).toString(); headers["Content-Type"] = "application/x-www-form-urlencoded"; }
  else if (body !== undefined && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  let r: Response;
  try { r = await fetch(url, { method: init.method ?? (body !== undefined ? "POST" : "GET"), headers, body, signal: AbortSignal.timeout(15_000), redirect: "error" }); }
  catch { throw new ConnectorError("El servicio no respondió. Inténtalo de nuevo en un momento."); }
  const text = await r.text();
  if (r.status === 401 || r.status === 403) throw new ConnectorError("El servicio rechazó el acceso. Vuelve a conectar la cuenta en Conectores.", true);
  if (r.status === 404) throw new ConnectorError("No se encontró lo que pediste en el servicio.");
  if (r.status === 429) throw new ConnectorError("El servicio pide esperar un momento (demasiadas solicitudes).");
  if (!r.ok) throw new ConnectorError(`El servicio respondió con un error (${r.status}).`);
  if (!text) return {};
  try { return JSON.parse(text); } catch { return text; }
}
const bearer = (t: string | undefined) => ({ Authorization: `Bearer ${t ?? ""}` });
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const s = (v: unknown, n = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const enc = encodeURIComponent;

// ───────── OAuth: cambiar el código por tokens y renovarlos ─────────
export async function exchangeCode(def: ConnectorDef, clientId: string, clientSecret: string, code: string, redirectUri: string): Promise<Credential> {
  const o = def.oauth!;
  const form: Record<string, string> = { grant_type: "authorization_code", code, redirect_uri: redirectUri };
  const headers: Record<string, string> = {};
  if (o.basicAuth) headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
  else { form.client_id = clientId; form.client_secret = clientSecret; }
  const t = obj(await http(o.tokenUrl, { form, headers }));
  if (typeof t.access_token !== "string") throw new ConnectorError("El servicio no entregó el acceso.");
  return { access: t.access_token, refresh: typeof t.refresh_token === "string" ? t.refresh_token : undefined, expiresAt: Date.now() + Number(t.expires_in ?? 3600) * 1000 };
}
export async function refreshCredential(def: ConnectorDef, clientId: string, clientSecret: string, cred: Credential): Promise<Credential> {
  if (!cred.refresh) throw new ConnectorError("La conexión venció. Vuelve a conectar la cuenta en Conectores.", true);
  const o = def.oauth!;
  const form: Record<string, string> = { grant_type: "refresh_token", refresh_token: cred.refresh };
  const headers: Record<string, string> = {};
  if (o.basicAuth) headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
  else { form.client_id = clientId; form.client_secret = clientSecret; }
  let t: Record<string, unknown>;
  try { t = obj(await http(o.tokenUrl, { form, headers })); } catch { throw new ConnectorError("La conexión venció. Vuelve a conectar la cuenta en Conectores.", true); }
  if (typeof t.access_token !== "string") throw new ConnectorError("La conexión venció. Vuelve a conectar la cuenta en Conectores.", true);
  return { access: t.access_token, refresh: typeof t.refresh_token === "string" ? t.refresh_token : cred.refresh, expiresAt: Date.now() + Number(t.expires_in ?? 3600) * 1000 };
}

// ───────── MonBase (la base de datos de juegos de Monecode) ─────────
/** Dirección fija de MonBase; solo el dueño del servidor la cambia (MONBASE_URL). */
const monbaseUrl = () => { const u = (process.env.MONBASE_URL ?? "").trim(); return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u) ? u : "https://monbase-livid.vercel.app"; };
async function monbase(key: string | undefined, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  let r: Response;
  try { r = await fetch(`${monbaseUrl()}/api/monbase`, { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/json" }, body: JSON.stringify({ ...body, token: key }), signal: AbortSignal.timeout(15_000), redirect: "error" }); }
  catch { throw new ConnectorError("MonBase no respondió. Inténtalo de nuevo en un momento."); }
  let j: Record<string, unknown> = {};
  try { j = obj(await r.json()); } catch { /* sin cuerpo */ }
  if (r.status === 401) throw new ConnectorError("MonBase rechazó la llave. Crea otra en MonBase y vuelve a conectar.", true);
  if (!r.ok) throw new ConnectorError(`MonBase: ${s(j.error, 200) || `error ${r.status}`}`);
  return j;
}
/** Proyectos de MonBase de la persona (para que Mon Code use el id correcto). */
export async function monbaseProjects(key: string | undefined): Promise<{ id: string; name: string; domains: string[] }[]> {
  return arr((await monbase(key, { action: "apps" })).apps).slice(0, 20).map(a => ({ id: s(a.id, 30), name: s(a.name, 80), domains: arr(a.domains as unknown[]).map(d => s(d, 80)).slice(0, 5) })).filter(a => /^[A-Za-z0-9_-]{1,30}$/.test(a.id));
}
const mbJson = (v: unknown, n = 400) => s(JSON.stringify(v ?? null), n);
const mbDate = (t: unknown) => (Number(t) ? new Date(Number(t)).toISOString().slice(0, 10) : "—");

// ───────── MonPlays (el estudio de juegos de Monecode) ─────────
// Publicar no pide cuenta: MonPlays da una clave por juego para actualizarlo o quitarlo. Solo se llama a la dirección
// que puso el dueño del servidor (MONPLAYS_URL); sin ella el conector ni aparece.
async function monplays(method: "GET" | "POST", query: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const base = monplaysUrl(); if (!base) throw new ConnectorError("MonPlays todavía no está conectado a Mon IA.");
  let r: Response;
  try { r = await fetch(`${base}/api/games${query}`, { method, headers: { "User-Agent": UA, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000), redirect: "error" }); }
  catch { throw new ConnectorError("MonPlays no respondió. Inténtalo de nuevo en un momento."); }
  let j: Record<string, unknown> = {};
  try { j = obj(await r.json()); } catch { /* sin cuerpo */ }
  if (!r.ok) throw new ConnectorError(`MonPlays: ${s(j.error, 200) || `error ${r.status}`}`);
  return j;
}
/** Código del juego a partir del código o de su enlace (…/j/abcd2345). */
export function monplaysGameId(raw: string): string | null {
  const m = /(?:\/j\/)?([a-z0-9]{8})\/?(?:[?#].*)?$/i.exec(raw.trim());
  return m ? m[1].toLowerCase() : null;
}
const mpDate = (t: unknown) => (Number(t) ? new Date(Number(t)).toISOString().slice(0, 10) : "—");


/** Configuración web completa a partir de lo que pegó la persona (lo demás se deduce de esos datos). */
export function firebaseWebConfig(f: Record<string, string>): Record<string, string> {
  return { apiKey: f.apiKey, authDomain: `${f.projectId}.firebaseapp.com`, projectId: f.projectId, storageBucket: `${f.projectId}.firebasestorage.app`, messagingSenderId: (f.appId.split(":")[1] ?? ""), appId: f.appId };
}
/** Valor de Firestore (REST) a algo legible. */
function fsValue(v: unknown, depth = 0): unknown {
  const o = obj(v); if (depth > 4) return "…";
  if ("stringValue" in o) return o.stringValue; if ("integerValue" in o) return Number(o.integerValue); if ("doubleValue" in o) return o.doubleValue;
  if ("booleanValue" in o) return o.booleanValue; if ("nullValue" in o) return null; if ("timestampValue" in o) return o.timestampValue;
  if ("referenceValue" in o) return s(o.referenceValue, 200).split("/documents/")[1] ?? o.referenceValue;
  if ("geoPointValue" in o) return o.geoPointValue;
  if ("arrayValue" in o) return arr(obj(o.arrayValue).values).map(x => fsValue(x, depth + 1));
  if ("mapValue" in o) return Object.fromEntries(Object.entries(obj(obj(o.mapValue).fields)).map(([k, x]) => [k, fsValue(x, depth + 1)]));
  return null;
}
async function firestoreGet(f: Record<string, string>, path: string): Promise<{ status: number; body: Record<string, unknown> }> {
  let r: Response;
  try { r = await fetch(`https://firestore.googleapis.com/v1/projects/${enc(f.projectId)}/databases/(default)/documents/${path}${path.includes("?") ? "&" : "?"}key=${enc(f.apiKey)}`, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(15_000), redirect: "error" }); }
  catch { throw new ConnectorError("Firebase no respondió. Inténtalo de nuevo en un momento."); }
  let body: Record<string, unknown> = {}; try { body = obj(await r.json()); } catch { /* sin cuerpo */ }
  return { status: r.status, body };
}
const fsError = (body: Record<string, unknown>) => s(obj(body.error).message, 300);

/** Comprueba la conexión y devuelve un nombre para mostrar (correo, usuario…). */
export async function whoami(def: ConnectorDef, c: Credential): Promise<string> {
  const f = c.fields ?? {};
  switch (def.id) {
    case "gmail": case "gcalendar": case "gdrive": case "youtube": return s(obj(await http("https://openidconnect.googleapis.com/v1/userinfo", { headers: bearer(c.access) })).email, 120);
    case "outlook": { const u = obj(await http("https://graph.microsoft.com/v1.0/me", { headers: bearer(c.access) })); return s(u.mail ?? u.userPrincipalName, 120); }
    case "dropbox": return s(obj(await http("https://api.dropboxapi.com/2/users/get_current_account", { method: "POST", headers: bearer(c.access) })).email, 120);
    case "spotify": return s(obj(await http("https://api.spotify.com/v1/me", { headers: bearer(c.access) })).display_name, 120);
    case "github": return s(obj(await http("https://api.github.com/user", { headers: { ...bearer(f.token), "X-GitHub-Api-Version": "2022-11-28" } })).login, 80);
    case "moncom": return await moncom(() => whoamiMoncom(f.token ?? ""));
    case "monbase": { const n = arr((await monbase(f.key, { action: "apps" })).apps).length; return `MonBase (${n} ${n === 1 ? "proyecto" : "proyectos"})`; }
    case "firebase": {
      // Comprueba que la apiKey sea de ese proyecto: una lectura cualquiera responde 404/403 si todo está bien.
      const r = await firestoreGet(f, "mon_ia_check/conexion");
      const m = fsError(r.body);
      if (/api key not valid|API_KEY_INVALID/i.test(m)) throw new ConnectorError("Firebase dice que esa apiKey no es válida. Cópiala otra vez desde la consola.", true);
      if (r.status === 404 && /project|database/i.test(m) && !/document/i.test(m)) throw new ConnectorError(`Firebase no encontró el proyecto «${f.projectId}» o no tiene Firestore activado. Revisa el projectId (en la consola: Firestore Database → Crear base de datos).`);
      return `Firebase · ${f.projectId}`;
    }
    case "gitlab": return s(obj(await http("https://gitlab.com/api/v4/user", { headers: { "PRIVATE-TOKEN": f.token } })).username, 80);
    case "linear": return s(obj(obj(obj(await http("https://api.linear.app/graphql", { headers: { Authorization: f.token }, body: JSON.stringify({ query: "{ viewer { name email } }" }) })).data).viewer).email, 120);
    case "figma": return s(obj(await http("https://api.figma.com/v1/me", { headers: { "X-Figma-Token": f.token } })).email, 120);
    case "notion": { const u = obj(await http("https://api.notion.com/v1/users/me", { headers: { ...bearer(f.token), "Notion-Version": "2022-06-28" } })); return s(obj(u.bot).workspace_name ?? u.name, 120) || "Notion"; }
    case "todoist": { await http("https://api.todoist.com/rest/v2/projects", { headers: bearer(f.token) }); return "Todoist"; }
    case "trello": return s(obj(await http(`https://api.trello.com/1/members/me?key=${enc(f.key)}&token=${enc(f.token)}`)).username, 80);
    case "airtable": return s(obj(await http("https://api.airtable.com/v0/meta/whoami", { headers: bearer(f.token) })).email ?? "Airtable", 120);
    case "asana": return s(obj(obj(await http("https://app.asana.com/api/1.0/users/me", { headers: bearer(f.token) })).data).email, 120);
    case "clickup": return s(obj(obj(await http("https://api.clickup.com/api/v2/user", { headers: { Authorization: f.token } })).user).email, 120);
    case "discord": return s(obj(await http(f.webhook)).name, 80) || "Webhook";
    case "slack": return "Canal de Slack";
    case "telegram": return `@${s(obj(obj(await http(`https://api.telegram.org/bot${f.token}/getMe`)).result).username, 60)}`;
    default: return def.name;
  }
}

/** Los errores de Moncom se muestran como los de cualquier conector. */
async function moncom<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) { if (e instanceof MoncomError) throw new ConnectorError(e.message, e.auth); throw e; }
}

const b64url = (x: string) => Buffer.from(x, "utf8").toString("base64url");
const header = (h: unknown[], name: string) => s(arr(h).find(x => String(x.name).toLowerCase() === name)?.value, 200);
const pad = (n: number) => String(n).padStart(2, "0");
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const emailOk = (v: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(v);

/** Ejecuta una acción. Devuelve texto breve para la persona y para la IA. tz: zona horaria de la persona. */
export async function runAction(def: ConnectorDef, actionId: string, p: Record<string, string>, c: Credential, tz = "America/Guatemala"): Promise<string> {
  const f = c.fields ?? {};
  const key = `${def.id}.${actionId}`;
  switch (key) {
    case "gmail.search": {
      const list = obj(await http(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=8&q=${enc(p.query ?? "")}`, { headers: bearer(c.access) }));
      const ids = arr(list.messages).map(m => String(m.id)).slice(0, 8);
      if (!ids.length) return "No hay correos que coincidan.";
      const msgs = await Promise.all(ids.map(id => http(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${enc(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, { headers: bearer(c.access) }).then(obj)));
      return clip(msgs.map(m => { const h = obj(m.payload).headers as unknown[]; return `• ${header(h, "date")} — De: ${header(h, "from")}\n  Asunto: ${header(h, "subject")}\n  ${s(m.snippet, 240)}${arr(m.labelIds as unknown[]).length && (m.labelIds as string[]).includes("UNREAD") ? " (sin leer)" : ""}`; }).join("\n"));
    }
    case "gmail.send": {
      if (!emailOk(p.to)) throw new ConnectorError("El correo de destino no es válido.");
      const subject = `=?UTF-8?B?${Buffer.from(p.subject, "utf8").toString("base64")}?=`;
      const raw = [`To: ${p.to}`, `Subject: ${subject}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: 8bit", "", p.body].join("\r\n");
      await http("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { headers: bearer(c.access), body: JSON.stringify({ raw: b64url(raw) }) });
      return `Correo enviado a ${p.to}.`;
    }
    case "gcalendar.upcoming": {
      const days = Math.min(30, Math.max(1, Number(p.days) || 7));
      const now = new Date(); const until = new Date(now.getTime() + days * 86400_000);
      const r = obj(await http(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=15&timeMin=${enc(now.toISOString())}&timeMax=${enc(until.toISOString())}&timeZone=${enc(tz)}`, { headers: bearer(c.access) }));
      const items = arr(r.items);
      return items.length ? clip(items.map(e => `• ${s(obj(e.start).dateTime ?? obj(e.start).date, 40)} — ${s(e.summary, 150)}${e.location ? ` (${s(e.location, 100)})` : ""}`).join("\n")) : `No hay eventos en los próximos ${days} días.`;
    }
    case "gcalendar.create": {
      const re = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
      if (!re.test(p.start) || (p.end && !re.test(p.end))) throw new ConnectorError("La fecha debe tener el formato AAAA-MM-DDTHH:MM.");
      const end = p.end || (() => { const [d, t] = p.start.split("T"); const [hh, mm] = t.split(":").map(Number); const x = new Date(Date.UTC(2000, 0, 1, hh + 1, mm)); return hh >= 23 ? `${d}T23:59` : `${d}T${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`; })();
      const ev = obj(await http("https://www.googleapis.com/calendar/v3/calendars/primary/events", { headers: bearer(c.access), body: JSON.stringify({ summary: p.title, description: p.description ?? "", start: { dateTime: `${p.start}:00`, timeZone: tz }, end: { dateTime: `${end}:00`, timeZone: tz } }) }));
      return `Evento creado: «${p.title}» el ${p.start.replace("T", " a las ")}.${ev.htmlLink ? ` ${s(ev.htmlLink, 300)}` : ""}`;
    }
    case "outlook.mail": {
      const q = p.query ? `&$search="${enc(p.query.replace(/"/g, ""))}"` : "&$orderby=receivedDateTime desc";
      const r = obj(await http(`https://graph.microsoft.com/v1.0/me/messages?$top=8&$select=subject,from,receivedDateTime,bodyPreview,isRead${q}`, { headers: { ...bearer(c.access), ConsistencyLevel: "eventual" } }));
      const v = arr(r.value);
      return v.length ? clip(v.map(m => `• ${s(m.receivedDateTime, 25)} — De: ${s(obj(obj(m.from).emailAddress).address, 100)}\n  Asunto: ${s(m.subject, 200)}\n  ${s(m.bodyPreview, 240)}${m.isRead === false ? " (sin leer)" : ""}`).join("\n")) : "No hay correos que coincidan.";
    }
    case "outlook.events": {
      const now = new Date(); const until = new Date(now.getTime() + 7 * 86400_000);
      const r = obj(await http(`https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${enc(now.toISOString())}&endDateTime=${enc(until.toISOString())}&$top=15&$orderby=start/dateTime&$select=subject,start,location`, { headers: { ...bearer(c.access), Prefer: `outlook.timezone="${tz}"` } }));
      const v = arr(r.value);
      return v.length ? clip(v.map(e => `• ${s(obj(e.start).dateTime, 20)} — ${s(e.subject, 150)}${obj(e.location).displayName ? ` (${s(obj(e.location).displayName, 100)})` : ""}`).join("\n")) : "No hay eventos en los próximos 7 días.";
    }
    case "gdrive.search": {
      const q = p.query ? `(name contains '${p.query.replace(/['\\]/g, " ")}' or fullText contains '${p.query.replace(/['\\]/g, " ")}') and trashed = false` : "trashed = false";
      const r = obj(await http(`https://www.googleapis.com/drive/v3/files?pageSize=10&orderBy=modifiedTime desc&fields=files(name,mimeType,modifiedTime,webViewLink)&q=${enc(q)}`, { headers: bearer(c.access) }));
      const v = arr(r.files);
      return v.length ? clip(v.map(x => `• ${s(x.name, 150)} (${s(x.mimeType, 60).replace("application/vnd.google-apps.", "Google ")}) — modificado ${s(x.modifiedTime, 10)} — ${s(x.webViewLink, 200)}`).join("\n")) : "No encontré archivos.";
    }
    case "dropbox.search": {
      const r = obj(await http("https://api.dropboxapi.com/2/files/search_v2", { headers: bearer(c.access), body: JSON.stringify({ query: p.query, options: { max_results: 10 } }) }));
      const v = arr(r.matches).map(m => obj(obj(m.metadata).metadata));
      return v.length ? clip(v.map(x => `• ${s(x.name, 150)} — ${s(x.path_display, 250)}${x.server_modified ? ` — ${s(x.server_modified, 10)}` : ""}`).join("\n")) : "No encontré archivos.";
    }
    case "github.repos": {
      const v = arr(await http("https://api.github.com/user/repos?sort=updated&per_page=12", { headers: { ...bearer(f.token), "X-GitHub-Api-Version": "2022-11-28" } }));
      return v.length ? clip(v.map(r => `• ${s(r.full_name, 120)}${r.private ? " (privado)" : ""} — ★${Number(r.stargazers_count) || 0}, ${Number(r.open_issues_count) || 0} issues abiertos — ${s(r.description, 160)}`).join("\n")) : "No tienes repositorios.";
    }
    case "github.issues": {
      const repo = p.repo?.trim();
      if (repo && !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new ConnectorError("Escribe el repositorio como dueño/nombre.");
      const url = repo ? `https://api.github.com/repos/${repo}/issues?state=open&per_page=12` : "https://api.github.com/issues?filter=assigned&state=open&per_page=12";
      const v = arr(await http(url, { headers: { ...bearer(f.token), "X-GitHub-Api-Version": "2022-11-28" } }));
      return v.length ? clip(v.map(i => `• #${i.number} ${s(i.title, 160)}${i.pull_request ? " (PR)" : ""} — ${s(obj(i.repository).full_name ?? repo, 100)} — ${s(i.html_url, 200)}`).join("\n")) : "No hay issues abiertos.";
    }
    case "github.create_issue": {
      if (!/^[\w.-]+\/[\w.-]+$/.test(p.repo)) throw new ConnectorError("Escribe el repositorio como dueño/nombre.");
      const i = obj(await http(`https://api.github.com/repos/${p.repo}/issues`, { headers: { ...bearer(f.token), "X-GitHub-Api-Version": "2022-11-28" }, body: JSON.stringify({ title: p.title, body: p.body ?? "" }) }));
      return `Issue #${i.number} creado en ${p.repo}: ${s(i.html_url, 200)}`;
    }
    case "moncom.projects": return clip(describeProjects(await moncom(() => listProjects(f.token ?? ""))));
    case "moncom.deployments": return clip(describeDeployments(await moncom(() => listDeployments(f.token ?? "", p.project?.toLowerCase()))));
    case "moncom.publish": {
      const r = await moncom(() => publishFiles(f.token ?? "", (p.project ?? "").toLowerCase(), { "index.html": p.html ?? "" }, { message: "Publicado desde el chat de Mon IA" }));
      return `Publicado en Moncom: ${r.projectUrl} (despliegue ${r.id}).`;
    }
    case "monbase.projects": {
      const v = arr((await monbase(f.key, { action: "apps" })).apps);
      return v.length ? clip(v.map(a => `• ${s(a.name, 80)} (id: ${s(a.id, 30)}) — dominios: ${arr(a.domains as unknown[]).map(d => s(d, 80)).join(", ") || "ninguno"} — creado ${mbDate(a.created)}`).join("\n")) : "Todavía no tienes proyectos en MonBase.";
    }
    case "monbase.stats": {
      const r = await monbase(f.key, { action: "adminStats", app: p.app });
      const cols = Object.entries(obj(r.collections)).map(([k, n]) => `${s(k, 60)} (${Number(n)})`).join(", ");
      return `Proyecto ${p.app}: ${Number(r.users) || 0} jugadores, ${Number(r.docs) || 0} documentos, ${Number(r.files) || 0} archivos.\nColecciones: ${cols || "ninguna"}.\nRankings: ${arr(r.boards).map(b => s(b, 60)).join(", ") || "ninguno"}.`;
    }
    case "monbase.docs": {
      const r = await monbase(f.key, { action: "adminDocs", app: p.app, collection: p.collection, query: { limit: 20, orderBy: [["updated", "desc"]] } });
      const v = arr(r.docs);
      return v.length ? clip(`${v.map(d => `• ${s(d.id, 60)} — ${mbJson(d.data)} (cambiado ${mbDate(d.updated)})`).join("\n")}${r.more ? "\n(hay más documentos)" : ""}`) : `La colección «${p.collection}» está vacía.`;
    }
    case "monbase.doc": {
      const d = arr((await monbase(f.key, { action: "adminDocs", app: p.app, collection: p.collection, query: { where: [["id", "==", p.id]], limit: 1 } })).docs)[0];
      return d ? clip(`Documento «${s(d.id, 60)}» en ${p.app} / ${p.collection} (creado ${mbDate(d.created)}, cambiado ${mbDate(d.updated)}):\n${s(JSON.stringify(d.data ?? null, null, 1), 5000)}`) : `No hay un documento «${p.id}» en ${p.app} / ${p.collection}.`;
    }
    case "monbase.delete_doc": {
      if (!p.id) throw new ConnectorError("Falta el id del documento.");
      await monbase(f.key, { action: "adminDeleteDoc", app: p.app, collection: p.collection, id: p.id });
      return `Documento «${p.id}» borrado de ${p.app} / ${p.collection}.`;
    }
    case "monbase.create_project": {
      const id = p.id.trim().toLowerCase();
      if (!/^[a-z0-9-]{3,30}$/.test(id)) throw new ConnectorError("El nombre corto debe tener de 3 a 30 letras minúsculas, números o guiones.");
      await monbase(f.key, { action: "createApp", app: id, name: p.name || id, domains: p.domain ? [p.domain] : [] });
      return `Proyecto «${p.name || id}» (id: ${id}) creado en MonBase. Ábrelo en MonBase → «Cómo usarlo» para conectarlo a tu juego.`;
    }
    case "monbase.users": {
      const v = arr((await monbase(f.key, { action: "adminUsers", app: p.app, search: p.search ?? "", limit: 25 })).users);
      return v.length ? clip(v.map(u => `• ${s(u.name, 60)}${u.email ? ` <${s(u.email, 100)}>` : ""} — ${s(u.provider, 20)} — visto ${mbDate(u.lastSeen)}${u.banned ? " (bloqueado)" : ""}`).join("\n")) : "No hay jugadores que coincidan.";
    }
    case "monbase.top": {
      const v = arr((await monbase(f.key, { action: "adminTop", app: p.app, board: p.board, limit: 20 })).top);
      return v.length ? clip(v.map(x => `${Number(x.rank)}. ${s(x.name, 60)} — ${Number(x.score)}`).join("\n")) : `El ranking «${p.board}» está vacío.`;
    }
    case "monbase.set_doc": {
      let data: unknown;
      try { data = JSON.parse(p.data); } catch { throw new ConnectorError("Los datos deben ser un objeto JSON válido."); }
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new ConnectorError("Los datos deben ser un objeto JSON, como {\"nivel\": 3}.");
      const r = obj((await monbase(f.key, { action: "adminSetDoc", app: p.app, collection: p.collection, id: p.id || undefined, data })).doc);
      return `Documento «${s(r.id, 60)}» guardado en ${p.app} / ${p.collection}.`;
    }
    case "monplays.status": {
      const r = await monplays("GET", "");
      return `MonPlays responde (versión ${s(r.version, 20) || "?"}). Estudio para crear juegos: ${monplaysUrl()}`;
    }
    case "monplays.game": {
      const id = monplaysGameId(p.id ?? ""); if (!id) throw new ConnectorError("Ese código de juego no es válido (son 8 letras y números).");
      const g = await monplays("GET", `?id=${enc(id)}`);
      return `Juego «${s(g.title, 60)}» (versión ${Number(g.version) || 1}, actualizado ${mpDate(g.updated)}). Enlace para jugar: ${monplaysUrl()}/j/${id}`;
    }
    case "monplays.publish": {
      const id = p.id ? monplaysGameId(p.id) : null;
      if (p.id && !id) throw new ConnectorError("Ese código de juego no es válido (son 8 letras y números).");
      if (id && !p.secret) throw new ConnectorError("Para actualizar ese juego hace falta la clave que dio MonPlays al publicarlo.");
      const r = await monplays("POST", "", { action: "publish", html: p.html ?? "", title: p.title || "Mi juego", ...(id ? { id, secret: p.secret } : {}) });
      const gid = s(r.id, 8);
      if (id) return `Juego actualizado en MonPlays (versión ${Number(r.version) || 2}). Enlace para jugar: ${monplaysUrl()}/j/${gid}`;
      return `Juego publicado en MonPlays. Enlace para jugar: ${monplaysUrl()}/j/${gid}\nGuarda esta clave para actualizarlo o quitarlo después (no se puede recuperar): ${s(r.secret, 80)}`;
    }
    case "monplays.remove": {
      const id = monplaysGameId(p.id ?? ""); if (!id) throw new ConnectorError("Ese código de juego no es válido (son 8 letras y números).");
      await monplays("POST", "", { action: "remove", id, secret: p.secret });
      return `Juego ${id} quitado de MonPlays.`;
    }
    case "firebase.config": {
      const c = firebaseWebConfig(f);
      return `Proyecto de Firebase «${c.projectId}». Configuración web (pública, va en el código de la app):\n${JSON.stringify(c, null, 2)}\nConsola: https://console.firebase.google.com/project/${c.projectId}`;
    }
    case "firebase.docs": {
      const col = p.collection.replace(/^\/+|\/+$/g, "");
      if (!/^[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+\/[A-Za-z0-9_\-]+)*$/.test(col)) throw new ConnectorError("Escribe el nombre de la colección (letras, números, _ o -).");
      const r = await firestoreGet(f, `${col.split("/").map(enc).join("/")}?pageSize=20`);
      if (r.status === 403) throw new ConnectorError(`Las reglas de seguridad de Firebase no dejan leer «${col}» sin iniciar sesión, así que Mon IA no puede verla. Es lo normal y es más seguro.`);
      if (r.status >= 400) throw new ConnectorError(`Firebase: ${fsError(r.body) || `error ${r.status}`}`);
      const v = arr(r.body.documents);
      return v.length ? clip(v.map(d => `• ${s(d.name, 300).split("/").pop()} — ${s(JSON.stringify(Object.fromEntries(Object.entries(obj(d.fields)).map(([k, x]) => [k, fsValue(x)]))), 400)}`).join("\n") + (r.body.nextPageToken ? "\n(hay más documentos)" : "")) : `La colección «${col}» está vacía (o no existe).`;
    }
    case "gitlab.projects": {
      const v = arr(await http("https://gitlab.com/api/v4/projects?membership=true&order_by=last_activity_at&per_page=12", { headers: { "PRIVATE-TOKEN": f.token } }));
      return v.length ? clip(v.map(r => `• ${s(r.path_with_namespace, 120)} — ★${Number(r.star_count) || 0} — ${s(r.description, 160)}`).join("\n")) : "No tienes proyectos.";
    }
    case "gitlab.issues": {
      const v = arr(await http("https://gitlab.com/api/v4/issues?scope=assigned_to_me&state=opened&per_page=12", { headers: { "PRIVATE-TOKEN": f.token } }));
      return v.length ? clip(v.map(i => `• ${s(i.title, 160)} — ${s(i.web_url, 200)}`).join("\n")) : "No tienes issues abiertos asignados.";
    }
    case "linear.issues": {
      const r = obj(obj(obj(await http("https://api.linear.app/graphql", { headers: { Authorization: f.token }, body: JSON.stringify({ query: "{ viewer { assignedIssues(first: 15, filter: { completedAt: { null: true }, canceledAt: { null: true } }) { nodes { identifier title url state { name } dueDate } } } }" }) })).data).viewer);
      const v = arr(obj(r.assignedIssues).nodes);
      return v.length ? clip(v.map(i => `• ${s(i.identifier, 20)} ${s(i.title, 160)} — ${s(obj(i.state).name, 40)}${i.dueDate ? ` — vence ${s(i.dueDate, 10)}` : ""}`).join("\n")) : "No tienes tareas abiertas.";
    }
    case "figma.file": {
      const k = /(?:file|design|proto|board)\/([A-Za-z0-9]{10,40})/.exec(p.file)?.[1] ?? (/^[A-Za-z0-9]{10,40}$/.test(p.file) ? p.file : "");
      if (!k) throw new ConnectorError("Pega el enlace del archivo de Figma.");
      const [file, comments] = await Promise.all([http(`https://api.figma.com/v1/files/${k}?depth=2`, { headers: { "X-Figma-Token": f.token } }).then(obj), http(`https://api.figma.com/v1/files/${k}/comments`, { headers: { "X-Figma-Token": f.token } }).then(obj).catch(() => ({}))]);
      const pages = arr(obj(file.document).children);
      return clip(`Archivo «${s(file.name, 120)}» (modificado ${s(file.lastModified, 10)})\n${pages.map(pg => `• Página ${s(pg.name, 80)}: ${arr(pg.children).slice(0, 15).map(n => s(n.name, 50)).join(", ")}`).join("\n")}\nComentarios recientes:\n${arr(obj(comments).comments).slice(0, 8).map(cm => `• ${s(obj(cm.user).handle, 40)}: ${s(cm.message, 200)}`).join("\n") || "(ninguno)"}`);
    }
    case "notion.search": {
      const r = obj(await http("https://api.notion.com/v1/search", { headers: { ...bearer(f.token), "Notion-Version": "2022-06-28" }, body: JSON.stringify({ query: p.query ?? "", page_size: 8, sort: { direction: "descending", timestamp: "last_edited_time" } }) }));
      const v = arr(r.results);
      if (!v.length) return "No encontré páginas. Recuerda compartir las páginas con tu integración (menú «…» → Conexiones).";
      const title = (x: Record<string, unknown>) => { const props = obj(x.properties); for (const k of Object.keys(props)) { const t = obj(props[k]); if (t.type === "title") return arr(t.title).map(y => s(y.plain_text, 200)).join(""); } return arr(x.title).map(y => s(y.plain_text, 200)).join("") || "(sin título)"; };
      const first = v.find(x => x.object === "page");
      let excerpt = "";
      if (first) {
        const blocks = arr(obj(await http(`https://api.notion.com/v1/blocks/${enc(String(first.id))}/children?page_size=30`, { headers: { ...bearer(f.token), "Notion-Version": "2022-06-28" } }).catch(() => ({}))).results);
        excerpt = blocks.map(b => arr(obj(b[String(b.type)]).rich_text).map(t => s(t.plain_text, 500)).join("")).filter(Boolean).join("\n").slice(0, 2500);
      }
      return clip(`${v.map(x => `• ${title(x)} (${x.object === "database" ? "base de datos" : "página"}) — editado ${s(x.last_edited_time, 10)} — ${s(x.url, 200)}`).join("\n")}${excerpt ? `\n\nContenido de «${title(first!)}»:\n${excerpt}` : ""}`);
    }
    case "todoist.tasks": {
      const v = arr(await http(`https://api.todoist.com/rest/v2/tasks?filter=${enc(p.filter || "today | overdue")}`, { headers: bearer(f.token) }));
      return v.length ? clip(v.slice(0, 25).map(t => `• ${s(t.content, 200)}${obj(t.due).string ? ` — ${s(obj(t.due).string, 60)}` : ""}${Number(t.priority) >= 3 ? " (prioridad alta)" : ""}`).join("\n")) : "No hay tareas para ese filtro.";
    }
    case "todoist.add": {
      const t = obj(await http("https://api.todoist.com/rest/v2/tasks", { headers: bearer(f.token), body: JSON.stringify({ content: p.content, ...(p.due ? { due_string: p.due, due_lang: "es" } : {}) }) }));
      return `Tarea agregada: «${s(t.content, 200)}»${obj(t.due).string ? ` para ${s(obj(t.due).string, 60)}` : ""}.`;
    }
    case "trello.cards": {
      const auth = `key=${enc(f.key)}&token=${enc(f.token)}`;
      const v = arr(await http(`https://api.trello.com/1/members/me/cards?filter=open&fields=name,due,shortUrl,idBoard&${auth}`));
      const boards = arr(await http(`https://api.trello.com/1/members/me/boards?fields=name&${auth}`));
      const bn = new Map(boards.map(b => [String(b.id), s(b.name, 80)]));
      return v.length ? clip(v.slice(0, 20).map(cd => `• ${s(cd.name, 160)} — tablero ${bn.get(String(cd.idBoard)) ?? "?"}${cd.due ? ` — vence ${s(cd.due, 10)}` : ""} — ${s(cd.shortUrl, 100)}`).join("\n")) : `No tienes tarjetas asignadas. Tus tableros: ${[...bn.values()].join(", ") || "ninguno"}.`;
    }
    case "airtable.bases": {
      const v = arr(obj(await http("https://api.airtable.com/v0/meta/bases", { headers: bearer(f.token) })).bases);
      return v.length ? clip(v.map(b => `• ${s(b.name, 120)} — id ${s(b.id, 30)}`).join("\n")) : "El token no tiene bases.";
    }
    case "airtable.records": {
      if (!/^app[A-Za-z0-9]{10,20}$/.test(p.base)) throw new ConnectorError("El id de la base empieza con «app».");
      const r = obj(await http(`https://api.airtable.com/v0/${p.base}/${enc(p.table)}?maxRecords=15`, { headers: bearer(f.token) }));
      const v = arr(r.records);
      return v.length ? clip(v.map(x => `• ${Object.entries(obj(x.fields)).slice(0, 8).map(([k, val]) => `${s(k, 40)}: ${s(typeof val === "object" ? JSON.stringify(val) : val, 120)}`).join(" · ")}`).join("\n")) : "La tabla no tiene registros.";
    }
    case "asana.tasks": {
      const me = obj(obj(await http("https://app.asana.com/api/1.0/users/me?opt_fields=workspaces", { headers: bearer(f.token) })).data);
      const ws = arr(me.workspaces)[0];
      if (!ws) return "Tu cuenta de Asana no tiene espacios de trabajo.";
      const v = arr(obj(await http(`https://app.asana.com/api/1.0/tasks?assignee=me&workspace=${enc(String(ws.gid))}&completed_since=now&limit=20&opt_fields=name,due_on,permalink_url`, { headers: bearer(f.token) })).data);
      return v.length ? clip(v.map(t => `• ${s(t.name, 160)}${t.due_on ? ` — vence ${s(t.due_on, 10)}` : ""} — ${s(t.permalink_url, 200)}`).join("\n")) : "No tienes tareas pendientes.";
    }
    case "clickup.tasks": {
      const user = obj(obj(await http("https://api.clickup.com/api/v2/user", { headers: { Authorization: f.token } })).user);
      const teams = arr(obj(await http("https://api.clickup.com/api/v2/team", { headers: { Authorization: f.token } })).teams);
      if (!teams.length) return "Tu cuenta de ClickUp no tiene espacios de trabajo.";
      const v = arr(obj(await http(`https://api.clickup.com/api/v2/team/${enc(String(teams[0].id))}/task?assignees[]=${enc(String(user.id))}&include_closed=false&page=0`, { headers: { Authorization: f.token } })).tasks);
      return v.length ? clip(v.slice(0, 20).map(t => `• ${s(t.name, 160)} — ${s(obj(t.status).status, 40)}${t.due_date ? ` — vence ${new Date(Number(t.due_date)).toISOString().slice(0, 10)}` : ""}`).join("\n")) : "No tienes tareas abiertas.";
    }
    case "discord.post":
      await http(f.webhook, { body: JSON.stringify({ content: p.text, allowed_mentions: { parse: [] } }) });
      return "Mensaje publicado en Discord.";
    case "slack.post":
      await http(f.webhook, { body: JSON.stringify({ text: p.text }) });
      return "Mensaje publicado en Slack.";
    case "telegram.send":
      await http(`https://api.telegram.org/bot${f.token}/sendMessage`, { body: JSON.stringify({ chat_id: f.chat, text: p.text, disable_web_page_preview: true }) });
      return "Mensaje enviado a Telegram.";
    case "youtube.channel": {
      const ch = arr(obj(await http("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true", { headers: bearer(c.access) })).items)[0];
      if (!ch) return "Esta cuenta de Google no tiene canal de YouTube.";
      const st = obj(ch.statistics); const uploads = s(obj(obj(ch.contentDetails).relatedPlaylists).uploads, 60);
      const vids = uploads ? arr(obj(await http(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=6&playlistId=${enc(uploads)}`, { headers: bearer(c.access) }).catch(() => ({}))).items) : [];
      return clip(`Canal «${s(obj(ch.snippet).title, 120)}»: ${st.hiddenSubscriberCount ? "suscriptores ocultos" : `${Number(st.subscriberCount) || 0} suscriptores`}, ${Number(st.viewCount) || 0} vistas, ${Number(st.videoCount) || 0} videos.\nVideos recientes:\n${vids.map(v => `• ${s(obj(v.snippet).title, 150)} — ${s(obj(v.snippet).publishedAt, 10)}`).join("\n") || "(ninguno)"}`);
    }
    case "spotify.top": {
      const [now, tracks, artists] = await Promise.all([
        http("https://api.spotify.com/v1/me/player/currently-playing", { headers: bearer(c.access) }).catch(() => ({})).then(obj),
        http("https://api.spotify.com/v1/me/top/tracks?limit=8&time_range=short_term", { headers: bearer(c.access) }).then(obj),
        http("https://api.spotify.com/v1/me/top/artists?limit=6&time_range=short_term", { headers: bearer(c.access) }).then(obj)]);
      const item = obj(now.item);
      return clip(`${item.name ? `Sonando ahora: «${s(item.name, 120)}» de ${arr(item.artists).map(a => s(a.name, 60)).join(", ")}.\n` : ""}Canciones favoritas (últimas semanas):\n${arr(tracks.items).map(t => `• ${s(t.name, 120)} — ${arr(t.artists).map(a => s(a.name, 60)).join(", ")}`).join("\n") || "(sin datos)"}\nArtistas favoritos: ${arr(artists.items).map(a => s(a.name, 60)).join(", ") || "(sin datos)"}`);
    }
    case "weather.forecast": {
      const g = arr(obj(await http(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=${enc(p.city)}`)).results)[0];
      if (!g) return `No encontré la ciudad «${p.city}».`;
      const w = obj(await http(`https://api.open-meteo.com/v1/forecast?latitude=${Number(g.latitude)}&longitude=${Number(g.longitude)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&forecast_days=3&timezone=auto`));
      const cur = obj(w.current); const d = obj(w.daily);
      const days = arr((d.time as unknown[])?.map((t, i) => ({ t, max: (d.temperature_2m_max as number[])[i], min: (d.temperature_2m_min as number[])[i], rain: (d.precipitation_probability_max as number[])[i], code: (d.weather_code as number[])[i] })) as unknown);
      return `${s(g.name, 80)}, ${s(g.admin1 ?? "", 60)} ${s(g.country, 60)}: ahora ${cur.temperature_2m} °C (sensación ${cur.apparent_temperature} °C), ${weatherText(Number(cur.weather_code))}, humedad ${cur.relative_humidity_2m} %, viento ${cur.wind_speed_10m} km/h.\n${days.map(x => `• ${s(x.t, 10)}: ${x.min}–${x.max} °C, ${weatherText(Number(x.code))}, lluvia ${x.rain ?? 0} %`).join("\n")}`;
    }
    case "wikipedia.summary": {
      const sr = arr(obj(obj(await http(`https://es.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=${enc(p.query)}`)).query).search)[0];
      if (!sr) return `Wikipedia no tiene un artículo sobre «${p.query}».`;
      const sum = obj(await http(`https://es.wikipedia.org/api/rest_v1/page/summary/${enc(String(sr.title).replace(/ /g, "_"))}`));
      return clip(`${s(sum.title, 150)}: ${s(sum.extract, 2500)}\nFuente: ${s(obj(obj(sum.content_urls).desktop).page, 300)}`, 3000);
    }
    case "news.headlines": {
      const cc = /^[A-Za-z]{2}$/.test(p.country ?? "") ? p.country.toUpperCase() : "US";
      const url = p.query ? `https://news.google.com/rss/search?q=${enc(p.query)}&hl=es-419&gl=${cc}&ceid=${cc}:es-419` : `https://news.google.com/rss?hl=es-419&gl=${cc}&ceid=${cc}:es-419`;
      const xml = String(await http(url, { headers: { Accept: "application/rss+xml" } }));
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 10).map(m => {
        const tag = (t: string) => (new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(m[1])?.[1] ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").trim();
        return `• ${s(tag("title"), 200)} — ${s(tag("source"), 60)} — ${s(tag("pubDate"), 30)}\n  ${s(tag("link"), 300)}`;
      });
      return items.length ? clip(items.join("\n")) : "No encontré noticias.";
    }
    case "currency.rate": {
      const from = p.from.toUpperCase(); const to = p.to.toUpperCase();
      if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw new ConnectorError("Usa códigos de 3 letras, como USD, GTQ o EUR.");
      const r = obj(await http(`https://open.er-api.com/v6/latest/${from}`));
      const rate = Number(obj(r.rates)[to]);
      if (!rate) return `No tengo el tipo de cambio de ${from} a ${to}.`;
      const amount = Number(String(p.amount ?? "1").replace(/,/g, "")) || 1;
      return `1 ${from} = ${rate.toFixed(4)} ${to}. ${amount !== 1 ? `${amount} ${from} = ${(amount * rate).toFixed(2)} ${to}. ` : ""}(Actualizado: ${s(r.time_last_update_utc, 40)})`;
    }
    case "holidays.list": {
      const cc = p.country.toUpperCase(); const year = /^\d{4}$/.test(p.year ?? "") ? p.year : String(new Date().getFullYear());
      if (!/^[A-Z]{2}$/.test(cc)) throw new ConnectorError("Usa el código de 2 letras del país, como GT o MX.");
      const v = arr(await http(`https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`));
      const today = localIso(new Date());
      return v.length ? clip(v.map(h => `• ${s(h.date, 10)} — ${s(h.localName, 100)}${String(h.date) >= today ? "" : " (ya pasó)"}`).join("\n")) : "No tengo feriados de ese país.";
    }
    case "crypto.price": {
      const ids = p.coins.toLowerCase().split(/[,\s]+/).map(x => ({ btc: "bitcoin", eth: "ethereum", sol: "solana", doge: "dogecoin" } as Record<string, string>)[x] ?? x).filter(x => /^[a-z0-9-]{2,40}$/.test(x)).slice(0, 8);
      const cur = /^[a-z]{3,4}$/i.test(p.currency ?? "") ? p.currency.toLowerCase() : "usd";
      if (!ids.length) throw new ConnectorError("Escribe el nombre de la moneda, como bitcoin o ethereum.");
      const r = obj(await http(`https://api.coingecko.com/api/v3/simple/price?ids=${enc(ids.join(","))}&vs_currencies=${cur}&include_24hr_change=true`));
      const out = ids.filter(id => obj(r[id])[cur] !== undefined).map(id => `• ${id}: ${obj(r[id])[cur]} ${cur.toUpperCase()} (${Number(obj(r[id])[`${cur}_24h_change`] ?? 0).toFixed(2)} % en 24 h)`);
      return out.length ? out.join("\n") : "No encontré esas monedas.";
    }
  }
  throw new ConnectorError("Esa acción no existe.");
}

function weatherText(code: number): string {
  if (code === 0) return "despejado"; if (code <= 2) return "parcialmente nublado"; if (code === 3) return "nublado";
  if (code === 45 || code === 48) return "neblina"; if (code >= 51 && code <= 57) return "llovizna"; if (code >= 61 && code <= 67) return "lluvia";
  if (code >= 71 && code <= 77) return "nieve"; if (code >= 80 && code <= 82) return "chubascos"; if (code >= 95) return "tormenta"; return "variable";
}
/** Texto corto de lo que hará una acción que cambia algo (para la tarjeta de confirmación). */
export function describeWrite(def: ConnectorDef, actionId: string, p: Record<string, string>): string {
  switch (`${def.id}.${actionId}`) {
    case "gmail.send": return `Enviar a ${p.to} el correo «${p.subject}»: ${p.body.slice(0, 300)}`;
    case "gcalendar.create": return `Crear «${p.title}» el ${p.start.replace("T", " a las ")}${p.end ? ` hasta ${p.end.split("T")[1] ?? p.end}` : ""}`;
    case "moncom.publish": return `Publicar en Moncom el proyecto «${p.project}» (index.html de ${Math.max(1, Math.round((p.html ?? "").length / 1024))} KB): quedará en moncom-lake.vercel.app/s/${p.project}/`;
    case "github.create_issue": return `Abrir en ${p.repo} el issue «${p.title}»`;
    case "monplays.publish": return `${p.id ? `Actualizar en MonPlays el juego ${p.id}` : "Publicar en MonPlays un juego nuevo"} «${p.title || "Mi juego"}» (${Math.max(1, Math.round((p.html ?? "").length / 1024))} KB). Cualquiera con el enlace podrá jugarlo.`;
    case "monplays.remove": return `Quitar de MonPlays el juego ${p.id}`;
    case "monbase.delete_doc": return `Borrar de MonBase ${p.app} / ${p.collection} el documento «${p.id}»`;
    case "monbase.create_project": return `Crear en MonBase el proyecto «${p.name || p.id}» (id: ${p.id})${p.domain ? ` para ${p.domain}` : ""}`;
    case "monbase.set_doc": return `Guardar en MonBase ${p.app} / ${p.collection}${p.id ? ` el documento «${p.id}»` : " un documento nuevo"}: ${p.data.slice(0, 300)}`;
    case "todoist.add": return `Agregar la tarea «${p.content}»${p.due ? ` para ${p.due}` : ""}`;
    case "discord.post": case "slack.post": case "telegram.send": return `Publicar: «${p.text.slice(0, 300)}»`;
    default: return Object.entries(p).map(([k, v]) => `${k}: ${v.slice(0, 120)}`).join(" · ");
  }
}
