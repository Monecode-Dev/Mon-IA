// Mínimon: conejito chibi en pixel art (original de Mon IA). Cambia de pelaje, lleva un accesorio y se mueve según
// lo que está haciendo: descansa (parpadea), trabaja (da saltitos con chispitas), pregunta (globo con «?»),
// termina (estrellita) o se cansa (ojitos tristes). Respeta «reducir movimiento».
import type { CSSProperties } from "react";
import type { MinimonAccessory } from "../lib/minimons";

export type MinimonMood = "idle" | "work" | "ask" | "ready" | "sad" | "sleep";

// K borde · F pelaje · f sombra · w pancita · I oreja por dentro · E/e ojos · p mejillas · n nariz · a/z patitas
const MAP = [
  ".....KK......KK.....",
  "....KFFK....KFFK....",
  "....KFIK....KIFK....",
  "....KFIK....KIFK....",
  "....KFIK....KIFK....",
  "....KFFKKKKKKFFK....",
  "...KFFFFFFFFFFFFK...",
  "..KFFFFFFFFFFFFFFK..",
  "..KFFeEFFFFFFeEFFK..",
  ".KFFFEEFFFFFFEEFFFK.",
  ".KFpFFFFFnnFFFFFpFK.",
  ".KFFFFFFFKKFFFFFFFK.",
  "..KfFFFFFFFFFFFFfK..",
  "...KKFFFFFFFFFFKK...",
  "...KFFFwwwwwwFFFK...",
  "..KFaFwwwwwwwwFzFK..",
  "..KFFFwwwwwwwwFFFK..",
  "..KfFFFwwwwwwFFFfK..",
  "...KKffKKKKKKffKK...",
  "....KKK......KKK...."
];
type Px = [number, number, string];
type Part = "earL" | "earR" | "eyes" | "eyeBase" | "body";

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
const FIXED: Record<string, string> = { K: "#1d2235", I: "#ffb3c8", E: "#1d2235", e: "#ffffff", p: "#ffc2d4", n: "#ff8fb1" };

function sprite(fur: string) {
  const dark = /^#[0-9a-f]{6}$/i.test(fur) && parseInt(fur.slice(1, 3), 16) + parseInt(fur.slice(3, 5), 16) + parseInt(fur.slice(5, 7), 16) < 300;
  const col: Record<string, string> = { ...FIXED, F: fur, a: fur, z: fur, f: shade(fur, -0.16), w: shade(fur, dark ? 0.35 : 0.55), ...(dark ? { K: "#0b0d16" } : {}) };
  const parts: Record<Part, Px[]> = { earL: [], earR: [], eyes: [], eyeBase: [], body: [] };
  MAP.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === ".") return;
    const part: Part = c === "E" || c === "e" ? "eyes" : y <= 4 ? (x < 10 ? "earL" : "earR") : "body";
    parts[part].push([x, y, col[c] ?? "#f0f"]);
    if (part === "eyes") parts.eyeBase.push([x, y, fur]);
  }));
  return parts;
}
// Accesorios: píxeles encima del conejito.
const ACC: Record<Exclude<MinimonAccessory, "ninguno">, Px[]> = {
  lazo: [[13, 4, "#ff5c93"], [14, 4, "#ff5c93"], [16, 4, "#ff5c93"], [17, 4, "#ff5c93"], [13, 5, "#ff5c93"], [14, 5, "#ff86ad"], [15, 5, "#c2185b"], [16, 5, "#ff86ad"], [17, 5, "#ff5c93"], [13, 6, "#ff5c93"], [14, 6, "#ff5c93"], [16, 6, "#ff5c93"], [17, 6, "#ff5c93"]],
  lentes: [[4, 7, "#8a5a2b"], [4, 10, "#8a5a2b"], [5, 7, "#8a5a2b"], [5, 10, "#8a5a2b"], [6, 7, "#8a5a2b"], [6, 10, "#8a5a2b"], [7, 7, "#8a5a2b"], [7, 10, "#8a5a2b"], [4, 8, "#8a5a2b"], [4, 9, "#8a5a2b"], [7, 8, "#8a5a2b"], [7, 9, "#8a5a2b"], [12, 7, "#8a5a2b"], [12, 10, "#8a5a2b"], [13, 7, "#8a5a2b"], [13, 10, "#8a5a2b"], [14, 7, "#8a5a2b"], [14, 10, "#8a5a2b"], [15, 7, "#8a5a2b"], [15, 10, "#8a5a2b"], [12, 8, "#8a5a2b"], [12, 9, "#8a5a2b"], [15, 8, "#8a5a2b"], [15, 9, "#8a5a2b"], [8, 8, "#8a5a2b"], [9, 8, "#8a5a2b"], [10, 8, "#8a5a2b"], [11, 8, "#8a5a2b"]],
  bufanda: [...Array.from({ length: 12 }, (_, i): Px => [4 + i, 13, i % 3 === 0 ? "#ffd23f" : "#ef4f5f"]), [13, 14, "#ef4f5f"], [14, 14, "#ef4f5f"], [13, 15, "#ffd23f"], [14, 15, "#ef4f5f"], [14, 16, "#ef4f5f"]],
  flor: [[4, 0, "#ff8fc6"], [6, 0, "#ff8fc6"], [5, 1, "#ffd23f"], [4, 2, "#ff8fc6"], [6, 2, "#ff8fc6"], [5, 0, "#ffb3d9"], [4, 1, "#ffb3d9"], [6, 1, "#ffb3d9"], [5, 2, "#ffb3d9"]],
  gorro: [[9, 1, "#ffffff"], [10, 1, "#ffffff"], [8, 2, "#4f7cff"], [9, 2, "#4f7cff"], [10, 2, "#4f7cff"], [11, 2, "#4f7cff"], [8, 3, "#3b62d9"], [9, 3, "#4f7cff"], [10, 3, "#4f7cff"], [11, 3, "#3b62d9"],
    [7, 4, "#4f7cff"], [8, 4, "#4f7cff"], [9, 4, "#4f7cff"], [10, 4, "#4f7cff"], [11, 4, "#4f7cff"], [12, 4, "#4f7cff"], [7, 5, "#d6e2ff"], [8, 5, "#d6e2ff"], [9, 5, "#d6e2ff"], [10, 5, "#d6e2ff"], [11, 5, "#d6e2ff"], [12, 5, "#d6e2ff"]],
  audifonos: [[5, 5, "#7c5cff"], [6, 5, "#7c5cff"], [7, 5, "#7c5cff"], [12, 5, "#7c5cff"], [13, 5, "#7c5cff"], [14, 5, "#7c5cff"], [7, 4, "#7c5cff"], [8, 4, "#7c5cff"], [9, 4, "#7c5cff"], [10, 4, "#7c5cff"], [11, 4, "#7c5cff"], [12, 4, "#7c5cff"],
    [4, 6, "#7c5cff"], [15, 6, "#7c5cff"], [0, 8, "#5b3fd9"], [1, 8, "#7c5cff"], [0, 9, "#5b3fd9"], [1, 9, "#7c5cff"], [0, 10, "#5b3fd9"], [1, 10, "#7c5cff"], [18, 8, "#7c5cff"], [19, 8, "#5b3fd9"], [18, 9, "#7c5cff"], [19, 9, "#5b3fd9"], [18, 10, "#7c5cff"], [19, 10, "#5b3fd9"]]
};
// Ojitos cerrados (dormido o terminado contento) y tristes.
const CLOSED: Px[] = [[5, 9, "#1d2235"], [6, 9, "#1d2235"], [13, 9, "#1d2235"], [14, 9, "#1d2235"]];
const SAD: Px[] = [[5, 8, "#1d2235"], [6, 9, "#1d2235"], [5, 9, "#1d2235"], [14, 8, "#1d2235"], [13, 9, "#1d2235"], [14, 9, "#1d2235"]];

