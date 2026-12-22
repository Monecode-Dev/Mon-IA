// Codemon Mirror: la IA de todas sus partes pasa por /api/appAI con un modelo del plan de la persona.
// Cada petición gasta 1 mensaje del plan; no usa proveedores de pago extra.
import { useMemo, useState } from "react";
import { streamCall } from "../../lib/api";
import { appAiModels } from "../../lib/appAi";
import { ALL_MODELS, modelsForPlan } from "../../lib/plans";

export type AiMsg = { role: "user" | "assistant"; content: string };

export async function askMirror(o: { model: string; system: string; messages: AiMsg[]; maxTokens?: number; onText?: (t: string) => void; signal?: AbortSignal }): Promise<string> {
  let acc = "";
  const r = await streamCall<{ text: string }>("appAI", { model: o.model, appName: "Codemon Mirror", system: o.system.slice(0, 4000), messages: o.messages.slice(-30), maxTokens: o.maxTokens ?? 2048 },
    d => { acc += d; o.onText?.(acc); }, o.signal);
  return r.text || acc;
}

/** Modelos que puede usar Mirror con el plan actual, y el elegido (se recuerda en este navegador). */
export function useMirrorModel(plan: string, key = "mirror-model"): [string[], string, (m: string) => void] {
  const models = useMemo(() => appAiModels(modelsForPlan(plan)), [plan, ALL_MODELS.length]);
  const [chosen, setChosen] = useState(() => localStorage.getItem(key) || "");
  const model = models.includes(chosen) ? chosen : models[0] ?? "";
  const set = (m: string) => { setChosen(m); try { localStorage.setItem(key, m); } catch { /* sin almacenamiento */ } };
  return [models, model, set];
}
