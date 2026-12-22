import { storageBridge } from "./previewStore";
// Mon Code: prueba automática del proyecto en un iframe oculto y aislado (como cuando Claude Code ejecuta y mira
// lo que hizo). Abre la página, la mira, toca/pulsa teclas, la vuelve a mirar y toma capturas de pantalla.
import type { CheckLog, CheckReport, Probe } from "./codeEdits";

/**
 * Script que va dentro de la página probada: silencia el sonido, envía la consola, describe lo que se ve,
 * simula un toque y teclas, y saca una captura (DOM con foreignObject + lienzos; si falla, solo los lienzos).
 */
export const CHECK_BRIDGE = `<script>(function(){
var P=function(m){try{parent.postMessage(Object.assign({__monCheck:1},m),"*")}catch(e){}};
function s(t,a){P({type:t,msg:Array.prototype.map.call(a,function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(" ").slice(0,400)})}
var E=console.error,W=console.warn;console.error=function(){s("error",arguments);E.apply(console,arguments)};console.warn=function(){s("warn",arguments);W.apply(console,arguments)};
addEventListener("error",function(ev){s("error",[(ev.message||"Error")+(ev.lineno?" (línea "+ev.lineno+")":"")])});
addEventListener("unhandledrejection",function(ev){s("error",["Promesa rechazada: "+(ev.reason&&ev.reason.message||ev.reason)])});
try{var AC=window.AudioContext||window.webkitAudioContext;if(AC){var M=function(){var c=new AC();try{c.suspend()}catch(e){}c.resume=function(){return Promise.resolve()};return c};M.prototype=AC.prototype;window.AudioContext=window.webkitAudioContext=M}}catch(e){}
try{var pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){this.muted=true;return pl.apply(this,arguments)}}catch(e){}
function vis(el){var r=el.getBoundingClientRect();if(r.width<2||r.height<2)return false;var cs=getComputedStyle(el);return cs.visibility!=="hidden"&&cs.display!=="none"&&+cs.opacity>0.05}
function blankCanvas(c){try{var t=document.createElement("canvas");t.width=24;t.height=24;var g=t.getContext("2d");g.drawImage(c,0,0,24,24);var d=g.getImageData(0,0,24,24).data,f=[d[0],d[1],d[2],d[3]];for(var i=4;i<d.length;i+=4){if(Math.abs(d[i]-f[0])+Math.abs(d[i+1]-f[1])+Math.abs(d[i+2]-f[2])+Math.abs(d[i+3]-f[3])>24)return false}return true}catch(e){return false}}
var clicked="";
function probe(){var all=document.body?document.body.querySelectorAll("*"):[],n=0;for(var i=0;i<all.length&&i<3000;i++){if(vis(all[i]))n++}
var cv=[].slice.call(document.querySelectorAll("canvas")).filter(vis).slice(0,4).map(function(c){return{w:c.width,h:c.height,blank:blankCanvas(c)}});
var txt=(document.body&&document.body.innerText||"").replace(/\\s+/g," ").trim();
return{title:document.title||"",elements:n,text:txt.slice(0,200),canvases:cv,overflowX:document.documentElement.scrollWidth>innerWidth+4,blank:!txt&&(!cv.length||cv.every(function(c){return c.blank})),clicked:clicked}}
function fire(el,x,y){["pointerdown","mousedown","pointerup","mouseup","click"].forEach(function(t){try{var E2=t.indexOf("pointer")===0&&window.PointerEvent?PointerEvent:MouseEvent;el.dispatchEvent(new E2(t,{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:1,isPrimary:true}))}catch(e){}});
try{var T=new Touch({identifier:1,target:el,clientX:x,clientY:y});el.dispatchEvent(new TouchEvent("touchstart",{bubbles:true,cancelable:true,touches:[T],targetTouches:[T],changedTouches:[T]}));el.dispatchEvent(new TouchEvent("touchend",{bubbles:true,cancelable:true,touches:[],targetTouches:[],changedTouches:[T]}))}catch(e){}}
function key(k,code,up){var o={key:k,code:code,bubbles:true,cancelable:true};var t=document.activeElement||document.body;[t,document,window].forEach(function(x){try{x.dispatchEvent(new KeyboardEvent(up?"keyup":"keydown",o))}catch(e){}})}
function interact(){var b=[].slice.call(document.querySelectorAll("button,[role=button],a,input[type=button],input[type=submit]")).filter(vis);
var go=b.filter(function(x){return/jugar|empezar|iniciar|comenzar|start|play|continuar|entrar/i.test(x.innerText||x.value||"")})[0];
var cv=[].slice.call(document.querySelectorAll("canvas")).filter(vis).sort(function(a,c){return c.width*c.height-a.width*a.height})[0];
var el=go||cv||b[0]||document.body,r=el.getBoundingClientRect();function nm(x){return(x.innerText||x.value||x.getAttribute("aria-label")||x.title||"").trim().slice(0,30)}clicked=go?(nm(go)?"pulsar «"+nm(go)+"»":"pulsar un botón"):cv?"tocar el lienzo":b[0]?(nm(b[0])?"pulsar «"+nm(b[0])+"»":"pulsar un botón"):"tocar la pantalla";
fire(el,r.left+r.width/2,r.top+r.height/2);
var seq=[["Enter","Enter"],[" ","Space"],["ArrowRight","ArrowRight"],["ArrowUp","ArrowUp"],["d","KeyD"]],i=0;
(function next(){if(i>=seq.length)return;var k=seq[i++];key(k[0],k[1]);setTimeout(function(){key(k[0],k[1],true);setTimeout(next,60)},180)})()}
function shot(maxW){return new Promise(function(done){var w=innerWidth,h=innerHeight,k=Math.min(1,maxW/w),c=document.createElement("canvas");c.width=Math.round(w*k);c.height=Math.round(h*k);var g=c.getContext("2d");
var bg=getComputedStyle(document.body||document.documentElement).backgroundColor;if(!bg||bg==="rgba(0, 0, 0, 0)")bg=getComputedStyle(document.documentElement).backgroundColor;g.fillStyle=(!bg||bg==="rgba(0, 0, 0, 0)")?"#fff":bg;g.fillRect(0,0,c.width,c.height);
var cvs=[].slice.call(document.querySelectorAll("canvas"));
function onlyCanvas(){cvs.filter(vis).forEach(function(cv){try{var r=cv.getBoundingClientRect();g.drawImage(cv,r.left*k,r.top*k,r.width*k,r.height*k)}catch(e){}});finish()}
function finish(){try{done(c.toDataURL("image/jpeg",0.72))}catch(e){done("")}}
try{var cl=document.documentElement.cloneNode(true);[].slice.call(cl.querySelectorAll("script,noscript,iframe,video,audio")).forEach(function(x){x.remove()});
var cc=[].slice.call(cl.querySelectorAll("canvas"));cc.forEach(function(x,i){var o=cvs[i];if(!o)return;var im=document.createElement("img");try{im.src=o.toDataURL()}catch(e){}
var r=o.getBoundingClientRect();for(var a=0;a<x.attributes.length;a++){var at=x.attributes[a];if(at.name!=="width"&&at.name!=="height")im.setAttribute(at.name,at.value)}im.style.width=r.width+"px";im.style.height=r.height+"px";x.parentNode.replaceChild(im,x)});
[].slice.call(cl.querySelectorAll("input,textarea")).forEach(function(x){x.setAttribute("value",x.value||"")});
cl.style.width=w+"px";cl.style.height=h+"px";cl.style.overflow="hidden";
var html=new XMLSerializer().serializeToString(cl);
var svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><foreignObject x="0" y="0" width="100%" height="100%">'+html+"</foreignObject></svg>";
var img=new Image();img.onload=function(){try{g.drawImage(img,0,0,c.width,c.height);c.toDataURL("image/jpeg",0.5);finish()}catch(e){g.fillRect(0,0,c.width,c.height);onlyCanvas()}};img.onerror=onlyCanvas;
img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}catch(e){onlyCanvas()}})}
addEventListener("message",function(ev){var d=ev.data||{};if(!d.__monCheckCmd)return;
if(d.cmd==="look"){var p=probe();shot(d.maxW||640).then(function(src){P({type:"look",id:d.id,probe:p,shot:src})})}
if(d.cmd==="interact"){interact();P({type:"done",id:d.id})}});
})();</script>`;

