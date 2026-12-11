// Respuestas predefinidas del soporte (se guardan en config/support → presets; solo el administrador las lee y cambia).
import { useEffect, useState } from "react";
import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export interface SupportPreset { id: string; label: string; text: string }
export const MAX_PRESETS = 30;

export const DEFAULT_PRESETS: SupportPreset[] = [
  { id: "hola", label: "Saludo", text: "Somos el soporte de Mon IA, ¿en qué le podemos ayudar?" },
  { id: "detalles", label: "Pedir detalles", text: "Gracias por avisarnos. ¿Nos puede contar qué estaba haciendo cuando salió el error y qué mensaje le apareció? Si puede, envíenos una captura de pantalla." },
  { id: "revisando", label: "Lo estamos revisando", text: "Ya estamos revisando lo que pasó. Le escribimos aquí mismo en cuanto esté resuelto." },
  { id: "reintentar", label: "Probar otra vez", text: "Ya lo arreglamos. ¿Puede intentarlo otra vez y nos dice si ahora funciona?" },
  { id: "compensacion", label: "Compensación", text: "Lamentamos el error. Le dimos tiempo extra de un plan como compensación; ya lo puede usar." },
  { id: "cierre", label: "Despedida", text: "Gracias por su paciencia. Si vuelve a pasar algo, toque «Llamar al Soporte» y le atendemos. Que tenga un excelente día." }
];

const clean = (x: unknown): SupportPreset[] | null => {
  if (!Array.isArray(x)) return null;
  return x.filter((p): p is SupportPreset => !!p && typeof p.id === "string" && typeof p.label === "string" && typeof p.text === "string")
    .slice(0, MAX_PRESETS);
};

/** Las respuestas predefinidas; si el administrador no ha guardado ninguna, las de siempre. */
export function useSupportPresets(): { presets: SupportPreset[]; loaded: boolean; custom: boolean } {
  const [state, setState] = useState<{ presets: SupportPreset[]; loaded: boolean; custom: boolean }>({ presets: DEFAULT_PRESETS, loaded: false, custom: false });
  useEffect(() => {
    if (!db) { setState(s => ({ ...s, loaded: true })); return; }
    return onSnapshot(doc(db, "config", "support"), s => {
      const p = clean(s.data()?.presets);
      setState({ presets: p ?? DEFAULT_PRESETS, loaded: true, custom: !!p });
    }, () => setState(s => ({ ...s, loaded: true })));
  }, []);
  return state;
}

export async function saveSupportPresets(presets: SupportPreset[]): Promise<void> {
  if (!db) throw new Error("Firebase no está configurado.");
  const list = presets.map(p => ({ id: p.id, label: p.label.trim().slice(0, 40), text: p.text.trim().slice(0, 1500) })).filter(p => p.label && p.text).slice(0, MAX_PRESETS);
  await setDoc(doc(db, "config", "support"), { presets: list, updatedAt: serverTimestamp() }, { merge: true });
}
