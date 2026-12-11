import { useEffect, useState } from "react";
import { collection, doc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import { auth, db, storage } from "../../lib/firebase";
import { DEFAULT_PUBLIC, usePublicConfig, type PublicConfig, type SpecialInteraction } from "../../lib/publicConfig";
import ErrorCard from "../ErrorCard";
import { compressImage } from "../../lib/image";
import { LIB_MAX_CHARS, LIB_SIZES, storeImageData as storeLibraryImage } from "../../lib/libraryImage";

export const MAX_LIBRARY = 100;
/** Sube audio/vídeo a Firebase Storage; si Storage no está activado, avisa en vez de quedarse «Subiendo…» para siempre. */
async function uploadToStorage(path: string, file: File): Promise<string> {
  if (!storage) throw new Error("Firebase Storage no está configurado. Pega una URL https:// del audio o vídeo.");
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("Firebase Storage no responde: actívalo en Firebase Console → Storage, o pega una URL https:// del archivo.")), 45_000));
  const snap = await Promise.race([uploadBytes(ref(storage, path), file, { contentType: file.type }), timeout]);
  return getDownloadURL(snap.ref);
}

const Toggle = ({ on, set, label, help }: { on: boolean; set: (v: boolean) => void; label: string; help?: string }) =>
  <label className="toggle-row"><input type="checkbox" role="switch" checked={on} onChange={e => set(e.target.checked)}/><span className="toggle-ui" aria-hidden/><span><b>{label}</b>{help && <small className="muted">{help}</small>}</span></label>;

