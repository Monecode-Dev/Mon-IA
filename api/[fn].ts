// Servidor de Mon IA en Vercel: POST /api/<acción>. Verifica la sesión de Firebase y ejecuta la acción.
// Respuesta normal: { result } o { error: { code, message, details } }.
// Con «Accept: application/x-ndjson» (chat) envía líneas { chunk } mientras la IA escribe y al final { result } o { error }.
import type { IncomingMessage, ServerResponse } from "node:http";
import { getAuth } from "firebase-admin/auth";
import * as handlers from "../server/handlers.js";
import { HttpsError, type CallableRequest, type Handler } from "../server/shim.js";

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
  if (req.method !== "POST") return send(res, 405, errorBody(new HttpsError("invalid-argument", "Usa POST.")));
  const fn = Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined;
  if (typeof fn !== "function" || name === "appManifest" || name === "appIcon" || name === "libraryImage" || name === "knowledgeImage" || name === "mediaFile") return send(res, 404, errorBody(new HttpsError("not-found", "Acción desconocida.")));

  let request: CallableRequest;
  try {
    const body = await readJson(req);
    let auth: CallableRequest["auth"] = null;
    const header = req.headers.authorization ?? "";
    if (header.startsWith("Bearer ")) {
      try {
        const token = await getAuth().verifyIdToken(header.slice(7));
        auth = { uid: token.uid, token: token as unknown as Record<string, unknown> };
      } catch { throw new HttpsError("unauthenticated", "Tu sesión venció. Vuelve a iniciar sesión."); }
    }
    const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.socket?.remoteAddress || "";
    request = { auth, data: body?.data ?? {}, ip };
  } catch (e) {
    const err = e instanceof HttpsError ? e : new HttpsError("invalid-argument", "Solicitud inválida.");
    return send(res, err.httpStatus, errorBody(err));
  }

  const streaming = (req.headers.accept ?? "").includes("application/x-ndjson");
  if (streaming) {
    res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
    res.flushHeaders?.();
  }
  try {
    const result = await fn(request, streaming ? { sendChunk: chunk => res.write(JSON.stringify({ chunk }) + "\n") } : undefined);
    if (streaming) { res.end(JSON.stringify({ result: result ?? null }) + "\n"); return; }
    send(res, 200, { result: result ?? null });
  } catch (e) {
    if (!(e instanceof HttpsError)) console.error(`Error en ${name}`, e);
    const err = publicError(e instanceof HttpsError ? e : new HttpsError("internal", "Ocurrió un error interno. Inténtalo de nuevo."), request.auth?.token.admin === true);
    if (streaming) { res.end(JSON.stringify(errorBody(err)) + "\n"); return; }
    send(res, err.httpStatus, errorBody(err));
  }
}