const cache = new Map<string, Record<Part, Px[]>>();
export default function MinimonSprite({ fur, accessory, mood = "idle", size = 56, title, delay = 0 }: { fur: string; accessory: MinimonAccessory; mood?: MinimonMood; size?: number; title?: string; delay?: number }) {
  let s = cache.get(fur); if (!s) { s = sprite(fur); cache.set(fur, s); }
  const r = (p: Px[]) => p.map(([x, y, c], i) => <rect key={i} x={x} y={y} width={1.03} height={1.03} fill={c}/>);
  const eyesOpen = mood !== "sleep" && mood !== "ready" && mood !== "sad";
  const style = { ["--mm-delay" as string]: `${delay}ms` } as CSSProperties;
  return <svg className={`minimon mm-${mood}`} style={style} viewBox="-2 -6 24 28" width={size} height={size * 28 / 24} shapeRendering="crispEdges"
    role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
    <ellipse className="mm-shadow" cx="10" cy="20.6" rx="6.5" ry="1.1" fill="rgba(0,0,0,.18)"/>
    <g className="mm-body">
      <g className="mm-earL">{r(s.earL)}</g><g className="mm-earR">{r(s.earR)}</g>
      {r(s.body)}
      {eyesOpen ? <g className="mm-eyes">{r(s.eyes)}</g> : <>{r(s.eyeBase)}{r(mood === "sad" ? SAD : CLOSED)}</>}
      {accessory !== "ninguno" && r(ACC[accessory])}
    </g>
    {mood === "work" && <g className="mm-spark">{r([[18, -2, "#ffd23f"], [19, -3, "#ffd23f"], [17, -3, "#ffd23f"], [18, -4, "#ffd23f"], [1, -1, "#7fe3ff"], [0, -2, "#7fe3ff"], [2, -2, "#7fe3ff"]])}</g>}
    {mood === "ask" && <g className="mm-bubble">{r([[15, -6, "#ffffff"], [16, -6, "#ffffff"], [17, -6, "#ffffff"], [18, -6, "#ffffff"], [14, -5, "#ffffff"], [19, -5, "#ffffff"], [14, -4, "#ffffff"], [19, -4, "#ffffff"], [15, -3, "#ffffff"], [16, -3, "#ffffff"], [17, -3, "#ffffff"], [18, -3, "#ffffff"], [15, -2, "#ffffff"],
      [16, -5, "#7c5cff"], [17, -5, "#7c5cff"], [17, -4, "#7c5cff"], [16, -4, "#ffffff"], [15, -5, "#ffffff"], [18, -5, "#ffffff"], [15, -4, "#ffffff"], [18, -4, "#ffffff"]])}</g>}
    {mood === "ready" && <g className="mm-star">{r([[17, -4, "#ffd23f"], [16, -3, "#ffd23f"], [17, -3, "#fff2a8"], [18, -3, "#ffd23f"], [17, -2, "#ffd23f"]])}</g>}
    {mood === "sleep" && <g className="mm-zz">{r([[16, -3, "#9aa6c4"], [17, -3, "#9aa6c4"], [17, -2, "#9aa6c4"], [16, -1, "#9aa6c4"], [17, -1, "#9aa6c4"]])}</g>}
  </svg>;
}
