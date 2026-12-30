@file:Suppress("DEPRECATION")
package ia.mon.app

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.*
import android.hardware.Camera
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.os.Bundle
import android.os.SystemClock
import android.view.Gravity
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.TextureView
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import ia.mon.app.core.Holo
import ia.mon.app.core.Holos
import ia.mon.app.core.Part
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.*

/** Lo que se proyecta. El asistente pone aquí el modelo y la pantalla lo arma. */
object Stage {
    data class Scene(val holo: Holo? = null, val status: String = "", val capture: String? = null, val go: String? = null)
    val scene = MutableStateFlow(Scene()); val explode = MutableStateFlow(false); @Volatile var screen: HoloActivity? = null
    fun open(status: String, capture: String? = null) { explode.value = false; scene.value = Scene(null, status, capture); val c: Context = MonInteractionService.me ?: HandsService.me ?: App.me; runCatching { c.startActivity(Intent(c, HoloActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)) } }
    fun close() { screen?.let { it.runOnUiThread { it.finish() } } }
}
/** Las fotos que la persona tomó para hologramas, en gris y pequeñas. No salen del teléfono. */
object Shots {
    private val dir get() = File(App.me.filesDir, "hologramas").apply { mkdirs() }
    private fun file(n: String) = File(dir, ia.mon.app.core.Commands.plain(n).replace(Regex("[^a-z0-9ñ]+"), "-").take(40) + ".json")
    fun save(n: String, all: List<Triple<Int, Int, IntArray>>) = file(n).writeText(JSONArray(all.map { (w, h, g) -> JSONObject().put("w", w).put("h", h).put("g", android.util.Base64.encodeToString(ByteArray(g.size) { g[it].toByte() }, android.util.Base64.NO_WRAP)) }).toString())
    fun load(n: String): List<Triple<Int, Int, IntArray>>? = file(n).takeIf { it.exists() }?.let { f -> runCatching { JSONArray(f.readText()).let { a -> (0 until a.length()).map { i -> a.getJSONObject(i).let { o -> val b = android.util.Base64.decode(o.getString("g"), 0); Triple(o.getInt("w"), o.getInt("h"), IntArray(b.size) { k -> b[k].toInt() and 255 }) } } } }.getOrNull() }
    /** Reduce la foto, estira el contraste y apaga lo que se parece al fondo del borde. */
    fun shrink(src: Bitmap): Triple<Int, Int, IntArray> {
        val k = 170f / max(src.width, src.height); val w = max(8, (src.width * k).toInt()); val h = max(8, (src.height * k).toInt()); val s = Bitmap.createScaledBitmap(src, w, h, true); val c = IntArray(w * h); s.getPixels(c, 0, w, 0, 0, w, h)
        var r = 0; var g = 0; var b = 0; var n = 0; for (y in 0 until h) for (x in 0 until w) if (x < 4 || x >= w - 4 || y < 4) { val p = c[y * w + x]; r += Color.red(p); g += Color.green(p); b += Color.blue(p); n++ }; r /= n; g /= n; b /= n
        val l = IntArray(w * h) { val p = c[it]; (Color.red(p) * 30 + Color.green(p) * 59 + Color.blue(p) * 11) / 100 }; val o = l.sorted(); val lo = o[o.size / 50]; val hi = max(lo + 20, o[o.size - o.size / 50 - 1])
        return Triple(w, h, IntArray(w * h) { val p = c[it]; val far = abs(Color.red(p) - r) + abs(Color.green(p) - g) + abs(Color.blue(p) - b); if (far < 48) 0 else (45 + (l[it] - lo) * 210 / (hi - lo)).coerceIn(45, 255) })
    }
}

