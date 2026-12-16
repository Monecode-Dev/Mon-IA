(() => {
  "use strict";
  if (window !== window.top) return;
  const PAGE_CHANNEL = "monchrome-app-v1";
  const EXT_CHANNEL = "monchrome-extension-v1";
  const seen = new Set();

  // Este puente no ejecuta acciones por sí mismo. El service worker valida que
  // el mensaje proceda del origen exacto de Mon IA vinculado desde el popup oficial de la extensión.
  window.addEventListener("message", event => {
    if (event.source !== window || event.origin !== location.origin) return;
    const message = event.data;
    if (!message || message.channel !== PAGE_CHANNEL || typeof message.id !== "string" || seen.has(message.id)) return;
    if (typeof message.type !== "string" || message.type.length > 40) return;
    seen.add(message.id);
    if (seen.size > 80) seen.clear();
    chrome.runtime.sendMessage({
      kind: "monchrome-bridge",
      id: message.id,
      type: message.type,
      payload: message.payload && typeof message.payload === "object" ? message.payload : {}
    }).then(result => {
      window.postMessage({ channel: EXT_CHANNEL, id: message.id, result }, location.origin);
    }).catch(error => {
      window.postMessage({ channel: EXT_CHANNEL, id: message.id, error: error?.message || "No se pudo comunicar con Mon Chrome." }, location.origin);
    });
  });
})();
