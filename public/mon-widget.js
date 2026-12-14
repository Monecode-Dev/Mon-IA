/* Mon IA en tu página web. Pega en tu página:
   <script src="https://mon-ia-system.vercel.app/mon-widget.js" data-key="TU_CLAVE" async></script>
   Se ve como burbuja flotante o como chat dentro de la página (se elige en «IA en tu página web»).
   En modo chat aparece donde pegues el código, o dentro de un elemento con id="mon-ia-chat" si existe.
   Opcional: data-theme="auto|light|dark" (auto sigue a tu página), data-color="#0070f3" (color principal),
   data-mode="chat|code|pics|agent" (modo inicial). Desde tu página: MonIA.open("code"), MonIA.close(), MonIA.theme("dark").
   Modo Agente (solo si la página lo ofrece y Mon Code está activado): la página define window.MonIAHost =
   { context(): texto o promesa con su estado, describe(accion): { title, detail, danger }, run(accion, { files, attachments }): promesa
   con { text, more } }. La IA solo propone acciones; se hacen cuando la persona pulsa «Hacer».
   Solo funciona en el dominio aprobado; cada respuesta gasta mensajes del plan de quien creó la clave. */
(function () {
  "use strict";
  var me = document.currentScript || document.querySelector("script[data-key][src*='mon-widget.js']");
  if (!me || window.__monWidget) return;
  window.__monWidget = true;
  var KEY = me.getAttribute("data-key") || "";
  var API = new URL(me.src).origin + "/api/";
  var ACCENT = /^#[0-9a-f]{3,8}$/i.test(me.getAttribute("data-color") || "") ? me.getAttribute("data-color") : "";
  var THEME_ATTR = (me.getAttribute("data-theme") || "auto").toLowerCase();
  var START = me.getAttribute("data-mode") || "";
  var STORE = "monWidget:" + KEY.slice(-8);

  var LABEL = { chat: "Chat", code: "Mon Code", pics: "Mon Pics", agent: "Agente" };
  var SUB = { chat: "Pregunta lo que quieras", code: "Tu asistente de programación", pics: "Crea imágenes con una descripción", agent: "Programa, publica y maneja tus proyectos" };
  var HINT = { chat: "Escribe un mensaje…", code: "Describe el código que necesitas…", pics: "Describe la imagen: qué aparece, dónde, con qué estilo…", agent: "Pide algo o adjunta archivos para publicarlos…" };
  var IDEAS = {
    chat: ["Dame ideas para mi página web", "Explícame algo con palabras sencillas", "Ayúdame a escribir un texto"],
    code: ["Un botón con efecto al pasar el mouse", "Valida un correo en JavaScript", "Una página HTML con formulario de contacto"],
    agent: ["Crea la web de una pizzería y publícala", "¿Qué proyectos tengo y cómo están?", "Publica en GitHub mi proyecto más reciente"]
  };
  var TEXT_EXT = /\.(html?|css|m?js|ts|jsx|tsx|json|md|txt|svg|xml|csv|ya?ml|toml|py|sh)$/i;
  var ATTACH_TEXT_MAX = 12000, AGENT_BUDGET = 28000;
  var STYLES = ["Realista", "Ilustración", "3D", "Acuarela", "Pixel art", "Minimalista"];

  // Íconos de línea (24×24, trazo 2), sin emojis.
  var I = {
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    pics: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    send: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    down: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
    spark: '<path d="M12 3l1.9 5.8L20 10.7l-5 3.6 1.9 5.9L12 16.6l-4.9 3.6L9 14.3l-5-3.6 6.1-1.9z"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    mark: '<path d="M4 18V7l8 6 8-6v11"/>',
    agent: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    clip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    play: '<path d="m6 3 14 9-14 9z"/>'
  };
  function icon(n, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 16) + '" height="' + (s || 16) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + "</svg>"; }

  function post(name, data) {
    return fetch(API + name, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ data: Object.assign({ key: KEY }, data) }) })
      .then(function (r) { return r.json().catch(function () { return null; }); }, function () { throw new Error("No se pudo conectar. Revisa tu conexión."); })
      .then(function (b) { if (!b || b.error) throw new Error((b && b.error && b.error.message) || "No se pudo completar. Inténtalo de nuevo."); return b.result; });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // Resaltado de código sencillo (JS/TS, HTML, CSS, Python, JSON, Bash…).
  var KW = "const|let|var|function|return|if|else|for|while|do|class|extends|import|from|export|default|new|async|await|try|catch|finally|throw|switch|case|break|continue|typeof|instanceof|in|of|this|super|def|elif|lambda|pass|with|as|yield|public|private|protected|static|void|int|float|bool|string|struct|fn|pub|use|mut|echo|then|fi|done";
  function highlight(code, lang) {
    var hashComments = /^(py|python|sh|bash|shell|zsh|yaml|yml|rb|ruby|toml|r)$/i.test(lang || "");
    var re = new RegExp([
      "(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/|<!--[\\s\\S]*?-->" + (hashComments ? "|#[^\\n]*" : "") + ")",
      "(\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'|`(?:\\\\.|[^`\\\\])*`)",
      "(<\\/?[A-Za-z][\\w-]*|\\/?>)",
      "\\b(" + KW + "|true|false|null|undefined|None|True|False)\\b",
      "(\\b\\d+(?:\\.\\d+)?\\b)",
      "([A-Za-z_$][\\w$]*)(?=\\s*\\()"
    ].join("|"), "g");
    var out = "", last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      var cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "t" : m[4] ? "k" : m[5] ? "n" : "f";
      out += '<span class="' + cls + '">' + esc(m[0]) + "</span>";
      last = m.index + m[0].length;
      if (m[0] === "") re.lastIndex++;
    }
    return out + esc(code.slice(last));
  }
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<i>$2</i>")
      .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  function prose(text) {
    var lines = String(text).split("\n"), html = "", list = null;
    function close() { if (list) { html += "</" + list + ">"; list = null; } }
    lines.forEach(function (l) {
      var h = /^(#{1,4})\s+(.*)$/.exec(l), ul = /^\s*[-*•]\s+(.*)$/.exec(l), ol = /^\s*\d+[.)]\s+(.*)$/.exec(l);
      if (h) { close(); html += "<h4>" + inline(h[2]) + "</h4>"; }
      else if (ul) { if (list !== "ul") { close(); html += "<ul>"; list = "ul"; } html += "<li>" + inline(ul[1]) + "</li>"; }
      else if (ol) { if (list !== "ol") { close(); html += "<ol>"; list = "ol"; } html += "<li>" + inline(ol[1]) + "</li>"; }
      else if (!l.trim()) { close(); html += '<div class="gap"></div>'; }
      else { close(); html += "<p>" + inline(l) + "</p>"; }
    });
    close();
    return html;
  }
  /** Bloques de código de un texto: { lang, path, code }. La primera línea puede ser «html index.html». */
  function blocks(text) {
    var out = [];
    String(text).split(/```/).forEach(function (p, i) {
      if (i % 2 === 0) { out.push({ prose: p }); return; }
      var nl = p.indexOf("\n"), head = nl > -1 ? p.slice(0, nl).trim() : "", code = nl > -1 ? p.slice(nl + 1) : p;
      var m = /^([\w+#.-]{0,20})(?:\s+([^\s`]{1,200}))?$/.exec(head);
      if (!m) { code = p; m = ["", "", ""]; }
      out.push({ lang: m[1] || "", path: (m[2] || "").replace(/^\.?\//, ""), code: code.replace(/\n$/, "") });
    });
    return out;
  }
  /** Archivos escritos en un mensaje (bloques con ruta). */
  function filesOf(text) {
    var f = {};
    blocks(text).forEach(function (b) { if (b.prose == null && b.path && b.lang !== "accion") f[b.path] = b.code + "\n"; });
    return f;
  }
  function actionsOf(text) {
    var list = [];
    blocks(text).forEach(function (b) { if (b.lang === "accion") { try { var a = JSON.parse(b.code.trim()); if (a && typeof a === "object" && typeof a.accion === "string") list.push(a); } catch (e) { /* no es JSON */ } } });
    return list;
  }
  function render(text, acts) {
    var html = "", k = 0;
    blocks(text).forEach(function (b) {
      if (b.prose != null) { html += prose(b.prose); return; }
      if (acts && b.lang === "accion") {
        var a = null; try { a = JSON.parse(b.code.trim()); } catch (e) { /* no es JSON */ }
        if (a && typeof a.accion === "string") { html += acts(a, k++); return; }
      }
      html += '<div class="cb"><div class="cbh"><span>' + (b.path ? icon("file", 12) + " " : "") + esc(b.path || b.lang || "código") + '</span><button class="cp" type="button" aria-label="Copiar código">' + icon("copy", 13) + "<span>Copiar</span></button></div><pre><code>" + highlight(b.code, b.lang) + "</code></pre></div>";
    });
    return html;
  }

  function load() { try { return JSON.parse(sessionStorage.getItem(STORE) || "null") || {}; } catch (e) { return {}; } }
  function save(h) { try { sessionStorage.setItem(STORE, JSON.stringify({ chat: (h.chat || []).slice(-30), code: (h.code || []).slice(-30), agent: (h.agent || []).slice(-30) })); } catch (e) { /* sin espacio: no pasa nada */ } }

  post("siteAiInfo", {}).then(function (info) {
    if (!info || !info.tools || !info.tools.length) return;
    build(info);
  }).catch(function (e) { if (window.console) console.warn("Mon IA:", e.message); });

  var CSS =
    ':host{all:initial}*{box-sizing:border-box;margin:0;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.w{--bg:#fff;--bg2:#fafafa;--soft:#f2f2f2;--line:#eaeaea;--line2:#d4d4d4;--text:#171717;--muted:#6b6b6b;--pri:#171717;--on:#fff;--ring:#0070f3;--err-bg:#fff1f1;--err:#c4161c;color:var(--text);font-size:14px;line-height:1.55}' +
    '.w.dark{--bg:#0a0a0a;--bg2:#111;--soft:#1a1a1a;--line:#262626;--line2:#333;--text:#ededed;--muted:#a1a1a1;--pri:#ededed;--on:#0a0a0a;--ring:#3291ff;--err-bg:#2a1215;--err:#ff6166}' +
    '.w.acc{--pri:var(--accent);--on:#fff}' +
    'button{font:inherit;color:inherit;cursor:pointer}button:focus-visible,a:focus-visible{outline:2px solid var(--ring);outline-offset:2px}textarea:focus,textarea:focus-visible{outline:none}' +
    // botón flotante
    '.fab{position:fixed;right:18px;bottom:18px;width:54px;height:54px;border-radius:50%;border:1px solid var(--line);background:var(--pri);color:var(--on);display:grid;place-items:center;box-shadow:0 8px 30px rgba(0,0,0,.18);transition:transform .15s ease}.fab:hover{transform:translateY(-2px)}' +
    // panel
    '.panel{position:fixed;right:18px;bottom:84px;width:400px;height:min(640px,calc(100vh - 110px));background:var(--bg);border:1px solid var(--line);border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.16);display:none;flex-direction:column;overflow:hidden}' +
    '.panel.open{display:flex;animation:in .18s ease}@keyframes in{from{opacity:0;transform:translateY(6px)}}' +
    '.head{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 14px;border-bottom:1px solid var(--line)}' +
    '.logo{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:var(--pri);color:var(--on);flex:none}' +
    '.ttl{flex:1;min-width:0}.ttl b{display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ttl small{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12px}' +
    '.dot{width:6px;height:6px;border-radius:50%;background:#16a34a}' +
    '.ib{width:30px;height:30px;border-radius:7px;border:1px solid transparent;background:none;display:grid;place-items:center;color:var(--muted)}.ib:hover{background:var(--soft);color:var(--text)}' +
    // pestañas
    '.tabs{display:flex;gap:2px;margin:10px 12px 0;padding:3px;background:var(--soft);border-radius:9px}' +
    '.tab{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;border:0;background:none;padding:6px 8px;border-radius:7px;font-size:13px;color:var(--muted);white-space:nowrap}' +
    '.tab.on{background:var(--bg);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.08),0 0 0 1px var(--line)}' +
    '.body{flex:1;min-height:0;display:flex;flex-direction:column}' +
    // chat
    '.msgs{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;scroll-behavior:smooth}' +
    '.m{max-width:86%;font-size:14px;overflow-wrap:anywhere}.m p+p{margin-top:6px}.m .gap{height:6px}.m ul,.m ol{padding-left:20px;margin:4px 0}.m h4{font-size:14px;margin:8px 0 2px}' +
    '.u{align-self:flex-end;background:var(--pri);color:var(--on);padding:8px 12px;border-radius:14px 14px 4px 14px;white-space:pre-wrap}' +
    '.a{align-self:flex-start;background:var(--bg2);border:1px solid var(--line);padding:9px 12px;border-radius:14px 14px 14px 4px}' +
    '.m a{color:var(--ring);text-decoration:underline;text-underline-offset:2px}.m :not(pre)>code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;background:var(--soft);border:1px solid var(--line);padding:0 4px;border-radius:4px}' +
    '.typing{display:flex;gap:4px;padding:12px 14px}.typing i{width:6px;height:6px;border-radius:50%;background:var(--muted);animation:b 1.2s infinite ease-in-out}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}@keyframes b{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}' +
    '.err{align-self:stretch;display:flex;gap:10px;align-items:center;justify-content:space-between;background:var(--err-bg);color:var(--err);border-radius:10px;padding:9px 12px;font-size:13px}.err button{border:1px solid currentColor;background:none;border-radius:7px;padding:3px 9px;font-size:12px;color:inherit}' +
    '.hello{margin:auto 0;text-align:center;padding:10px 6px}.hello .big{width:44px;height:44px;margin:0 auto 10px;border-radius:12px;display:grid;place-items:center;background:var(--soft);border:1px solid var(--line)}.hello h3{font-size:16px;font-weight:600}.hello p{color:var(--muted);font-size:13px;margin-top:2px}' +
    '.ideas{display:flex;flex-direction:column;gap:6px;margin-top:14px}.idea{text-align:left;border:1px solid var(--line);background:var(--bg);border-radius:9px;padding:8px 11px;font-size:13px;color:var(--text)}.idea:hover{background:var(--soft)}' +
    // escribir
    'form{display:flex;align-items:flex-end;gap:8px;margin:0 12px 10px;padding:6px 6px 6px 12px;border:1px solid var(--line2);border-radius:12px;background:var(--bg)}form:focus-within{border-color:var(--text)}' +
    'textarea{flex:1;resize:none;border:0;outline:0;background:transparent;color:var(--text);font-size:14px;line-height:20px;padding:5px 0;max-height:120px;min-height:30px}textarea::placeholder{color:var(--muted)}' +
    '.send{flex:none;width:32px;height:32px;border-radius:8px;border:0;background:var(--pri);color:var(--on);display:grid;place-items:center}.send:disabled{opacity:.35;cursor:default}' +
    '.foot{font-size:11px;color:var(--muted);text-align:center;padding:0 12px 10px}' +
    // bloques de código (chat y Mon Code)
    '.cb{margin:8px 0;border:1px solid #262626;border-radius:9px;overflow:hidden;background:#0d1117}.cbh{display:flex;justify-content:space-between;align-items:center;padding:5px 8px 5px 12px;background:#161b22;color:#8b949e;font:12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;border-bottom:1px solid #262626}' +
    '.cp{display:flex;align-items:center;gap:5px;border:1px solid #30363d;background:#21262d;color:#c9d1d9;border-radius:6px;padding:2px 8px;font-size:11.5px}.cp:hover{background:#30363d}.cp.ok{color:#3fb950;border-color:#238636}' +
    '.cb pre{margin:0;padding:12px;overflow:auto;color:#e6edf3;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:2}' +
    '.cb .c{color:#8b949e;font-style:italic}.cb .s{color:#a5d6ff}.cb .k{color:#ff7b72}.cb .n{color:#79c0ff}.cb .t{color:#7ee787}.cb .f{color:#d2a8ff}' +
    // Mon Code: aspecto de editor
    '.mode-code .body{background:#0d1117;color:#e6edf3}.mode-code .bar{display:flex;align-items:center;gap:6px;padding:8px 12px;border-bottom:1px solid #21262d;background:#010409;font:12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#8b949e}' +
    '.bar i{width:10px;height:10px;border-radius:50%;display:inline-block}.bar .file{margin-left:8px;padding:2px 8px;border-radius:5px;background:#161b22;color:#c9d1d9}' +
    '.mode-code .msgs{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}' +
    '.mode-code .u{align-self:stretch;max-width:none;background:none;color:#7ee787;padding:0;border-radius:0}.mode-code .u:before{content:"› ";color:#8b949e}' +
    '.mode-code .a{align-self:stretch;max-width:none;background:none;border:0;padding:0;color:#c9d1d9;font-family:Inter,ui-sans-serif,system-ui,sans-serif}' +
    '.mode-code .hello h3{color:#e6edf3}.mode-code .hello .big{background:#161b22;border-color:#30363d;color:#7ee787}.mode-code .idea{background:#0d1117;border-color:#30363d;color:#c9d1d9;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}.mode-code .idea:hover{background:#161b22}' +
    '.mode-code form{background:#010409;border-color:#30363d}.mode-code form:focus-within{border-color:#8b949e}.mode-code textarea{color:#e6edf3;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}.mode-code .send{background:#238636;color:#fff}.mode-code .foot{color:#6e7681}' +
    '.mode-code .typing{color:#8b949e;font:12.5px ui-monospace,monospace;align-items:center}.mode-code .typing i{display:none}.cur{display:inline-block;width:7px;height:14px;background:#7ee787;margin-left:4px;animation:bl 1s steps(1) infinite}@keyframes bl{50%{opacity:0}}' +
    '.mode-code .err{background:#2a1215;color:#ff7b72}' +
    // Mon Pics
    '.pics{flex:1;overflow:auto;padding:12px}.compose{border:1px solid var(--line2);border-radius:12px;padding:10px;background:var(--bg)}.compose:focus-within{border-color:var(--text)}.compose textarea{width:100%;min-height:62px}' +
    '.chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.chip{border:1px solid var(--line);background:var(--bg);border-radius:999px;padding:3px 10px;font-size:12px;color:var(--muted)}.chip.on{background:var(--pri);border-color:var(--pri);color:var(--on)}' +
    '.go{width:100%;display:flex;align-items:center;justify-content:center;gap:7px;border:0;border-radius:9px;padding:9px;background:var(--pri);color:var(--on);font-weight:600;font-size:13.5px}.go:disabled{opacity:.4;cursor:default}' +
    '.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:12px}.card{position:relative;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--bg2)}' +
    '.card img{display:block;width:100%;aspect-ratio:1;object-fit:cover}.card p{font-size:11.5px;color:var(--muted);padding:6px 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dl{position:absolute;top:6px;right:6px;width:30px;height:30px;border-radius:8px;border:0;background:rgba(0,0,0,.55);color:#fff;display:grid;place-items:center;backdrop-filter:blur(4px)}.dl:hover{background:rgba(0,0,0,.75)}' +
    '.sk{aspect-ratio:1;background:linear-gradient(90deg,var(--soft) 25%,var(--line) 50%,var(--soft) 75%);background-size:200% 100%;animation:sh 1.2s infinite linear}@keyframes sh{to{background-position:-200% 0}}' +
    '.empty{color:var(--muted);font-size:13px;text-align:center;padding:22px 8px}.empty .big{width:44px;height:44px;margin:0 auto 10px;border-radius:12px;display:grid;place-items:center;background:var(--soft);border:1px solid var(--line);color:var(--text)}' +
    // Agente
    '.act{margin:8px 0;border:1px solid var(--line2);border-radius:10px;background:var(--bg);overflow:hidden}.act .ah{display:flex;gap:9px;align-items:flex-start;padding:10px 11px}' +
    '.act .ai{flex:none;width:26px;height:26px;border-radius:7px;display:grid;place-items:center;background:var(--soft);color:var(--text)}.act.danger .ai{background:var(--err-bg);color:var(--err)}' +
    '.act b{display:block;font-size:13.5px}.act small{display:block;color:var(--muted);font-size:12px;overflow-wrap:anywhere}' +
    '.act .ab{display:flex;gap:6px;padding:0 11px 10px 46px}.act .ab button{border:1px solid var(--line2);background:var(--bg);border-radius:7px;padding:4px 11px;font-size:12.5px}' +
    '.act .ab .do{background:var(--pri);border-color:var(--pri);color:var(--on);display:flex;gap:5px;align-items:center}.act.danger .ab .do{background:var(--err);border-color:var(--err);color:#fff}.act .ab button:disabled{opacity:.5;cursor:default}' +
    '.act .st{padding:7px 11px;border-top:1px solid var(--line);font-size:12.5px;color:var(--muted);display:flex;gap:6px;align-items:center;background:var(--bg2)}.act .st.ok{color:#15803d}.act .st.bad{color:var(--err)}' +
    '.mode-agent .a{align-self:stretch;max-width:100%}.m{min-width:0}.msgs{overflow-x:hidden}' +
    '.res{flex:none;align-self:center;max-width:94%;font-size:12px;color:var(--muted);background:var(--soft);border-radius:999px;padding:3px 11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.atts{display:flex;flex-wrap:wrap;gap:6px;margin:0 12px 6px}.att{display:flex;align-items:center;gap:5px;border:1px solid var(--line);background:var(--bg2);border-radius:8px;padding:3px 4px 3px 8px;font-size:12px;max-width:100%}' +
    '.att span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:160px}.att button{border:0;background:none;color:var(--muted);width:20px;height:20px;display:grid;place-items:center;border-radius:5px}.att button:hover{background:var(--soft)}' +
    '.clip{flex:none;width:32px;height:32px;border-radius:8px;border:0;background:none;color:var(--muted);display:grid;place-items:center}.clip:hover{background:var(--soft);color:var(--text)}' +
    '.paused{margin:16px;padding:12px;border-radius:10px;background:var(--soft);color:var(--muted);text-align:center;font-size:13px}' +
    '@media (max-width:520px){.panel{inset:0;width:auto;height:100%;border-radius:0;border:0;padding-bottom:env(safe-area-inset-bottom)}.fab{right:14px;bottom:14px}.panel.open~.fab{display:none}textarea{font-size:16px}}' +
    '@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}';

  function build(info) {
    var inline = info.display === "inline";
    var host = document.createElement("div");
    host.setAttribute("data-mon-ia", "");
    host.style.cssText = inline ? "display:block;position:relative;width:100%;max-width:820px;margin:16px auto" : "position:fixed;z-index:2147483000;right:0;bottom:0;width:0;height:0";
    var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var extra = inline ? '.panel,.panel.open{position:relative;inset:auto;right:auto;bottom:auto;width:100%;height:min(640px,78vh);display:flex;animation:none;box-shadow:0 1px 3px rgba(0,0,0,.05);border-radius:12px;border:1px solid var(--line)}.fab,.close{display:none}@media (max-width:520px){.panel,.panel.open{height:76vh;border-radius:12px;border:1px solid var(--line)}}' : "";
    root.innerHTML = "<style>" + CSS + extra + "</style>" +
      '<div class="w"><div class="panel" role="dialog" aria-label="Asistente Mon IA">' +
      '<div class="head"><div class="logo">' + icon("mark", 17) + '</div><div class="ttl"><b></b><small><span class="dot"></span><span class="sub"></span></small></div>' +
      '<button class="ib reset" type="button" title="Nueva conversación" aria-label="Nueva conversación">' + icon("reset") + "</button>" +
      '<button class="ib theme" type="button" title="Tema claro u oscuro" aria-label="Cambiar tema"></button>' +
      '<button class="ib close" type="button" title="Cerrar" aria-label="Cerrar">' + icon("x") + "</button></div>" +
      '<div class="tabs" role="tablist"></div><div class="body"></div></div>' +
      '<button class="fab" type="button" aria-label="Abrir el asistente Mon IA">' + icon("chat", 22) + "</button></div>";
    var spot = document.getElementById("mon-ia-chat");
    if (inline && spot) spot.appendChild(host);
    else if (inline && me.parentNode && document.body.contains(me)) me.parentNode.insertBefore(host, me);
    else document.body.appendChild(host);

    var $ = function (s) { return root.querySelector(s); };
    var W = $(".w"), panel = $(".panel"), body = $(".body"), tabs = $(".tabs");
    if (ACCENT) { W.classList.add("acc"); W.style.setProperty("--accent", ACCENT); }
    $(".ttl b").textContent = info.name || "Mon IA";

    // ---- tema: sigue a la página (data-theme, clase dark o el sistema) salvo que la persona elija uno
    var forced = THEME_ATTR === "light" || THEME_ATTR === "dark" ? THEME_ATTR : null;
    var chosen = null;
    try { chosen = localStorage.getItem("monWidget.theme"); } catch (e) { /* sin acceso */ }
    function pageTheme() {
      var d = document.documentElement, b = document.body;
      var t = (d.getAttribute("data-theme") || (b && b.getAttribute("data-theme")) || "").toLowerCase();
      if (t === "dark" || t === "light") return t;
      if (d.classList.contains("dark") || (b && b.classList.contains("dark"))) return "dark";
      return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    function theme() { return forced || chosen || pageTheme(); }
    function paintTheme() { var dark = theme() === "dark"; W.classList.toggle("dark", dark); $(".theme").innerHTML = icon(dark ? "sun" : "moon"); }
    if (window.MutationObserver) new MutationObserver(function () { chosen = null; try { localStorage.removeItem("monWidget.theme"); } catch (e) { /* */ } paintTheme(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", paintTheme); }
    $(".theme").onclick = function () { chosen = theme() === "dark" ? "light" : "dark"; try { localStorage.setItem("monWidget.theme", chosen); } catch (e) { /* */ } paintTheme(); };
    paintTheme();

    // ---- estado
    var saved = load();
    var hist = { chat: saved.chat || [], code: saved.code || [], pics: [], agent: saved.agent || [] };
    // El Agente aparece solo si la página sabe hacer acciones (window.MonIAHost) y Mon Code está activado.
    var HOST = window.MonIAHost && typeof window.MonIAHost.run === "function" ? window.MonIAHost : null;
    var tools = info.tools.slice();
    if (HOST && tools.indexOf("code") > -1) tools.push("agent");
    var tool = tools.indexOf(START) > -1 ? START : tools[0];
    var busy = {}, style = "", attached = [], pool = {};
    tools.forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "tab"; b.setAttribute("role", "tab"); b.dataset.t = t;
      b.innerHTML = icon(t, 15) + "<span>" + LABEL[t] + "</span>";
      b.onclick = function () { tool = t; draw(); };
      tabs.appendChild(b);
    });
    if (tools.length < 2) tabs.style.display = "none";

    function draw() {
      panel.className = "panel mode-" + tool + (panel.classList.contains("open") ? " open" : "");
      Array.prototype.forEach.call(tabs.children, function (b) { var on = b.dataset.t === tool; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
      $(".sub").textContent = SUB[tool];
      try { document.dispatchEvent(new CustomEvent("monia:mode", { detail: { tool: tool } })); } catch (e) { /* navegadores viejos */ }
      $(".reset").style.display = tool === "pics" ? "none" : "";
      if (info.paused) { body.innerHTML = '<div class="paused">El asistente de esta página está en pausa por ahora.</div>'; return; }
      if (tool === "pics") drawPics(); else drawChat();
    }

    // ---- Chat y Mon Code
    function drawChat() {
      var t = tool, code = t === "code", agent = t === "agent";
      body.innerHTML = (code ? '<div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span class="file">mon-code</span></div>' : "") +
        '<div class="msgs" aria-live="polite"></div>' + (agent ? '<div class="atts"></div>' : "") +
        "<form>" + (agent ? '<button class="clip" type="button" title="Adjuntar archivos" aria-label="Adjuntar archivos">' + icon("clip") + '</button><input type="file" multiple hidden>' : "") +
        '<textarea rows="1" aria-label="Mensaje"></textarea><button class="send" type="submit" aria-label="Enviar">' + icon("send") + "</button></form>" +
        '<div class="foot">' + (agent ? "El agente propone y tú confirmas cada acción." : "Las respuestas las crea una IA y pueden tener errores.") + "</div>";
      var msgs = body.querySelector(".msgs"), ta = body.querySelector("textarea"), send = body.querySelector(".send"), form = body.querySelector("form");
      ta.placeholder = HINT[t];
      if (!hist[t].length) {
        msgs.innerHTML = '<div class="hello"><div class="big">' + icon(agent ? "agent" : code ? "code" : "spark", 20) + "</div><h3>" + (agent ? "Hola, soy Mon Agente" : code ? "Hola, soy Mon Code" : "¡Hola! Soy Mon IA") + "</h3><p>" +
          (agent ? "Programo, publico tus archivos y manejo tus proyectos. Tú confirmas cada paso." : code ? "Te ayudo a escribir y corregir código." : "¿En qué te ayudo hoy?") + '</p><div class="ideas">' +
          IDEAS[t].map(function (x) { return '<button class="idea" type="button">' + esc(x) + "</button>"; }).join("") + "</div></div>";
        Array.prototype.forEach.call(msgs.querySelectorAll(".idea"), function (b) { b.onclick = function () { ta.value = b.textContent; submit(); }; });
      }
      hist[t].forEach(function (m, mi) {
        if (m.res) return add("res", esc(m.short || m.content));
        add(m.role === "user" ? "u" : "a", m.role === "user" ? esc(m.shown || m.content) : render(m.content, agent ? function (a, k) { return actCard(m, mi, a, k); } : null));
      });
      if (agent) {
        var fin = body.querySelector("input[type=file]"), atts = body.querySelector(".atts");
        body.querySelector(".clip").onclick = function () { fin.click(); };
        fin.onchange = function () { Array.prototype.forEach.call(fin.files, addFile); fin.value = ""; drawAtts(); fit(); };
        var drawAtts = function () {
          atts.innerHTML = attached.map(function (f, i) { return '<span class="att">' + icon("file", 12) + "<span>" + esc(f.name) + '</span><button type="button" data-x="' + i + '" aria-label="Quitar">' + icon("x", 12) + "</button></span>"; }).join("");
          Array.prototype.forEach.call(atts.querySelectorAll("[data-x]"), function (b) { b.onclick = function () { attached.splice(+b.dataset.x, 1); drawAtts(); fit(); }; });
        };
        drawAtts();
        msgs.addEventListener("dragover", function (e) { e.preventDefault(); });
        msgs.addEventListener("drop", function (e) { e.preventDefault(); Array.prototype.forEach.call(e.dataTransfer.files || [], addFile); drawAtts(); fit(); });
      }
      if (busy[t]) add("typing", code ? "Generando código<span class=\"cur\"></span>" : "<i></i><i></i><i></i>");
      function add(cls, html) {
        var d = document.createElement("div"); d.className = cls === "typing" ? "m a typing" : "m " + cls; d.innerHTML = html;
        msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
      }
      function fit() { ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight) + "px"; send.disabled = !(ta.value.trim() || (agent && attached.length)) || !!busy[t]; }
      ta.addEventListener("input", fit);
      ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
      form.addEventListener("submit", function (e) { e.preventDefault(); submit(); });
      fit();
      function submit() {
        var text = ta.value.trim(); if ((!text && !(agent && attached.length)) || busy[t]) return;
        if (agent && attached.length) {
          return Promise.all(attached.map(readText)).then(function (texts) {
            var list = attached.map(function (f) { return f.name + " (" + size(f.size) + ")"; }).join(", "), budget = ATTACH_TEXT_MAX, extra = "";
            attached.forEach(function (f, i) {
              pool[f.name] = f;
              var tx = texts[i]; if (tx == null || budget <= 0) return;
              var part = tx.slice(0, budget); budget -= part.length;
              extra += "\n\n```" + (f.name.split(".").pop() || "txt").toLowerCase() + " " + f.name.replace(/\s+/g, "_") + "\n" + part + (part.length < tx.length ? "\n…(recortado)" : "") + "\n```";
            });
            var shown = (text ? text + "\n" : "") + "Adjuntos: " + list;
            attached = [];
            ask({ role: "user", content: (text || "Te adjunto estos archivos.") + "\n\n[Adjuntos: " + list + "]" + extra, shown: shown });
          });
        }
        ask({ role: "user", content: text });
      }
      function ask(msg) {
        if (msg) hist[t].push(msg);
        busy[t] = true; save(hist); if (msg) ta.value = "";
        draw();
        Promise.resolve(agent && HOST.context ? HOST.context() : "").then(function (ctx) {
          return post("siteAI", agent ? { tool: "agent", messages: payload(hist[t]), context: String(ctx || "").slice(0, 6000) } : { tool: t, messages: hist[t].slice(-20) });
        }).then(function (r) {
          hist[t].push({ role: "assistant", content: (r && r.text) || "" }); busy[t] = false; save(hist); if (tool === t) draw();
        }, function (err) {
          busy[t] = false; var last = msg ? hist[t].pop() : null; save(hist);
          if (tool !== t) return;
          draw();
          var box = body.querySelector(".msgs"), ta2 = body.querySelector("textarea");
          ta2.value = last ? (last.shown && !last.res ? last.shown.split("\nAdjuntos:")[0].replace(/^Adjuntos:.*$/, "") : last.content) : ""; ta2.dispatchEvent(new Event("input"));
          var e = document.createElement("div"); e.className = "err"; e.innerHTML = "<span>" + esc(err.message) + '</span><button type="button">Reintentar</button>';
          e.querySelector("button").onclick = function () { e.remove(); body.querySelector("form").requestSubmit ? body.querySelector("form").requestSubmit() : null; };
          box.appendChild(e); box.scrollTop = box.scrollHeight;
        });
      }
      // ---- acciones del agente
      function actCard(m, mi, a, k) {
        var d = { title: a.accion, detail: "", danger: false };
        try { d = Object.assign(d, HOST.describe ? HOST.describe(a) : {}); } catch (e) { /* descripción por defecto */ }
        var st = (m.acts || {})[k];
        return '<div class="act' + (d.danger ? " danger" : "") + '"><div class="ah"><span class="ai">' + icon(d.danger ? "x" : "agent", 14) + "</span><div><b>" + esc(d.title) + "</b>" + (d.detail ? "<small>" + esc(d.detail) + "</small>" : "") + "</div></div>" +
          (st ? '<div class="st ' + (st.ok ? "ok" : "bad") + '">' + icon(st.ok ? "check" : "x", 13) + "<span>" + esc(st.text) + "</span></div>"
            : '<div class="ab"><button class="do" type="button" data-run="' + mi + ":" + k + '">' + icon("play", 12) + 'Hacer</button><button type="button" data-skip="' + mi + ":" + k + '">Cancelar</button></div>') + "</div>";
      }
      Array.prototype.forEach.call(msgs.querySelectorAll("[data-run],[data-skip]"), function (b) {
        b.onclick = function () {
          var ids = (b.dataset.run || b.dataset.skip).split(":"), m = hist[t][+ids[0]], k = +ids[1], a = actionsOf(m.content)[k];
          if (!a || busy[t]) return;
          m.acts = m.acts || {};
          if (b.dataset.skip) { m.acts[k] = { ok: false, text: "Cancelado" }; save(hist); return draw(); }
          var d = {}; try { d = HOST.describe ? HOST.describe(a) : {}; } catch (e) { /* */ }
          if (d.danger && !window.confirm((d.title || "¿Seguro?") + "\n\nEsto no se puede deshacer.")) return;
          b.disabled = true; b.innerHTML = "Haciendo…";
          Promise.resolve().then(function () { return HOST.run(a, { files: filesOf(m.content), attachments: pool }); }).then(function (r) {
            r = r || {}; var txt = String(r.text || "Hecho");
            m.acts[k] = { ok: true, text: txt.split("\n")[0].slice(0, 200) };
            hist[t].push({ role: "user", res: true, content: "Resultado: " + txt, short: m.acts[k].text });
            save(hist);
            if (r.more && tool === t) ask(null); else if (tool === t) draw();
          }, function (err) {
            var txt = String((err && err.message) || err || "No se pudo hacer");
            m.acts[k] = { ok: false, text: txt.slice(0, 200) };
            hist[t].push({ role: "user", res: true, content: "Resultado: falló «" + a.accion + "»: " + txt, short: "No se pudo: " + txt.slice(0, 160) });
            save(hist); if (tool === t) draw();
          });
        };
      });
      setTimeout(function () { if (panel.classList.contains("open") && window.innerWidth > 520) ta.focus({ preventScroll: true }); }, 30);
    }
    function addFile(f) {
      if (!f || attached.length >= 30) return;
      attached = attached.filter(function (x) { return x.name !== f.name; }); attached.push(f);
    }
    function readText(f) {
      if (!TEXT_EXT.test(f.name) || f.size > 200000) return Promise.resolve(null);
      return f.text ? f.text().catch(function () { return null; }) : Promise.resolve(null);
    }
    function size(b) { return b > 1e6 ? (b / 1e6).toFixed(1) + " MB" : b > 1e3 ? Math.round(b / 1e3) + " KB" : b + " B"; }
    /** Lo que se manda al agente: lo más nuevo completo y lo viejo recortado para no pasarse del límite. */
    function payload(list) {
      var out = [], left = AGENT_BUDGET;
      list.slice(-20).reverse().forEach(function (m, i) {
        var c = String(m.content || ""), max = i < 3 ? 15000 : Math.max(600, Math.min(4000, left));
        if (c.length > max) c = c.slice(0, max) + "\n…(recortado)";
        if (left <= 0 && i >= 3) c = c.slice(0, 300) + "…";
        left -= c.length;
        out.unshift({ role: m.role === "assistant" ? "assistant" : "user", content: c });
      });
      return out;
    }

    // ---- Mon Pics
    function drawPics() {
      body.innerHTML = '<div class="pics"><div class="compose"><textarea rows="3" aria-label="Describe la imagen"></textarea><div class="chips"></div>' +
        '<button class="go" type="button">' + icon("spark", 15) + "<span>Crear imagen</span></button></div><div class=\"grid\"></div></div>";
      var ta = body.querySelector("textarea"), go = body.querySelector(".go"), grid = body.querySelector(".grid"), chips = body.querySelector(".chips");
      ta.placeholder = HINT.pics;
      STYLES.forEach(function (s) {
        var c = document.createElement("button"); c.type = "button"; c.className = "chip" + (style === s ? " on" : ""); c.textContent = s;
        c.onclick = function () { style = style === s ? "" : s; Array.prototype.forEach.call(chips.children, function (x) { x.classList.toggle("on", x.textContent === style); }); };
        chips.appendChild(c);
      });
      function paint() {
        go.disabled = !!busy.pics || ta.value.trim().length < 3;
        go.querySelector("span").textContent = busy.pics ? "Creando…" : "Crear imagen";
        var html = busy.pics ? '<div class="card"><div class="sk"></div><p>Creando tu imagen…</p></div>' : "";
        hist.pics.slice().reverse().forEach(function (p, i) {
          html += '<div class="card"><img alt="' + esc(p.prompt) + '" src="' + esc(p.image) + '"><button class="dl" type="button" data-i="' + (hist.pics.length - 1 - i) + '" aria-label="Descargar imagen" title="Descargar">' + icon("down") + "</button><p title=\"" + esc(p.prompt) + "\">" + esc(p.prompt) + "</p></div>";
        });
        grid.innerHTML = html || '<div class="empty" style="grid-column:1/-1"><div class="big">' + icon("pics", 20) + "</div>Tus imágenes aparecerán aquí.<br>Escribe una descripción y pulsa «Crear imagen».</div>";
        if (pics_err) { var e = document.createElement("div"); e.className = "err"; e.style.gridColumn = "1/-1"; e.innerHTML = "<span>" + esc(pics_err) + "</span>"; grid.insertBefore(e, grid.firstChild); }
      }
      var pics_err = "";
      ta.addEventListener("input", function () { go.disabled = !!busy.pics || ta.value.trim().length < 3; });
      ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) go.click(); });
      grid.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest(".dl"); if (!b) return;
        download(hist.pics[+b.dataset.i]);
      });
      go.onclick = function () {
        var text = ta.value.trim(); if (text.length < 3 || busy.pics) return;
        var prompt = style ? text + ". Estilo: " + style.toLowerCase() + "." : text;
        busy.pics = true; pics_err = ""; paint();
        post("siteAI", { tool: "pics", prompt: prompt }).then(function (r) {
          busy.pics = false; if (r && r.image) { hist.pics.push({ prompt: text, image: r.image }); ta.value = ""; }
          if (tool === "pics") paint();
        }, function (err) { busy.pics = false; pics_err = err.message; if (tool === "pics") paint(); });
      };
      paint();
    }
    function download(p) {
      if (!p) return;
      var name = "mon-pics-" + p.prompt.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-|-$/g, "") + ".png";
      function save(href) { var a = document.createElement("a"); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
      if (/^data:/.test(p.image)) return save(p.image);
      fetch(p.image).then(function (r) { return r.blob(); }).then(function (b) { var u = URL.createObjectURL(b); save(u); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }, function () { window.open(p.image, "_blank", "noopener"); });
    }

    // copiar código
    body.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".cp"); if (!b) return;
      var code = b.closest(".cb").querySelector("code").textContent;
      function ok() { b.classList.add("ok"); b.innerHTML = icon("check", 13) + "<span>Copiado</span>"; setTimeout(function () { b.classList.remove("ok"); b.innerHTML = icon("copy", 13) + "<span>Copiar</span>"; }, 1600); }
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(ok, function () { /* sin permiso */ });
    });

    $(".reset").onclick = function () { if (busy[tool]) return; hist[tool] = []; save(hist); draw(); };
    function open(t) { if (t && tools.indexOf(t) > -1) tool = t; panel.classList.add("open"); draw(); }
    function close() { if (!inline) panel.classList.remove("open"); }
    $(".fab").onclick = function () { panel.classList.contains("open") ? close() : open(); };
    $(".close").onclick = close;
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    window.MonIA = { open: open, close: close, tools: tools.slice(), theme: function (t) { chosen = t === "dark" || t === "light" ? t : null; paintTheme(); } };
    if (inline) panel.classList.add("open");
    draw();
    try { document.dispatchEvent(new CustomEvent("monia:ready", { detail: { tools: tools.slice() } })); } catch (e) { /* navegadores viejos */ }
  }
})();
