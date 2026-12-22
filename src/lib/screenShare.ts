// Mon Dive: compartir la pantalla (o una ventana) para que Mon IA la vea mientras hablas con ella.
// Todo ocurre en el navegador: no se instala nada y no se graba video; solo se manda una captura cuando haces una pregunta.
export interface ScreenSession { frame(): Promise<string | null>; stop(): void; label: string; stream: MediaStream }

/** La app de Android de Mon IA (APK) expone su propio puente para compartir la pantalla en vivo. */
export const hasNativeScreen = () => typeof window !== "undefined" && !!(window as unknown as { MonAndroid?: { screenAvailable?: () => boolean } }).MonAndroid?.screenAvailable?.();
/** Compartir pantalla solo existe en navegadores de computadora (Chrome, Edge, Firefox, Safari de escritorio). */
export function canShareScreen(): boolean {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) return false;
  // Android no deja compartir pantalla desde ninguna página web (aunque algunos navegadores tengan la función, falla).
  // En iPhone y iPad, Safari lo permite desde iOS 27: si existe la función, se ofrece. En la app de Android de Mon IA hay un puente propio.
  if (/Android/i.test(navigator.userAgent)) return hasNativeScreen();
  return true;
}

/** Tamaños y calidades que se prueban hasta que la captura quepa en el límite del chat (~500 KB). */
export const FRAME_SIZES: [number, number][] = [[1440, 0.72], [1200, 0.65], [960, 0.58], [720, 0.5]];

export function screenError(e: unknown): string {
  const n = (e as { name?: string })?.name ?? "";
  if (/NotAllowed|Permission/i.test(n)) return "No diste permiso para compartir la pantalla. Pulsa de nuevo y elige qué quieres compartir.";
  if (/NotFound/i.test(n)) return "No se encontró ninguna pantalla para compartir.";
  return (e as Error)?.message || "No se pudo compartir la pantalla.";
}

/** Cámara (como en Gemini Live): funciona también en el teléfono. Usa la cámara trasera si la hay. */
export function canUseCamera(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}
export const CAMERA_LABEL = "Cámara";
export function cameraError(e: unknown): string {
  const n = (e as { name?: string })?.name ?? "";
  if (/NotAllowed|Permission/i.test(n)) return "No diste permiso para usar la cámara. Actívalo en el candado de la barra de direcciones y vuelve a pulsar.";
  if (/NotFound|Overconstrained/i.test(n)) return "No se encontró una cámara en este equipo.";
  if (/NotReadable/i.test(n)) return "Otra app está usando la cámara. Ciérrala y vuelve a intentarlo.";
  return (e as Error)?.message || "No se pudo abrir la cámara.";
}
export async function startCamera(onEnded: () => void): Promise<ScreenSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  return fromStream(stream, CAMERA_LABEL, onEnded);
}

export async function startScreen(onEnded: () => void): Promise<ScreenSession> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
  return fromStream(stream, "", onEnded);
}

async function fromStream(stream: MediaStream, fixedLabel: string, onEnded: () => void): Promise<ScreenSession> {
  const track = stream.getVideoTracks()[0];
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play();
  let ended = false;
  const stop = () => { if (ended) return; ended = true; stream.getTracks().forEach(t => t.stop()); video.srcObject = null; onEnded(); };
  track.addEventListener("ended", stop);
  return {
    label: fixedLabel || track.label || "Pantalla", stream,
    stop,
    async frame() {
      if (ended || !video.videoWidth) return null;
      for (const [max, q] of FRAME_SIZES) {
        const k = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
        const c = document.createElement("canvas"); c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
        c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
        const url = c.toDataURL("image/jpeg", q);
        if (url.length < 650_000) return url;
      }
      return null;
    }
  };
}
