import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";
import type { Game, GameStatus } from "./types";

export const STATUS_LABEL: Record<GameStatus, string> = { released: "Disponible", beta: "Beta", in_dev: "En desarrollo" };

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
export function safeUrl(v: unknown): string {
  const s = text(v, 500);
  try { const u = new URL(s); return u.protocol === "https:" ? u.toString() : ""; } catch { return ""; }
}
export function splitList(v: string, max = 6): string[] {
  return [...new Set(v.split(",").map(x => text(x, 30)).filter(Boolean))].slice(0, max);
}

/** Igual que en el servidor: datos de Firestore → Game válido (o null). */
export function toGame(id: string, raw: Record<string, unknown>): Game | null {
  const title = text(raw.title, 80);
  if (!title) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.map(x => text(x, 30)).filter(Boolean).slice(0, 6) : []);
  const status: GameStatus = raw.status === "beta" ? "beta" : raw.status === "in_dev" ? "in_dev" : "released";
  return {
    id, title, tagline: text(raw.tagline, 140), description: text(raw.description, 600), genres: list(raw.genres), platforms: list(raw.platforms),
    players: text(raw.players, 40), ageRating: text(raw.ageRating, 40), duration: text(raw.duration, 60), status,
    playUrl: safeUrl(raw.playUrl), coverUrl: safeUrl(raw.coverUrl), featured: raw.featured === true, published: raw.published === true,
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 999
  };
}
export function sortGames(games: Game[]): Game[] {
  return [...games].sort((a, b) => Number(b.featured) - Number(a.featured) || a.order - b.order || a.title.localeCompare(b.title, "es"));
}

/** Escucha el catálogo. Los usuarios solo pueden leer los publicados (reglas); el admin lo ve todo. */
export function useGames(includeDrafts = false) {
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!db) { setLoading(false); return; }
    const col = collection(db, "games");
    return onSnapshot(includeDrafts ? col : query(col, where("published", "==", true)), s => {
      setGames(sortGames(s.docs.map(d => toGame(d.id, d.data())).filter((g): g is Game => g !== null)));
      setLoading(false); setError("");
    }, () => { setLoading(false); setError("No se pudo cargar el catálogo de juegos."); });
  }, [includeDrafts]);
  return { games, loading, error };
}