class HoloActivity : Activity() {
    private val scope = MainScope(); private lateinit var gl: HoloView; private lateinit var hud: Hud; private lateinit var bar: LinearLayout; private lateinit var tex: TextureView; private var cam: Camera? = null; private var see = false; private val shots = ArrayList<Triple<Int, Int, IntArray>>(); private var capture: String? = null
    override fun onCreate(s: Bundle?) {
        super.onCreate(s); Stage.screen = this; window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS)
        window.decorView.systemUiVisibility = 0x1706 // a toda pantalla
        val root = FrameLayout(this).apply { setBackgroundColor(0xFF02060C.toInt()) }; tex = TextureView(this).apply { alpha = 0f }; gl = HoloView(this); hud = Hud(this)
        bar = LinearLayout(this).apply { gravity = Gravity.CENTER; setPadding(dp(8), 0, dp(8), dp(34)) }
        root.addView(tex); root.addView(gl); root.addView(hud); root.addView(bar, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM)); setContentView(root)
        gl.onPick = { hud.pick = it }; gl.where = { hud.at = it; hud.postInvalidateOnAnimation() }
        scope.launch { Stage.scene.collect { v -> capture = v.capture; hud.status = v.status; hud.pick = null; hud.holo = v.holo; v.holo?.let(gl::show); if (v.capture != null) { shots.clear(); look(true) }; buttons(v) } }
        scope.launch { Stage.explode.collect { gl.explode = it; buttons(Stage.scene.value) } }
    }
    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    private fun buttons(v: Stage.Scene) {
        bar.removeAllViews(); fun b(t: String, strong: Boolean = false, f: () -> Unit) = bar.addView(TextView(this).apply { text = t; textSize = 15f; gravity = Gravity.CENTER; minHeight = dp(48); setTextColor(if (strong) Ui.BG else Ui.TEXT); setPadding(dp(14), dp(10), dp(14), dp(10)); background = Ui.press(this@HoloActivity, if (strong) Ui.ACCENT else 0xB00B1E33.toInt(), Ui.fade(Ui.ACCENT, 110)); setOnClickListener { f() } }, LinearLayout.LayoutParams(-2, -2).apply { setMargins(dp(4), 0, dp(4), 0) })
        if (capture != null) { b("Tomar foto (${shots.size})", shots.isEmpty()) { snap() }; if (shots.isNotEmpty()) b("Armar", true) { build() }; b("Cerrar") { finish() }; return }
        if (v.holo != null) { b(if (Stage.explode.value) "Juntar" else "Separar", true) { Stage.explode.value = !Stage.explode.value }; b("Color") { gl.gold = !gl.gold; hud.gold = gl.gold }; b(if (see) "Sin cámara" else "En mi cuarto") { look(!see); buttons(Stage.scene.value) }; v.go?.let { g -> b("Navegar") { Phone.run(ia.mon.app.core.Command.Go(g)) } } }
        b("Cerrar") { finish() }
    }
    private fun snap() { if (cam == null) { look(true); return }; if (shots.size >= 6) return; val f = tex.bitmap ?: return; val side = min(f.width, f.height); val c = Bitmap.createBitmap(f, (f.width - side) / 2, (f.height - side) / 2, side, side); shots.add(Shots.shrink(c)); hud.flash(); hud.status = "Muévete un poco alrededor y toma otra, o toca Armar"; buttons(Stage.scene.value) }
    private fun build() { val n = capture ?: return; val all = shots.toList(); scope.launch { val h = withContext(Dispatchers.Default) { Shots.save(n, all); Holos.photos(n.replaceFirstChar { it.uppercase() }, all) }; look(false); Stage.scene.value = Stage.Scene(h) } }
    /** Muestra lo que ve la cámara detrás del holograma, para que parezca que está en la habitación. */
    private fun look(on: Boolean) {
        if (!on) { see = false; tex.alpha = 0f; runCatching { cam?.stopPreview(); cam?.release() }; cam = null; return }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(arrayOf(Manifest.permission.CAMERA), 5); return }
        if (!tex.isAvailable) { tex.surfaceTextureListener = object : TextureView.SurfaceTextureListener { override fun onSurfaceTextureAvailable(t: SurfaceTexture, w: Int, h: Int) { look(true); buttons(Stage.scene.value) }; override fun onSurfaceTextureSizeChanged(t: SurfaceTexture, w: Int, h: Int) {}; override fun onSurfaceTextureDestroyed(t: SurfaceTexture) = true; override fun onSurfaceTextureUpdated(t: SurfaceTexture) {} }; return }
        if (cam != null) return
        runCatching {
            val c = Camera.open(); cam = c; val info = Camera.CameraInfo(); Camera.getCameraInfo(0, info); val rot = when (windowManager.defaultDisplay.rotation) { 1 -> 90; 2 -> 180; 3 -> 270; else -> 0 }; val turn = (info.orientation - rot + 360) % 360; c.setDisplayOrientation(turn)
            val p = c.parameters; val z = p.supportedPreviewSizes.filter { it.width <= 1920 }.maxByOrNull { it.width * it.height } ?: p.previewSize; p.setPreviewSize(z.width, z.height); if ("continuous-picture" in p.supportedFocusModes.orEmpty()) p.focusMode = "continuous-picture"; c.parameters = p
            val (iw, ih) = if (turn % 180 == 90) z.height to z.width else z.width to z.height; val k = max(tex.width / iw.toFloat(), tex.height / ih.toFloat()); tex.setTransform(android.graphics.Matrix().apply { setScale(iw * k / tex.width, ih * k / tex.height, tex.width / 2f, tex.height / 2f) })
            c.setPreviewTexture(tex.surfaceTexture); c.startPreview(); see = true; tex.alpha = if (capture != null) 1f else 0.55f
        }.onFailure { runCatching { cam?.release() }; cam = null; hud.status = "No pude abrir la cámara" }
    }
    override fun onRequestPermissionsResult(r: Int, p: Array<out String>, g: IntArray) { if (r == 5 && g.firstOrNull() == 0) { look(true); buttons(Stage.scene.value) } else if (r == 5) hud.status = "Sin permiso de cámara no puedo tomar fotos" }
    override fun onResume() { super.onResume(); gl.onResume(); if (capture != null) look(true) }
    override fun onPause() { gl.onPause(); look(false); super.onPause() }
    override fun onDestroy() { scope.cancel(); if (Stage.screen === this) Stage.screen = null; super.onDestroy() }
}

