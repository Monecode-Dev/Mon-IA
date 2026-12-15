// Mon Games: lee la jugada que propone el modelo (JSON) y la limita a teclas, toques y esperas seguras.
const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter", "Escape", "Shift", ..."abcdefghijklmnopqrstuvwxyz0123456789".split("")]);
export function parseGameMove(raw: string): { comment: string; actions: { type: "key" | "click" | "wait"; key?: string; ms?: number; x?: number; y?: number }[] } {
  const m = /\{[\s\S]*\}/.exec(raw); let o: Record<string, unknown> = {};
  try { o = m ? JSON.parse(m[0]) : {}; } catch { o = {}; }
  const list = Array.isArray(o.acciones) ? o.acciones : Array.isArray(o.actions) ? o.actions : [];
  const actions = list.slice(0, 6).map((a: unknown) => {
    const x = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
    const t = String(x.tipo ?? x.type ?? "");
    const ms = Math.max(30, Math.min(1500, Math.round(Number(x.ms ?? 150)) || 150));
    if (t === "tecla" || t === "key") { const k = String(x.tecla ?? x.key ?? ""); const key = k === "Space" || k === "espacio" ? " " : k.length === 1 ? k.toLowerCase() : k; return GAME_KEYS.has(key) ? { type: "key" as const, key, ms } : null; }
    if (t === "toque" || t === "click") { const cx = Number(x.x), cy = Number(x.y); return Number.isFinite(cx) && Number.isFinite(cy) ? { type: "click" as const, x: Math.max(0, Math.min(1, cx)), y: Math.max(0, Math.min(1, cy)) } : null; }
    if (t === "esperar" || t === "wait") return { type: "wait" as const, ms };
    return null;
  }).filter((a): a is NonNullable<typeof a> => a !== null) as { type: "key" | "click" | "wait"; key?: string; ms?: number; x?: number; y?: number }[];
  return { comment: String(o.comentario ?? o.comment ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 220), actions };
}