/** «Configuración»: cambia Mon IA en vivo (sin subir zips ni desplegar). */
export default function AppConfig() {
  const live = usePublicConfig(); const [c, setC] = useState<PublicConfig>(DEFAULT_PUBLIC); const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState(""); const [encyclopediaImages, setEncyclopediaImages] = useState<{id:string;entryId:string;name:string;data:string}[]>([]); const [error, setError] = useState<unknown>(null); const [msg, setMsg] = useState("");
  useEffect(() => { if (!dirty) setC(live); }, [live, dirty]);
  const up = (f: (x: PublicConfig) => PublicConfig) => { setC(f); setDirty(true); };
  useEffect(() => { if (!db) return; void getDocs(collection(db, "knowledgeImages")).then(s => setEncyclopediaImages(s.docs.map(d => ({ id:d.id, entryId:String(d.data().entryId || ""), name:String(d.data().caption || `Imagen ${d.id.slice(0,6)}`), data:String(d.data().data || "") })).filter(x => x.data.startsWith("data:image/")))).catch(() => undefined); }, []);
  const [libUrl, setLibUrl] = useState("");
  const addToLibrary = (img: { id: string; name: string; url: string; subject?: string; description?: string }) => up(x => ({ ...x, imageLibrary: [...x.imageLibrary.filter(y => y.id !== img.id), img].slice(-MAX_LIBRARY) }));
  async function addLibraryImages(files: File[]) {
    if (!auth?.currentUser) throw new Error("Inicia sesión como administrador.");
    const room = MAX_LIBRARY - c.imageLibrary.length;
    if (room <= 0) throw new Error(`La biblioteca ya tiene ${MAX_LIBRARY} imágenes. Quita alguna para subir más.`);
    for (const [n, file] of files.slice(0, room).entries()) {
      setUploading(`gallery:${n + 1}/${Math.min(files.length, room)}`);
      const data = await compressImage(file, LIB_MAX_CHARS, LIB_SIZES);
      const name = file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 100) || "Imagen";
      addToLibrary({ id: `gallery-${Date.now()}-${n}`, name, url: await storeLibraryImage(name, data) });
    }
    setMsg("Imagen añadida. Pulsa «Guardar cambios» para que quede en la biblioteca.");
  }
  function addLibraryUrl() {
    const url = libUrl.trim();
    if (!/^https:\/\/\S+$/i.test(url)) { setError(new Error("Pega una URL que empiece por https://")); return; }
    if (c.imageLibrary.length >= MAX_LIBRARY) { setError(new Error(`La biblioteca ya tiene ${MAX_LIBRARY} imágenes.`)); return; }
    const name = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "Imagen web").slice(0, 100);
    addToLibrary({ id: `url-${Date.now()}`, name, url }); setLibUrl("");
  }
  async function importEncyclopediaImage(item: {id:string;entryId:string;name:string;data:string}) {
    const id = `ency-${item.id}`; if (c.imageLibrary.some(x=>x.id===id)) return;
    if (c.imageLibrary.length >= MAX_LIBRARY) throw new Error(`La biblioteca ya tiene ${MAX_LIBRARY} imágenes.`);
    let data = item.data;
    if (data.length > LIB_MAX_CHARS || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(data)) {
      const blob = await (await fetch(data)).blob();
      data = await compressImage(new File([blob], `${item.id}.png`, { type: blob.type || "image/png" }), LIB_MAX_CHARS, LIB_SIZES);
    }
    // «Quién aparece» = la ficha de la que viene (p. ej. «pingui» → Pingüi), para que Mon IA no la use con otro personaje.
    addToLibrary({ id, name: item.name, subject: item.entryId.replace(/-/g, " "), url: await storeLibraryImage(item.name, data) });
  }
  async function save() {
    if (!db) return; setBusy(true); setError(null);
    try { // mergeFields: se reemplazan solo los ajustes de esta pestaña; el modo presentación (otro campo) no se toca.
    await setDoc(doc(db, "config", "public"), { ...c, updatedAt: serverTimestamp() }, { mergeFields: [...Object.keys(c), "updatedAt"] }); setDirty(false); setMsg("Guardado. Se aplica para todos en unos segundos."); }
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
      <div className="row wrap"><label className="secondary small file-upload">Subir imágenes a la biblioteca<input type="file" accept="image/*" multiple hidden disabled={uploading.startsWith("gallery") || c.imageLibrary.length>=MAX_LIBRARY} onChange={async e=>{const files=[...(e.target.files??[])];e.target.value="";if(!files.length)return;try{await addLibraryImages(files);}catch(err){setError(err);}finally{setUploading("");}}}/></label><small className="muted">{uploading.startsWith("gallery")?`Subiendo ${uploading.slice(8)}…`:`${c.imageLibrary.length}/${MAX_LIBRARY} imágenes`}</small></div>
      <div className="row"><input value={libUrl} onChange={e=>setLibUrl(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")addLibraryUrl();}} placeholder="O pega la URL https:// de una imagen de internet"/><button className="secondary small" onClick={addLibraryUrl} disabled={!libUrl.trim()}><Plus size={13}/> Añadir URL</button></div>
      {encyclopediaImages.length>0 && <label className="field">Importar imagen de la enciclopedia<select defaultValue="" onChange={async e=>{const item=encyclopediaImages.find(x=>x.id===e.target.value);e.target.value="";if(!item)return;setUploading(`ency:${item.id}`);try{await importEncyclopediaImage(item);setMsg("Imagen importada. Pulsa «Guardar cambios».");}catch(err){setError(err);}finally{setUploading("");}}}><option value="">Elegir imagen…</option>{encyclopediaImages.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
      {c.imageLibrary.length>0 && <p className="tiny muted">Rellena «Quién o qué aparece» en cada imagen: Mon IA solo usa una imagen para el personaje o tema que pongas ahí y solo recibe las que tienen que ver con la pregunta.</p>}
      {c.imageLibrary.length>0 && <div className="grid2">{c.imageLibrary.map(img=>{ const edit=(patch: Partial<typeof img>)=>up(x=>({...x,imageLibrary:x.imageLibrary.map(y=>y.id===img.id?{...y,...patch}:y)})); return <div className="row" key={img.id} style={{alignItems:"flex-start"}}><img src={img.url} alt={img.name} style={{width:64,height:52,objectFit:"cover",borderRadius:8}}/><div style={{flex:1,display:"grid",gap:4}}><input className="small" value={img.name} maxLength={100} onChange={e=>edit({name:e.target.value})} aria-label="Nombre de la imagen" placeholder="Nombre"/><input className="small" value={img.subject ?? ""} maxLength={100} onChange={e=>edit({subject:e.target.value})} placeholder="Quién o qué aparece (p. ej. Pingüi)" aria-label="Quién o qué aparece"/><input className="small" value={img.description ?? ""} maxLength={300} onChange={e=>edit({description:e.target.value})} placeholder="Descripción breve (lo que se ve)" aria-label="Descripción de la imagen"/>{!img.subject?.trim() && <small className="warn tiny">Sin «quién aparece», Mon IA solo la usará si el nombre coincide con la pregunta.</small>}</div><button className="ghost small" title="Quitar de la biblioteca" onClick={()=>up(x=>({...x,imageLibrary:x.imageLibrary.filter(y=>y.id!==img.id)}))}><Trash2 size={13}/></button></div>; })}</div>}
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
        {([ ["imageUrl","Imagen (URL HTTPS o archivo)","image/*"], ["audioUrl","Audio","audio/*"], ["videoUrl","Video","video/*"] ] as const).map(([key,label,accept]) => <div className="field" key={key}><label>{label} (URL opcional)</label><input value={r[key]} placeholder={`URL de ${label.toLowerCase()}`} onChange={e => up(x => ({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,[key]:e.target.value}:z)}))}/><div className="row"><label className="secondary small file-upload">Adjuntar {label.toLowerCase()}<input type="file" accept={accept} hidden disabled={(key!=="imageUrl" && !storage) || uploading===`${i}-${key}`} onChange={async e => { const file=e.target.files?.[0]; e.target.value=""; if(!file || !auth?.currentUser) return; setUploading(`${i}-${key}`); try { const url = key==="imageUrl" ? await storeLibraryImage(file.name.slice(0,100), await compressImage(file, LIB_MAX_CHARS, LIB_SIZES)) : await uploadToStorage(`public-interactions/${auth.currentUser.uid}/${r.id}/${key}-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80)}`, file); up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,[key]:url}:z)})); } catch(err) { setError(err); } finally {setUploading("");} }}/>{uploading===`${i}-${key}`?"Subiendo…":"Elegir archivo"}</label><small className="muted">{r[key] ? "Contenido adjunto" : "Puedes pegar una URL o subir un archivo"}</small></div></div>)}
        <div className="tiny muted">Transiciones de sonido (milisegundos; 0 = desactivado)</div>
        <div className="grid2">
          {([ ["audioFadeInMs","Audio: Fade In"], ["audioFadeOutMs","Audio: Fade Out"], ["videoFadeInMs","Vídeo: Fade In"], ["videoFadeOutMs","Vídeo: Fade Out"] ] as const).map(([key,label]) => <label className="field" key={key}>{label}<input type="number" min={0} max={30000} step={100} value={r[key]} onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,[key]:Math.max(0,Math.min(30000,Number(e.target.value)||0))}:z)}))}/></label>)}
        </div>
        <div className="tiny muted">Botones de la tarjeta</div>
        {r.buttons.map((b,j)=><div className="row" key={j}><input value={b.label} maxLength={40} placeholder="Texto del botón" onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,k)=>k===i?{...z,buttons:z.buttons.map((q,n)=>n===j?{...q,label:e.target.value}:q)}:z)}))}/><input value={b.prompt} maxLength={300} placeholder="Acción: mensaje que enviará a Mon IA" onChange={e=>up(x=>({...x,interactions:x.interactions.map((z,k)=>k===i?{...z,buttons:z.buttons.map((q,n)=>n===j?{...q,prompt:e.target.value}:q)}:z)}))}/><button className="ghost small" onClick={()=>up(x=>({...x,interactions:x.interactions.map((z,k)=>k===i?{...z,buttons:z.buttons.filter((_,n)=>n!==j)}:z)}))}><Trash2 size={13}/></button></div>)}
        {r.buttons.length<4 && <button className="secondary small" onClick={()=>up(x=>({...x,interactions:x.interactions.map((z,j)=>j===i?{...z,buttons:[...z.buttons,{label:"",prompt:""}]}:z)}))}><Plus size={13}/> Añadir botón</button>}
      </div>)}
      {c.interactions.length<20 && <button className="secondary small" onClick={()=>up(x=>({...x,interactions:[...x.interactions,{id:`interaction-${Date.now()}`,enabled:true,trigger:"",match:"contains",title:"",note:"",appearance:"card",imagePosition:"top",imageUrl:"",audioUrl:"",videoUrl:"",audioFadeInMs:0,audioFadeOutMs:0,videoFadeInMs:0,videoFadeOutMs:0,buttons:[]}]}))}><Plus size={13}/> Crear interacción especial</button>}
      <p className="tiny muted">Las imágenes se guardan en Mon IA directamente. Para subir audio o vídeo hace falta Firebase Storage activado; si no, pega una URL https://.</p>
    </div>
    <div className="panel"><h3>Invitados (sin cuenta)</h3>
      <Toggle on={c.guests.enabled} set={v => up(x => ({ ...x, guests: { ...x.guests, enabled: v } }))} label="Permitir chatear sin cuenta"/>
      <div className="grid2"><label className="field">Mensajes por invitado<input type="number" min={0} max={200} value={c.guests.messages} onChange={e => up(x => ({ ...x, guests: { ...x.guests, messages: Number(e.target.value) } }))}/></label>
        <label className="field">Máximo al día por conexión<input type="number" min={0} max={2000} value={c.guests.ipPerDay} onChange={e => up(x => ({ ...x, guests: { ...x.guests, ipPerDay: Number(e.target.value) } }))}/></label></div>
    </div>
    <div className="panel"><h3>Funciones</h3>
      <Toggle on={c.code.agent} set={v => up(x => ({ ...x, code: { ...x.code, agent: v } }))} label="Agente de Mon Code" help="El editor sigue funcionando aunque lo apagues."/>
      <label className="field">Instrucciones adicionales de Mon Code<textarea rows={4} maxLength={3000} value={c.code.instructions} onChange={e => up(x => ({ ...x, code: { ...x.code, instructions: e.target.value } }))} placeholder="Ej.: prioriza accesibilidad, rendimiento móvil, pruebas y cambios pequeños…"/></label>
      <Toggle on={c.apps.publish} set={v => up(x => ({ ...x, apps: { ...x.apps, publish: v } }))} label="Publicar apps" help="Las ya publicadas siguen abriendo."/>
      <Toggle on={c.apps.ai} set={v => up(x => ({ ...x, apps: { ...x.apps, ai: v } }))} label="IA dentro de las apps de Mon Code" help="Personajes y chatbots en los juegos y apps (window.MonIA). Cada respuesta gasta 1 mensaje del plan del creador."/>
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
