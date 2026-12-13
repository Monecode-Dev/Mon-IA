// Mon Videos: guion por escenas y escenas que usan el kit de dibujo (src/lib/videoKit.js).
// Todo aquí es puro (sin red ni base de datos) para poder probarlo.

export const VIDEO_MAX_SECONDS = 180;
export const VIDEO_DURATIONS = [8, 15, 30, 60, 120, 180];
export const TRANSITIONS = ["fade", "black", "white", "cut"] as const;
export type Transition = (typeof TRANSITIONS)[number];
export type PlanScene = { d: number; desc: string; tr: Transition };
export type VideoPlan = { title: string; style: string; characters: string; scenes: PlanScene[] };

/** Duración pedida, ajustada a una de las permitidas. */
export function cleanSeconds(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 8;
  return VIDEO_DURATIONS.reduce((best, d) => Math.abs(d - n) < Math.abs(best - n) ? d : best, 8);
}
/** Cuántas escenas lleva un video: una sola hasta 10 s; luego una cada ~11 s. */
export function sceneCountFor(seconds: number) {
  if (seconds <= 10) return 1;
  return Math.min(16, Math.max(2, Math.round(seconds / 11)));
}
/** Mensajes que cuesta: 1 hasta un minuto, y 1 más por cada minuto extra. */
export function videoCost(seconds: number) { return seconds <= 60 ? 1 : Math.ceil(seconds / 60); }
/** Llamadas permitidas por video: cada escena una vez, más una corrección por escena y dos reintentos. */
export function maxSceneCalls(scenes: number) { return scenes * 2 + 2; }

/** Reparte la duración total entre las escenas (mínimo 3 s cada una), respetando las proporciones del guion. */
export function splitDurations(wanted: number[], total: number): number[] {
  const n = wanted.length; if (!n) return [];
  const min = Math.min(3, total / n);
  const w = wanted.map(x => Number.isFinite(x) && x > 0 ? x : total / n);
  const sum = w.reduce((a, b) => a + b, 0);
  let d = w.map(x => Math.max(min, x / sum * total));
  const extra = d.reduce((a, b) => a + b, 0) - total;
  if (extra > 0) { const room = d.map(x => x - min); const roomSum = room.reduce((a, b) => a + b, 0) || 1; d = d.map((x, i) => x - extra * room[i] / roomSum); }
  const r = d.map(x => Math.round(x * 10) / 10);
  r[n - 1] = Math.round((total - r.slice(0, -1).reduce((a, b) => a + b, 0)) * 10) / 10;
  return r;
}

function cleanText(v: unknown, max: number) { return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : ""; }
export function stripFences(a: string) { return a.replace(/^\s*```[a-z]*\s*/i, "").replace(/```\s*$/, "").trim(); }

/** Lee el guion que escribió el modelo y lo deja con exactamente `count` escenas que suman `seconds`. */
export function parsePlan(answer: string, seconds: number, count: number, fallbackDesc: string): VideoPlan | null {
  const t = stripFences(answer); const i = t.indexOf("{"); const j = t.lastIndexOf("}");
  if (i < 0 || j <= i) return null;
  let o: { title?: unknown; style?: unknown; characters?: unknown; scenes?: unknown };
  try { o = JSON.parse(t.slice(i, j + 1)); } catch { return null; }
  let raw = (Array.isArray(o.scenes) ? o.scenes : []).map((x: { d?: unknown; desc?: unknown; tr?: unknown }) => ({
    d: Number(x?.d), desc: cleanText(x?.desc, 700), tr: (TRANSITIONS as readonly string[]).includes(String(x?.tr)) ? String(x.tr) as Transition : "fade" as Transition
  })).filter(x => x.desc);
  if (!raw.length) return null;
  if (raw.length > count) raw = raw.slice(0, count);
  while (raw.length < count) raw.push({ d: NaN, desc: `${raw[raw.length - 1]?.desc ?? fallbackDesc} (continúa la acción con otro ángulo de cámara)`, tr: "fade" });
  const ds = splitDurations(raw.map(x => x.d), seconds);
  return {
    title: cleanText(o.title, 80), style: cleanText(o.style, 600), characters: cleanText(o.characters, 600),
    scenes: raw.map((x, k) => ({ d: ds[k], desc: x.desc, tr: k === 0 ? "fade" : x.tr }))
  };
}
/** Guion de una sola escena (videos cortos): no hace falta pedírselo al modelo. */
export function singlePlan(prompt: string, seconds: number): VideoPlan {
  return { title: "", style: "", characters: "", scenes: [{ d: seconds, desc: prompt, tr: "fade" }] };
}

