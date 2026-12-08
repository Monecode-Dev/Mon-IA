// Servidor local para desarrollo: npm run dev:api (lo mismo que /api en Vercel, en el puerto 3001).
// Vite (npm run dev) le reenvía las llamadas a /api. Lee las variables del archivo .env.local.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
if (process.env.VITE_USE_EMULATORS === "true") {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
}
const { default: handler } = await import("../api/[fn].js");
const port = Number(process.env.API_PORT ?? 3001);
createServer((req, res) => { void handler(req, res); }).listen(port, "127.0.0.1", () => console.log(`API de Mon IA en http://127.0.0.1:${port}/api`));
