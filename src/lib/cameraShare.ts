// Mon Live con cámara: muéstrale algo a Mon IA mientras hablas (como Gemini Live). Funciona en teléfonos y computadoras.
// No se graba video: solo se manda una foto del momento cuando haces una pregunta.
import { FRAME_SIZES, type ScreenSession } from "./screenShare";

export type Facing = "environment" | "user";
export interface CameraSession extends ScreenSession { facing: Facing; flip(): Promise<CameraSession> }

export const canUseCamera = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export function cameraError(e: unknown): string {
  const n = (e as { name?: string })?.name ?? "";
  if (/NotAllowed|Permission|Security/i.test(n)) return "Permite la cámara en el navegador (icono del candado junto a la dirección) para que Mon IA vea lo que le muestras.";
  if (/NotFound|Overconstrained|DevicesNotFound/i.test(n)) return "No se encontró una cámara en este dispositivo.";
  if (/NotReadable|TrackStart/i.test(n)) return "Otra app está usando la cámara. Ciérrala e inténtalo de nuevo.";
  return (e as Error)?.message || "No se pudo abrir la cámara.";
}

/** Abre la cámara (la de atrás por defecto en el teléfono). onEnded se llama si el sistema la cierra. */
export async function startCamera(onEnded: () => void, facing: Facing = "environment"): Promise<CameraSession> {
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
  catch (e) {
    if (/Overconstrained/i.test((e as Error).name)) stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    else throw e;
  }
  const track = stream.getVideoTracks()[0];
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.srcObject = stream;
  await video.play().catch(() => undefined);
  let ended = false; let flipping = false;
  const stop = () => { if (ended) return; ended = true; stream.getTracks().forEach(t => t.stop()); video.srcObject = null; if (!flipping) onEnded(); };
  track.addEventListener("ended", stop);
  const session: CameraSession = {
    label: facing === "user" ? "Cámara frontal" : "Cámara", stream, facing, stop,
    async flip() { flipping = true; stop(); return startCamera(onEnded, facing === "user" ? "environment" : "user"); },
    async frame() {
      if (ended) return null;
      if (!video.videoWidth) await new Promise(r => setTimeout(r, 300));
      if (!video.videoWidth) return null;
      for (const [max, q] of FRAME_SIZES) {
        const k = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
        const c = document.createElement("canvas"); c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
        const ctx = c.getContext("2d")!;
        if (facing === "user") { ctx.translate(c.width, 0); ctx.scale(-1, 1); } // como un espejo, igual que la vista previa
        ctx.drawImage(video, 0, 0, c.width, c.height);
        const url = c.toDataURL("image/jpeg", q);
        if (url.length < 650_000) return url;
      }
      return null;
    }
  };
  return session;
}

/** Achica una foto o captura elegida del teléfono para mandarla al chat (máx. ~650 KB). */
export async function shrinkImageFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("No se pudo leer la imagen.")); i.src = url; });
    for (const [max, q] of FRAME_SIZES) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL("image/jpeg", q);
      if (out.length < 650_000) return out;
    }
    throw new Error("La imagen es demasiado grande.");
  } finally { URL.revokeObjectURL(url); }
}
