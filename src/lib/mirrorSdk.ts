// Codemon Mirror · Empacar: Mon SDK (window.Mon) y lo que se mete en el paquete de un juego o app.
// El SDK es JavaScript sin dependencias: guardado, logros, controles (teclado, mando y toque), sonido, bucle de juego,
// avisos, compartir y la IA de Mon IA (window.MonIA, solo cuando la app corre dentro de Mon IA). Lógica pura y probada.

export const SDK_VERSION = "1.0.0";

/** Código del SDK. `appId` separa el guardado de cada app en el mismo navegador. */
export function monSdk(appId: string): string {
  const id = appId.replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "app";
  return `/* Mon SDK ${SDK_VERSION} · Codemon Mirror (Mon IA, Clan Peluche X Monecode). Documentación: MON-SDK.md */
(function(){if(window.Mon&&window.Mon.version)return;
var APP=${JSON.stringify(id)},P="mon:"+APP+":";
function safe(f,d){try{return f()}catch(e){return d}}
var store={
 save:function(k,v){return safe(function(){localStorage.setItem(P+k,JSON.stringify(v));return true},false)},
 load:function(k,d){return safe(function(){var r=localStorage.getItem(P+k);return r==null?d:JSON.parse(r)},d)},
 remove:function(k){safe(function(){localStorage.removeItem(P+k)})},
 clear:function(){safe(function(){Object.keys(localStorage).filter(function(x){return x.indexOf(P)===0}).forEach(function(x){localStorage.removeItem(x)})})}
};
var toastBox=null;
function toast(t,ms){if(!document.body)return;if(!toastBox){toastBox=document.createElement("div");toastBox.setAttribute("role","status");
 toastBox.style.cssText="position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483647;display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;max-width:92vw";document.body.appendChild(toastBox)}
 var d=document.createElement("div");d.textContent=String(t);d.style.cssText="background:rgba(10,16,36,.92);color:#fff;font:600 14px system-ui,sans-serif;padding:10px 14px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35);opacity:0;transition:opacity .2s;text-align:center";
 toastBox.appendChild(d);requestAnimationFrame(function(){d.style.opacity="1"});setTimeout(function(){d.style.opacity="0";setTimeout(function(){d.remove()},250)},ms||2200)}
var keys={},prev={};
addEventListener("keydown",function(e){keys[e.key.toLowerCase()]=true});addEventListener("keyup",function(e){keys[e.key.toLowerCase()]=false});addEventListener("blur",function(){keys={}});
var touch={active:false,x:0,y:0,sx:0,sy:0};
addEventListener("pointerdown",function(e){if(e.pointerType==="mouse")return;touch.active=true;touch.sx=touch.x=e.clientX;touch.sy=touch.y=e.clientY},{passive:true});
addEventListener("pointermove",function(e){if(touch.active){touch.x=e.clientX;touch.y=e.clientY}},{passive:true});
addEventListener("pointerup",function(){touch.active=false},{passive:true});addEventListener("pointercancel",function(){touch.active=false},{passive:true});
function pad(){var g=safe(function(){return navigator.getGamepads?[].slice.call(navigator.getGamepads()).filter(Boolean)[0]:null},null);return g||null}
var input={
 down:function(k){k=String(k).toLowerCase();var g=pad();
  if(g){var b=function(i){return g.buttons[i]&&g.buttons[i].pressed};
   if((k==="arrowleft"||k==="a")&&(g.axes[0]<-.4||b(14)))return true;if((k==="arrowright"||k==="d")&&(g.axes[0]>.4||b(15)))return true;
   if((k==="arrowup"||k==="w")&&(g.axes[1]<-.4||b(12)))return true;if((k==="arrowdown"||k==="s")&&(g.axes[1]>.4||b(13)))return true;
   if((k===" "||k==="enter"||k==="z")&&b(0))return true}
  return !!keys[k]},
 pressed:function(k){k=String(k).toLowerCase();var now=input.down(k),was=!!prev[k];prev[k]=now;return now&&!was},
 axis:function(){var x=0,y=0;if(input.down("arrowleft")||input.down("a"))x-=1;if(input.down("arrowright")||input.down("d"))x+=1;
  if(input.down("arrowup")||input.down("w"))y-=1;if(input.down("arrowdown")||input.down("s"))y+=1;
  if(touch.active){var dx=touch.x-touch.sx,dy=touch.y-touch.sy,r=Math.max(30,Math.min(innerWidth,innerHeight)*.12);x=Math.max(-1,Math.min(1,dx/r));y=Math.max(-1,Math.min(1,dy/r))}
  var g=pad();if(g&&Math.abs(g.axes[0])+Math.abs(g.axes[1])>.25){x=g.axes[0];y=g.axes[1]}
  return{x:x,y:y}},
 touch:touch,gamepad:pad
};
var ac=null;
function sound(freq,ms,type,vol){safe(function(){ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==="suspended")ac.resume();
 var o=ac.createOscillator(),g=ac.createGain();o.type=type||"square";o.frequency.value=freq||440;g.gain.value=vol==null?.08:vol;
 g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+(ms||120)/1000);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+(ms||120)/1000)})}
var sfx={beep:function(){sound(660,90)},coin:function(){sound(988,70);setTimeout(function(){sound(1319,140)},70)},jump:function(){sound(420,140,"triangle")},hit:function(){sound(140,180,"sawtooth",.1)},win:function(){[523,659,784,1047].forEach(function(f,i){setTimeout(function(){sound(f,160,"triangle")},i*120)})}};
function loop(update,draw){var last=0,acc=0,step=1/60,run=true,id=0;
 function f(t){if(!run)return;if(!last)last=t;var dt=Math.min(.25,(t-last)/1000);last=t;acc+=dt;while(acc>=step){update&&update(step);acc-=step}draw&&draw(acc/step);id=requestAnimationFrame(f)}
 function vis(){if(document.hidden){cancelAnimationFrame(id);last=0}else if(run){id=requestAnimationFrame(f)}}
 document.addEventListener("visibilitychange",vis);id=requestAnimationFrame(f);
 return{stop:function(){run=false;cancelAnimationFrame(id);document.removeEventListener("visibilitychange",vis)}}}
var achievements={
 unlock:function(k,title){var all=store.load("__logros",{});if(all[k])return false;all[k]={title:String(title||k),at:Date.now()};store.save("__logros",all);toast("🏆 "+(title||k));sfx.win();return true},
 list:function(){return store.load("__logros",{})},has:function(k){return !!store.load("__logros",{})[k]}
};
var scores={
 add:function(n,name){var l=store.load("__puntos",[]);l.push({n:Number(n)||0,name:String(name||""),at:Date.now()});l.sort(function(a,b){return b.n-a.n});l=l.slice(0,10);store.save("__puntos",l);return l},
 best:function(){var l=store.load("__puntos",[]);return l.length?l[0].n:0},top:function(){return store.load("__puntos",[])}
};
var ai={
 available:function(){return !!(window.MonIA&&parent!==window)},
 ask:function(t,o){if(!window.MonIA)return Promise.reject(new Error("La IA solo funciona cuando la app se abre dentro de Mon IA."));return window.MonIA.ask(t,o)},
 chat:function(o){if(!window.MonIA)return Promise.reject(new Error("La IA solo funciona cuando la app se abre dentro de Mon IA."));return window.MonIA.chat(o)}
};
var device={mobile:/Android|iPhone|iPad|iPod/i.test(navigator.userAgent),touch:("ontouchstart" in window)||navigator.maxTouchPoints>0,installed:safe(function(){return matchMedia("(display-mode: standalone)").matches},false)};
window.Mon={version:${JSON.stringify(SDK_VERSION)},app:APP,save:store.save,load:store.load,remove:store.remove,clearSave:store.clear,
 toast:toast,input:input,sound:sound,sfx:sfx,loop:loop,achievements:achievements,scores:scores,ai:ai,device:device,
 vibrate:function(ms){safe(function(){navigator.vibrate&&navigator.vibrate(ms||30)})},
 fullscreen:function(){var el=document.documentElement;return safe(function(){return document.fullscreenElement?document.exitFullscreen():(el.requestFullscreen||el.webkitRequestFullscreen).call(el)},null)},
 share:function(o){o=o||{};if(navigator.share)return navigator.share({title:o.title||document.title,text:o.text||"",url:o.url||location.href}).catch(function(){});
  return safe(function(){return navigator.clipboard.writeText(o.url||location.href).then(function(){toast("Enlace copiado")})},Promise.resolve())},
 wakeLock:function(){return safe(function(){return navigator.wakeLock&&navigator.wakeLock.request("screen")},null)}
};})();
`;
}

