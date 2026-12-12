// Tras publicar una versión nueva, una pestaña que quedó abierta pide archivos (assets/*.js) que ya no existen.
// Cuando eso pasa, recargamos una sola vez para traer la versión nueva en lugar de mostrar el error.
const KEY = "mon-ia-chunk-reload";

export function isChunkError(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e);
  return /dynamically imported module|Importing a module script failed|error loading dynamically|Loading chunk|Unable to preload CSS/i.test(m);
}

/** Recarga la página si no lo hicimos hace poco. Devuelve false si ya se intentó (para no entrar en un bucle). */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* sin sessionStorage: recargamos igual */ }
  location.reload();
  return true;
}

/** import() que se recupera solo si el archivo es de una versión anterior. */
export async function freshImport<T>(load: () => Promise<T>): Promise<T> {
  try { return await load(); }
  catch (e) {
    if (!isChunkError(e)) throw e;
    try { return await load(); } catch { /* sigue: versión vieja */ }
    if (reloadForNewVersion()) return new Promise<T>(() => undefined); // la página se está recargando
    throw new Error("Mon IA se actualizó. Recarga la página para descargar el archivo.");
  }
}
