package ia.mon.app

import android.animation.ValueAnimator
import android.app.AlertDialog
import android.content.Context
import android.graphics.*
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.view.Gravity
import android.view.View as AView
import android.widget.*
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** El aspecto de Mon: paneles de cristal con esquinas cortadas y un núcleo de luz. Cian para Mon, ámbar para Jarvis. */
object Ui {
    const val BG = 0xFF04080F.toInt(); const val TEXT = 0xFFEAF6FF.toInt(); const val SOFT = 0xFFA3B8CC.toInt(); const val OK = 0xFF6FE8B4.toInt(); const val BAD = 0xFFFF9C8A.toInt()
    val ACCENT get() = if (Prefs.jarvis) 0xFFFFB648.toInt() else 0xFF4FD8FF.toInt()
    private val DEEP get() = if (Prefs.jarvis) 0xFFE8590C.toInt() else 0xFF2563EB.toInt()
    val still get() = !ValueAnimator.areAnimatorsEnabled()
    fun fade(c: Int, a: Int) = (c and 0xFFFFFF) or (a shl 24)
    fun Context.dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    fun dot(color: Int) = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
    fun label(t: String) = t.uppercase(java.util.Locale("es"))
    /** Un botón o panel que responde al toque. */
    fun press(c: Context, fill: Int, line: Int, marks: Boolean = false): Drawable = Glass(c, fill, line, marks).let { RippleDrawable(ColorStateList.valueOf(fade(ACCENT, 70)), it, Glass(c, -1, 0, false)) }
    fun AlertDialog.Builder.glass(): AlertDialog = show().also { d -> d.window?.setBackgroundDrawable(InsetDrawable(Glass(context, 0xFF0A1422.toInt(), fade(ACCENT, 130), true), context.dp(18))); for (b in listOf(AlertDialog.BUTTON_POSITIVE, AlertDialog.BUTTON_NEGATIVE, AlertDialog.BUTTON_NEUTRAL)) d.getButton(b)?.setTextColor(ACCENT) }

    /** Rectángulo con dos esquinas cortadas, borde fino y marcas de luz en las otras dos. */
    class Glass(c: Context, private val fill: Int, private val line: Int, private val marks: Boolean, private val lit: Boolean = false) : Drawable() {
        private val d = c.resources.displayMetrics.density; private val p = Paint(Paint.ANTI_ALIAS_FLAG); private val path = Path(); private val accent = ACCENT
        override fun onBoundsChange(b: Rect) { val k = minOf(12 * d, b.height() * 0.3f); val l = b.left + d; val t = b.top + d; val r = b.right - d; val o = b.bottom - d; path.reset(); path.moveTo(l + k, t); path.lineTo(r, t); path.lineTo(r, o - k); path.lineTo(r - k, o); path.lineTo(l, o); path.lineTo(l, t + k); path.close() }
        override fun draw(g: Canvas) {
            p.style = Paint.Style.FILL; p.color = fill; g.drawPath(path, p); val b = bounds
            if (lit) { p.color = -1; p.shader = LinearGradient(0f, b.top.toFloat(), 0f, b.bottom.toFloat(), fade(accent, 38), fade(accent, 0), Shader.TileMode.CLAMP); g.drawPath(path, p); p.shader = null }
            if (line != 0) { p.style = Paint.Style.STROKE; p.strokeWidth = d; p.color = line; g.drawPath(path, p) }
            if (marks) { p.style = Paint.Style.STROKE; p.strokeWidth = 2 * d; p.color = accent; val s = 18 * d; g.drawLine(b.right - d - s, b.top + d, b.right - d, b.top + d, p); g.drawLine(b.right - d, b.top + d, b.right - d, b.top + d + s, p); g.drawLine(b.left + d, b.bottom - d - s, b.left + d, b.bottom - d, p); g.drawLine(b.left + d, b.bottom - d, b.left + d + s, b.bottom - d, p) }
        }
        override fun getOutline(o: Outline) { o.setRect(bounds) }
        override fun setAlpha(a: Int) { p.alpha = a }
        override fun setColorFilter(f: ColorFilter?) { p.colorFilter = f }
        @Deprecated("") override fun getOpacity() = PixelFormat.TRANSLUCENT
    }
    /** Fondo: noche, una luz arriba y una cuadrícula casi invisible. */
    class Space(c: Context) : Drawable() {
        private val step = 28 * c.resources.displayMetrics.density; private val p = Paint(); private val accent = ACCENT; private val deep = DEEP
        override fun draw(g: Canvas) {
            val b = bounds; val w = b.width().toFloat(); val h = b.height().toFloat(); g.drawColor(BG)
            p.color = -1; p.shader = RadialGradient(w / 2, h * 0.16f, maxOf(1f, w * 0.95f), fade(deep, 80), 0, Shader.TileMode.CLAMP); g.drawRect(b, p); p.shader = null
            p.color = fade(accent, 10); p.strokeWidth = 1f; var x = step / 2; while (x < w) { g.drawLine(x, 0f, x, h, p); x += step }; var y = step / 2; while (y < h) { g.drawLine(0f, y, w, y, p); y += step }
        }
        override fun setAlpha(a: Int) {}
        override fun setColorFilter(f: ColorFilter?) {}
        @Deprecated("") override fun getOpacity() = PixelFormat.OPAQUE
    }

