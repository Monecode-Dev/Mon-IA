// Ajustes del modo voz: qué voz usa Mon IA, velocidad, tono y si sigue escuchando sola.
import { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import { CLOUD_SPEAKERS, readVoice, saveVoice, spanishVoices, type VoiceSettings as VS } from "../lib/voiceMode";

export default function VoiceSettings({ cloudAllowed }: { cloudAllowed: boolean }) {
  const [v, setV] = useState<VS>(readVoice);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(spanishVoices);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const f = () => setVoices(spanishVoices()); speechSynthesis.addEventListener?.("voiceschanged", f); f();
    return () => speechSynthesis.removeEventListener?.("voiceschanged", f);
  }, []);
  const set = (p: Partial<VS>) => { const n = { ...v, ...p }; setV(n); saveVoice(n); };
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
        <button className={v.engine === "nube" ? "on" : ""} disabled={!cloudAllowed} onClick={() => set({ engine: "nube" })} title={cloudAllowed ? "" : "El administrador todavía no la encendió"}>Natural de la nube</button>
      </div></label>
    {v.engine === "navegador" ? <label className="field"><span>Voz del dispositivo</span>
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
