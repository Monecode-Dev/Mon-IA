// Reproductor de Mon Videos. Se copia como texto dentro de la página aislada (y del HTML que se descarga).
// Necesita antes: CFG = { W, H, mode, fps, bitrate, title, vignette, scenes: [{ d, code, tr }] } y la función makeKit.
// Modos: "test" prueba cada escena y manda miniaturas; "relay" manda cada cuadro a la app (que graba con sonido);
// "record" graba aquí mismo sin sonido; "play" es el reproductor con controles del HTML descargado.
(function () {
  var W = CFG.W, H = CFG.H, MODE = CFG.mode, FPS = CFG.fps || 30;
  var c = document.getElementById("c"), ctx = c.getContext("2d");
  var rand = function (n) { var x = Math.sin((n | 0) * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  var send = function (m) { m.monStudio = 1; try { parent.postMessage(m, "*"); } catch (e) { /* sin ventana madre */ } };
  var K = makeKit(ctx, W, H);
  var scenes = (CFG.scenes || []).map(function (s) {
    var fn = null, err = "";
    try { fn = new Function("ctx", "t", "W", "H", "rand", "K", String(s.code || "")); } catch (e) { err = String((e && e.message) || e); }
    return { d: Math.max(0.5, +s.d || 8), fn: fn, err: err, tr: s.tr || "fade", fails: 0, lastErr: "" };
  });
  if (!scenes.length) scenes.push({ d: 1, fn: null, err: "sin escenas", tr: "cut", fails: 0, lastErr: "" });
  var starts = [], total = 0;
  scenes.forEach(function (s) { starts.push(total); total += s.d; });
  var nc = document.createElement("canvas"); nc.width = W; nc.height = H;
  var nctx = nc.getContext("2d"), NK = makeKit(nctx, W, H), cachedNext = -1;

  function reset(cx) {
    if (typeof cx.reset === "function") { cx.reset(); return; }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over";
    cx.shadowBlur = 0; cx.shadowColor = "rgba(0,0,0,0)"; cx.shadowOffsetX = 0; cx.shadowOffsetY = 0;
    if ("filter" in cx) cx.filter = "none"; if (cx.setLineDash) cx.setLineDash([]);
  }
  function drawScene(i, t, cx, k) {
    var s = scenes[i]; reset(cx); cx.fillStyle = "#000"; cx.fillRect(0, 0, W, H);
    if (!s.fn) return false;
    try { s.fn(cx, t, W, H, rand, k); return true; } catch (e) { s.fails++; s.lastErr = String((e && e.message) || e); return false; }
  }
  var vig = null;
  function vignette() {
    if (CFG.vignette === false) return;
    if (!vig) { vig = document.createElement("canvas"); vig.width = W; vig.height = H; var v = vig.getContext("2d"); var g = v.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.6); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.3)"); v.fillStyle = g; v.fillRect(0, 0, W, H); }
    ctx.drawImage(vig, 0, 0);
  }
  function overlay(color, a) { if (a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  function sm(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function sceneAt(T) { for (var i = scenes.length - 1; i >= 0; i--) if (T >= starts[i]) return i; return 0; }
  var DIP = 0.45;
  function render(T) {
    T = Math.max(0, Math.min(total, T));
    var i = sceneAt(T), s = scenes[i], t = Math.min(s.d, T - starts[i]);
    drawScene(i, t, ctx, K); reset(ctx);
    var nx = i + 1 < scenes.length ? scenes[i + 1] : null, left = s.d - t;
    if (nx) {
      if (nx.tr === "fade") {
        var len = Math.min(0.9, s.d * 0.25, nx.d * 0.25);
        if (left < len) { if (cachedNext !== i + 1) { drawScene(i + 1, 0, nctx, NK); cachedNext = i + 1; } ctx.globalAlpha = sm(1 - left / len); ctx.drawImage(nc, 0, 0); ctx.globalAlpha = 1; }
      } else if (nx.tr === "black" || nx.tr === "white") overlay(nx.tr === "white" ? "#fff" : "#000", 1 - left / DIP);
    }
    if (i > 0 && (s.tr === "black" || s.tr === "white")) overlay(s.tr === "white" ? "#fff" : "#000", 1 - t / DIP);
    vignette();
    if (scenes[0].tr !== "cut") overlay("#000", 1 - T / 0.5);
    overlay("#000", 1 - (total - T) / 0.7);
    return i;
  }
  function fmt(x) { x = Math.max(0, Math.floor(x)); return Math.floor(x / 60) + ":" + ("0" + (x % 60)).slice(-2); }

  // HUD del proceso (no se graba: está fuera del lienzo).
  var hud = null;
  if (MODE === "relay" || MODE === "record") {
    hud = document.createElement("div"); hud.className = "hud";
    hud.innerHTML = '<div class="hud-top"><span class="rec"><i></i>REC <b class="tc">0:00</b> / ' + fmt(total) + '</span><span class="sc"></span></div><div class="bar"><div class="fill"></div>' +
      scenes.map(function (s, j) { return j ? '<span class="tick" style="left:' + (starts[j] / total * 100) + '%"></span>' : ""; }).join("") + "</div>";
    document.body.appendChild(hud);
  }
  function hudAt(T, i) {
    if (!hud) return;
    hud.querySelector(".tc").textContent = fmt(T);
    hud.querySelector(".sc").textContent = scenes.length > 1 ? "Escena " + (i + 1) + " de " + scenes.length : "";
    hud.querySelector(".fill").style.width = Math.min(100, T / total * 100) + "%";
  }
  var lastSent = -1;
  function progress(T, i) { hudAt(T, i); var sec = Math.floor(T); if (sec !== lastSent) { lastSent = sec; send({ type: "progress", t: T, total: total, scene: i }); } }
  var failsTotal = function () { return scenes.reduce(function (a, s) { return a + s.fails; }, 0); };
  var bad = function () { return failsTotal() > FPS * total * 0.5; };

  if (MODE === "test") {
    var small = document.createElement("canvas"), tw = W >= H ? 48 : 27, th = W >= H ? 27 : 48; small.width = tw; small.height = th;
    var sx = small.getContext("2d");
    var thumb = document.createElement("canvas"); thumb.width = W >= H ? 224 : 126; thumb.height = W >= H ? 126 : 224;
    var tx = thumb.getContext("2d");
    var lum = function () { sx.drawImage(c, 0, 0, tw, th); var d = sx.getImageData(0, 0, tw, th).data, out = []; for (var p = 0; p < d.length; p += 4) out.push(d[p] * 0.299 + d[p + 1] * 0.587 + d[p + 2] * 0.114); return out; };
    var results = scenes.map(function (s, i) {
      if (!s.fn) return { i: i, error: s.err || "no se pudo leer", blank: false, still: false, slow: false, ms: 0, thumb: "" };
      var times = [0, s.d * 0.25, s.d * 0.5, s.d * 0.75, Math.max(0, s.d - 0.05)], frames = [], ms = 0, ok = true, img = "";
      for (var k = 0; k < times.length; k++) {
        var t0 = performance.now(); ok = drawScene(i, times[k], ctx, K) && ok; ms += performance.now() - t0;
        frames.push(lum());
        if (k === 2) { try { tx.drawImage(c, 0, 0, thumb.width, thumb.height); img = thumb.toDataURL("image/jpeg", 0.72); } catch (e) { img = ""; } }
      }
      // También corre unos cuadros seguidos para medir cuánto tarda en dibujar.
      var t1 = performance.now(); for (var q = 0; q < 6; q++) drawScene(i, s.d * 0.4 + q / FPS, ctx, K); var per = (performance.now() - t1) / 6;
      var std = frames.map(function (f) { var m = f.reduce(function (a, b) { return a + b; }, 0) / f.length; return Math.sqrt(f.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / f.length); });
      var diff = 0; for (var a = 1; a < frames.length; a++) { var dsum = 0; for (var p = 0; p < frames[0].length; p++) dsum += Math.abs(frames[a][p] - frames[0][p]); diff = Math.max(diff, dsum / frames[0].length); }
      return { i: i, error: ok ? "" : s.lastErr || "error al dibujar", blank: Math.max.apply(null, std) < 3, still: diff < 1.2, slow: per > 45, ms: Math.round(per), thumb: img };
    });
    render(0);
    send({ type: "test", results: results, total: total });
    return;
  }

  if (MODE === "play") {
    var playing = true, pos = 0, last = performance.now(), loop = true;
    var ui = document.createElement("div"); ui.className = "ctl";
    ui.innerHTML = '<button class="pp" aria-label="Pausa">❚❚</button><span class="tm">0:00 / ' + fmt(total) + '</span><input class="sk" type="range" min="0" max="' + total + '" step="0.01" value="0" aria-label="Avanzar"><button class="lp on" aria-label="Repetir" title="Repetir">⟲</button><button class="fs" aria-label="Pantalla completa" title="Pantalla completa">⛶</button>';
    document.body.appendChild(ui);
    var pp = ui.querySelector(".pp"), tm = ui.querySelector(".tm"), sk = ui.querySelector(".sk"), lp = ui.querySelector(".lp");
    var setPlay = function (v) { playing = v; pp.textContent = v ? "❚❚" : "▶"; pp.setAttribute("aria-label", v ? "Pausa" : "Reproducir"); document.body.classList.toggle("paused", !v); last = performance.now(); };
    pp.onclick = function () { if (!playing && pos >= total) pos = 0; setPlay(!playing); };
    c.onclick = pp.onclick;
    lp.onclick = function () { loop = !loop; lp.classList.toggle("on", loop); };
    ui.querySelector(".fs").onclick = function () { var el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen(); };
    sk.oninput = function () { pos = +sk.value; render(pos); tm.textContent = fmt(pos) + " / " + fmt(total); };
    document.addEventListener("keydown", function (e) { if (e.code === "Space") { e.preventDefault(); pp.onclick(); } });
    var tick = function (now) {
      if (playing) { pos += Math.min(0.1, (now - last) / 1000); if (pos >= total) { if (loop) pos = 0; else { pos = total; setPlay(false); } } }
      last = now; render(pos); sk.value = String(pos); tm.textContent = fmt(pos) + " / " + fmt(total);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return;
  }

  if (MODE === "relay") {
    render(0); var started = false;
    var push = function () { createImageBitmap(c).then(function (b) { parent.postMessage({ monStudio: 1, type: "frame", bmp: b }, "*", [b]); }).catch(function () { /* cuadro perdido */ }); };
    window.addEventListener("message", function (e) {
      if (e.source !== parent || !e.data || e.data.monStudio !== 1 || e.data.type !== "go" || started) return;
      started = true; var t0 = performance.now();
      var iv = setInterval(function () {
        var T = (performance.now() - t0) / 1000;
        if (T >= total) { render(total); push(); clearInterval(iv); hudAt(total, scenes.length - 1); setTimeout(function () { send({ type: "end", bad: bad() }); }, 150); return; }
        var i = render(T); push(); progress(T, i);
      }, 1000 / FPS);
    });
    send({ type: "ready", total: total });
    return;
  }

  // MODE === "record": graba aquí mismo (sin sonido).
  render(0);
  var types = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  var mime = types.find(function (t) { return window.MediaRecorder && MediaRecorder.isTypeSupported(t); }) || "";
  if (!window.MediaRecorder || !c.captureStream) { send({ type: "error", message: "recorder" }); return; }
  var stream = c.captureStream(FPS), opts = { videoBitsPerSecond: CFG.bitrate || 6000000 }; if (mime) opts.mimeType = mime;
  var rec = new MediaRecorder(stream, opts), chunks = [];
  rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = function () { var type = (rec.mimeType || mime || "video/webm").split(";")[0]; if (bad()) { send({ type: "error", message: "draw" }); return; } send({ type: "done", blob: new Blob(chunks, { type: type }), mime: type }); };
  rec.start(1000); var t0 = performance.now();
  var iv = setInterval(function () {
    var T = (performance.now() - t0) / 1000;
    if (T >= total) { render(total); clearInterval(iv); hudAt(total, scenes.length - 1); setTimeout(function () { rec.stop(); }, 150); return; }
    var i = render(T); progress(T, i);
  }, 1000 / FPS);
  send({ type: "ready", total: total, self: true });
})();
