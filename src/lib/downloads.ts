// Descargas de las apps de Mon IA (las construye GitHub Actions y quedan en la página «Descargas» del repositorio).
const BASE = "https://github.com/Monecode-Dev/mon-ia/releases/download/descargas";
export const MONLOCAL_DOWNLOAD = `${BASE}/MonLocal-Setup.exe`;
export const ANDROID_DIVE_DOWNLOAD = `${BASE}/Mon-Dive-Android.apk`;
export const ANDROID_MON_DOWNLOAD = `${BASE}/Mon-IA-Android.apk`;
export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
export const isWindows = () => typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
