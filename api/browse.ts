// Mon Navegador: función aparte para que Chromium (≈70 MB) viaje solo aquí y no frene al resto de la app.
// La acción es la misma de /api/<acción> («browse» en server/handlers.ts); aquí solo se conecta Chromium.
import type { IncomingMessage, ServerResponse } from "node:http";
import { ChromeDriver, registerChrome } from "../server/browserChrome.js";
import handler from "./[fn].js";

registerChrome();

export default async function browse(req: IncomingMessage, res: ServerResponse) {
  // Prueba de arranque de Chromium: SOLO en vistas previas (protegidas por Vercel), nunca en producción.
  if (req.method === "GET" && process.env.VERCEL_ENV === "preview" && (req.url ?? "").includes("probe=1")) {
    const t0 = Date.now(); res.setHeader("Content-Type", "application/json; charset=utf-8");
    try {
      const d = await ChromeDriver.create();
      await d.open("https://example.com/");
      const s = await d.snapshot(); const shot = await d.screenshot();
      await d.close();
      return res.end(JSON.stringify({ ok: true, ms: Date.now() - t0, title: s.title, elements: s.elements.length, shotBytes: shot ? Math.round(shot.length * 0.75) : 0 }));
    } catch (e) { res.statusCode = 500; return res.end(JSON.stringify({ ok: false, ms: Date.now() - t0, error: (e as Error).message })); }
  }
  return handler(req, res);
}
