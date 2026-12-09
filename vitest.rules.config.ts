import { defineConfig } from "vitest/config";
// fileParallelism: false → los ficheros comparten el mismo emulador; en serie no se ven los datos de los demás a medias.
export default defineConfig({ test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 20000, fileParallelism: false } });
