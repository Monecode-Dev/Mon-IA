import { ORDER } from "./plans";

// «Otros Modelos»: van debajo de los modelos Mon en el selector. Copia de server/otherModels.ts (el servidor decide el acceso).
export interface OtherModelInfo { id: string; plan: (typeof ORDER)[number]; info: string }
export const OTHER_MODELS: OtherModelInfo[] = [
  { id: "Gemini Liryia", plan: "free", info: "Gemini 3.8 Flash de Google, rápido" },
  { id: "Gemini Hydrogen", plan: "free", info: "Gemini 4 Hydrogen de Google" },
  { id: "GPT-OSS 120B", plan: "pro", info: "Modelo abierto de OpenAI (de ChatGPT)" },
  { id: "Gemini Helium", plan: "max", info: "El Gemini más nuevo de Google" },
  { id: "Nemotron 3 Ultra", plan: "max", info: "Modelo grande de NVIDIA que razona" },
  { id: "GLM 5.3", plan: "max", info: "Modelo de Z.ai para tareas largas" }
];
export const isOtherModel = (m: string) => OTHER_MODELS.some(o => o.id === m);
export function otherModelsForPlan(plan: string): string[] {
  const i = Math.max(ORDER.indexOf(plan as (typeof ORDER)[number]), 0);
  return OTHER_MODELS.filter(o => ORDER.indexOf(o.plan) <= i).map(o => o.id);
}
