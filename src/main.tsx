import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AppShell from "./components/AppShell";
import ErrorBoundary from "./components/ErrorBoundary";
import "./styles.css";
import { reloadForNewVersion } from "./lib/freshImport";

// Si una pestaña vieja pide un archivo de una versión anterior (después de publicar), trae la versión nueva.
window.addEventListener("vite:preloadError", e => { if (reloadForNewVersion()) e.preventDefault(); });

// /a/{id}: app publicada con Mon Code (se muestra sola, sin la interfaz de Mon IA).
const appId = /^\/a\/([A-Za-z0-9-]{3,40})\/?$/.exec(location.pathname)?.[1];
ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><ErrorBoundary>{appId ? <AppShell id={appId}/> : <App />}</ErrorBoundary></React.StrictMode>);

// PWA: el service worker solo se registra en producción.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js").catch(() => undefined); });
}
