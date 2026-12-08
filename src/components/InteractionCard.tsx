import { useRef } from "react";
import { ArrowUpRight, StickyNote } from "lucide-react";
import type { SpecialInteraction } from "../lib/publicConfig";

function safeMedia(value: string) { try { const u = new URL(value); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } }
export function findInteractions(message: string, rules: SpecialInteraction[]) {
  const normalized = message.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  return rules.filter(rule => {
    if (!rule.enabled || !rule.trigger.trim()) return false;
    const phrase = rule.trigger.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
    if (rule.match === "starts") return normalized.startsWith(phrase);
    if (rule.match === "question") return normalized.includes(phrase) && (normalized.includes("?") || /^(que|quien|como|cuando|donde|por que|cual|cuanto)\b/.test(normalized));
    return normalized.includes(phrase);
  });
}
type CardData = Pick<SpecialInteraction, "id" | "title" | "note" | "appearance" | "imagePosition" | "imageUrl" | "audioUrl" | "videoUrl" | "audioFadeInMs" | "audioFadeOutMs" | "videoFadeInMs" | "videoFadeOutMs" | "buttons">;
export default function InteractionCard({ rule, onSend }: { rule: CardData; onSend?: (prompt: string) => void }) {
  const image = safeMedia(rule.imageUrl), audio = safeMedia(rule.audioUrl), video = safeMedia(rule.videoUrl);
  const audioRef = useRef<HTMLAudioElement>(null); const videoRef = useRef<HTMLVideoElement>(null);
  function startFade(el: HTMLMediaElement | null, durationMs: number) {
    if (!el) return;
    const duration = Math.max(0, durationMs || 0);
    if (!duration) { el.volume = 1; return; }
    const started = performance.now(); el.volume = 0;
    const tick = (now: number) => { if (!el || el.paused) return; const t = Math.min(1, (now - started) / duration); el.volume = t; if (t < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function fadeOutNearEnd(el: HTMLMediaElement | null, durationMs: number) {
    if (!el || !durationMs || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const remaining = (el.duration - el.currentTime) * 1000;
    if (remaining <= durationMs) el.volume = Math.min(el.volume, Math.max(0, remaining / durationMs));
  }
  return <section className={`special-interaction appearance-${rule.appearance}`} aria-label={rule.title || "Interacción especial"}>
    <div className="special-head"><span className="special-icon"><StickyNote size={16}/></span><b>{rule.title || "Una sorpresa de Mon IA"}</b></div>
    <div className={`special-body${image && rule.imagePosition === "side" ? " image-side" : ""}`}>
      {image && <img className="special-image" src={image} alt={rule.title || "Imagen"} loading="lazy"/>}
      {rule.note && <p className="special-note">{rule.note}</p>}
    </div>
    {audio && <audio ref={audioRef} className="special-player" controls preload="none" src={audio} onPlay={() => startFade(audioRef.current, rule.audioFadeInMs)} onTimeUpdate={() => fadeOutNearEnd(audioRef.current, rule.audioFadeOutMs)}>Tu navegador no admite audio.</audio>}
    {video && <video ref={videoRef} className="special-video" controls preload="metadata" src={video} onPlay={() => startFade(videoRef.current, rule.videoFadeInMs)} onTimeUpdate={() => fadeOutNearEnd(videoRef.current, rule.videoFadeOutMs)}>Tu navegador no admite video.</video>}
    {rule.buttons.length > 0 && <div className="special-actions">{rule.buttons.map((button, i) => <button key={`${rule.id}-${i}`} className="secondary small" disabled={!button.prompt.trim() || !onSend} onClick={() => onSend?.(button.prompt)}>{button.label || "Continuar"}<ArrowUpRight size={13}/></button>)}</div>}
  </section>;
}
