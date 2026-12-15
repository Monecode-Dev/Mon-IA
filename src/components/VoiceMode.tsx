// Modo voz: hablar con Mon IA como en una llamada. Escucha por el micrófono, deja de grabar sola cuando te callas,
// responde en el chat (queda guardado) y lee la respuesta en voz alta mientras se escribe.
import { useCallback, useEffect, useRef, useState } from "react";
import { Captions, Mic, MicOff, SendHorizontal, Settings2, X } from "lucide-react";
import type { ChatMessage } from "../lib/types";
import { micError, startDictation, voiceSupported, type DictationSession } from "../lib/voice";
import { cloudAudio, readVoice, sentences, speakable, spanishVoices, type VoiceSettings as VS } from "../lib/voiceMode";
import VoiceSettings from "./VoiceSettings";

type Phase = "listening" | "transcribing" | "thinking" | "speaking" | "paused";
const LABEL: Record<Phase, string> = { listening: "Te escucho…", transcribing: "Entendiendo…", thinking: "Pensando…", speaking: "Hablando · toca para interrumpir", paused: "En pausa · toca para hablar" };

export default function VoiceMode({ onClose, send, messages, sending, streaming, status, signedIn, onLogin, cloudAllowed }: {
  onClose: () => void; send: (t: string) => Promise<boolean>; messages: ChatMessage[]; sending: boolean; streaming: string; status: string; onStop: () => void;
  signedIn: boolean; onLogin: () => void; cloudAllowed: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("paused");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(""); const [said, setSaid] = useState("");
  const [error, setError] = useState(""); const [typed, setTyped] = useState("");
  const [muted, setMuted] = useState(false); const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<VS>(readVoice);
  useEffect(() => { const f = () => setSettings(readVoice()); window.addEventListener("mon-voice", f); return () => window.removeEventListener("mon-voice", f); }, []);
  const session = useRef<DictationSession | null>(null);
  const alive = useRef(true);
  const spoken = useRef(""); const queue = useRef<string[]>([]); const speakingNow = useRef(false); const awaiting = useRef(false);
  const audio = useRef<HTMLAudioElement | null>(null); const lastStream = useRef(""); const lastMsgId = useRef<string | null>(null);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const settingsRef = useRef(settings); settingsRef.current = settings;

  // ───── Hablar ─────
  const stopSpeaking = useCallback(() => {
    queue.current = []; speakingNow.current = false;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    if (audio.current) { audio.current.pause(); audio.current = null; }
  }, []);
  const afterSpeech = useRef<() => void>(() => undefined);
  const pump = useCallback(() => {
    if (speakingNow.current) return;
    const next = queue.current.shift();
    if (!next) { if (!awaiting.current) afterSpeech.current(); return; }
    speakingNow.current = true; setPhase("speaking");
    const done = () => { speakingNow.current = false; if (alive.current) pump(); };
    const s = settingsRef.current;
    if (s.engine === "nube" && cloudAllowed) {
      void cloudAudio(next, s.speaker).then(url => {
        if (!alive.current || !speakingNow.current) { URL.revokeObjectURL(url); return; }
        const a = new Audio(url); a.playbackRate = s.rate; audio.current = a;
        a.onended = () => { URL.revokeObjectURL(url); done(); }; a.onerror = () => { URL.revokeObjectURL(url); done(); };
        void a.play().catch(() => done());
      }).catch(e => { setError((e as Error).message || "La voz de la nube no respondió: uso la del dispositivo."); settingsRef.current = { ...s, engine: "navegador" }; queue.current.unshift(next); speakingNow.current = false; pump(); });
      return;
    }
    if (typeof speechSynthesis === "undefined") { done(); return; }
    const u = new SpeechSynthesisUtterance(next);
    const voices = spanishVoices(); const voice = voices.find(v => v.voiceURI === s.voiceURI) ?? voices[0];
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = "es-ES";
    u.rate = s.rate; u.pitch = s.pitch; u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  }, [cloudAllowed]);
  const enqueue = useCallback((parts: string[]) => {
    const s = settingsRef.current;
    // La voz de la nube se pide por bloques (menos pedidos al servidor); la del dispositivo, frase por frase.
    if (s.engine === "nube" && cloudAllowed) {
      let buf = "";
      for (const p of parts) { if ((buf + " " + p).length > 380 && buf) { queue.current.push(buf); buf = p; } else buf = buf ? `${buf} ${p}` : p; }
      if (buf) queue.current.push(buf);
    } else queue.current.push(...parts);
    pump();
  }, [cloudAllowed, pump]);
  /** Lee lo nuevo de la respuesta: frases completas mientras se escribe; todo lo que falte al terminar. */
  const speakNew = useCallback((raw: string, final: boolean) => {
    const norm = speakable(raw);
    if (!norm.startsWith(spoken.current)) { if (!final) return; spoken.current = ""; }
    const rest = norm.slice(spoken.current.length);
    if (final) { if (rest.trim()) enqueue([rest.trim()]); spoken.current = norm; return; }
    const r = sentences(rest);
    if (r.ready.length) { enqueue(r.ready); spoken.current = norm.slice(0, norm.length - r.rest.length); }
  }, [enqueue]);

  useEffect(() => { if (sending && streaming) { lastStream.current = streaming; speakNew(streaming, false); setSaid(streaming); } }, [streaming, sending, speakNew]);
  // Cuando termina: la versión guardada de la respuesta (sin marcas) completa lo que faltaba por leer.
  useEffect(() => {
    if (!awaiting.current || sending) return;
    const last = messages[messages.length - 1];
    if (last?.role === "assistant" && last.id !== lastMsgId.current) {
      lastMsgId.current = last.id; awaiting.current = false; setSaid(last.content); speakNew(last.content, true); pump(); return;
    }
    const t = setTimeout(() => { if (awaiting.current) { awaiting.current = false; speakNew(lastStream.current, true); pump(); } }, 3500);
    return () => clearTimeout(t);
  }, [messages, sending, speakNew, pump]);

  // ───── Escuchar ─────
  const listen = useCallback(async () => {
    if (!alive.current || session.current || muted) return;
    if (!signedIn) { onLogin(); return; }
    stopSpeaking(); setError(""); setHeard(""); setPhase("listening");
    let spoke = false; let quietSince = 0; const started = Date.now();
    try {
      session.current = await startDictation({
        onLevel: v => {
          setLevel(v);
          const now = Date.now();
          if (v > 0.14) { spoke = true; quietSince = 0; }
          else if (spoke) { quietSince ||= now; if (now - quietSince > 1300) session.current?.stop(); }
          else if (now - started > 9000) session.current?.cancel(); // nadie habló: queda en pausa
        },
        onPartial: t => setHeard(t),
        onTranscribing: () => setPhase("transcribing"),
        onText: text => {
          session.current = null; setHeard(text); setPhase("thinking");
          spoken.current = ""; awaiting.current = true; lastMsgId.current = messages[messages.length - 1]?.id ?? null; setSaid("");
          void send(text).then(ok => { if (!ok) { awaiting.current = false; setPhase("paused"); setError("No se pudo enviar. Revisa el chat."); } });
        },
        onError: msg => { setError(msg); },
        onEnd: () => { session.current = null; setLevel(0); if (phaseRef.current === "listening") setPhase("paused"); }
      });
    } catch (e) { session.current = null; setError(micError(e)); setPhase("paused"); }
  }, [muted, signedIn, onLogin, stopSpeaking, send, messages]);
  afterSpeech.current = () => { if (!alive.current) return; setPhase("paused"); if (settingsRef.current.autoListen && !muted) void listen(); };

  useEffect(() => {
    alive.current = true;
    if (voiceSupported()) void listen(); else setError("Este navegador no permite usar el micrófono. Puedes escribir abajo.");
    return () => { alive.current = false; session.current?.cancel(); stopSpeaking(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sending && phase !== "speaking") setPhase("thinking"); }, [sending]); // eslint-disable-line react-hooks/exhaustive-deps

  function tapOrb() {
    if (phase === "speaking") { stopSpeaking(); awaiting.current = false; void listen(); return; }
    if (phase === "listening") { session.current?.stop(); return; }
    if (phase === "paused") void listen();
  }
  function sendTyped() {
    const t = typed.trim(); if (!t || sending) return;
    session.current?.cancel(); stopSpeaking(); setTyped(""); setHeard(t); setPhase("thinking");
    spoken.current = ""; awaiting.current = true; lastMsgId.current = messages[messages.length - 1]?.id ?? null; setSaid("");
    void send(t);
  }
  const scale = phase === "listening" ? 1 + level * 0.35 : phase === "speaking" ? 1.06 : 1;
  return <div className="voice-mode" role="dialog" aria-label="Modo voz con Mon IA">
    <div className="vm-top">
      <button className="vm-round" onClick={() => setShowSettings(s => !s)} aria-label="Ajustes de voz"><Settings2 size={20}/></button>
      <span className="vm-title">Mon IA · modo voz</span>
      <button className={`vm-round${settings.subtitles ? " on" : ""}`} aria-label="Subtítulos" onClick={() => { const n = { ...settings, subtitles: !settings.subtitles }; setSettings(n); localStorage.setItem("mon-voice", JSON.stringify(n)); }}><Captions size={20}/></button>
    </div>
    <div className="vm-center">
      <button className={`vm-orb ${phase}`} style={{ transform: `scale(${scale})` }} onClick={tapOrb} aria-label={LABEL[phase]}><span/></button>
      <p className="vm-state" aria-live="polite">{phase === "thinking" && status ? `${status}…` : LABEL[phase]}</p>
      {settings.subtitles && <div className="vm-subs">
        {heard && <p className="vm-you">{heard}</p>}
        {said && <p className="vm-mon">{speakable(said).slice(-320)}</p>}
      </div>}
      {error && <p className="vm-error" role="alert">{error}</p>}
    </div>
    {showSettings && <div className="vm-sheet"><div className="row between"><b>Ajustes de voz</b><button className="ghost small" onClick={() => setShowSettings(false)} aria-label="Cerrar"><X size={16}/></button></div><VoiceSettings cloudAllowed={cloudAllowed}/></div>}
    <div className="vm-bottom">
      <div className="vm-input"><input value={typed} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === "Enter") sendTyped(); }} placeholder="Pregúntale a Mon IA…" aria-label="Escribir en lugar de hablar"/>
        {typed.trim() && <button className="ghost small" onClick={sendTyped} aria-label="Enviar"><SendHorizontal size={18}/></button>}</div>
      <button className={`vm-round${muted ? " on" : ""}`} onClick={() => { const m = !muted; setMuted(m); if (m) { session.current?.cancel(); setPhase("paused"); } }} aria-label={muted ? "Activar micrófono" : "Silenciar micrófono"}>{muted ? <MicOff size={22}/> : <Mic size={22}/>}</button>
      <button className="vm-round vm-close" onClick={onClose} aria-label="Salir del modo voz"><X size={24}/></button>
    </div>
  </div>;
}