/** Dibuja las líneas y puntos con luz que se suma, como un holograma. */
class HoloView(c: Context) : GLSurfaceView(c), GLSurfaceView.Renderer {
    private class Mesh(val part: Part, val lines: FloatBuffer, val ln: Int, val dots: FloatBuffer, val dn: Int, val center: FloatArray) { val move = FloatArray(3); var glow = 0f }
    @Volatile private var next: Holo? = null; private var all: List<Mesh> = emptyList(); private var born = 0L; private var last = 0L; private var prog = 0
    @Volatile var explode = false; @Volatile var gold = false; private var apart = 0f; @Volatile private var picked = -1
    @Volatile private var yaw = 0.5f; @Volatile private var pitch = 0.32f; @Volatile private var zoom = 1f; private var spin = 0.35f; private var touching = false; private var held = -1; private var downAt = 0L; private var dx = 0f; private var dy = 0f; private var px = 0f; private var py = 0f
    var onPick: (Holos2?) -> Unit = {}; var where: (PointF?) -> Unit = {}
    data class Holos2(val name: String, val index: Int, val total: Int, val size: Int)
    private val mvp = FloatArray(16); private val proj = FloatArray(16); private val mv = FloatArray(16); private val seen = FloatArray(16); private var w = 1; private var h = 1
    private val pinch = ScaleGestureDetector(c, object : ScaleGestureDetector.SimpleOnScaleGestureListener() { override fun onScale(d: ScaleGestureDetector): Boolean { zoom = (zoom * d.scaleFactor).coerceIn(0.5f, 5f); return true } })
    init { setEGLContextClientVersion(2); setEGLConfigChooser(8, 8, 8, 8, 0, 0); holder.setFormat(PixelFormat.TRANSLUCENT); setZOrderMediaOverlay(true); setRenderer(this); contentDescription = "Holograma. Arrastra para girarlo, pellizca para acercar." }
    fun show(x: Holo) { next = x; picked = -1; zoom = 1f; pitch = if (x.credit.isEmpty()) .32f else .8f }
    private fun buf(a: FloatArray, step: Int): FloatBuffer { val n = a.size / 3; val b = ByteBuffer.allocateDirect(max(4, n * 16)).order(ByteOrder.nativeOrder()).asFloatBuffer(); val r = java.util.Random(7); var s = 0f; for (i in 0 until n) { if (i % step == 0) s = r.nextFloat(); b.put(a, i * 3, 3); b.put(s) }; b.position(0); return b }
    override fun onSurfaceCreated(g: GL10?, k: EGLConfig?) {
        fun sh(t: Int, s: String) = GLES20.glCreateShader(t).also { GLES20.glShaderSource(it, s); GLES20.glCompileShader(it) }
        prog = GLES20.glCreateProgram(); GLES20.glAttachShader(prog, sh(GLES20.GL_VERTEX_SHADER, Holos.VERTEX))
        GLES20.glAttachShader(prog, sh(GLES20.GL_FRAGMENT_SHADER, Holos.FRAGMENT))
        GLES20.glBindAttribLocation(prog, 0, "a"); GLES20.glLinkProgram(prog); ids.clear(); GLES20.glUseProgram(prog); GLES20.glEnableVertexAttribArray(0); GLES20.glEnable(GLES20.GL_BLEND); GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE); GLES20.glClearColor(0f, 0f, 0f, 0f)
    }
    override fun onSurfaceChanged(g: GL10?, a: Int, b: Int) { w = a; h = b; GLES20.glViewport(0, 0, a, b); val r = a.toFloat() / b; Matrix.perspectiveM(proj, 0, if (r < 1) (2 * atan(tan(0.36) / r) * 180 / PI).toFloat() else 41f, r, 0.1f, 30f) }
    override fun onDrawFrame(g: GL10?) {
        next?.let { n -> next = null; all = n.parts.map { p -> Mesh(p, buf(p.lines, 2), p.lines.size / 3, buf(p.dots, 1), p.dots.size / 3, p.center()) }; born = SystemClock.uptimeMillis() }
        val now = SystemClock.uptimeMillis(); val dt = min(0.05f, (now - last) / 1000f); last = now; val t = (now % 1_000_000) / 1000f; if (!touching) { yaw += spin * dt; spin += (0.35f - spin) * dt * 1.5f }; apart += ((if (explode) 1f else 0f) - apart) * min(1f, dt * 6)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT); Matrix.setIdentityM(mv, 0); Matrix.translateM(mv, 0, 0f, 0f, -(3.3f + 1.3f * apart) / zoom); Matrix.rotateM(mv, 0, pitch * 57.3f, 1f, 0f, 0f); Matrix.rotateM(mv, 0, yaw * 57.3f, 0f, 1f, 0f); Matrix.multiplyMM(mvp, 0, proj, 0, mv, 0)
        synchronized(seen) { mvp.copyInto(seen) }; GLES20.glUniformMatrix4fv(u("m"), 1, false, mvp, 0); GLES20.glUniform1f(u("t"), t); GLES20.glUniform1f(u("tf"), t); GLES20.glUniform1f(u("b"), min(1f, (now - born) / 1700f))
        for ((i, m) in all.withIndex()) {
            val k = apart * 0.75f; GLES20.glUniform3f(u("off"), m.center[0] * k + m.move[0], m.center[1] * k + m.move[1], m.center[2] * k + m.move[2]); m.glow += ((if (i == picked) 1f else 0f) - m.glow) * min(1f, dt * 10)
            val hot = (m.part.tone == 1) != gold; val c = if (hot) floatArrayOf(1f, .62f, .16f) else floatArrayOf(.12f, .72f, 1f); val s = m.glow * .6f; GLES20.glUniform3f(u("c"), c[0] + s, c[1] + s * .6f, c[2] + s * .4f)
            val dense = if (m.ln > 9000) max(.2f, sqrt(4500f / m.ln)) else 1f; val dim = if (picked >= 0 && i != picked) .45f else 1f
            if (m.ln > 0) { GLES20.glVertexAttribPointer(0, 4, GLES20.GL_FLOAT, false, 16, m.lines); for ((ox, oy, a) in GLOW) { if (a < .2f && m.ln > 60_000) continue; GLES20.glUniform2f(u("px"), ox * wide * 2 / w, oy * wide * 2 / h); GLES20.glUniform1f(u("al"), a * dense * dim * (1 + m.glow)); GLES20.glUniform1f(u("ps"), 2f); GLES20.glDrawArrays(GLES20.GL_LINES, 0, m.ln) }
                GLES20.glUniform2f(u("px"), 0f, 0f); GLES20.glUniform1f(u("al"), .28f * dense * dim); GLES20.glUniform1f(u("ps"), 4f); GLES20.glDrawArrays(GLES20.GL_POINTS, 0, m.ln) }
            if (m.dn > 0) { GLES20.glVertexAttribPointer(0, 4, GLES20.GL_FLOAT, false, 16, m.dots); GLES20.glUniform2f(u("px"), 0f, 0f); GLES20.glUniform1f(u("al"), (if (m.dn > 6000) .42f else .8f) * dim); GLES20.glUniform1f(u("ps"), 3.5f); GLES20.glDrawArrays(GLES20.GL_POINTS, 0, m.dn) }
        }
        val p = picked; val at = if (p in all.indices) spot(all[p]) else null; post { where(at) }
    }
    private val wide = max(1f, resources.displayMetrics.density / 2)
    private val ids = HashMap<String, Int>(); private fun u(n: String) = ids.getOrPut(n) { GLES20.glGetUniformLocation(prog, n) }
    private fun spot(m: Mesh): PointF? { val k = 1 + apart * .75f; val v = floatArrayOf(m.center[0] * k + m.move[0], m.center[1] * k + m.move[1], m.center[2] * k + m.move[2], 1f); val o = FloatArray(4); synchronized(seen) { Matrix.multiplyMV(o, 0, seen, 0, v, 0) }; return if (o[3] <= 0) null else PointF((o[0] / o[3] + 1) / 2 * w, (1 - o[1] / o[3]) / 2 * h) }
    private fun near(x: Float, y: Float): Int { var best = -1; var d = 90 * resources.displayMetrics.density; all.forEachIndexed { i, m -> spot(m)?.let { val q = hypot(it.x - x, it.y - y); if (q < d) { d = q; best = i } } }; return best }
    override fun onTouchEvent(e: MotionEvent): Boolean {
        pinch.onTouchEvent(e); when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> { touching = true; px = e.x; py = e.y; dx = 0f; dy = 0f; downAt = e.eventTime; held = -1 }
            MotionEvent.ACTION_MOVE -> if (e.pointerCount == 1 && !pinch.isInProgress) { val a = e.x - px; val b = e.y - py; px = e.x; py = e.y; dx += abs(a); dy += abs(b); if (held < 0 && picked >= 0 && dx + dy < 24 && e.eventTime - downAt > 350) held = picked
                // Una pieza elegida y mantenida se mueve con el dedo; si no, gira todo.
                val m = all.getOrNull(held); if (m != null) { val k = 3.3f / zoom / h; val c = cos(yaw); val s = sin(yaw); m.move[0] += a * k * c; m.move[2] += a * k * s; m.move[1] -= b * k } else { yaw += a * .008f; pitch = (pitch + b * .006f).coerceIn(-1.5f, 1.5f); spin = (a * .3f).coerceIn(-6f, 6f) } } else { px = e.x; py = e.y }
            MotionEvent.ACTION_POINTER_UP -> { val i = if (e.actionIndex == 0) 1 else 0; px = e.getX(i); py = e.getY(i); dx = 99f }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { touching = false; if (dx + dy < 24 && e.eventTime - downAt < 350) { val n = near(e.x, e.y); picked = if (n == picked) -1 else n; onPick(all.getOrNull(picked)?.let { Holos2(it.part.name, picked + 1, all.size, it.part.size) }); performClick() } }
        }; return true }
    override fun performClick(): Boolean { super.performClick(); return true }
    companion object { private val GLOW = listOf(Triple(0f, 0f, .75f), Triple(1.4f, 0f, .16f), Triple(-1.4f, 0f, .16f), Triple(0f, 1.4f, .16f), Triple(0f, -1.4f, .16f), Triple(3.2f, 3.2f, .06f), Triple(-3.2f, 3.2f, .06f), Triple(3.2f, -3.2f, .06f), Triple(-3.2f, -3.2f, .06f)) }
}

