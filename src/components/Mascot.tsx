import { useEffect, useMemo, useState } from "react";

// Mascotas de Mon Code y Mon Pics: conejitos en pixel art, sin ropa, con borde oscuro suave y animados.
// El pelaje cambia con Configuración → Personalización (blanco, beige o chocolate) mediante variables CSS.
// Cada letra es un píxel: K borde · F/f/H pelaje · I oreja · E/e ojos · p mejillas · n nariz · a/z patitas ·
// L lentes · S camisa · T corbata · U/W taza y café (Mon Duet) · B/b/G portátil · c lienzo (se pinta solo) · d caballete · r pincel · X punta del pincel · Y/M manchas de pintura.
const CODE = ["....KKK..........KKK....", "...KFFFK........KFFFK...", "...KFIFK........KFIFK...", "...KFIFK........KFIFK...", "...KFIFK........KFIFK...", "...KFIFfK......KfFIFK...", "....KFIfK......KfIFK....", "....KFFfKKKKKKKKfFFK....", "..KKFFFFFFFFFFFFFFFFKK..", ".KFFFFFFFFFFFFFFFFFFFFK.", ".KFFFeEFFFFFFFFFFeEFFFK.", "KFFFFEEFFFFFFFFFFEEFFFFK", "KFpFFEEFFFFnnFFFFEEFFpFK", "KFFFFFFFFFKFFKFFFFFFFFFK", ".KfFFFFFFFFKKFFFFFFFFfK.", "..KKfFFFFFFFFFFFFFFfKK..", "...KFFFFFFFFFFFFFFFFK...", "..KFFKaaKHHHHHHKzzKFFK..", ".KFFFKKKKKKKKKKKKKKFFFK.", ".KFFFKBBBBBBBBBBBBKFFFK.", ".KfFFKBBBBBGGBBBBBKFFfK.", ".KfFKKBBBBGBBGBBBBKKFfK.", "KffFKKbbbbbbbbbbbbKKFffK", ".KKKKKKKKKKKKKKKKKKKKKK."];
const PICS = ["..............KKK..........KKK....", ".............KFFFK........KFFFK...", ".............KFIFK........KFIFK...", ".............KFIFK........KFIFK...", ".............KFIFK........KFIFK...", ".............KFIFfK......KfFIFK...", "KKKKKKKKKK....KFIfKKKKK..KfIFK....", "KccccccccK....KFFKKBBBBKKKfFFK....", "KccccccccK..KKFFKBBBBBBBBKFFFFKK..", "KccccccccK.KFFFFFKKKKKKKKFFFFFFFK.", "KccccccccK.KFFFeEFFFYFFFFFFeEFFFK.", "KccccccccKKFFFFEEFFFFFFFFFFEEFFFFK", "KccccccccKKFpFMEEFFFFnnFFFFEEFFpFK", "KccccccccKKFFFFFFFFFKFFKFFFFFFFFFK", "KccccccccKXKfFFFFFFFFKKFFFFFFFFfG.", "KKKKKKKKKKrrKKfFFFFFFFFFFFFFFfKK..", ".d......d...rrFFMFFFFFFFBFFFFFK...", ".d......d...KFrrKFFHHHHHHFYFFFFK..", "d........d.KFFFKaKHHHHHHHHFGFFFFK.", "d........d.KFFFFFFMHHHHHHHFFFFFFK.", "d........d.KfFFKKFFHBHHHHFFMKFFfK.", "d........d.KfFKFFKFFFFFFFFKFFKFfK.", "d........dKffFKFFKFFFFFFFFKFFKFffK", "...........KKKKKKKKKKKKKKKKKKKKKK."];
const STICKYS = [".......KKK..........KKK.......", ".q....KFFFK........KFFFK......", "qqq...KFIFK........KFIFK...w.w", ".q....KFIFK........BBIFK...www", "......KFIFK........BBIFK....w.", "......KFIFfK......KfFIFK......", ".......KFIfK......KfIFK.......", ".......KFFfKKKKKKKKfFFK.......", ".....KKFFFFFFFFFFFFFFFFKK.....", "....KFFFFFFFFFFFFFFFFFFFFK....", "....KFFFeEFFFFFFFFFFeEFFFK....", "...KFFFFEEFFFFFFFFFFEEFFFFK...", "...KFpFGEEFFFFnnFFFFEEFFpFK.u.", "...KFFFFFFFFFKFFKFFFFFFFFFKuuu", "....KfFFFFFFFFKKFFFFFFFFfK..u.", ".....KKfFFFFFFFFFFFFFFGKK.....", "......KFFFFFFFFFFFFFFFFK......", ".....KFFFFFYHHHHHHFFFFFFK.....", "....KFFFFFYYYHHHHMHMFFFFFK....", "....KFFFFFFYHHHHHMMMFFFFFK....", "....KfFFKKFFHHHHHHMFKKFFfK....", "....KfFKFFKFFFFFFFFKFFKFfK....", "...KffFKFFKFFFFFFFFKFFKFffK...", "....KKKKKKKKKKKKKKKKKKKKKK...."];
const DUET = ["....KKK..........KKK.............", "...KFFFK........KFFFK............", "...KFIFK........KFIFK............", "...KFIFK........KFIFK............", "...KFIFK........KFIFK............", "...KFIFfK......KfFIFK............", "....KFIfK......KfIFK.............", "....KFFfKKKKKKKKfFFK.............", "..KKFFFFFFFFFFFFFFFFKK...........", ".KFFLLLLFFFFFFFFLLLLFFK..........", ".KFFLeELLLLLLLLLLeELFFK..........", "KFFFLEELFFFFFFFFLEELFFFK.........", "KFpFLEELFFFnnFFFLEELFpFK..3..3...", "KFFFLLLLFFKFFKFFLLLLFFFK...2..2..", ".KfFFFFFFFFKKFFFFFFFFfK...1..1...", "..KKfFFFFFFFFFFFFFFfKK...........", "...KFFFFFFSTTSFFFFFFK....KKKKKK..", "..KFFFFFFSSTTSSFFFFFFK...KWWWWK..", ".KFFFFFFSSTTTTSSFFFFFFK..KUUUUKKK", ".KFFFFFFSSTTTTSSFFFFFFK..KUvvUK.K", ".KfFFKKFFSSTTSSFFKKFFfK..KUUUUKKK", ".KfFKFFKFFFFFFFFKFFKFfK..KUUUUK..", "KffFKFFKFFFFFFFFKFFKFffK..KKKK...", ".KKKKKKKKKKKKKKKKKKKKKK.........."];
const CHAT = ["....KKK..........KKK..............", "...KFFFK........KFFFK.............", "...KFIFK........KFIFK.............", "...KFIFK........KFIFK....KKKKKKKK.", "...KFIFK........KFIFK...KOOOOOOOOK", "...KFIFfK......KfFIFK...KOO1O2O3OK", "....KFIfK......KfIFK....KOOOOOOOOK", "....KFFfKKKKKKKKfFFK.....KOKKKKKK.", "..KKFFFFFFFFFFFFFFFFKK...KK.......", ".KFFFFFFFFFFFFFFFFFFFFK...........", ".KFFFeEFFFFFFFFFFeEFFFK...........", "KFFFFEEFFFFFFFFFFEEFFFFK..........", "KFpFFEEFFFFnnFFFFEEFFpFK.qqq.www..", "KFFFFFFFFFKFFKFFFFFFFFFK.qkq.wvw..", ".KfFFFFFFFFKKFFFFFFFFfK..qqq.vvv..", "..KKfFFFFFFFFFFFFFFfKK............", "...KFFFFFFFFFFFFFFFFK.......u.u...", "..KFFFFFFHHHHHHFFFFFFK.....u...u..", ".KFFFFFFHHHHHHHHFFFFFFK.....u.u...", ".KFFFFFFHHHHHHHHFFFFFFK...........", ".KfFFKKFFHHHHHHFFKKFFfK...........", ".KfFKFFKFFFFFFFFKFFKFfK...........", "KffFKFFKFFFFFFFFKFFKFffK..........", ".KKKKKKKKKKKKKKKKKKKKKK..........."];
// Mon Videos: productor de cine con boina, claqueta (A/x/o) y cámara (V carretes, 1 luz de grabación).
// Mon Música: audífonos (P diadema, Q almohadillas), teclado y notas que flotan.
// Mon 3D: casco de obra, cubos (t/Y/y, N/B/b, g/G/h, s/M/m) y un circuito con luces (1, 2, 3).
const VIDEO = ["....KKK..........KKK.................", "...KFFFK........KFFFK.....KKK..KKK...", "...KFIFK........KFIFK....KVVVKKVVVK..", "...KFIFK........KFIFK....KVKVKKVKVK..", "...KFIFK..KKKK..KFIFK....KVVVKKVVVK..", "...KFIFfKKRRRRKKfFIFK.....KKKKKKK....", "....KFIfKRRRRRRKfIFK....KKAAAAAAAKK..", "....KFFfRRRRRRRRfFFK....K1AAAAAAAKBK.", "..KKFFFFFFFFFFFFFFFFKK..KAAoAAAAAKBK.", ".KFFFFFFFFFFFFFFFFFFFFK.KAAAAAAAAKK..", ".KFFFeEFFFFFFFFFFeEFFFK.KKKKKKKKKK...", "KFFFFEEFFFFFFFFFFEEFFFFK...K..K......", "KFpFFEEFFFFnnFFFFEEFFpFK..K....K.....", "KFFFFFFFFFKFFKFFFFFFFFFK.............", ".KfFFFFFFFFKKFFFFFFFFfK..............", "..KKfFFFFFFFFFFFFFFfKK...............", "...KFFFFFFFFFFFFFFFFK................", "..KFFKaaKKKKKKKKzzKFFK...............", ".KFFFKxoxoxoxoxoKFFFK................", ".KFFFKAAAAAAAAAAKFFFK................", ".KfFFKAooAoooAAAKFFfK................", ".KfFKKAAAAAAooAAKKFfK................", "KffFKKAAAAAAAAAAKKFffK...............", ".KKKKKKKKKKKKKKKKKKKKK..............."];
const MUSIC = ["....KKK..........KKK..............", "...KFFFK........KFFFK........qq...", "...KFIFK........KFIFK........q.q..", "...KFIFK........KFIFK........q..q.", "...KFIFK........KFIFK........q....", "...KFIFfK......KfFIFK......qqq....", "....KFIfK......KfIFK......qqqq....", "....KFFfPPPPPPPPfFFK.......qq.....", "..PPFFFFFFFFFFFFFFFFPP............", ".PFFFFFFFFFFFFFFFFFFFFP...........", "KQFFFeEFFFFFFFFFFeEFFFQK...wwwwww.", "QQFFFEEFFFFFFFFFFEEFFFQQ...w....w.", "QQpFFEEFFFFnnFFFFEEFFpQQ...w....w.", "KQFFFFFFFFKFFKFFFFFFFFQK.www..www.", ".KfFFFFFFFFKKFFFFFFFFfK..www..www.", "..KKfFFFFFFFFFFFFFFfKK............", "...KFFFFFFFFFFFFFFFFK.............", "..KFFKaaKHHHHHHKzzKFFK........uu..", ".KFFFKKKKKKKKKKKKKFFFK........u.u.", ".KFFFKOkOkOOkOkOkOKFFFK.....uuu...", ".KfFFKOkOkOOkOkOkOKFFfK.....uuu...", ".KfFKKOOOOOOOOOOOOKKFfK...........", "KffFKKAAAAAAAAAAAAKKFffK..........", ".KKKKKKKKKKKKKKKKKKKKKK..........."];
const BUILD = ["....KKK..........KKK.....................", "...KFFFK........KFFFK....................", "...KFIFK........KFIFK....................", "...KFIFK........KFIFK........KKKKKK......", "...KFIFK..KKKK..KFIFK........KssssK......", "...KFIFfKKYYYYKKfFIFK........KMMMmK......", "....KFIfKYYYYYYKfIFK.........KMMMmK......", "....KFFKttttttttKFFK.........KKKKKK......", "..KKFFFFFFFFFFFFFFFFKK...................", ".KFFFFFFFFFFFFFFFFFFFFK..................", ".KFFFeEFFFFFFFFFFeEFFFK..................", "KFFFFEEFFFFFFFFFFEEFFFFK.................", "KFpFFEEFFFFnnFFFFEEFFpFK.................", "KFFFFFFFFFKFFKFFFFFFFFFK..KKKKKK.........", ".KfFFFFFFFFKKFFFFFFFFfK...KggggK.........", "..KKfFFFFFFFFFFFFFFfKK....KGGGhK.........", "...KFFFFFFFFFFFFFFFFK.....KGGGhK.........", "..KFFKaaKHHHHHHKzzKFFK....KKKKKK.........", ".KFFFFFFKKKKKKKKFFFFFK...KKKKKK..........", ".KFFFFFFKttttttKFFFFFK...KNNNNKKKKKKKKKK.", ".KfFFKKFKYYYYYyKFKKFFfK..KBBBbKKh1hkkh2K.", ".KfFKFFKKYYYYYyKKFFKFfK..KBBBbKKhhhkkhhK.", "KffFKFFKKKKKKKKKKFFKFffK.KKKKKKKh3hhhhhK.", ".KKKKKKKKKKKKKKKKKKKKKK........KKKKKKKKK."];