/** Deja solo el cuerpo de la función de dibujo. Acepta que el modelo la envuelva en function(...) { } o en una flecha. */
export function cleanSceneCode(answer: string): string {
  let code = stripFences(answer).replace(/^javascript\s*\n/i, "");
  const m = code.match(/^\s*(?:function\s*[\w$]*\s*\(([^)]*)\)|\(([^)]*)\)\s*=>)\s*\{([\s\S]*)\}\s*;?\s*$/);
  if (m) code = m[3];
  else { const v = code.match(/^\s*(?:const|let|var)\s+[\w$]+\s*=\s*(?:function\s*\(([^)]*)\)|\(([^)]*)\)\s*=>)\s*\{([\s\S]*)\}\s*;?\s*$/); if (v) code = v[3]; }
  return code.trim();
}
/** ¿Parece una escena válida? Solo se lee (no se ejecuta) para ver si es JavaScript correcto. */
export function sceneCodeProblem(code: string): string {
  if (code.length < 60) return "vacía";
  if (!/\b(ctx|K)\./.test(code)) return "no dibuja";
  if (/\b(fetch|XMLHttpRequest|import\s*\(|document\.|window\.|localStorage|eval\s*\()/.test(code)) return "usa cosas prohibidas";
  try { new Function("ctx", "t", "W", "H", "rand", "K", code); } catch (e) { return `sintaxis: ${e instanceof Error ? e.message : "error"}`; }
  return "";
}

/** Kit de dibujo explicado para el modelo. Debe coincidir con src/lib/videoKit.js (hay una prueba que lo revisa). */
export const KIT_DOC = `KIT K (úsalo: hace que todo se vea profesional). S = escala (1 a 720 px); multiplica tamaños por K.S. Los parámetros "o" son opcionales.
Movimiento: K.ease(x) K.easeOut(x) K.easeIn(x) K.bounce(x) (x de 0 a 1), K.smooth(t,a,b) (0→1 suave entre los segundos a y b), K.lerp(a,b,x), K.clamp(x,a,b), K.wave(t,velocidad,amplitud,fase), K.noise(x) (ruido suave 0-1), K.rand(n), K.pingpong(x).
Color: K.pal.sunset|night|day|forest|ocean|candy|fire|snow|space|guate (arreglos de 5 colores), K.mix(c1,c2,x), K.alpha(c,a), K.shade(c,k) (k de -1 oscuro a 1 claro). Usa colores "#rrggbb".
Cámara y pantalla: K.cam(zoom,panX,panY,rot) (entre ctx.save() y ctx.restore()), K.withCam(fn,zoom,panX,panY,rot), K.shake(t,cantidad), K.vignette(fuerza), K.flash(a,color), K.letterbox(cantidad), K.fog(y0,y1,color,a), K.glow(x,y,r,color,a), K.rays(x,y,t,{n,color,alpha}).
Fondo y cielo: K.sky(arriba,abajo,medio) (pinta TODO el fondo), K.sun(x,y,r,color), K.moon(x,y,r), K.stars(t,{n,seed,maxY}), K.cloud(x,y,tamaño,color,a), K.clouds(t,{n,y,spread,speed,size,color,alpha,seed}), K.birds(t,{n,y,size,color}), K.planet(x,y,r,color,{ring:true,t}).
Paisaje (offset = paralaje: usa offset distinto por capa, p. ej. t*20 lejos y t*80 cerca): K.mountains(baseY,alto,color,{seed,offset,snow:true}), K.hills(baseY,amplitud,color,{seed,offset}), K.ground(y,colorArriba,colorAbajo), K.volcano(x,baseY,ancho,alto,t,{color,lava:true,smoke:true}), K.water(y,t,color), K.tree(x,y,tamaño,{kind:"round"|"pine"|"palm",color,t}), K.forest(baseY,t,{n,size,kind,offset,seed}), K.grass(y,t,{color,height}), K.flowers(y,t,{n,colors}), K.city(baseY,t,{color,lights,offset}), K.house(x,y,tamaño,{wall,roof,lit:true}).
Efectos: K.particles(t,{n,kind:"dot"|"spark"|"snow"|"rain"|"leaf"|"bubble"|"firefly"|"confetti",color (o arreglo de colores),size,speed,dir (ángulo en radianes),area:[x0,y0,x1,y1]}), K.rain(t,{n,angle}), K.snow(t,{n}), K.smoke(x,y,t,{size,color,n}), K.fire(x,y,tamaño,t), K.explosion(x,y,progreso0a1,tamaño).
Personajes de peluche (con sombra, cara, parpadeo y poses animadas; y = donde pisan): K.plush(x,y,tamaño,{kind:"bunny"|"bear"|"cat"|"fox"|"penguin"|"dog"|"panda",color,belly,t,pose:"idle"|"walk"|"hop"|"jump"|"wave"|"dance",dir:1|-1,mood:"happy"|"surprised"|"sad"}) y K.bunny(x,y,tamaño,{...}). Devuelven {x,y,top} (posición de la cabeza).
Vehículos: K.rocket(x,y,tamaño,t,{color,accent,angle}), K.ufo(x,y,tamaño,t,{beam:true}).
Formas: K.circle(x,y,r,relleno,borde,grosor), K.ellipse(x,y,rx,ry,relleno,rot), K.rr(x,y,w,h,r) (camino de rectángulo redondeado, luego ctx.fill()), K.star(x,y,r1,r2,puntas), K.heart(x,y,tamaño), K.blob(x,y,r,seed,t,wobble) (caminos), K.shadow(x,y,ancho,a).
Texto (solo si la persona pide texto o título): K.title(texto,x,y,{size,color,stroke,glow:true,font:"sans"|"serif"|"round",alpha,typing:0a1}), K.caption(texto,alpha).`;

const SCENE_RULES = `Respondes SOLO con el cuerpo de una función de JavaScript, sin explicación ni bloques de código.
La función se llama una vez por cuadro con (ctx, t, W, H, rand, K): ctx es un CanvasRenderingContext2D de W×H píxeles, t es el tiempo en segundos DENTRO de esta escena (de 0 a su duración), rand(n) da un número estable entre 0 y 1 para el entero n, y K es el kit de dibujo.
Reglas:
- Dibuja el cuadro COMPLETO cada vez: empieza con K.sky(...) o pintando todo el fondo. No guardes estado entre cuadros: todo depende de t.
- Hazla cinematográfica y llena de detalle: 3 a 5 capas con paralaje, luz (K.glow, K.rays, K.sun), partículas o clima, personajes que se mueven con poses, y un movimiento de cámara suave (K.cam con K.ease o K.smooth). Algo debe cambiar o moverse siempre.
- Cuenta lo que dice la escena con acciones claras: entradas, saltos, giros, cosas que aparecen con K.easeOut, y un pequeño final al terminar la escena.
- Escala todo con W, H y K.S para que funcione en horizontal y en vertical. Deja lo importante en el centro.
- Las transiciones entre escenas, el oscurecido de bordes y el fundido de inicio y final ya los pone la app: no los dibujes.
- Rendimiento: menos de 400 formas por cuadro, sin bucles enormes, sin ctx.filter ni shadowBlur dentro de bucles, sin getImageData.
- Usa solo matemáticas, el kit y la API de canvas 2D. No uses fetch, import, document, window, eval, setTimeout, imágenes externas ni texto visible salvo que lo pidan.
${KIT_DOC}`;

export const SCENE_SYSTEM = `Eres el animador de Mon Videos. Dibujas UNA escena de un video.\n${SCENE_RULES}`;

export const PLAN_SYSTEM = `Eres el director de Mon Videos. Escribes el guion de un video animado hecho con dibujos en canvas 2D. Respondes SOLO con un objeto JSON válido, sin explicación ni bloques de código, con esta forma:
{"title":"nombre corto","style":"estilo visual común: paleta de colores (con #códigos), luz, hora del día, tipo de trazo","characters":"cada personaje con su tipo, color (#código) y tamaño, para que se vea igual en todas las escenas","scenes":[{"d":segundos,"desc":"qué se ve, qué pasa (acciones concretas en orden), dónde está la cámara y cómo se mueve","tr":"fade|black|white|cut"}]}
Reglas: cuenta una historia con inicio, desarrollo y final; cada escena tiene UNA acción principal clara y distinta de la anterior, con su propio movimiento de cámara (acercarse, paneo, seguir al personaje, vista desde arriba…). La última escena cierra la historia. "tr" es cómo entra la escena: "fade" (fundido suave, el normal), "black" (pasa el tiempo o cambia de lugar), "white" (magia, flash o sorpresa), "cut" (corte rápido en acción). Los personajes pueden ser peluches del kit (conejo, oso, gato, zorro, pingüino, perro, panda) o dibujos con formas. Solo pon texto en pantalla si la persona lo pide. Escribe en español.`;

export const SOUND_SYSTEM = `Eres el diseñador de sonido de Mon Videos. Escribes la música de fondo y los efectos de sonido de un video. Respondes SOLO con un objeto JSON válido, sin explicación ni bloques de código, con esta forma:
{"music":{"bpm":número entre 60 y 160,"bars":compases de 4/4 (entre 8 y 32),"tracks":[{"instrument":"uno de los instrumentos disponibles","volume":0.1 a 1,"loop":4, 8 o 16 beats, o 0,"notes":[[inicio_en_beats,duración_en_beats,nota_midi,intensidad_0_a_1],...]}]},"sfx":[{"t":segundo del video en que empieza,"d":duración en segundos,"type":"tipo","vol":0.1 a 1}]}
La música es de fondo y bien hecha, como la de un tráiler o un comercial: 2 a 4 pistas con instrumentos reales que encajen con el video. Si el video dura más que la pieza, la app la repite, así que haz que el final empalme bien con el inicio. Máximo 300 notas.
Los efectos siguen lo que pasa en cada escena, en el segundo en que pasa (usa los inicios de escena que te doy). Tipos: whoosh (movimiento rápido), boom (golpe o explosión), thunder (trueno), rumble (temblor grave), hum (motor o nave), wind (viento), rain (lluvia), waves (mar o agua), splash (algo cae al agua), fire (fuego), sparkle (magia o brillos), birds (pájaros), laser, pop, click, step (pasos), rise (algo que sube o crece), chime (campanita de logro). Usa entre 2 y 3 efectos por escena, con ambientes largos (viento, lluvia, mar, motor) y golpes cortos en los momentos clave.`;

/** Lo que se le pide al modelo para escribir el guion. */
export function planPrompt(prompt: string, seconds: number, count: number, vertical: boolean, previous?: string) {
  const fmt = vertical ? "vertical (9:16, para TikTok o Reels)" : "horizontal (16:9)";
  if (previous) return `Este es el guion actual (JSON):\n${previous}\n\nCámbialo así: ${prompt}\nDevuelve el guion completo con ${count} escenas que sumen ${seconds} segundos, formato ${fmt}. Las escenas que no cambian deben quedar EXACTAMENTE con el mismo texto en "desc".`;
  return `Video de ${seconds} segundos, formato ${fmt}, con exactamente ${count} escenas que sumen ${seconds} segundos (unos ${Math.round(seconds / count)} s cada una). Lo que pide la persona: ${prompt}`;
}
/** Lo que se le pide al modelo para dibujar una escena. */
export function scenePrompt(plan: VideoPlan, index: number, vertical: boolean, request: string, fix?: { code: string; problem: string }) {
  const s = plan.scenes[index]; const n = plan.scenes.length;
  const ctxLines = [
    request && `Idea del video: ${request}`,
    plan.title && `Título: ${plan.title}`,
    plan.style && `Estilo visual (igual en todas las escenas): ${plan.style}`,
    plan.characters && `Personajes (siempre iguales): ${plan.characters}`,
    n > 1 && `Guion completo:\n${plan.scenes.map((x, k) => `${k + 1}. (${x.d} s) ${x.desc}`).join("\n")}`
  ].filter(Boolean).join("\n");
  const head = `${ctxLines}\n\nFormato ${vertical ? "vertical" : "horizontal"}. ${n > 1 ? `Dibuja la escena ${index + 1} de ${n}` : "Dibuja la escena"}, que dura ${s.d} segundos (t va de 0 a ${s.d}): ${s.desc}`;
  if (fix) return `${head}\n\nEsta es la versión actual de la escena:\n${fix.code}\n\nTiene este problema: ${fix.problem}. Corrígela y mejórala; devuelve el cuerpo completo de la función.`;
  return head;
}
/** Lo que se le pide al modelo para la música y los efectos, con el segundo en que empieza cada escena. */
export function soundPrompt(plan: VideoPlan, request: string, seconds: number) {
  let at = 0;
  const lines = plan.scenes.map((s, k) => { const line = `${k + 1}. desde el segundo ${Math.round(at * 10) / 10} (${s.d} s): ${s.desc}`; at += s.d; return line; });
  return `Video de ${seconds} segundos. Idea: ${request}\n${plan.style ? `Estilo: ${plan.style}\n` : ""}Escenas:\n${lines.join("\n")}`;
}
