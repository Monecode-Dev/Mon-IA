// Videos de Mon Videos hechos de escenas. Funciones puras (sin navegador) para poder probarlas.

export type Transition = "fade" | "black" | "white" | "cut";
export type MovieScene = { d: number; code: string; desc?: string; tr?: Transition };
export type Movie = { v: 2; title?: string; scenes: MovieScene[] };
export type MovieMode = "test" | "relay" | "record" | "play";

export const LEGACY_SECONDS = 8;
/** Duraciones que se pueden elegir, en segundos. */
export const DURATIONS = [8, 15, 30, 60, 120, 180] as const;
export const MAX_SECONDS = 180;
const TRANSITIONS: Transition[] = ["fade", "black", "white", "cut"];

export const movieDuration = (m: Movie) => m.scenes.reduce((a, s) => a + s.d, 0);

/** Lo guardado de un video: el formato nuevo (JSON con escenas) o el código de una sola escena de 8 s. */
export function movieFromSource(source: string): Movie {
  const s = (source ?? "").trim();
  if (s.startsWith("{")) {
    try {
      const o = JSON.parse(s) as { v?: unknown; title?: unknown; scenes?: unknown };
      if (o.v === 2 && Array.isArray(o.scenes)) {
        const scenes = o.scenes.map((x: { d?: unknown; code?: unknown; desc?: unknown; tr?: unknown }) => ({
          d: Math.min(60, Math.max(0.5, Number(x?.d) || LEGACY_SECONDS)), code: String(x?.code ?? ""),
          ...(typeof x?.desc === "string" ? { desc: x.desc } : {}),
          tr: TRANSITIONS.includes(x?.tr as Transition) ? (x.tr as Transition) : "fade"
        })).filter(x => x.code);
        if (scenes.length) return { v: 2, ...(typeof o.title === "string" ? { title: o.title } : {}), scenes };
      }
    } catch { /* no es JSON: es código */ }
  }
  return { v: 2, scenes: [{ d: LEGACY_SECONDS, code: s, tr: "fade" }] };
}
export const movieToSource = (m: Movie) => JSON.stringify(m);

/** Calidad de grabación: alta en videos cortos; en los largos baja un poco para que el archivo no pese demasiado. */
export function bitrateFor(seconds: number) {
  if (seconds <= 10) return 6_000_000;
  if (seconds <= 60) return Math.max(1_000_000, Math.round(7_200_000 * 8 / seconds / 100_000) * 100_000);
  return 2_000_000;
}

const STYLE = `html,body{margin:0;height:100%;background:#000;overflow:hidden;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
canvas{width:100%;height:100%;object-fit:contain;display:block}
.hud{position:fixed;inset:0;pointer-events:none;color:#fff;font-size:12px;text-shadow:0 1px 3px rgba(0,0,0,.7)}
.hud-top{display:flex;justify-content:space-between;padding:8px 10px}
.rec{display:inline-flex;align-items:center;gap:6px;background:rgba(0,0,0,.45);padding:3px 9px;border-radius:999px;font-weight:600}
.rec i{width:8px;height:8px;border-radius:50%;background:#ff3b3b;animation:blink 1s infinite}
.sc{background:rgba(0,0,0,.45);padding:3px 9px;border-radius:999px}.sc:empty{display:none}
.bar{position:absolute;left:10px;right:10px;bottom:8px;height:5px;border-radius:3px;background:rgba(255,255,255,.25);overflow:hidden}
.fill{height:100%;width:0;background:linear-gradient(90deg,#8b7cff,#ff7ab6)}
.tick{position:absolute;top:0;bottom:0;width:2px;background:rgba(0,0,0,.55)}
@keyframes blink{50%{opacity:.25}}
.ctl{position:fixed;left:0;right:0;bottom:0;display:flex;align-items:center;gap:10px;padding:10px 14px;background:linear-gradient(transparent,rgba(0,0,0,.75));color:#fff;opacity:0;transition:opacity .25s}
body:hover .ctl,body.paused .ctl{opacity:1}
.ctl button{background:rgba(255,255,255,.15);border:0;color:#fff;border-radius:8px;min-width:34px;height:32px;font-size:15px;cursor:pointer}
.ctl button:hover{background:rgba(255,255,255,.3)}.ctl .lp:not(.on){opacity:.45}
.ctl .tm{font-variant-numeric:tabular-nums;font-size:13px;min-width:86px}
.ctl .sk{flex:1;accent-color:#ff7ab6}
.ttl{position:fixed;top:0;left:0;right:0;padding:12px 16px;color:#fff;font-weight:600;background:linear-gradient(rgba(0,0,0,.6),transparent);opacity:0;transition:opacity .25s}
body:hover .ttl,body.paused .ttl{opacity:1}`;

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch] as string));

/** Página que dibuja (y prueba, graba o reproduce) un video de escenas. kit y player son el texto de videoKit.js y videoPlayer.js. */
export function buildMovieHtml(kit: string, player: string, movie: Movie, W: number, H: number, mode: MovieMode, opts: { fps?: number; bitrate?: number; title?: string } = {}) {
  const cfg = { W, H, mode, fps: opts.fps ?? 30, bitrate: opts.bitrate ?? bitrateFor(movieDuration(movie)), vignette: true,
    scenes: movie.scenes.map(s => ({ d: s.d, code: s.code, tr: s.tr ?? "fade" })) };
  const json = JSON.stringify(cfg).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const title = opts.title ?? movie.title ?? "Mon Videos";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${mode === "play" ? `<div class="ttl">${esc(title)} · hecho con Mon Videos</div>` : ""}<canvas id="c" width="${W}" height="${H}"></canvas><script>
var CFG=${json};
${kit}
${player}
</script></body></html>`;
}
