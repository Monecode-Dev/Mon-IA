// Descargas de las apps de Mon IA (las construye GitHub Actions y quedan en la página «Descargas» del repositorio).
const BASE = "https://github.com/Monecode-Dev/mon-ia/releases/download/descargas";
export const MONLOCAL_DOWNLOAD = `${BASE}/MonLocal-Setup.exe`;
export const ANDROID_DIVE_DOWNLOAD = `${BASE}/Mon-Dive-Android.apk`;
export const ANDROID_MON_DOWNLOAD = `${BASE}/Mon-IA-Android.apk`;
/** El APK del asistente se firma aparte: se ofrece solo cuando ya está en la página de descargas. */
export const androidMonReady = () => fetch("https://api.github.com/repos/Monecode-Dev/mon-ia/releases/tags/descargas").then(r => r.ok ? r.json() : null)
  .then((d: { assets?: { name: string; state: string }[] } | null) => !!d?.assets?.some(a => a.name === "Mon-IA-Android.apk" && a.state === "uploaded")).catch(() => false);
export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
export const isWindows = () => typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