    /** El núcleo: anillos que giran, una corona que se mueve con tu voz y el centro encendido. */
    class Core(c: Context) : AView(c) {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG); private val box = RectF(); private var mood = Mood.QUIET; private var level = 0f; private var power = 0.25f; private var spin = 0.0; private var last = 0L; private val bars = FloatArray(56)
        fun set(m: Mood, l: Float) { mood = m; level = l; invalidate() }
        private fun arc(g: Canvas, r: Float, from: Double, sweep: Float, width: Float, color: Int) { box.set(width() - r, width() - r, width() + r, width() + r); p.style = Paint.Style.STROKE; p.strokeWidth = width; p.color = color; g.drawArc(box, from.toFloat(), sweep, false, p) }
        private fun width() = getWidth() / 2f
        override fun onDraw(g: Canvas) {
            val now = System.nanoTime(); val dt = if (last == 0L) 0.0 else ((now - last) / 1e9).coerceAtMost(0.1); last = now; val t = now / 1e9; val r = width(); val a = ACCENT; val deep = DEEP
            val goal = when (mood) { Mood.LISTENING -> 0.45f + level * 0.55f; Mood.THINKING -> 0.55f + 0.12f * sin(t * 5).toFloat(); Mood.SPEAKING -> 0.7f + 0.25f * sin(t * 8).toFloat(); Mood.QUIET -> 0.32f + 0.05f * sin(t * 1.4).toFloat() }
            power += (goal - power) * (if (still) 1f else 0.16f); if (!still) spin += dt * when (mood) { Mood.THINKING -> 170.0; Mood.QUIET -> 14.0; else -> 46.0 }
            p.style = Paint.Style.FILL; p.color = -1; p.shader = RadialGradient(r, r, r, intArrayOf(fade(a, (90 * power).toInt()), fade(deep, (50 * power).toInt()), 0), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP); g.drawCircle(r, r, r, p); p.shader = null
            // Marcas de fuera
            p.style = Paint.Style.STROKE; p.strokeWidth = r * 0.012f
            for (i in 0 until 72) { val an = i * 5 * PI / 180; val big = i % 6 == 0; p.color = fade(a, if (big) 170 else 60); val o = r * 0.97f; val n = r * if (big) 0.9f else 0.93f; g.drawLine(r + (cos(an) * n).toFloat(), r + (sin(an) * n).toFloat(), r + (cos(an) * o).toFloat(), r + (sin(an) * o).toFloat(), p) }
            // Anillos
            for (k in 0..2) arc(g, r * 0.84f, spin + k * 120, 74f, r * 0.018f, fade(a, 200)); for (k in 0..1) arc(g, r * 0.78f, -spin * 1.6 + k * 180, 118f, r * 0.035f, fade(deep, 210)); arc(g, r * 0.78f, -spin * 1.6 + 130, 30f, r * 0.035f, fade(a, 230))
            // Corona de la voz
            p.strokeCap = Paint.Cap.ROUND; p.strokeWidth = r * 0.022f
            for (i in bars.indices) { val wave = (sin(t * 7 + i * 0.9) * sin(t * 3.1 + i * 0.37)).toFloat().let { it * it }; val want = when (mood) { Mood.LISTENING -> 0.04f + level * (0.35f + 0.65f * wave); Mood.SPEAKING -> 0.1f + 0.8f * wave; Mood.THINKING -> 0.08f + 0.12f * wave; Mood.QUIET -> 0.03f }
                bars[i] += (want - bars[i]) * (if (still) 1f else 0.3f); val an = i * 2 * PI / bars.size; val n = r * 0.52f; val o = n + r * 0.19f * bars[i].coerceIn(0f, 1f) + 1f; p.color = fade(a, 215); g.drawLine(r + (cos(an) * n).toFloat(), r + (sin(an) * n).toFloat(), r + (cos(an) * o).toFloat(), r + (sin(an) * o).toFloat(), p) }
            p.strokeCap = Paint.Cap.BUTT
            // Placas y centro
            for (k in 0 until 10) arc(g, r * 0.4f, spin * 0.4 + k * 36, 27f, r * 0.1f, fade(a, (70 + 130 * power).toInt().coerceIn(0, 255))); arc(g, r * 0.31f, 0.0, 360f, r * 0.012f, fade(a, 190))
            val core = r * (0.2f + 0.08f * power); p.style = Paint.Style.FILL; p.color = -1; p.shader = RadialGradient(r, r, core * 1.7f, intArrayOf(-1, fade(a, 235), 0), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP); g.drawCircle(r, r, core * 1.7f, p); p.shader = null
            if (!still && isShown) { if (mood == Mood.QUIET) postInvalidateDelayed(40) else postInvalidateOnAnimation() }
        }
    }

    /** La ventana que sale encima de cualquier app: tocar fuera cierra. */
    class Card(c: Context, close: () -> Unit) : FrameLayout(c) {
        private val state = TextView(c).apply { textSize = 13f; letterSpacing = 0.14f; typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL) }
        private val name = TextView(c).apply { setTextColor(TEXT); textSize = 13f; letterSpacing = 0.22f; typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL) }
        private val you = TextView(c).apply { setTextColor(SOFT); textSize = 16f; gravity = Gravity.CENTER }
        private val mon = TextView(c).apply { setTextColor(TEXT); textSize = 21f; gravity = Gravity.CENTER; setLineSpacing(0f, 1.15f); maxLines = 9; accessibilityLiveRegion = AView.ACCESSIBILITY_LIVE_REGION_POLITE }
        private val hint = TextView(c).apply { setTextColor(SOFT); textSize = 13f; gravity = Gravity.CENTER; text = "Toca fuera para cerrar" }
        private val core = Core(c); private val asks = LinearLayout(c); private val box = LinearLayout(c); private var jarvis: Boolean? = null
        init {
            setOnClickListener { close() }
            box.apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; isClickable = true; setPadding(c.dp(22), c.dp(16), c.dp(22), c.dp(20))
                addView(LinearLayout(c).apply { gravity = Gravity.CENTER_VERTICAL; addView(name, LinearLayout.LayoutParams(0, -2, 1f)); addView(state) }, -1, -2)
                addView(core, LinearLayout.LayoutParams(c.dp(190), c.dp(190)).apply { topMargin = c.dp(4) }); addView(you, LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(8) }); addView(mon, LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(8) })
                addView(asks, LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(16) }); addView(hint, LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(14) }) }
            addView(box, LayoutParams(-1, -2, Gravity.BOTTOM).apply { setMargins(c.dp(10), 0, c.dp(10), c.dp(18)) })
            setOnApplyWindowInsetsListener { _, i -> @Suppress("DEPRECATION") setPadding(0, i.systemWindowInsetTop, 0, i.systemWindowInsetBottom); i }
        }
        private fun paint() {
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0x33000000, 0xCC02060C.toInt())); box.background = Glass(context, 0xFB060D18.toInt(), fade(ACCENT, 120), true, true); state.setTextColor(ACCENT)
            asks.removeAllViews(); for (yes in listOf(false, true)) asks.addView(Button(context).apply { text = if (yes) "Sí" else "No"; isAllCaps = false; textSize = 18f; setTextColor(if (yes) BG else TEXT); background = press(context, if (yes) ACCENT else 0xFF13233A.toInt(), if (yes) 0 else fade(ACCENT, 120)); stateListAnimator = null; minHeight = context.dp(54); setOnClickListener { Assistant.answer(yes) } }, LinearLayout.LayoutParams(0, -2, 1f).apply { if (yes) marginStart = context.dp(12) })
        }
        /** Al aparecer sube desde abajo. */
        fun enter() { if (still) return; box.alpha = 0f; box.translationY = context.dp(28).toFloat(); box.animate().alpha(1f).translationY(0f).setDuration(110).setInterpolator(android.view.animation.DecelerateInterpolator(2f)).start() }
        fun show(v: View) {
            if (jarvis != Prefs.jarvis) { jarvis = Prefs.jarvis; paint() }
            name.text = if (Prefs.jarvis) "JARVIS" else Prefs.name.uppercase().ifEmpty { "MON IA" }; you.text = if (v.you.isEmpty()) "" else "«${v.you}»"; you.visibility = if (v.you.isEmpty()) GONE else VISIBLE; mon.text = v.mon; mon.visibility = if (v.mon.isEmpty()) GONE else VISIBLE
            state.text = label(if (v.ask) "¿Sí o no?" else when (v.mood) { Mood.LISTENING -> "Escuchando"; Mood.THINKING -> "Pensando"; Mood.SPEAKING -> "Hablando"; Mood.QUIET -> "" }); asks.visibility = if (v.ask) VISIBLE else GONE; hint.visibility = if (v.ask) GONE else VISIBLE; core.set(v.mood, v.level)
        }
    }
}
