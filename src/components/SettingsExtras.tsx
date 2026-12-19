// Configuración de los grandes sistemas: Mon Ligero, Mon Memoria y el modo voz.
import { useWakeSetting, wakeSupported } from "../lib/wakeWord";
import { disablePush, enablePush, pushNeedsInstall, pushState, testPush } from "../lib/push";
import { useEffect, useState } from "react";
import { Bell, Brain, Feather, Mic, Pencil, Plus, Trash2 } from "lucide-react";
import ErrorCard from "./ErrorCard";
import VoiceSettings from "./VoiceSettings";
import { sys, type MemoryState } from "../lib/systems";

export function LitePanel({ lite, setLite }: { lite: boolean; setLite: (on: boolean) => void }) {
  return <div className="panel"><h3><Feather size={16}/> Mon Ligero</h3>
    <p className="muted tiny">Para internet lento o teléfonos sencillos: quita animaciones y fondos, no abre solos los artefactos y pide respuestas más cortas. Se guarda en este dispositivo.</p>
    <label className="switch-row"><input type="checkbox" checked={lite} onChange={e => setLite(e.target.checked)}/> <span>{lite ? "Mon Ligero está encendido" : "Mon Ligero está apagado"}</span></label>
  </div>;
}

export function VoicePanel({ cloudAllowed }: { cloudAllowed: boolean }) {
  return <div className="panel"><h3><Mic size={16}/> Modo voz</h3>
    <p className="muted tiny">Abre el modo voz con el botón de ondas (arriba o junto al micrófono del chat) o con Ctrl+Mayús+Espacio. En el modo voz puedes manejar todo Mon IA hablando: di «¿qué puedo decir?» para ver ejemplos.</p>
    <VoiceSettings cloudAllowed={cloudAllowed}/>
    <WakeRow/>
  </div>;
}
function WakeRow() {
  const [on, set] = useWakeSetting();
  if (!wakeSupported()) return <p className="muted tiny">«Oye Mon» no funciona en este navegador. Prueba con Chrome o Edge.</p>;
  return <label className="switch-row"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)}/>
    <span>«Oye Mon»: con Mon IA abierta, di «Oye Mon» y se abre el modo voz. <small className="muted">El micrófono queda escuchando mientras la pestaña está visible. En algunos teléfonos Android puede sonar un aviso cada pocos segundos.</small></span></label>;
}

/** Mon Memoria: lo que Mon IA recuerda de ti entre conversaciones. Puedes verlo, editarlo, borrarlo o apagarlo. */
export function MemoryPanel() {
  const [m, setM] = useState<MemoryState | null>(null); const [error, setError] = useState<unknown>(null);
  const [text, setText] = useState(""); const [edit, setEdit] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => { void sys.memory("get").then(setM).catch(setError); }, []);
  const run = async (op: Parameters<typeof sys.memory>[0], extra: Parameters<typeof sys.memory>[1] = {}) => { setError(null); try { setM(await sys.memory(op, extra)); return true; } catch (e) { setError(e); return false; } };
  return <div className="panel"><h3><Brain size={16}/> Mon Memoria</h3>
    <p className="muted tiny">Mon IA recuerda datos útiles que le cuentas (tus proyectos, cómo prefieres las respuestas) para ayudarte mejor en cualquier conversación. Nunca guarda claves, tarjetas ni datos de salud. Cuando recuerda algo te avisa debajo de la respuesta.</p>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {!m ? <p className="muted">Cargando…</p> : <>
      <label className="switch-row"><input type="checkbox" checked={m.enabled} onChange={e => void run("enable", { enabled: e.target.checked })}/> <span>{m.enabled ? "La memoria está encendida" : "La memoria está apagada (Mon no usa ni guarda recuerdos)"}</span></label>
      <ul className="memory-list">{m.items.map(i => <li key={i.id}>
        {edit?.id === i.id ? <><input value={edit.text} maxLength={220} onChange={e => setEdit({ id: i.id, text: e.target.value })}/>
          <button className="primary small" onClick={() => void run("edit", edit).then(ok => ok && setEdit(null))}>Guardar</button><button className="ghost small" onClick={() => setEdit(null)}>Cancelar</button></>
          : <><span>{i.text}</span><small className="muted">{i.by === "persona" ? "lo escribiste tú" : "lo guardó Mon"}</small>
            <button className="ghost small" aria-label="Editar recuerdo" onClick={() => setEdit({ id: i.id, text: i.text })}><Pencil size={13}/></button>
            <button className="ghost small" aria-label="Borrar recuerdo" onClick={() => void run("delete", { id: i.id })}><Trash2 size={13}/></button></>}
      </li>)}
        {!m.items.length && <li className="muted tiny">Todavía no hay recuerdos.</li>}</ul>
      <div className="row"><input value={text} maxLength={220} placeholder="Agregar algo que Mon debe recordar" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && text.trim()) void run("add", { text }).then(ok => ok && setText("")); }}/>
        <button className="secondary small" disabled={!text.trim()} onClick={() => void run("add", { text }).then(ok => ok && setText(""))}><Plus size={13}/> Agregar</button></div>
      {m.items.length > 0 && <button className="ghost small danger" onClick={() => { if (confirm("¿Borrar todos los recuerdos? No se puede deshacer.")) void run("clear"); }}><Trash2 size={13}/> Borrar toda la memoria</button>}
    </>}
  </div>;
}

/** Avisos al teléfono: cuando Mon termina una respuesta larga o una rutina, llega un aviso aunque cierres Mon IA. */
export function PushPanel() {
  const [st, setSt] = useState<"on" | "off" | "denied" | "unsupported" | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [note, setNote] = useState("");
  useEffect(() => { void pushState().then(setSt).catch(() => setSt("unsupported")); }, []);
  async function toggle(on: boolean) {
    setBusy(true); setError(null); setNote("");
    try { if (on) await enablePush(); else await disablePush(); setSt(await pushState()); }
    catch (e) { setError(e); setSt(await pushState().catch(() => "off" as const)); } finally { setBusy(false); }
  }
  return <div className="panel"><h3><Bell size={16}/> Avisos al teléfono</h3>
    <p className="muted tiny">Te avisa cuando Mon IA termina una respuesta larga o una rutina, aunque hayas cerrado la pestaña. El aviso no lleva el texto de tus chats.</p>
    <ErrorCard error={error} onClose={() => setError(null)} compact/>
    {st === null ? <p className="muted tiny">Revisando…</p>
      : st === "unsupported" ? <p className="muted tiny">Este navegador no permite avisos.{pushNeedsInstall() ? " En iPhone y iPad, instala Mon IA en la pantalla de inicio y actívalos desde ahí." : ""}</p>
      : st === "denied" ? <p className="muted tiny">Bloqueaste los avisos para Mon IA. Puedes permitirlos en los ajustes del navegador (icono del candado junto a la dirección).</p>
      : <>
        <label className="switch-row"><input type="checkbox" checked={st === "on"} disabled={busy} onChange={e => void toggle(e.target.checked)}/> <span>{st === "on" ? "Avisos activados en este dispositivo" : "Activar avisos en este dispositivo"}</span></label>
        {st === "on" && <button className="ghost small" disabled={busy} onClick={() => { setNote(""); void testPush().then(r => setNote(r.sent ? "Mandé un aviso de prueba. Si tienes Mon IA a la vista no aparece: cambia de app para verlo." : "No pude mandar el aviso de prueba.")).catch(setError); }}>Mandar un aviso de prueba</button>}
        {note && <p className="muted tiny">{note}</p>}
      </>}
  </div>;
}