/** Tipos para editores con autocompletado (VS Code, Mon Code). */
export const SDK_DTS = `// Mon SDK ${SDK_VERSION}: tipos de window.Mon
interface MonLoop { stop(): void }
interface MonScore { n: number; name: string; at: number }
interface Window { Mon: {
  version: string; app: string;
  save(key: string, value: unknown): boolean; load<T>(key: string, fallback: T): T; remove(key: string): void; clearSave(): void;
  toast(text: string, ms?: number): void; vibrate(ms?: number): void; fullscreen(): void; share(o?: { title?: string; text?: string; url?: string }): Promise<void>;
  wakeLock(): Promise<unknown> | null;
  input: { down(key: string): boolean; pressed(key: string): boolean; axis(): { x: number; y: number }; touch: { active: boolean; x: number; y: number }; gamepad(): Gamepad | null };
  sound(freq?: number, ms?: number, type?: OscillatorType, volume?: number): void;
  sfx: { beep(): void; coin(): void; jump(): void; hit(): void; win(): void };
  loop(update: (dt: number) => void, draw?: (alpha: number) => void): MonLoop;
  achievements: { unlock(id: string, title?: string): boolean; list(): Record<string, { title: string; at: number }>; has(id: string): boolean };
  scores: { add(points: number, name?: string): MonScore[]; best(): number; top(): MonScore[] };
  ai: { available(): boolean; ask(text: string, o?: { system?: string; maxTokens?: number; onText?: (t: string) => void }): Promise<string>;
    chat(o: { system?: string; messages: { role: "user" | "assistant"; content: string }[]; maxTokens?: number; onText?: (t: string) => void }): Promise<string> };
  device: { mobile: boolean; touch: boolean; installed: boolean };
} }
`;