const FIXED: Record<string, string> = {
  K: "#101a2e", I: "#7fe3b5", E: "#0e1830", e: "#ffffff", p: "#ffc2d4", n: "#ff8fb1",
  B: "#3b9cff", b: "#1f6fd6", G: "#34d399", d: "#b07a4a", r: "#b07a4a", Y: "#ffd23f", M: "#ff6fae", c: "#fbfaf5",
  q: "#ffd23f", w: "#ff6fae", u: "#34d399", O: "#ffffff", "1": "#3b9cff", "2": "#3b9cff", "3": "#3b9cff", k: "#101a2e", v: "#34d399",
  L: "#1b2540", S: "#f4f6ff", T: "#7c5cff", U: "#eef2ff", W: "#8a5a35",
  A: "#2b3352", x: "#101a2e", o: "#ffffff", R: "#ff5a5f", V: "#9aa6c4", P: "#7c5cff", Q: "#ff6fae",
  t: "#ffe680", y: "#d9a514", N: "#8fd0ff", g: "#86efac", h: "#0f8f63", s: "#ffb3d1", m: "#c2417e"
};
export type MascotKind = "code" | "pics" | "stickys" | "chat" | "duet" | "video" | "music" | "build";
type Kind = MascotKind;
/** Colores que cambian según el conejito (en el chat los iconos son documento blanco e imagen azul). */
const KIND_COLORS: Partial<Record<Kind, Record<string, string>>> = { chat: { q: "#ffffff", w: "#3b9cff" }, duet: { "1": "#cfd8ea", "2": "#cfd8ea", "3": "#cfd8ea", v: "#7c5cff" },
  video: { "1": "#ff3b4e" }, build: { "1": "#ff5a5f", "2": "#ffd23f", "3": "#34d399" } };
