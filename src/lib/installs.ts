// Instalar el motor Ollama desde Mon IA, a través de MonLocal (que pide permiso en una ventana de Windows).
import { MON_LOCAL_URL } from "./monLocal";

export interface InstallResult { ok: boolean; note: string; /** MonLocal es anterior a la 0.7.0 o no es Windows. */ unsupported?: boolean }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function installOllama(onNote: (s: string) => void, wait = 3000): Promise<InstallResult> {
  onNote("Acepta la ventana de MonLocal para instalar Ollama");
  const r = await fetch(`${MON_LOCAL_URL}/engine/install`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }), cache: "no-store" }).catch(() => null);
  if (!r) return { ok: false, note: "MonLocal dejó de responder" };
  const d = await r.json().catch(() => ({})) as { error?: string; code?: string };
  if (!r.ok) return { ok: false, unsupported: r.status === 404 || r.status === 501, note: r.status === 404 ? "Ollama no está instalado (actualiza MonLocal para instalarlo desde aquí)" : d.error || "no se pudo instalar Ollama" };
  const t0 = Date.now();
  while (Date.now() - t0 < 45 * 60_000) {
    const s = await fetch(`${MON_LOCAL_URL}/engine/install`, { cache: "no-store" }).then(x => x.json()).catch(() => null) as { state?: string; error?: string } | null;
    if (s?.state === "done") return { ok: true, note: "Ollama instalado" };
    if (s?.state === "failed") return { ok: false, note: s.error || "no se pudo instalar Ollama" };
    onNote(`Instalando Ollama… ${Math.floor((Date.now() - t0) / 60_000)} min`);
    await sleep(wait);
  }
  return { ok: false, note: "la instalación tardó demasiado; revisa la ventana de MonLocal" };
}