const inject = (html: string, script: string) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + script) : script + html);

/**
 * Ejecuta la página en un iframe oculto (sandbox sin mismo origen, sin ventanas emergentes) y devuelve qué pasó.
 * mobile: ancho de celular (390 px). Tarda unos 4 segundos.
 */
export function runCheck(html: string, opts: { mobile?: boolean; signal?: AbortSignal; shotWidth?: number } = {}): Promise<CheckReport> {
  return new Promise(resolve => {
    const w = opts.mobile ? 390 : 960, h = opts.mobile ? 780 : 600;
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts allow-pointer-lock");
    f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.title = "Prueba automática de Mon Code";
    Object.assign(f.style, { position: "fixed", left: "-10000px", top: "0", width: `${w}px`, height: `${h}px`, border: "0", opacity: "0", pointerEvents: "none" });
    const logs: CheckLog[] = []; const report: CheckReport = { logs, shots: [], timedOut: false };
    const waiting = new Map<number, (d: { probe?: Probe; shot?: string }) => void>(); let seq = 0; let over = false;
    const on = (e: MessageEvent) => {
      if (e.source !== f.contentWindow) return;
      const d = e.data as { __monCheck?: number; type?: string; msg?: string; id?: number; probe?: Probe; shot?: string };
      if (!d?.__monCheck) return;
      if (d.type === "error" || d.type === "warn") { if (logs.length < 60) logs.push({ type: d.type, msg: String(d.msg ?? "") }); return; }
      if (d.id !== undefined) waiting.get(d.id)?.(d);
    };
    const ask = (cmd: string, ms: number) => new Promise<{ probe?: Probe; shot?: string } | null>(ok => {
      const id = ++seq; const t = setTimeout(() => { waiting.delete(id); ok(null); }, ms);
      waiting.set(id, d => { clearTimeout(t); waiting.delete(id); ok(d); });
      try { f.contentWindow?.postMessage({ __monCheckCmd: 1, cmd, id, maxW: opts.shotWidth ?? 640 }, "*"); } catch { ok(null); }
    });
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
    const end = () => { if (over) return; over = true; window.removeEventListener("message", on); f.remove(); resolve(report); };
    opts.signal?.addEventListener("abort", end);
    window.addEventListener("message", on);
    document.body.appendChild(f);
    f.srcdoc = inject(html, storageBridge() + CHECK_BRIDGE); // localStorage en memoria: la app se prueba como en la vista previa
    void (async () => {
      await new Promise<void>(ok => { f.onload = () => ok(); setTimeout(ok, 4000); });
      await wait(1400); if (over) return;
      const a = await ask("look", 3000);
      if (!a) { report.timedOut = true; return end(); }
      report.open = a.probe; if (a.shot) report.shots.push({ src: a.shot, caption: "Al abrir" });
      await ask("interact", 1500); await wait(1500); if (over) return;
      const b = await ask("look", 3000);
      if (!b) report.timedOut = true;
      else { report.after = b.probe; if (b.shot) report.shots.push({ src: b.shot, caption: b.probe?.clicked ? `Después de ${b.probe.clicked}` : "En marcha" }); }
      end();
    })();
  });
}
