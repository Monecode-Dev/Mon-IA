// Igual que server/knowledge.ts (categorías y estados de la enciclopedia).
export const CATEGORIES = [
  "Personajes", "Familias", "Relaciones", "Poderes", "Habilidades", "Transformaciones", "Clanes", "Organizaciones", "Maestros",
  "Especies", "Monstruos", "Rangos y jerarquías", "Historia", "Temporadas", "Acontecimientos", "Lugares", "Artefactos",
  "Cosmología", "Universos", "Multiversos", "Cosmoversos", "Reglas", "Otros"
];
export const STATUSES = [
  { id: "canon", name: "Canon", desc: "Confirmado por el propietario" },
  { id: "teoria", name: "Teoría", desc: "Interpretación todavía no oficial" },
  { id: "pendiente", name: "Pendiente", desc: "Información incompleta o desconocida" },
  { id: "archivado", name: "Archivado", desc: "Antiguo; se guarda por historial" }
] as const;
export type KStatus = (typeof STATUSES)[number]["id"];
export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s-]/g, " ").trim().replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 60);
}