const FUR: Record<string, string> = { F: "var(--fur)", a: "var(--fur)", z: "var(--fur)", f: "var(--fur-shade)", H: "var(--fur-light)" };
const PAINT = ["#ff6fae", "#ffd23f", "#34d399", "#3b9cff", "#a78bfa", "#ff8a3d", "#22d3ee", "#f43f5e"];

type Part = "earL" | "earR" | "eyes" | "pawL" | "pawR" | "logo" | "brush" | "tip" | "fq" | "fw" | "fu" | "d1" | "d2" | "d3" | "clap" | "base";
interface Px { x: number; y: number; c: string }
function build(map: string[], kind: Kind) {
  const off = kind === "pics" ? 10 : kind === "stickys" ? 3 : 0;
  const parts: Record<Part, Px[]> = { earL: [], earR: [], eyes: [], pawL: [], pawR: [], logo: [], brush: [], tip: [], fq: [], fw: [], fu: [], d1: [], d2: [], d3: [], clap: [], base: [] };
  const hat = kind === "video" || kind === "build";
  const canvas: { x: number; y: number }[] = [];
  map.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    if (ch === "c") { canvas.push({ x, y }); return; }
    const c = FUR[ch] ?? KIND_COLORS[kind]?.[ch] ?? FIXED[ch] ?? "#f0f";
    const bx = x - off;
    const part: Part = ch === "q" ? "fq" : ch === "w" ? "fw" : ch === "u" ? "fu" : ch === "1" ? "d1" : ch === "2" ? "d2" : ch === "3" ? "d3"
      : ch === "E" || ch === "e" ? "eyes" : ch === "a" ? "pawL" : ch === "z" ? "pawR"
      : ch === "r" ? "brush" : ch === "X" ? "tip" : kind === "code" && ch === "G" ? "logo"
      : kind === "video" && y === 18 && (ch === "x" || ch === "o") ? "clap"
      : kind === "build" && x >= 29 && y <= 8 ? "fq"
      : hat && y >= 4 && x >= 8 && x <= 15 ? "base"
      : y <= 7 && "FfIK".includes(ch) && bx >= 0 && bx <= 23 && (bx <= 8 || bx >= 15) ? (bx <= 8 ? "earL" : "earR") : "base";
    parts[part].push({ x, y, c });
  }));
  return { parts, canvas, w: map[0].length, h: map.length };
}
const SPRITES = { code: build(CODE, "code"), pics: build(PICS, "pics"), stickys: build(STICKYS, "stickys"), chat: build(CHAT, "chat"), duet: build(DUET, "duet"), video: build(VIDEO, "video"), music: build(MUSIC, "music"), build: build(BUILD, "build") };
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Lienzo que el conejito pinta al azar, píxel a píxel; al llenarse, empieza otro cuadro. */
function usePainting(cells: number, active: boolean, fast: boolean) {
  const [colors, setColors] = useState<(string | null)[]>(() => Array(cells).fill(null));
  const [tip, setTip] = useState(PAINT[0]);
  useEffect(() => {
    if (!active || !cells || reduced()) return;
    let full = 0;
    const t = setInterval(() => {
      setColors(prev => {
        const empty = prev.map((c, i) => (c ? -1 : i)).filter(i => i >= 0);
        if (!empty.length) { if (++full > 4) { full = 0; return Array(cells).fill(null); } return prev; }
        const i = empty[Math.floor(Math.random() * empty.length)];
        // Pinta por manchas: a veces repite el color de un vecino para que parezca un cuadro.
        const near = [prev[i - 1], prev[i + 1], prev[i - 8], prev[i + 8]].filter(Boolean) as string[];
        const color = near.length && Math.random() < 0.55 ? near[Math.floor(Math.random() * near.length)] : PAINT[Math.floor(Math.random() * PAINT.length)];
        setTip(color);
        const next = prev.slice(); next[i] = color; return next;
      });
    }, fast ? 140 : 520);
    return () => clearInterval(t);
  }, [cells, active, fast]);
  return { colors, tip };
}