export const SDK_DOC = `# Mon SDK ${SDK_VERSION}

Funciones listas para tu juego o app, sin instalar nada. El archivo \`mon-sdk.js\` ya está enlazado en \`index.html\`.

## Guardado (en el navegador de cada jugador)
\`\`\`js
Mon.save("nivel", 3);
const nivel = Mon.load("nivel", 1); // 1 si no hay nada guardado
\`\`\`

## Controles: teclado, mando y toque
\`\`\`js
if (Mon.input.down("ArrowLeft")) x -= 4;      // mientras se mantiene
if (Mon.input.pressed(" ")) saltar();          // solo al pulsar
const { x, y } = Mon.input.axis();             // -1 a 1, también con el dedo como palanca
\`\`\`

## Bucle de juego (60 pasos por segundo, se pausa solo si cambias de pestaña)
\`\`\`js
Mon.loop(dt => actualizar(dt), () => dibujar());
\`\`\`

## Sonidos, logros y puntuaciones
\`\`\`js
Mon.sfx.coin();
Mon.achievements.unlock("primer-jefe", "Venciste al primer jefe");
Mon.scores.add(puntos); Mon.scores.best();
\`\`\`

## Pantalla y teléfono
\`\`\`js
Mon.toast("¡Guardado!"); Mon.vibrate(40); Mon.fullscreen(); Mon.share({ text: "Mira mi juego" });
\`\`\`

## IA de Mon IA
Solo funciona cuando la app se abre dentro de Mon IA (vista previa de Mon Code o app publicada en Mon IA). Fuera de Mon IA, \`Mon.ai.available()\` devuelve \`false\` y las promesas se rechazan con un mensaje en español.
\`\`\`js
if (Mon.ai.available()) {
  const respuesta = await Mon.ai.ask("Dame una pista", { system: "Eres Zorry, un zorro bromista." });
}
\`\`\`
Cada respuesta gasta 1 mensaje del plan de quien creó la app.
`;

