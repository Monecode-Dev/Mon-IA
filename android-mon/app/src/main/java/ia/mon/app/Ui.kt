package ia.mon.app

import android.content.Context
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View as AView
import android.widget.*

object Ui {
    const val BG = 0xFF060A18.toInt(); const val PANEL = 0xFF111831.toInt(); const val LINE = 0xFF24305A.toInt(); const val TEXT = 0xFFE8ECFF.toInt(); const val SOFT = 0xFF9AA6CF.toInt(); const val BLUE = 0xFF7CC4FF.toInt(); const val OK = 0xFF7BE3B0.toInt()
    fun round(color: Int, r: Float, line: Int = 0) = GradientDrawable().apply { setColor(color); cornerRadius = r; if (line != 0) setStroke(2, line) }
    fun Context.dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    fun card(c: Context, close: () -> Unit) = Card(c, close)

    /** Oscuro arriba y tarjeta abajo; tocar fuera cierra. */
    class Card(c: Context, close: () -> Unit) : FrameLayout(c) {
        private val you = TextView(c).apply { setTextColor(SOFT); textSize = 16f; gravity = Gravity.CENTER }
        private val mon = TextView(c).apply { setTextColor(TEXT); textSize = 20f; gravity = Gravity.CENTER; setLineSpacing(0f, 1.15f); maxLines = 9; accessibilityLiveRegion = AView.ACCESSIBILITY_LIVE_REGION_POLITE }
        private val state = TextView(c).apply { setTextColor(BLUE); textSize = 14f; gravity = Gravity.CENTER }
        private val orb = Orb(c)
        init {
            setBackgroundColor(0x99040712.toInt()); setOnClickListener { close() }
            val box = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; isClickable = true; background = round(BG, c.dp(28).toFloat(), LINE); setPadding(c.dp(24), c.dp(22), c.dp(24), c.dp(26))
                addView(you, -1, -2); addView(mon, LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(10) }); addView(orb, LinearLayout.LayoutParams(c.dp(96), c.dp(96)).apply { topMargin = c.dp(14) }); addView(state, LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(8) }) }
            addView(box, LayoutParams(-1, -2, Gravity.BOTTOM).apply { setMargins(c.dp(12), 0, c.dp(12), c.dp(24)) })
            setOnApplyWindowInsetsListener { _, i -> @Suppress("DEPRECATION") setPadding(0, i.systemWindowInsetTop, 0, i.systemWindowInsetBottom); i }
        }
        fun show(v: View) {
            you.text = v.you; you.visibility = if (v.you.isEmpty()) GONE else VISIBLE; mon.text = v.mon; mon.visibility = if (v.mon.isEmpty()) GONE else VISIBLE
            state.text = when (v.mood) { Mood.LISTENING -> "Te escucho…"; Mood.THINKING -> "Un momento…"; Mood.SPEAKING -> "Toca fuera para callarme"; Mood.QUIET -> "" }; orb.set(v.mood, v.level)
        }
    }
    class Orb(c: Context) : AView(c) {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG); private var mood = Mood.QUIET; private var level = 0f; private var now = 0f
        fun set(m: Mood, l: Float) { mood = m; level = l; invalidate() }
        override fun onDraw(g: Canvas) {
            val t = System.nanoTime() / 1e9; val goal = when (mood) { Mood.LISTENING -> 0.3f + level * 0.7f; Mood.THINKING -> 0.25f + 0.15f * Math.sin(t * 5).toFloat(); Mood.SPEAKING -> 0.5f + 0.35f * Math.sin(t * 9).toFloat(); Mood.QUIET -> 0f }
            now += (goal - now) * 0.18f; val r = width / 2f; val k = r * (0.5f + 0.5f * now)
            p.shader = RadialGradient(r, r, maxOf(1f, k), intArrayOf(0xFFDDF1FF.toInt(), BLUE, 0xFF6D5DF6.toInt(), 0x006D5DF6), floatArrayOf(0f, 0.4f, 0.75f, 1f), Shader.TileMode.CLAMP); g.drawCircle(r, r, k, p); if (mood != Mood.QUIET) postInvalidateOnAnimation()
        }
    }
}
