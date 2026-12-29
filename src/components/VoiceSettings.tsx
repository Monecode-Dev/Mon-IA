// Ajustes del modo voz: qué voz usa Mon IA, velocidad, tono y si sigue escuchando sola.
import { useEffect, useRef, useState } from "react";
import { Check, Download, Loader2, Trash2, Volume2 } from "lucide-react";
import { CLOUD_SPEAKERS, readVoice, saveVoice, spanishVoices, type VoiceSettings as VS } from "../lib/voiceMode";
import { MASCOTS, mascotSpeak } from "../lib/mascots/cast";
import { canHuman, checkHuman, dropHuman, fetchHuman, humanSaved, onHuman } from "../lib/mascots/humanVoice";

export default function VoiceSettings({ cloudAllowed }: { cloudAllowed: boolean }) {
  const [v, setV] = useState<VS>(readVoice);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(spanishVoices);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const f = () => setVoices(spanishVoices()); speechSynthesis.addEventListener?.("voiceschanged", f); f();
    return () => speechSynthesis.removeEventListener?.("voiceschanged", f);
  }, []);
  const [saved, setSaved] = useState(humanSaved); const [share, setShare] = useState<number | null>(null); const [note, setNote] = useState("");
  const hush = useRef<() => void>(() => undefined);
  useEffect(() => { const off = onHuman(() => setSaved(humanSaved())); void checkHuman(); return () => { off(); hush.current(); }; }, []);
  const hear = (id: VS["mascot"], human = v.human) => { hush.current(); const m = MASCOTS.find(x => x.id === id)!; hush.current = mascotSpeak(m.sample, id, human, v.rate, () => undefined); };
  async function pickHuman(on: boolean) {
    setNote(""); if (!on) { set({ human: false }); return; }
    if (!saved) {
      setShare(0);
      try { await fetchHuman(setShare); } catch { setNote("No se pudo bajar la voz humana. Revisa tu internet e inténtalo otra vez; mientras tanto sigue la original."); return; } finally { setShare(null); }
    }
    set({ human: true });
  }
  // Parte de lo último guardado: durante la descarga la persona puede haber elegido otro personaje.
  const now = useRef(v);
  const set = (p: Partial<VS>) => { now.current = { ...now.current, ...p }; setV(now.current); saveVoice(now.current); };
  function test() {
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance("Hola, soy Mon IA. Así sueno en el modo voz.");
    const voice = voices.find(x => x.voiceURI === v.voiceURI) ?? voices[0]; if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = "es-ES";
    u.rate = v.rate; u.pitch = v.pitch; speechSynthesis.speak(u);
  }
  return <div className="voice-settings">
    <label className="field"><span>Voz</span>
      <div className="seg" role="group" aria-label="Tipo de voz">
        <button className={v.engine === "navegador" ? "on" : ""} onClick={() => set({ engine: "navegador" })}>Del dispositivo (gratis)</button>
        <button className={v.engine === "personaje" ? "on" : ""} onClick={() => set({ engine: "personaje" })}>Personajes</button>
        <button className={v.engine === "nube" ? "on" : ""} disabled={!cloudAllowed} onClick={() => set({ engine: "nube" })} title={cloudAllowed ? "" : "El administrador todavía no la encendió"}>Natural de la nube</button>
      </div></label>
    {v.engine === "personaje" ? <>
      <ul className="cast-list" aria-label="Personaje que habla">{MASCOTS.map(m => <li key={m.id} className={v.mascot === m.id ? "on" : ""}>
        <button className="cast-pick" aria-pressed={v.mascot === m.id} onClick={() => { set({ mascot: m.id }); hear(m.id); }}><span><b>{m.name}</b><small className="muted">{m.desc}</small></span>{v.mascot === m.id && <Check size={16}/>}</button>
        <button className="ghost small" aria-label={`Escuchar a ${m.name}`} onClick={() => hear(m.id)}><Volume2 size={15}/></button></li>)}</ul>
      <div className="field cast-how"><span>Cómo suena</span>
        <div className="seg" role="group" aria-label="Voz original o humana">
          <button className={v.human ? "" : "on"} onClick={() => void pickHuman(false)}>Original</button>
          <button className={v.human ? "on" : ""} disabled={!canHuman() || share !== null} onClick={() => void pickHuman(true)}>{share !== null ? <><Loader2 size={13} className="spin"/> Bajando {Math.round(share * 100)} %</> : saved ? "Humana" : <><Download size={13}/> Humana (63 MB)</>}</button>
        </div>
        <small className="muted">{note || (saved ? "La voz humana ya está en este dispositivo y funciona sin internet." : "La voz humana se baja una sola vez y después funciona sin internet.")}</small>
        {saved && <button className="ghost small" onClick={() => { set({ human: false }); void dropHuman(); }}><Trash2 size={13}/> Borrar la voz humana</button>}</div>
    </> : v.engine === "navegador" ? <label className="field"><span>Voz del dispositivo</span>
      <select value={v.voiceURI} onChange={e => set({ voiceURI: e.target.value })}>
        <option value="">La mejor en español que tenga este dispositivo</option>
        {voices.map(x => <option key={x.voiceURI} value={x.voiceURI}>{x.name} · {x.lang}</option>)}
      </select>
      {!voices.length && <small className="muted">Este navegador no trae voces en español. Prueba con Chrome, Edge o Safari.</small>}</label>
      : <label className="field"><span>Locutor</span>
        <select value={v.speaker} onChange={e => set({ speaker: e.target.value })}>{CLOUD_SPEAKERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <small className="muted">Suena más natural, pero tarda un poco más en empezar y tiene un límite de audios por día.</small></label>}
    <label className="field"><span>Velocidad: {v.rate.toFixed(2)}×</span><input type="range" min={0.7} max={1.5} step={0.05} value={v.rate} onChange={e => set({ rate: Number(e.target.value) })}/></label>
    {v.engine === "navegador" && <label className="field"><span>Tono: {v.pitch.toFixed(2)}</span><input type="range" min={0.7} max={1.4} step={0.05} value={v.pitch} onChange={e => set({ pitch: Number(e.target.value) })}/></label>}
    <label className="check"><input type="checkbox" checked={v.autoListen} onChange={e => set({ autoListen: e.target.checked })}/> Seguir escuchando después de cada respuesta</label>
    <label className="check"><input type="checkbox" checked={v.subtitles} onChange={e => set({ subtitles: e.target.checked })}/> Mostrar subtítulos</label>
    {v.engine === "navegador" && <button className="secondary small" onClick={test}><Volume2 size={14}/> Probar la voz</button>}
  </div>;
}