/** Mete el SDK en el HTML (antes del primer script de la app) sin duplicarlo. */
export function injectSdk(html: string, inline: string | null = null): string {
  if (/mon-sdk\.js|window\.Mon&&window\.Mon\.version/.test(html)) return html;
  const tag = inline != null ? `<script>${inline.replace(/<\/script>/gi, "<\\/script>")}</script>` : `<script src="mon-sdk.js"></script>`;
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, m => `${m}\n  ${tag}`);
  if (/<script/i.test(html)) return html.replace(/<script/i, `${tag}\n<script`);
  return `${tag}\n${html}`;
}

export interface PackInfo { name: string; files: number; html: string | null; usesMonIA: boolean; usesSdk: boolean; size: number; warnings: string[] }
/** Revisión antes de empacar: archivo de entrada, enlaces a archivos que no existen y tamaño. */
export function inspectProject(files: Record<string, string>, name: string): PackInfo {
  const paths = Object.keys(files);
  const html = files["index.html"] != null ? "index.html" : paths.find(p => /\.html?$/i.test(p)) ?? null;
  const warnings: string[] = [];
  if (!html) warnings.push("Falta un archivo index.html: es la página que abre el juego o la app.");
  const size = paths.reduce((n, p) => n + files[p].length, 0);
  if (size > 40_000_000) warnings.push("El proyecto pesa mucho (más de 40 MB): tardará en cargar en teléfonos.");
  const all = Object.values(files).filter(c => !c.startsWith("data:")).join("\n");
  if (html) {
    const dir = html.includes("/") ? html.slice(0, html.lastIndexOf("/") + 1) : "";
    for (const m of files[html].matchAll(/(?:src|href)=["']([^"'#?]+)["']/gi)) {
      const ref = m[1]; if (/^(https?:|data:|mailto:|tel:|\/\/|javascript:)/i.test(ref) || ref === "mon-sdk.js" || ref === "manifest.webmanifest" || ref.startsWith("icons/") || ref === "sw.js") continue;
      const p = (dir + ref.replace(/^\.\//, "")).replace(/^\//, "");
      if (!(p in files)) warnings.push(`index.html enlaza «${ref}», pero ese archivo no está en el proyecto.`);
      if (warnings.length > 8) break;
    }
  }
  return { name, files: paths.length, html, usesMonIA: /\bMonIA\s*\.\s*(chat|ask)\b|\bMon\.ai\./.test(all), usesSdk: /\bMon\.(save|load|input|loop|sfx|achievements|scores|toast|ai)\b/.test(all), size, warnings };
}

export const slugOf = (name: string) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "mi-app";

/** Guía para convertir la PWA en una app de Android (APK/AAB) gratis con PWABuilder. */
export const ANDROID_GUIDE = (name: string) => `${name} — cómo convertirla en app de Android
==================================================

1. Publica primero la carpeta como página web (Netlify Drop, Vercel o GitHub Pages; ver LEEME.txt).
2. Abre pwabuilder.com, pega la dirección https:// de tu app y pulsa «Start».
3. Elige «Android» → «Generate Package». Descargas un .zip con el archivo .apk (para probar) y .aab (para Google Play).
4. Para probar: pasa el .apk a tu teléfono y ábrelo (Android te pedirá permitir apps de esta fuente).
5. Para Google Play necesitas una cuenta de desarrollador de Google (tiene un pago único de Google; Mon IA no cobra nada).

La app usa el mismo ícono, nombre y color que elegiste en Codemon Mirror.
`;
