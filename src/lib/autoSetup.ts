// «Configurar todo por mí»: elige el mejor modelo GRATIS que cabe en este equipo o teléfono.
// Solo modelos con licencia Apache-2.0 (se pueden usar y ofrecer sin pagar). Nada de tarjetas ni cuentas.
export interface ComputerModel { tag: string; name: string; sizeMB: number; minRamGB: number; license: string; note: string }
/** Tamaños aproximados de Ollama (cuantización por defecto). El tamaño real lo informa Ollama al descargar. */
export const COMPUTER_MODELS: ComputerModel[] = [
  { tag: "qwen2.5:7b", name: "Qwen2.5 7B", sizeMB: 4700, minRamGB: 10, license: "Apache-2.0", note: "El más capaz: para equipos con 10 GB de RAM libres o más." },
  { tag: "qwen2.5:1.5b", name: "Qwen2.5 1.5B", sizeMB: 990, minRamGB: 4, license: "Apache-2.0", note: "Equilibrado: rápido y bastante bueno en español." },
  { tag: "qwen2.5:0.5b", name: "Qwen2.5 0.5B", sizeMB: 400, minRamGB: 2, license: "Apache-2.0", note: "Muy ligero: para equipos modestos." }
];
const GB = 1024 ** 3, MB = 1024 ** 2;

/** El modelo más grande que cabe en la RAM libre y en el disco (con 30 % de margen). Sin datos de RAM: el más ligero. */
export function pickComputerModel(freeRamBytes?: number | null, freeStorageBytes?: number | null): ComputerModel | null {
  const fitsDisk = (m: ComputerModel) => freeStorageBytes == null || freeStorageBytes >= m.sizeMB * 1.3 * MB;
  const viable = COMPUTER_MODELS.filter(fitsDisk);
  if (!viable.length) return null;
  if (freeRamBytes == null) return viable[viable.length - 1];
  return viable.find(m => freeRamBytes >= m.minRamGB * GB) ?? viable[viable.length - 1];
}

/** Modelo de teléfono (corre dentro del navegador). 0.5B por defecto (más rápido); 1.5B solo con 8 GB o más y tarjeta gráfica (sin ella tarda minutos). */
export function pickPhoneModel(s: { wasm: boolean; webgpu?: boolean; ramGB: number | null; freeMB: number | null }, models: { id: string; sizeMB: number; minRamGB: number }[]): string | null {
  if (!s.wasm) return null;
  const small = models.find(m => m.id === "qwen2.5-0.5b") ?? models[0]; const big = models.find(m => m.id === "qwen2.5-1.5b");
  const fits = (m?: { sizeMB: number }) => !!m && (s.freeMB == null || s.freeMB >= m.sizeMB * 1.1);
  if (big && s.webgpu !== false && fits(big) && s.ramGB != null && s.ramGB >= Math.max(8, big.minRamGB)) return big.id;
  return fits(small) ? small.id : null;
}

export type StepState = "wait" | "run" | "ok" | "fail" | "skip";
export interface SetupStep { id: string; label: string; state: StepState; note?: string }
export const initialSteps = (ids: [string, string][]): SetupStep[] => ids.map(([id, label]) => ({ id, label, state: "wait" }));
