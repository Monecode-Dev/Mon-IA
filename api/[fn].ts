// Servidor de Mon IA en Vercel: POST /api/<acción>. Verifica la sesión de Firebase y ejecuta la acción.
// Respuesta normal: { result } o { error: { code, message, details } }.
// Con «Accept: application/x-ndjson» (chat) envía líneas { chunk } mientras la IA escribe y al final { result } o { error }.
import type { IncomingMessage, ServerResponse } from "node:http";
import { getAuth } from "firebase-admin/auth";
import * as handlers from "../server/handlers.js";
import { HttpsError, type CallableRequest, type Handler } from "../server/shim.js";
import { PUB_CHUNK, parseRange } from "../server/pubs.js";
import { devicePlain, type DeviceReply } from "../server/deviceai.js";

const table = handlers as unknown as Record<string, Handler>;
const MAX_BODY = 4400 * 1024; // permite un video, una foto o una canción de referencia (~3 MB) en Mon Videos y Mon Música

async function readJson(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body !== undefined) return typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body as Record<string, unknown>) ?? {};
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > MAX_BODY) throw new HttpsError("invalid-argument", "La solicitud es demasiado grande."); }
  return raw ? JSON.parse(raw) : {};
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}
// Freno contra ráfagas: si una misma IP manda demasiadas solicitudes en un minuto (en esta instancia), se frena un momento.
const FLOOD_LIMIT = 600; const FLOOD_SITE_LIMIT = 30;
/** Páginas que preguntan desde su servidor: toda su gente comparte unas pocas conexiones. Su cupo diario sigue valiendo. */
const SERVER_SITES: Record<string, number> = { "https://yaquedo-app.vercel.app": 240, "https://liceo-sarapiqui-oficial.vercel.app": 240 };
const flood = new Map<string, { at: number; n: number }>();
function tooMany(key: string, limit: number): boolean {
  const now = Date.now(); const e = flood.get(key);
  if (!e || now - e.at > 60_000) { if (flood.size > 20_000) flood.clear(); flood.set(key, { at: now, n: 1 }); return false; }
  e.n++; return e.n > limit;
}
function sendPlain(res: ServerResponse, status: number, text: string) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Length", String(Buffer.byteLength(text)));
  res.end(text);
}
const errorBody = (e: HttpsError) => ({ error: { code: e.code, message: e.message, details: e.details ?? null } });

