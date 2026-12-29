// Hace la voz humana fuera de la pantalla, para que la app no se trabe. Todo ocurre en el dispositivo: el texto no sale a internet.
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { VOICE_PACK, VOICE_SHA } from "./humanVoice";

const me = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown, move?: Transferable[]) => void };
ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { wasm: wasmUrl };
let ready: Promise<ort.InferenceSession> | null = null;
const load = (given?: ArrayBuffer) => (ready ??= (async () => {
  const url = VOICE_PACK.base + VOICE_PACK.files[0][0], store = await caches.open(VOICE_PACK.store).catch(() => null), r = given ? null : await store?.match(url); if (!given && !r) throw new Error("falta la voz");
  const model = new Uint8Array(given ?? await r!.arrayBuffer());
  // Llegó cortada o es otra: se borra para bajarla de nuevo.
  if ([...new Uint8Array(await crypto.subtle.digest("SHA-256", model))].map(b => b.toString(16).padStart(2, "0")).join("") !== VOICE_SHA) { await store?.delete(url); throw new Error("archivo dañado"); }
  return ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
})());
me.onmessage = async (e: MessageEvent<{ id: number; ids?: number[]; scales?: [number, number, number]; model?: ArrayBuffer }>) => {
  const { id, ids, scales, model } = e.data;
  try {
    const s = await load(model); if (!ids) { me.postMessage({ id }); return; } const began = performance.now();
    const out = await s.run({ input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]), input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]), scales: new ort.Tensor("float32", Float32Array.from(scales!), [3]) });
    const wave = Float32Array.from(Object.values(out)[0].data as Float32Array); me.postMessage({ id, wave, took: performance.now() - began }, [wave.buffer]);
  } catch (err) { ready = null; me.postMessage({ id, failed: String(err instanceof Error ? err.message : err) }); }
};
