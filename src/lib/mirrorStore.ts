// Codemon Mirror: todo se guarda en el propio navegador (IndexedDB), sin servidores ni cuotas de Firestore.
// Así los videos largos y los proyectos de código grandes no tienen el límite de ~1 MB de un documento en la nube.
// Almacenes: media (archivos de video, fotos y música como Blob), videos (proyectos del editor), code (proyectos de código).

const DB_NAME = "codemon-mirror";
const VERSION = 1;
export type StoreName = "media" | "videos" | "code";

let dbPromise: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("Este navegador no permite guardar archivos (IndexedDB). Prueba con Chrome, Edge o Safari actualizados.")); return; }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => { const db = req.result; for (const s of ["media", "videos", "code"]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(new Error("No se pudo abrir el almacenamiento del navegador. Si estás en modo incógnito, prueba en una ventana normal.")); };
  });
  return dbPromise;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode); const req = fn(tx.objectStore(store));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error?.name === "QuotaExceededError" ? new Error("El navegador se quedó sin espacio. Borra videos o proyectos que ya no uses.") : new Error("No se pudo guardar en el navegador."));
  }));
}

export const idbPut = (store: StoreName, key: string, value: unknown) => run<IDBValidKey>(store, "readwrite", s => s.put(value, key));
export const idbGet = <T>(store: StoreName, key: string) => run<T | undefined>(store, "readonly", s => s.get(key));
export const idbDel = (store: StoreName, key: string) => run<undefined>(store, "readwrite", s => s.delete(key));
export async function idbAll<T>(store: StoreName): Promise<T[]> { return run<T[]>(store, "readonly", s => s.getAll()); }

/** Pide al navegador que no borre los archivos de Mirror cuando le falte espacio, y dice cuánto queda. */
export async function storageInfo(): Promise<{ used: number; quota: number; persisted: boolean }> {
  const st = typeof navigator !== "undefined" ? navigator.storage : undefined;
  let persisted = false;
  try { persisted = (await st?.persisted?.()) ?? false; if (!persisted) persisted = (await st?.persist?.()) ?? false; } catch { /* no disponible */ }
  try { const e = await st?.estimate?.(); return { used: e?.usage ?? 0, quota: e?.quota ?? 0, persisted }; } catch { return { used: 0, quota: 0, persisted }; }
}
