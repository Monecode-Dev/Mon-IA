import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Paquetes separados para que el navegador descargue y guarde en caché cada parte por su cuenta.
function chunkFor(id: string): string | undefined {
  if (!id.includes("node_modules")) return undefined;
  if (/[\\/]@?firebase[\\/](auth|app-check)/.test(id)) return "firebase-auth";
  if (/[\\/]@?firebase[\\/](firestore|webchannel-wrapper)/.test(id)) return "firebase-firestore";
  if (/[\\/]@?firebase[\\/]/.test(id) || /[\\/](idb|tslib)[\\/]/.test(id)) return "firebase-core";
  if (/[\\/](react-markdown|remark-|micromark|mdast-|hast-|unified|unist-|vfile|property-information|decode-named|character-entities|html-url-attributes|space-separated|comma-separated|zwitch|longest-streak|markdown-table|ccount|bail|trough|devlop|estree-util|style-to)/.test(id)) return "markdown";
  if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react";
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  // En desarrollo, /api va al servidor local (npm run dev:api). En Vercel, /api es la función de la carpeta api/.
  server: { proxy: { "/api": "http://127.0.0.1:3001" } },
  build: { target: "es2022", rollupOptions: { output: { manualChunks: chunkFor } } }
});
