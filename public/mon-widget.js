/* Mon IA en tu página web. Pega en tu página:
   <script src="https://mon-ia-system.vercel.app/mon-widget.js" data-key="TU_CLAVE" async></script>
   Se ve como burbuja flotante o como chat dentro de la página (se elige en «IA en tu página web»).
   En modo chat aparece donde pegues el código, o dentro de un elemento con id="mon-ia-chat" si existe.
   Solo funciona en el dominio aprobado; cada respuesta gasta mensajes del plan de quien creó la clave. */
(function () {
  "use strict";
  var me = document.currentScript || document.querySelector("script[data-key][src*='mon-widget.js']");
  if (!me || window.__monWidget) return;
  window.__monWidget = true;
  var KEY = me.getAttribute("data-key") || "";
  var API = new URL(me.src).origin + "/api/";
  var COLOR = /^#[0-9a-f]{3,8}$/i.test(me.getAttribute("data-color") || "") ? me.getAttribute("data-color") : "#2f8cff";
  var LABEL = { chat: "Chat", code: "Mon Code", pics: "Mon Pics" };
  var HINT = { chat: "Escribe tu pregunta…", code: "¿Qué código necesitas?", pics: "Describe la imagen que quieres…" };

  function post(name, data) {
    return fetch(API + name, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ data: Object.assign({ key: KEY }, data) }) })
      .then(function (r) { return r.json().catch(function () { return null; }); }, function () { throw new Error("No se pudo conectar. Revisa tu conexión."); })
      .then(function (b) { if (!b || b.error) throw new Error((b && b.error && b.error.message) || "No se pudo completar. Inténtalo de nuevo."); return b.result; });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function render(text) {
    var parts = String(text).split(/```[a-zA-Z0-9+#-]*\n?/);
    return parts.map(function (p, i) {
      if (i % 2) return '<pre><button class="cp" type="button">Copiar</button><code>' + esc(p.replace(/\n$/, "")) + "</code></pre>";
      return esc(p).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>");
    }).join("");
  }

  post("siteAiInfo", {}).then(function (info) {
    if (!info || !info.tools || !info.tools.length) return;
    build(info);
  }).catch(function (e) { if (window.console) console.warn("Mon IA:", e.message); });

  function build(info) {
    var inline = info.display === "inline";
    var host = document.createElement("div");
    host.style.cssText = inline ? "display:block;position:relative;width:100%;max-width:760px;margin:16px auto" : "position:fixed;z-index:2147483000;right:16px;bottom:16px";
    var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    root.innerHTML = '<style>' +
      ':host{all:initial}*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.fab{width:62px;height:62px;border-radius:50%;border:0;background:radial-gradient(circle at 32% 28%,#ffffffd9 0 8%,transparent 34%),radial-gradient(circle at 50% 55%,' + COLOR + ',#0b1530 120%);color:#fff;cursor:pointer;box-shadow:0 10px 28px #0004,0 0 0 0 ' + COLOR + '88;display:grid;place-items:center;font-size:25px;transition:transform .18s;animation:glow 2.6s ease-in-out infinite}.fab:hover{transform:scale(1.08)}.fab:focus-visible{outline:3px solid #fff;outline-offset:2px}' +
      '@keyframes glow{50%{box-shadow:0 10px 28px #0004,0 0 0 10px ' + COLOR + '00}}@media (prefers-reduced-motion:reduce){.fab,.panel.open{animation:none}}' +
      '.panel{position:absolute;right:0;bottom:72px;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 110px));background:#fff;color:#14213d;border-radius:18px;box-shadow:0 18px 50px #0004;display:none;flex-direction:column;overflow:hidden;border:1px solid #e3e8f0}' +
      '.panel.open{display:flex;animation:in .2s ease}@keyframes in{from{opacity:0;transform:translateY(8px)}}' +
      '.head{padding:12px 14px;background:' + COLOR + ';color:#fff;display:flex;align-items:center;justify-content:space-between;gap:8px}.head b{font-size:15px}.head small{display:block;opacity:.85;font-size:11px}' +
      '.x{background:#fff3;border:0;color:#fff;width:30px;height:30px;border-radius:50%;cursor:pointer;font-size:16px}' +
      '.tabs{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid #eef1f6;overflow-x:auto}.tab{border:1px solid #dbe2ee;background:#f6f8fc;color:#14213d;border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;white-space:nowrap}.tab.on{background:' + COLOR + ';border-color:' + COLOR + ';color:#fff}' +
      '.msgs{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:#f8fafd}' +
      '.m{max-width:88%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.45;word-wrap:break-word;overflow-wrap:anywhere}.u{align-self:flex-end;background:' + COLOR + ';color:#fff;border-bottom-right-radius:4px}.a{align-self:flex-start;background:#fff;border:1px solid #e6ebf3;border-bottom-left-radius:4px}.err{align-self:center;background:#fff4e5;color:#8a4b00;font-size:13px}' +
      '.a pre{position:relative;background:#0f172a;color:#e2e8f0;padding:26px 10px 10px;border-radius:10px;overflow:auto;font-size:12.5px;margin:6px 0}.a code{font-family:ui-monospace,Consolas,monospace}.a :not(pre)>code{background:#eef2f8;padding:1px 4px;border-radius:4px}' +
      '.cp{position:absolute;top:5px;right:6px;border:0;background:#ffffff22;color:#fff;border-radius:6px;font-size:11px;padding:3px 7px;cursor:pointer}' +
      '.a img{max-width:100%;border-radius:10px;display:block}.a a{color:' + COLOR + ';font-size:12px}' +
      '.typing{opacity:.7;font-style:italic}' +
      'form{display:flex;gap:8px;padding:10px;border-top:1px solid #eef1f6;background:#fff}textarea{flex:1;resize:none;border:1px solid #dbe2ee;border-radius:12px;padding:9px 11px;font-size:14px;height:42px;max-height:110px;color:#14213d;background:#fff;outline:none}textarea:focus{border-color:' + COLOR + '}' +
      '.send{border:0;background:' + COLOR + ';color:#fff;border-radius:12px;padding:0 14px;font-size:14px;cursor:pointer}.send:disabled{opacity:.5;cursor:default}' +
      '.foot{font-size:10.5px;color:#8792a8;text-align:center;padding:0 0 8px;background:#fff}' +
      '@media (max-width:520px){.panel{position:fixed;right:8px;left:8px;bottom:84px;width:auto;height:calc(100vh - 100px)}}' +
      (inline ? '.panel,.panel.open{position:relative;right:auto;left:auto;bottom:auto;width:100%;height:min(560px,80vh);display:flex;animation:none;box-shadow:0 6px 22px #0002}.fab,.x{display:none}@media (max-width:520px){.panel,.panel.open{position:relative;right:auto;left:auto;bottom:auto;width:100%;height:70vh}}' : '') +
      '</style>' +
      '<div class="panel" role="dialog" aria-label="Asistente Mon IA"><div class="head"><div><b></b><small>Con la ayuda de Mon IA</small></div><button class="x" type="button" aria-label="Cerrar">✕</button></div>' +
      '<div class="tabs" role="tablist"></div><div class="msgs" aria-live="polite"></div>' +
      '<form><textarea rows="1" aria-label="Mensaje"></textarea><button class="send" type="submit">Enviar</button></form><div class="foot">Las respuestas las crea una IA y pueden tener errores.</div></div>' +
      '<button class="fab" type="button" aria-label="Abrir el asistente">💬</button>';
    var spot = document.getElementById("mon-ia-chat");
    if (inline && spot) spot.appendChild(host);
    else if (inline && me.parentNode && document.body.contains(me)) me.parentNode.insertBefore(host, me);
    else document.body.appendChild(host);
    var $ = function (s) { return root.querySelector(s); };
    var panel = $(".panel"), msgs = $(".msgs"), tabs = $(".tabs"), ta = $("textarea"), send = $(".send");
    $(".head b").textContent = info.name || "Asistente";
    var tool = info.tools[0], history = {}, busy = false;
    info.tools.forEach(function (t) { history[t] = []; });
    if (info.tools.length < 2) tabs.style.display = "none";
    info.tools.forEach(function (t) {
      var b = document.createElement("button"); b.type = "button"; b.className = "tab"; b.textContent = LABEL[t] || t; b.setAttribute("role", "tab");
      b.onclick = function () { if (!busy) { tool = t; draw(); } };
      tabs.appendChild(b);
    });
    function bubble(cls, html) { var d = document.createElement("div"); d.className = "m " + cls; d.innerHTML = html; msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d; }
    function draw() {
      Array.prototype.forEach.call(tabs.children, function (b, i) { b.className = "tab" + (info.tools[i] === tool ? " on" : ""); });
      ta.placeholder = HINT[tool] || "";
      msgs.innerHTML = "";
      if (info.paused) bubble("err", "El asistente de esta página está en pausa por ahora.");
      else if (!history[tool].length) bubble("a", tool === "pics" ? "Describe una imagen y la creo para ti." : tool === "code" ? "Hola, soy Mon Code. ¿Qué quieres programar?" : "¡Hola! ¿En qué te ayudo?");
      history[tool].forEach(function (m) { bubble(m.role === "user" ? "u" : "a", m.image ? '<img alt="Imagen creada" src="' + esc(m.image) + '"><a download="mon-imagen.png" href="' + esc(m.image) + '">Descargar</a>' : m.role === "user" ? esc(m.content) : render(m.content)); });
      send.disabled = busy || info.paused; ta.disabled = !!info.paused;
    }
    msgs.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".cp"); if (!b) return;
      var code = b.parentNode.querySelector("code").textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { b.textContent = "Copiado"; setTimeout(function () { b.textContent = "Copiar"; }, 1500); });
    });
    $(".fab").onclick = function () { panel.classList.toggle("open"); if (panel.classList.contains("open")) { draw(); setTimeout(function () { ta.focus(); }, 50); } };
    $(".x").onclick = function () { panel.classList.remove("open"); };
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("form").requestSubmit ? $("form").requestSubmit() : submit(e); } });
    $("form").addEventListener("submit", submit);
    function submit(e) {
      e.preventDefault();
      var text = ta.value.trim(); if (!text || busy || info.paused) return;
      var t = tool, list = history[t];
      ta.value = ""; busy = true; list.push({ role: "user", content: text }); draw();
      var wait = bubble("a typing", t === "pics" ? "Creando la imagen…" : "Escribiendo…");
      var req = t === "pics" ? post("siteAI", { tool: t, prompt: text }) : post("siteAI", { tool: t, messages: list.filter(function (m) { return !m.image; }).slice(-20).map(function (m) { return { role: m.role, content: m.content }; }) });
      req.then(function (r) {
        if (t === "pics") list.push({ role: "assistant", content: "", image: r.image }); else list.push({ role: "assistant", content: r.text || "" });
      }).catch(function (err) {
        list.pop(); busy = false; draw(); bubble("err", esc(err.message)); ta.value = text; return "fail";
      }).then(function (v) { busy = false; if (v !== "fail") { wait.remove(); if (tool === t) draw(); } send.disabled = false; });
    }
    draw();
    if (inline) panel.classList.add("open");
  }
})();
