// IA dentro de las apps de Mon Code: lo que se inyecta en la app (window.MonIA) y la detección de «quiero IA».
// Lógica pura (sin Firebase) para poder probarla. El reenvío al servidor está en appBridge.ts.

/** Mensajes app → Mon IA llevan __monIA: 1; Mon IA → app llevan __monIA: 2. */
export const BRIDGE_TO_HOST = 1;
export const BRIDGE_TO_APP = 2;

/**
 * Script que se inyecta en la app (vista previa de Mon Code o app publicada). La app corre en un marco aislado
 * sin la sesión de nadie: solo puede pedirle texto a la página de Mon IA que la contiene, nunca ve claves ni cuentas.
 */
export const MONIA_BRIDGE = `<script>(function(){if(window.MonIA)return;var n=0,p={};
addEventListener("message",function(e){var d=e.data;if(!d||d.__monIA!==2||e.source!==parent)return;var q=p[d.id];if(!q)return;
if(d.delta){q.t+=d.delta;try{q.o&&q.o(q.t)}catch(x){}}
if(d.done){clearTimeout(q.k);delete p[d.id];q.r(typeof d.text==="string"?d.text:q.t)}
if(d.error){clearTimeout(q.k);delete p[d.id];q.j(new Error(String(d.error)))}});
function chat(o){o=o||{};return new Promise(function(r,j){
if(parent===window){j(new Error("La IA solo funciona dentro de Mon IA."));return}
var id="m"+(++n)+"_"+Date.now();var q={r:r,j:j,t:"",o:typeof o.onText==="function"?o.onText:null};p[id]=q;
q.k=setTimeout(function(){if(p[id]){delete p[id];j(new Error("La IA tardó demasiado en responder. Inténtalo de nuevo."))}},150000);
var m=Array.isArray(o.messages)?o.messages.map(function(x){return{role:x&&x.role==="assistant"?"assistant":"user",content:String(x&&x.content!=null?x.content:"")}}):[];
parent.postMessage({__monIA:1,id:id,system:String(o.system||""),messages:m,maxTokens:Number(o.maxTokens)||0},"*")})}
window.MonIA={version:1,chat:chat,ask:function(t,o){o=o||{};return chat({system:o.system,maxTokens:o.maxTokens,onText:o.onText,messages:[{role:"user",content:String(t)}]})}};})();</script>`;

/** Mete window.MonIA al principio del <head> (antes que el código de la app). */
export function injectMonIA(html: string): string {
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + MONIA_BRIDGE) : MONIA_BRIDGE + html;
}

/** ¿El código del proyecto ya usa la IA de Mon IA? */
export const usesMonIA = (code: string) => /\bMonIA\s*\.\s*(chat|ask)\b/.test(code);

/** ¿La petición al agente pide IA dentro del proyecto? Sirve para preguntar antes qué modelo usará. */
export function wantsAppAi(text: string): boolean {
  const t = text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return /(^|[^a-z])(ia|i\.a\.|ai|inteligencia artificial|chat ?bot|gpt|llm)([^a-z]|$)/.test(t)
    || /(^|[^a-z])mon ?ia([^a-z]|$)/.test(t)
    || /(^|[^a-z])(npc|personaje|bot|asistente|mascota)s?[^.]{0,40}(hable|hablen|habla|conversa|converse|responda|respondan|piense|chatee)/.test(t);
}

/** Modelos que puede usar la IA de una app: los del plan menos el de fotos. */
export const appAiModels = (models: string[]) => models.filter(m => m !== "Mon-2.4-Picture");