/** Anillos, título y datos por encima del holograma. Los números que salen son reales. */
class Hud(c: Context) : android.view.View(c) {
    var holo: Holo? = null; set(v) { field = v; since = SystemClock.uptimeMillis(); invalidate() }; var status = ""; set(v) { field = v; contentDescription = v; invalidate() }; var pick: HoloView.Holos2? = null; var at: PointF? = null; var gold = false; private var since = SystemClock.uptimeMillis(); private var flash = 0L
    private val d = resources.displayMetrics.density; private val p = Paint(1); private val r = RectF(); private val mono = Typeface.create("sans-serif-condensed", Typeface.NORMAL)
    fun flash() { flash = SystemClock.uptimeMillis(); invalidate() }
    public override fun onDraw(g: Canvas) {
        val now = SystemClock.uptimeMillis(); val t = now % 1_000_000 / 1000f; val x = width / 2f; val y = height * .5f; val base = if (gold) 0xFFFFB347.toInt() else Ui.ACCENT; val warm = if (gold) Ui.ACCENT else 0xFFFFB347.toInt(); val loading = holo == null && Stage.scene.value.capture == null; val big = min(width, height) * .46f
        p.style = Paint.Style.STROKE; p.strokeCap = Paint.Cap.BUTT; fun arc(q: Float, a: Float, s: Float, w: Float, c: Int, al: Int) { p.strokeWidth = w * d; p.color = Ui.fade(c, al); r.set(x - q, y - q, x + q, y + q); g.drawArc(r, a, s, false, p) }
        if (loading) { for (i in 0..5) { val q = big * (.3f + i * .12f); val v = (if (i % 2 == 0) 1 else -1) * (60 + i * 25) * t; arc(q, v, 70f + i * 14, 2f + i % 3, if (i == 3) warm else base, 200 - i * 20); arc(q, v + 180, 40f, 1f, base, 120) } }
        else if (holo != null) { arc(big * 1.03f, t * 8, 80f, 1.2f, base, 70); arc(big * 1.03f, t * 8 + 180, 80f, 1.2f, base, 70); arc(big * 1.07f, -t * 14, 24f, 3f, warm, 110); for (i in 0 until 72) { val a = i * 5 * PI.toFloat() / 180; val q = big * 1.1f; val l = if (i % 6 == 0) 8 else 4; p.strokeWidth = d; p.color = Ui.fade(base, 45); g.drawLine(x + cos(a) * q, y + sin(a) * q, x + cos(a) * (q + l * d), y + sin(a) * (q + l * d), p) } }
        else { val s = min(width, height) * .46f; p.strokeWidth = 3 * d; p.color = base; for ((a, b) in listOf(-1 to -1, 1 to -1, -1 to 1, 1 to 1)) { g.drawLine(x + a * s, y + b * s, x + a * (s - 28 * d), y + b * s, p); g.drawLine(x + a * s, y + b * s, x + a * s, y + b * (s - 28 * d), p) } }
        p.style = Paint.Style.FILL; p.typeface = Typeface.create("sans-serif-light", Typeface.NORMAL); val left = 22 * d; val top = 64 * d
        p.color = Ui.TEXT; p.textSize = 28 * d; val title = holo?.title ?: status; if (holo == null) { p.textSize = 19 * d; val lay = android.text.StaticLayout.Builder.obtain(title, 0, title.length, android.text.TextPaint(p), (width - 2 * left).toInt()).build(); g.save(); g.translate(left, top - 20 * d); lay.draw(g); g.restore() } else g.drawText(android.text.TextUtils.ellipsize(title, android.text.TextPaint(p), width - 2 * left, android.text.TextUtils.TruncateAt.END).toString(), left, top, p)
        holo?.let { o -> p.typeface = mono; p.textSize = 15 * d; val shown = ((now - since) / 25).toInt(); var left2 = shown; val info = o.facts + "${o.parts.size} piezas, ${o.parts.sumOf { it.size }} trazos"; info.forEachIndexed { i, f -> val s = f.take(max(0, left2)); left2 -= f.length; p.color = if (i == info.size - 1) Ui.SOFT else base; g.drawText(s, left, top + (26 + i * 21) * d, p) }
            if (o.credit.isNotEmpty()) { p.textSize = 12 * d; p.color = Ui.SOFT; g.drawText(o.credit, left, height - 104 * d, p) } }
        val k = pick; val q = at; if (k != null && q != null) { val rx = q.x > x; val lx = (if (rx) width - left else left); val ly = height * .76f; p.style = Paint.Style.STROKE; p.strokeWidth = 1.5f * d; p.color = warm; g.drawCircle(q.x, q.y, (14 + 2 * sin(t * 5)) * d, p); val m = lx + (if (rx) -90 else 90) * d; g.drawLine(q.x, q.y + 14 * d, m, ly - 26 * d, p); g.drawLine(m, ly - 26 * d, lx, ly - 26 * d, p); p.style = Paint.Style.FILL; p.textAlign = if (rx) Paint.Align.RIGHT else Paint.Align.LEFT; p.typeface = mono; p.color = Ui.TEXT; p.textSize = 20 * d; g.drawText(k.name, lx, ly, p); p.textSize = 14 * d; p.color = Ui.SOFT; g.drawText("Pieza ${k.index} de ${k.total}. Mantén y arrastra para moverla", lx, ly + 20 * d, p); p.textAlign = Paint.Align.LEFT }
        if (now - flash < 180) g.drawColor(0x99FFFFFF.toInt()); postInvalidateDelayed(33)
    }
    override fun onTouchEvent(e: MotionEvent) = false
}
