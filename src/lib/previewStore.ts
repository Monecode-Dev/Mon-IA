// Mon Code: localStorage propio para la vista previa aislada (pieza sin Firebase, la usan la vista previa y las pruebas).
/**
 * Guardado de la vista previa: el iframe está aislado (sin mismo origen, por seguridad) y ahí localStorage falla.
 * Este puente le da a la app un localStorage propio que vive en Mon Code por proyecto: lo que guarda la app
 * (una lista de tareas, notas, récords) sigue ahí al recargar la vista previa. sessionStorage queda en memoria.
 * Sin `data` es solo memoria (para las pruebas automáticas del agente).
 */
export function storageBridge(data?: Record<string, string>): string {
  const init = encodeURIComponent(JSON.stringify(data ?? {}));
  const persist = data ? 1 : 0;
  return `<script>(function(){var d={};try{d=JSON.parse(decodeURIComponent("${init}"))||{}}catch(e){}
function mk(get,set,keep){return{getItem:function(k){var o=get();k=String(k);return Object.prototype.hasOwnProperty.call(o,k)?o[k]:null},setItem:function(k,v){var o=get();o[String(k)]=String(v);keep()},removeItem:function(k){delete get()[String(k)];keep()},clear:function(){set({});keep()},key:function(i){return Object.keys(get())[i]||null},get length(){return Object.keys(get()).length}}}
var t=0;function save(){if(!${persist})return;clearTimeout(t);t=setTimeout(function(){try{parent.postMessage({__monStore:1,data:d},"*")}catch(e){}},150)}
var ls=mk(function(){return d},function(v){d=v},save);var sd={};var ss=mk(function(){return sd},function(v){sd=v},function(){});
try{Object.defineProperty(window,"localStorage",{value:ls,configurable:true})}catch(e){}
try{Object.defineProperty(window,"sessionStorage",{value:ss,configurable:true})}catch(e){}
})();</script>`;
}
/** Dónde guarda Mon Code lo que la app de un proyecto guardó en su vista previa (como mucho ~1 MB). */
export const previewStoreKey = (projectId: string) => `mon-code-store:${projectId}`;
export const PREVIEW_STORE_MAX = 1_000_000;
export function loadPreviewStore(projectId: string): Record<string, string> {
  try { const v = JSON.parse(localStorage.getItem(previewStoreKey(projectId)) ?? "{}"); return v && typeof v === "object" ? v as Record<string, string> : {}; } catch { return {}; }
}