/** Conejito animado: «code», «pics», «stickys», «chat», «duet» (oficinista con lentes, corbata y café), «video» (productor de cine), «music» (músico) o «build» (constructor de Mon 3D). busy: trabaja más rápido. still: sin animación (menús). */
export default function Mascot({ kind, size = 72, busy = false, title, still = false }: { kind: Kind; size?: number; busy?: boolean; title?: string; still?: boolean }) {
  const s = SPRITES[kind];
  const { colors, tip } = usePainting(s.canvas.length, kind === "pics" && !still, busy);
  const g = (name: Part, fill?: string) => s.parts[name].map((d, i) => <rect key={i} x={d.x} y={d.y} width={1.02} height={1.02} fill={fill ?? d.c}/>);
  const canvas = useMemo(() => s.canvas, [s]);
  return <svg className={`mascot mascot-${kind}${busy ? " busy" : ""}${still ? " still" : ""}`} viewBox={`-1 -1 ${s.w + 2} ${s.h + 2}`} width={size * (s.w + 2) / 26} height={size * (s.h + 2) / 26}
    shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
    {canvas.map((c, i) => <rect key={`c${i}`} className={colors[i] ? "m-paint" : undefined} x={c.x} y={c.y} width={1.02} height={1.02} fill={colors[i] ?? FIXED.c}/>)}
    <g className="m-body">
      <g className="m-earL">{g("earL")}</g><g className="m-earR">{g("earR")}</g>
      {g("base")}
      <g className="m-eyes">{g("eyes")}</g>
      <g className="m-logo">{g("logo")}</g>
      <g className="m-pawL">{g("pawL")}</g><g className="m-pawR">{g("pawR")}</g>
      <g className="m-brush">{g("brush")}{g("tip", tip)}</g>
      <g className="m-clap">{g("clap")}</g>
      <g className="m-dot m-d1">{g("d1")}</g><g className="m-dot m-d2">{g("d2")}</g><g className="m-dot m-d3">{g("d3")}</g>
    </g>
    <g className="m-float m-fq">{g("fq")}</g><g className="m-float m-fw">{g("fw")}</g><g className="m-float m-fu">{g("fu")}</g>
  </svg>;
}
