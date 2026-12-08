import { useEffect, useState } from "react";
import { collection, doc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes, uploadString } from "firebase/storage";
import { ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import { auth, db, storage } from "../../lib/firebase";
import { DEFAULT_PUBLIC, usePublicConfig, type PublicConfig, type SpecialInteraction } from "../../lib/publicConfig";
import ErrorCard from "../ErrorCard";

const Toggle = ({ on, set, label, help }: { on: boolean; set: (v: boolean) => void; label: string; help?: string }) =>
  <label className="toggle-row"><input type="checkbox" role="switch" checked={on} onChange={e => set(e.target.checked)}/><span className="toggle-ui" aria-hidden/><span><b>{label}</b>{help && <small className="muted">{help}</small>}</span></label>;

/** «Configuración»: cambia Mon IA en vivo (sin subir zips ni desplegar). */
export default function AppConfig() {
  const live = usePublicConfig(); const [c, setC] = useState<PublicConfig>(DEFAULT_PUBLIC); const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState(""); const [encyclopediaImages, setEncyclopediaImages] = useState<{id:string;name:string;data:string}[]>([]); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  useEffect(() => { if (!dirty) setC(live); }, [live, dirty]);
  const up = (f: (x: PublicConfig) => PublicConfig) => { setC(f); setDirty(true); };
  useEffect(() => { if (!db) return; void getDocs(collection(db, "knowledgeImages")).then(s => setEncyclopediaImages(s.docs.map(d => ({ id:d.id, name:String(d.data().caption || `Imagen ${d.id.slice(0,6)}`), data:String(d.data().data || "") })).filter(x => x.data.startsWith("data:image/")))).catch(() => undefined); }, []);
  async function addLibraryImage(file: File) {
    if (!storage || !auth?.currentUser) throw new Error("Inicia sesión como administrador y configura Firebase Storage.");
    if (!file.type.startsWith("image/")) throw new Error("Elige un archivo de imagen.");
    if (file.size > 12 * 1024 * 1024) throw new Error("La imagen debe pesar menos de 12 MB.");
    const id = `gallery-${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
    const path = `public-interactions/${auth.currentUser.uid}/gallery/${id}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-70)}`;
    const snap = await uploadBytes(ref(storage,path),file,{contentType:file.type}); const url = await getDownloadURL(snap.ref);
    up(x => ({...x,imageLibrary:[...x.imageLibrary,{id,name:file.name.slice(0,100),url}].slice(-40)}));
  }
  async function importEncyclopediaImage(item: {id:string;name:string;data:string}) {
    if (!storage || !auth?.currentUser) throw new Error("Configura Firebase Storage para importar imágenes.");
    const id = `ency-${item.id}`; if (c.imageLibrary.some(x=>x.id===id)) return;
    const path = `public-interactions/${auth.currentUser.uid}/gallery/${id}.png`;
    const snap = await uploadString(ref(storage,path),item.data,"data_url"); const url = await getDownloadURL(snap.ref);
    up(x=>({...x,imageLibrary:[...x.imageLibrary,{id,name:item.name,url}].slice(-40)}));
  }
  async function save() {
    if (!db) return; setBusy(true); setError(null);
    try { await setDoc(doc(db, "config", "public"), { ...c, updatedAt: serverTimestamp() }); setDirty(false); setMsg("Guardado. Se aplica para todos en unos segundos."); }
    catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="cfg">
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {msg && <div className="cmd-toast" onClick={() => setMsg("")}>{msg}</div>}
    <div className="panel"><h3>Aviso para todos</h3>
      <Toggle on={c.announcement.active} set={v => up(x => ({ ...x, announcement: { ...x.announcement, active: v } }))} label="Mostrar aviso arriba del chat" help="Novedades, eventos del clan, mantenimiento programado…"/>
      <textarea rows={2} maxLength={300} value={c.announcement.text} onChange={e => up(x => ({ ...x, announcement: { ...x.announcement, text: e.target.value } }))} placeholder="Ej.: ¡Nuevo juego del clan disponible!"/>
      <div className="seg">{([["info", "Informativo"], ["ok", "Buena noticia"], ["warn", "Importante"]] as const).map(([v, l]) => <button key={v} className={c.announcement.level === v ? "on" : ""} onClick={() => up(x => ({ ...x, announcement: { ...x.announcement, level: v } }))}>{l}</button>)}</div>
    </div>
    <div className="panel"><h3>Modo mantenimiento</h3>
      <Toggle on={c.maintenance.active} set={v => up(x => ({ ...x, maintenance: { ...x.maintenance, active: v } }))} label="Pausar el chat para todos (menos administradores)" help="Útil si un proveedor falla o estás cambiando algo."/>
      <input value={c.maintenance.message} maxLength={300} onChange={e => up(x => ({ ...x, maintenance: { ...x.maintenance, message: e.target.value } }))}/>
    </div>
    <div className="panel"><h3>Mon Pics y Mon Stickys</h3>
      <Toggle on={c.images.enabled} set={v => up(x => ({ ...x, images: { ...x.images, enabled: v } }))} label="Mon Pics activo" help="Crear y transformar imágenes con IA."/>
      <Toggle on={c.images.stickys} set={v => up(x => ({ ...x, images: { ...x.images, stickys: v } }))} label="Mon Stickys con IA activo" help="Los stickers con fotos propias funcionan siempre."/>
      <label className="field">Tope de imágenes al día para TODOS (cuida el plan gratis de Cloudflare, ~150)<input type="number" min={0} max={5000} value={c.images.perDayGlobal} onChange={e => up(x => ({ ...x, images: { ...x.images, perDayGlobal: Number(e.target.value) } }))}/></label>
      <label className="field">Modelo predeterminado de Mon Pics
        <select value={c.images.defaultModel} onChange={e => up(x => ({ ...x, images: { ...x.images, defaultModel: e.target.value as PublicConfig["images"]["defaultModel"] } }))}>
          <option value="Mon-2.4-Picture">Mon-2.4-Picture · Flux Schnell (crear)</option>
          <option value="Mon-2.4-Picture-Edit">Mon-2.4-Picture-Edit · Stable Diffusion (transformar foto)</option>
        </select></label>
      <label className="field">Instrucciones de estilo para Mon Pics<textarea rows={3} maxLength={1200} value={c.images.promptGuidance} onChange={e => up(x => ({ ...x, images: { ...x.images, promptGuidance: e.target.value } }))} placeholder="Ej.: priorizar imágenes limpias, sujetos completos y fondos coherentes…"/></label>
      <p className="tiny muted">Las imágenes por persona y plan se cambian en «Consumo» → Límites de los planes. El modo de edición requiere adjuntar una foto.</p>
    </div>
    <div className="panel interaction-admin"><h3><ImagePlus size={17}/> Biblioteca de imágenes del chat</h3>
      <p className="tiny muted">Sube imágenes reutilizables, importa las de la enciclopedia y selecciónalas en cualquier interacción. También puedes pegar una URL HTTPS de una imagen encontrada en Chrome.</p>
      <div className="row wrap"><label className="secondary small file-upload">Subir imagen a la biblioteca<input type="file" accept="image/*" hidden disabled={!storage || uploading==="gallery" || c.imageLibrary.length>=40} onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f)return;setUploading("gallery");try{await addLibraryImage(f);}catch(err){setError(err);}finally{setUploading("");}}}/></label><small className="muted">{uploading==="gallery"?"Subiendo…":`${c.imageLibrary.length}/40 imágenes`}</small></div>
      {encyclopediaImages.length>0 && <label className="field">Importar imagen de la enciclopedia<select defaultValue="" onChange={async e=>{const item=encyclopediaImages.find(x=>x.id===e.target.value);e.target.value="";if(!item)return;setUploading(item.id);try{await importEncyclopediaImage(item);}catch(err){setError(err);}finally{setUploading("");}}}><option value="">Elegir imagen…</option>{encyclopediaImages.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
      {c.imageLibrary.length>0 && <div className="grid2">{c.imageLibrary.map(img=><div className="row" key={img.id} style={{alignItems:"center"}}><img src={img.url} alt={img.name} style={{width:64,height:52,objectFit:"cover",borderRadius:8}}/><span className="tiny" style={{flex:1}}>{img.name}</span><button className="ghost small" title="Quitar de la biblioteca" onClick={()=>up(x=>({...x,imageLibrary:x.imageLibrary.filter(y=>y.id!==img.id)}))}><Trash2 size={13}/></button></div>)}</div>}
    </div>
    <div className="panel interaction-admin"><h3>Interacciones especiales del chat</h3>
      <p className="tiny muted">Crea reglas: cuando alguien escriba una frase o haga una pregunta que coincida, Mon IA mostrará una tarjeta con notas, imágenes, audio, video y botones. Máximo 20 reglas y 4 botones por regla.</p>
      {c.interactions.map((r, i) => <div className="interaction-edit" key={r.id}>
        <div className="row between"><b>Interacción {i + 1}</b><div className="row"><Toggle on={r.enabled} set={v => up(x => ({ ...x, interactions: x.interactions.map((z,j) => j===i ? {...z,enabled:v} : z) }))} label="Activa"/><button className="ghost small" onClick={() => up(x => ({...x, interactions:x.interactions.filter((_,j)=>j!==i)}))} aria-label="Eliminar interacción"><Trash2 size={14}/></button></div></div>
        <label className="field">Activar cuando el mensaje…<input value={r.trigger} maxLength={120} placeholder="Ej.: ¿Qué son las Esferas de Poder?" onChange={e => up(x => ({...x, interactions:x.interactions.map((z,j)=>j===i?{...z,trigger:e.target.value}:z)}))}/></label>
        <label className="field">Tipo de coincidencia<select value={r.match} onChange={e => up(x => ({...x, interactions:x.interactions.map((z,j)=>j===i?{...z,match:e.target.value as SpecialInteraction["match"]}:z)}))}><option value="contains">Contiene esta frase</option><option value="starts">Empieza con esta frase</option><option value="question">Pregunta sobre esta frase</option></select></label>
        <label className="field">Título de la tarjeta<input value={r.title} maxLength={100} placeholder="Ej.: Esferas de Poder" onChange={e => up(x => ({...x, interactions:x.interactions.map((z,j)=>j===i?{...z,title:e.target.value}:z)}))}/></label>
        <label className="field">Estilo visual<select value={r.appearance} onChange={e => up(x => ({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,appearance:e.target.value as SpecialInteraction["appearance"]}:z)}))}><option value="card">Tarjeta moderna</option><option value="sticky">Post-it adhesivo</option><option value="paper">Hoja de papel</option></select></label>
        <label className="field">Posición de la imagen<select value={r.imagePosition} onChange={e => up(x => ({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,imagePosition:e.target.value as SpecialInteraction["imagePosition"]}:z)}))}><option value="top">Arriba del texto</option><option value="side">Al lado del texto</option></select></label>
        <label className="field">Elegir imagen de tu biblioteca<select value={c.imageLibrary.some(img=>img.url===r.imageUrl)?r.imageUrl:""} onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,imageUrl:e.target.value}:z)}))}><option value="">Sin imagen de biblioteca</option>{c.imageLibrary.map(img=><option key={img.id} value={img.url}>{img.name}</option>)}</select></label>
        <label className="field">Nota / texto especial<textarea rows={3} maxLength={1000} value={r.note} placeholder="Información breve, instrucciones o mensaje…" onChange={e => up(x => ({...x, interactions:x.interactions.map((z,j)=>j===i?{...z,note:e.target.value}:z)}))}/></label>
        {([ ["imageUrl","Imagen (URL HTTPS o archivo)","image/*"], ["audioUrl","Audio","audio/*"], ["videoUrl","Video","video/*"] ] as const).map(([key,label,accept]) => <div className="field" key={key}><label>{label} (URL opcional)</label><input value={r[key]} placeholder={`URL de ${label.toLowerCase()}`} onChange={e => up(x => ({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,[key]:e.target.value}:z)}))}/><div className="row"><label className="secondary small file-upload">Adjuntar {label.toLowerCase()}<input type="file" accept={accept} hidden disabled={!storage || uploading===`${i}-${key}`} onChange={async e => { const file=e.target.files?.[0]; e.target.value=""; if(!file || !storage || !auth?.currentUser) return; setUploading(`${i}-${key}`); try { const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80); const path=`public-interactions/${auth.currentUser.uid}/${r.id}/${key}-${Date.now()}-${safe}`; const snap=await uploadBytes(ref(storage,path),file,{contentType:file.type}); const url=await getDownloadURL(snap.ref); up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,[key]:url}:z)})); } catch(err) { setError(err); } finally {setUploading("");} }}/>{uploading===`${i}-${key}`?"Subiendo…":"Elegir archivo"}</label><small className="muted">{r[key] ? "Contenido adjunto" : "Puedes pegar una URL o subir un archivo"}</small></div></div>)}
        <div className="tiny muted">Transiciones de sonido (milisegundos; 0 = desactivado)</div>
        <div className="grid2">
          {([ ["audioFadeInMs","Audio: Fade In"], ["audioFadeOutMs","Audio: Fade Out"], ["videoFadeInMs","Vídeo: Fade In"], ["videoFadeOutMs","Vídeo: Fade Out"] ] as const).map(([key,label]) => <label className="field" key={key}>{label}<input type="number" min={0} max={30000} step={100} value={r[key]} onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,[key]:Math.max(0,Math.min(30000,Number(e.target.value)||0))}:z)}))}/></label>)}
        </div>
        <div className="tiny muted">Botones de la tarjeta</div>
        {r.buttons.map((b,j)=><div className="row" key={j}><input value={b.label} maxLength={40} placeholder="Texto del botón" onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,k)=>k===i?{...z,buttons:z.buttons.map((q,n)=>n===j?{...q,label:e.target.value}:q)}:z)}))}/><input value={b.prompt} maxLength={300} placeholder="Acción: mensaje que enviará a Mon IA" onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,k)=>k===i?{...z,buttons:z.buttons.map((q,n)=>n===j?{...q,prompt:e.target.value}:q)}:z)}))}/><button className="ghost small" onClick={()=>up(x=>({...x,interactions:x.interactions.map((z,k)=>k===i?{...z,buttons:z.buttons.filter((_,n)=>n!==j)}:z)}))}><Trash2 size={13}/></button></div>)}
        {r.buttons.length<4 && <button className="secondary small" onClick={()=>up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,buttons:[...z.buttons,{label:"",prompt:""}]}:z)}))}><Plus size={13}/> Añadir botón</button>}
      </div>)}
      {c.interactions.length<20 && <button className="secondary small" onClick={()=>up(x=>({...x,interactions:[...x.interactions,{id:`interaction-${Date.now()}`,enabled:true,trigger:"",match:"contains",title:"",note:"",appearance:"card",imagePosition:"top",imageUrl:"",audioUrl:"",videoUrl:"",audioFadeInMs:0,audioFadeOutMs:0,videoFadeInMs:0,videoFadeOutMs:0,buttons:[]}]}))}><Plus size={13}/> Crear interacción especial</button>}
      {!storage && <p className="tiny warn">Para adjuntar archivos, configura VITE_FIREBASE_STORAGE_BUCKET y las reglas de Storage. Las URL externas siguen funcionando.</p>}
    </div>
    <div className="panel"><h3>Invitados (sin cuenta)</h3>
      <Toggle on={c.guests.enabled} set={v => up(x => ({ ...x, guests: { ...x.guests, enabled: v } }))} label="Permitir chatear sin cuenta"/>
      <div className="grid2"><label className="field">Mensajes por invitado<input type="number" min={0} max={200} value={c.guests.messages} onChange={e => up(x => ({ ...x, guests: { ...x.guests, messages: Number(e.target.value) } }))}/></label>
        <label className="field">Máximo al día por conexión<input type="number" min={0} max={2000} value={c.guests.ipPerDay} onChange={e => up(x => ({ ...x, guests: { ...x.guests, ipPerDay: Number(e.target.value) } }))}/></label></div>
    </div>
    <div className="panel"><h3>Funciones</h3>
      <Toggle on={c.code.agent} set={v => up(x => ({ ...x, code: { ...x.code, agent: v } }))} label="Agente de Mon Code" help="El editor sigue funcionando aunque lo apagues."/>
      <label className="field">Instrucciones adicionales de Mon Code<textarea rows={4} maxLength={3000} value={c.code.instructions} onChange={e => up(x => ({ ...x, code: { ...x.code, instructions: e.target.value } }))} placeholder="Ej.: prioriza accesibilidad, rendimiento móvil, pruebas y cambios pequeños…"/></label>
      <Toggle on={c.apps.publish} set={v => up(x => ({ ...x, apps: { publish: v } }))} label="Publicar apps" help="Las ya publicadas siguen abriendo."/>
    </div>
    <div className="panel"><h3>Sugerencias del chat</h3>
      <p className="tiny muted">Los botones que salen al abrir el chat (hasta 6). Vacío = las de siempre.</p>
      {c.suggestions.map((s, i) => <div key={i} className="row"><input value={s.label} maxLength={60} placeholder="Texto del botón (con emoji)" onChange={e => up(x => ({ ...x, suggestions: x.suggestions.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) }))}/>
        <input value={s.prompt} maxLength={400} placeholder="Lo que se envía a la IA" onChange={e => up(x => ({ ...x, suggestions: x.suggestions.map((y, j) => (j === i ? { ...y, prompt: e.target.value } : y)) }))}/>
        <button className="ghost small" onClick={() => up(x => ({ ...x, suggestions: x.suggestions.filter((_, j) => j !== i) }))} aria-label="Quitar sugerencia"><Trash2 size={13}/></button></div>)}
      {c.suggestions.length < 6 && <button className="secondary small" onClick={() => up(x => ({ ...x, suggestions: [...x.suggestions, { label: "", prompt: "" }] }))}><Plus size={13}/> Añadir sugerencia</button>}
    </div>
    <div className="cfg-save"><button className="primary" disabled={!dirty || busy} onClick={() => void save()}><Save size={15}/> {busy ? "Guardando…" : dirty ? "Guardar cambios" : "Sin cambios"}</button>
      {dirty && <button className="ghost" onClick={() => { setC(live); setDirty(false); }}>Descartar</button>}</div>
  </div>;
}