// Quien no es administrador nunca ve nombres de proveedores ni de claves: para el público todo es «modelos Mon».
const VENDOR = /\b(google veo|veo ?\d|runway|fal(\.ai)?|gemini|omni flash|lyria|openai|chatgpt|gpt-?\d|anthropic|claude|groq|whisper|cerebras|openrouter|mistral|cloudflare|workers ai|hugging ?face|pollinations|llama|qwen|deepseek|flux|stable diffusion|sdxl|kling|minimax|elevenlabs|suno|nvidia|together|proveedor(es)?|api)\b|clave del |clave de la |\b[A-Z][A-Z0-9_]{2,}_(KEY|TOKEN|ID|SECRET)\b/i;
const GENERIC: Partial<Record<string, string>> = {
  "failed-precondition": "Esta función no está disponible en este momento. El equipo de Mon IA ya lo está revisando.",
  "resource-exhausted": "Los modelos Mon están muy ocupados ahora. Inténtalo de nuevo en un momento.",
  unavailable: "Los modelos Mon no respondieron ahora. Inténtalo de nuevo en un momento."
};
function publicError(e: HttpsError, admin: boolean): HttpsError {
  if (admin) return e;
  const d = e.details && typeof e.details === "object" ? { ...(e.details as Record<string, unknown>) } : e.details;
  if (d && typeof d === "object") {
    const rec = d as Record<string, unknown>;
    if (Array.isArray(rec.skipped)) { if (rec.skipped.some(x => /^cloudflare/i.test(String(x)))) rec.area = "pics"; delete rec.skipped; }
    for (const k of ["model", "provider", "detail", "error"]) if (typeof rec[k] === "string" && VENDOR.test(rec[k] as string)) delete rec[k];
  }
  const message = VENDOR.test(e.message) ? GENERIC[e.code] ?? "No se pudo completar. Inténtalo de nuevo en un momento." : e.message;
  return new HttpsError(e.code, message, d);
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const name = new URL(req.url ?? "/", "http://localhost").pathname.split("/").filter(Boolean).pop() ?? "";
  // Manifiesto de una app publicada (para poder instalarla). Es la única ruta GET.
  if (req.method === "GET" && name === "appManifest") {
    const id = new URL(req.url ?? "/", "http://localhost").searchParams.get("id") ?? "";
    try {
      const m = await handlers.appManifest(id);
      if (!m) return send(res, 404, { error: "not-found" });
      res.statusCode = 200; res.setHeader("Content-Type", "application/manifest+json; charset=utf-8"); res.setHeader("Cache-Control", "public, max-age=300");
      return res.end(JSON.stringify(m));
    } catch (e) { console.error("appManifest", e); return send(res, 500, { error: "internal" }); }
  }
  if (req.method === "GET" && name === "appIcon") {
    const q = new URL(req.url ?? "/", "http://localhost").searchParams;
    try {
      const png = await handlers.appIcon(q.get("id") ?? "", q.get("k") ?? "192");
      if (!png) { res.statusCode = 302; res.setHeader("Location", "/icons/icon-192.png"); return res.end(); }
      res.statusCode = 200; res.setHeader("Content-Type", "image/png"); res.setHeader("Cache-Control", "public, max-age=86400"); res.setHeader("X-Content-Type-Options", "nosniff");
      return res.end(png);
    } catch (e) { console.error("appIcon", e); return send(res, 500, { error: "internal" }); }
  }
  if (req.method === "GET" && (name === "libraryImage" || name === "knowledgeImage")) {
    const id = new URL(req.url ?? "/", "http://localhost").searchParams.get("id") ?? "";
    try {
      const img = name === "libraryImage" ? await handlers.libraryImage(id) : await handlers.knowledgeImage(id);
      if (!img) return send(res, 404, { error: "not-found" });
      res.statusCode = 200; res.setHeader("Content-Type", img.type); res.setHeader("Cache-Control", "public, max-age=31536000, immutable"); res.setHeader("X-Content-Type-Options", "nosniff");
      return res.end(img.body);
    } catch (e) { console.error(name, e); return send(res, 500, { error: "internal" }); }
  }
  // Cron diario de Vercel: corre las rutinas de Mon Duet de todas las personas. Solo con el secreto CRON_SECRET.
  if (req.method === "GET" && name === "cronRoutines") {
    const secret = process.env.CRON_SECRET ?? "";
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: "unauthorized" });
    try { return send(res, 200, { ran: await handlers.runAllRoutines(Date.now()) }); }
    catch (e) { console.error("cronRoutines", e); return send(res, 500, { error: "internal" }); }
  }
  // Vuelta de «Conectar» (OAuth): guarda la conexión y regresa a Conectores.
  if (req.method === "GET" && name === "connectorCallback") {
    let to = "/?tab=connectors&conector=error";
    try { to = await handlers.connectorCallback(new URL(req.url ?? "/", "http://localhost").searchParams); }
    catch (e) { console.error("connectorCallback", e instanceof Error ? e.message : e); }
    res.statusCode = 302; res.setHeader("Location", to); res.setHeader("Cache-Control", "no-store"); res.setHeader("Referrer-Policy", "no-referrer");
    return res.end();
  }
  if (req.method === "GET" && name === "mediaFile") {
    const id = new URL(req.url ?? "/", "http://localhost").searchParams.get("id") ?? "";
    try {
      const r = await handlers.mediaFile(id);
      if (!r || !r.body) return send(res, 404, { error: "not-found" });
      res.statusCode = 200; res.setHeader("Content-Type", r.headers.get("content-type") ?? "video/mp4"); res.setHeader("Cache-Control", "private, max-age=3600"); res.setHeader("X-Content-Type-Options", "nosniff");
      const len = r.headers.get("content-length"); if (len) res.setHeader("Content-Length", len);
      const reader = r.body.getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)); }
      return res.end();
    } catch (e) { console.error("mediaFile", e); if (!res.headersSent) return send(res, 500, { error: "internal" }); return res.end(); }
  }
  // Archivo publicado en «Publicaciones» (video o imagen). Admite «Range» (los iPhone lo piden para reproducir videos).
  if ((req.method === "GET" || req.method === "HEAD") && name === "pubFile") {
    const q = new URL(req.url ?? "/", "http://localhost").searchParams; const id = q.get("id") ?? "";
    try {
      const m = await handlers.pubFileMeta(id, q.get("t") === "1");
      if (!m) return send(res, 404, { error: "not-found" });
      res.setHeader("Content-Type", m.type); res.setHeader("X-Content-Type-Options", "nosniff");
      // Las vistas previas se guardan en la red de Vercel; los archivos completos solo en el navegador (por los pedidos «Range»).
      res.setHeader("Cache-Control", m.thumb ? "public, max-age=86400, s-maxage=2592000" : "private, max-age=86400");
      if (q.get("dl") === "1") res.setHeader("Content-Disposition", `attachment; filename="mon-${id.slice(0, 8)}.${m.type.includes("mp4") ? "mp4" : m.type.includes("webm") ? "webm" : m.type.includes("png") ? "png" : "jpg"}"`);
      if (m.thumb) { res.statusCode = 200; res.setHeader("Content-Length", String(m.thumb.length)); return res.end(req.method === "HEAD" ? undefined : m.thumb); }
      res.setHeader("Accept-Ranges", "bytes");
      const CH = PUB_CHUNK; let a = 0; let b = m.size - 1;
      const range = req.headers.range ? parseRange(req.headers.range, m.size) : null;
      if (req.headers.range && !range) { res.statusCode = 416; res.setHeader("Content-Range", `bytes */${m.size}`); return res.end(); }
      if (range) { [a, b] = range; b = Math.min(b, (Math.floor(a / CH) + 2) * CH - 1, m.size - 1); res.statusCode = 206; res.setHeader("Content-Range", `bytes ${a}-${b}/${m.size}`); }
      else res.statusCode = 200;
      res.setHeader("Content-Length", String(b - a + 1));
      if (req.method === "HEAD") return res.end();
      for (let n = Math.floor(a / CH); n <= Math.floor(b / CH); n++) {
        const buf = await handlers.pubChunk(id, n);
        if (!buf) throw new Error("falta un trozo");
        const s0 = n * CH; res.write(buf.subarray(Math.max(0, a - s0), Math.min(buf.length, b - s0 + 1)));
      }
      return res.end();
    } catch (e) { console.error("pubFile", e); if (!res.headersSent) return send(res, 500, { error: "internal" }); return res.end(); }
  }
  // «IA en tu página web»: el widget llama desde otro dominio. El servidor decide si ese dominio está aprobado.
  const crossSite = name === "siteAI" || name === "siteAiInfo";
  const origin = typeof req.headers.origin === "string" ? req.headers.origin.slice(0, 300) : "";
  if (crossSite && origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
  if (crossSite && req.method === "OPTIONS") {
    res.statusCode = 204; res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS"); res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept"); res.setHeader("Access-Control-Max-Age", "600");
    return res.end();
  }
  // «Mon IA en Arduino»: la placa llama sin navegador. Con «Accept: text/plain» recibe texto simple fácil de leer en C++.
  const device = name === "deviceAI";
  const plain = device && (req.headers.accept ?? "").includes("text/plain");
  if (req.method !== "POST") return send(res, 405, errorBody(new HttpsError("invalid-argument", "Usa POST.")));
  const fn = Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined;
  if (typeof fn !== "function" || name === "appManifest" || name === "appIcon" || name === "libraryImage" || name === "knowledgeImage" || name === "mediaFile" || name === "connectorCallback" || name === "pubFileMeta" || name === "pubChunk" || name === "runAllRoutines") return send(res, 404, errorBody(new HttpsError("not-found", "Acción desconocida.")));

  let request: CallableRequest;
  try {
    const body = await readJson(req);
    let auth: CallableRequest["auth"] = null;
    const header = req.headers.authorization ?? "";
    if (header.startsWith("Bearer ") && !crossSite) {
      try {
        const token = await getAuth().verifyIdToken(header.slice(7));
        auth = { uid: token.uid, token: token as unknown as Record<string, unknown> };
      } catch { throw new HttpsError("unauthenticated", "Tu sesión venció. Vuelve a iniciar sesión."); }
    }
    const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.socket?.remoteAddress || "";
    if (ip && (tooMany(`a:${ip}`, FLOOD_LIMIT) || ((crossSite || device) && tooMany(`s:${ip}`, Object.prototype.hasOwnProperty.call(SERVER_SITES, origin) ? SERVER_SITES[origin] : FLOOD_SITE_LIMIT))))
      throw new HttpsError("resource-exhausted", "Vas muy rápido. Espera un momento y vuelve a intentarlo.", { kind: "rate_limited" });
    let data: Record<string, unknown> = (body?.data ?? {}) as Record<string, unknown>;
    if (device) {
      // Una placa manda el cuerpo sin «data» y puede poner la clave en la cabecera X-Mon-Key.
      data = (body?.data && typeof body.data === "object" ? body.data : body ?? {}) as Record<string, unknown>;
      const headerKey = req.headers["x-mon-key"];
      if (typeof headerKey === "string" && !data.key) data = { ...data, key: headerKey.trim() };
    }
    request = { auth, data, ip, origin };
  } catch (e) {
    const err = e instanceof HttpsError ? e : new HttpsError("invalid-argument", "Solicitud inválida.");
    if (plain) return sendPlain(res, err.httpStatus, `ERROR: ${err.message}\n`);
    return send(res, err.httpStatus, errorBody(err));
  }

  const streaming = (req.headers.accept ?? "").includes("application/x-ndjson");
  if (streaming) {
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    res.flushHeaders?.();
  }
  try {
    const result = await fn(request, streaming ? { sendChunk: chunk => res.write(JSON.stringify({ chunk }) + "\n") } : undefined);
    if (plain) return sendPlain(res, 200, devicePlain(result as DeviceReply));
    if (streaming) { res.end(JSON.stringify({ result: result ?? null }) + "\n"); return; }
    send(res, 200, { result: result ?? null });
  } catch (e) {
    if (!(e instanceof HttpsError)) console.error(`Error en ${name}`, e);
    const err = publicError(e instanceof HttpsError ? e : new HttpsError("internal", "Ocurrió un error interno. Inténtalo de nuevo."), request.auth?.token.admin === true);
    if (streaming) { res.end(JSON.stringify(errorBody(err)) + "\n"); return; }
    if (plain) return sendPlain(res, err.httpStatus, `ERROR: ${err.message}\n`);
    send(res, err.httpStatus, errorBody(err));
  }
}
