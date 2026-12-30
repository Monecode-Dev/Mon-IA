package ia.mon.app

import android.accessibilityservice.AccessibilityService
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.TextView
import ia.mon.app.core.Item
import ia.mon.app.core.Screen

/** Las manos de Mon: ve los botones, los toca y escribe. Solo trabaja durante una tarea que la persona pidió. */
class HandsService : AccessibilityService() {
    private val nodes = HashMap<Int, Pair<AccessibilityNodeInfo, String>>(); private var pill: TextView? = null
    override fun onServiceConnected() { me = this }
    override fun onAccessibilityEvent(e: AccessibilityEvent?) {}
    override fun onInterrupt() {}
    override fun onDestroy() { if (me === this) me = null; super.onDestroy() }

    private fun root(): AccessibilityNodeInfo? = windows.filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }.sortedWith(compareByDescending<AccessibilityWindowInfo> { it.isActive }.thenByDescending { it.layer }).firstNotNullOfOrNull { w -> w.root?.takeIf { it.packageName != packageName } } ?: rootInActiveWindow?.takeIf { it.packageName != packageName }
    @Synchronized fun look(): Screen {
        nodes.clear(); val r = root() ?: return Screen("", "", emptyList()); val pkg = r.packageName?.toString().orEmpty(); val items = ArrayList<Item>(); val view = Rect()
        fun walk(n: AccessibilityNodeInfo, depth: Int) {
            if (depth > 40 || items.size >= 120 || !n.isVisibleToUser) return
            n.getBoundsInScreen(view); val act = n.isClickable || n.isEditable || n.isCheckable
            if (act && !view.isEmpty) add(items, n, label(n)) else if (!act && !insideAction(n)) { val t = own(n); if (t.isNotBlank()) items.add(Item(items.size + 1, t, "texto", password = n.isPassword)) }
            for (i in 0 until n.childCount) n.getChild(i)?.let { walk(it, depth + 1) }
        }
        walk(r, 0); return Screen(name(pkg), pkg, items)
    }
    private fun add(items: ArrayList<Item>, n: AccessibilityNodeInfo, label: String) {
        val id = items.size + 1; val cls = n.className?.toString().orEmpty(); val kind = when { n.isEditable -> "campo"; n.isCheckable -> if (n.isChecked) "casilla marcada" else "casilla"; cls.contains("Button") -> "botón"; else -> "elemento" }
        items.add(Item(id, label, kind, n.isEditable, true, n.isPassword, if (n.isEditable) (n.hintText?.toString().orEmpty() + " " + n.viewIdResourceName?.substringAfterLast('/').orEmpty()).trim() else "")); nodes[id] = n to label
    }
    private fun insideAction(n: AccessibilityNodeInfo): Boolean { var p = n.parent; var k = 0; while (p != null && k++ < 6) { if (p.isClickable && p.childCount < 12 && !p.isScrollable) return true; p = p.parent }; return false }
    private fun own(n: AccessibilityNodeInfo) = if (n.isPassword) "" else (n.text?.toString()?.takeIf { it.isNotBlank() } ?: n.contentDescription?.toString()?.takeIf { it.isNotBlank() } ?: n.hintText?.toString()).orEmpty()
    /** El nombre de un botón: el suyo o el de lo que lleva dentro. */
    private fun label(n: AccessibilityNodeInfo): String {
        own(n).takeIf { it.isNotBlank() }?.let { return it }
        val out = ArrayList<String>(); fun dig(x: AccessibilityNodeInfo, d: Int) { if (d > 5 || out.size > 5) return; for (i in 0 until x.childCount) x.getChild(i)?.let { c -> own(c).takeIf { it.isNotBlank() }?.let(out::add); dig(c, d + 1) } }
        dig(n, 0); return out.joinToString(" · ").take(160).ifEmpty { n.viewIdResourceName?.substringAfterLast('/')?.replace('_', ' ').orEmpty() }
    }
    private fun name(pkg: String) = runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)

    /** El elemento sigue siendo el mismo que la persona aprobó: si la pantalla cambió, no se toca nada. */
    private fun same(id: Int): AccessibilityNodeInfo? { val (n, was) = nodes[id] ?: return null; return n.takeIf { it.refresh() && it.isVisibleToUser && root()?.packageName == it.packageName && label(it) == was } }
    @Synchronized fun tap(id: Int): Boolean { var n: AccessibilityNodeInfo? = same(id) ?: return false; while (n != null) { if (n.isClickable || n.isCheckable) return n.performAction(AccessibilityNodeInfo.ACTION_CLICK); n = n.parent }; return false }
    @Synchronized fun type(id: Int, text: String): Boolean { val n = same(id) ?: return false; if (!n.isEditable || n.isPassword) return false; n.performAction(AccessibilityNodeInfo.ACTION_FOCUS); return n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }).also { if (it) nodes[id] = n to text } }
    /** Toca en cualquier ventana, también las del sistema, lo que se llame así. Solo se usa para el menú de apagado, después de un «sí». */
    fun press(name: Regex): Boolean = windows.any { w -> fun dig(n: AccessibilityNodeInfo, d: Int): Boolean { if (d > 30) return false; if (name.matches(own(n).trim())) { var p: AccessibilityNodeInfo? = n; while (p != null) { if (p.isClickable) return p.performAction(AccessibilityNodeInfo.ACTION_CLICK); p = p.parent } }; for (i in 0 until n.childCount) if (n.getChild(i)?.let { dig(it, d + 1) } == true) return true; return false }; w.root?.let { dig(it, 0) } == true }
    /** Un interruptor de los ajustes rápidos. true = quedó pulsado, false = ya estaba así, null = no lo encontró o no se sabe cómo está. */
    fun tile(name: Regex, on: Boolean): Boolean? {
        for (w in windows) { val r = w.root ?: continue; if (r.packageName?.contains("systemui") != true) continue
            fun find(n: AccessibilityNodeInfo, d: Int): AccessibilityNodeInfo? { if (d > 30) return null; if (n.isClickable && n.isVisibleToUser && listOf(n.contentDescription?.toString().orEmpty(), label(n)).any { name.containsMatchIn(ia.mon.app.core.Commands.plain(it)) }) return n; for (i in 0 until n.childCount) n.getChild(i)?.let { find(it, d + 1) }?.let { return it }; return null }
            val n = find(r, 0) ?: continue; val said = ia.mon.app.core.Commands.plain((if (android.os.Build.VERSION.SDK_INT >= 30) n.stateDescription?.toString().orEmpty() else "") + " " + n.contentDescription + " " + label(n))
            val now = when { n.isCheckable -> n.isChecked; Regex("\\b(?:desactivad[oa]|apagad[oa]|inactiv[oa]|off|no activad[oa])\\b").containsMatchIn(said) -> false; Regex("\\b(?:activad[oa]|encendid[oa]|activ[oa]|conectad[oa]|on)\\b").containsMatchIn(said) -> true; else -> return null }
            if (now == on) return false; return if (n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) true else null }
        return null
    }
    /** Buscar o intro del teclado. Existe desde Android 11. */
    @Synchronized fun enter(id: Int): Boolean { val n = same(id) ?: return false; return n.isEditable && android.os.Build.VERSION.SDK_INT >= 30 && n.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id) }
    fun scroll(down: Boolean): Boolean {
        val all = ArrayList<AccessibilityNodeInfo>(); fun find(n: AccessibilityNodeInfo, d: Int) { if (d > 40) return; if (n.isScrollable && n.isVisibleToUser) all.add(n); for (i in 0 until n.childCount) n.getChild(i)?.let { find(it, d + 1) } }
        root()?.let { find(it, 0) }; val r = Rect(); return all.sortedByDescending { it.getBoundsInScreen(r); r.height().toLong() * r.width() }.any { it.performAction(if (down) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD) }
    }
    @Volatile var working = false; private set
    /** Mientras Mon usa el teléfono se ve este aviso; tocarlo lo detiene. */
    fun showPill(on: Boolean) { working = on; pillNow(on) }
    private fun pillNow(on: Boolean) = mainExecutor.execute {
        val wm = getSystemService(WindowManager::class.java); pill?.let { runCatching { wm.removeView(it) } }; pill = null; if (!on) return@execute
        val d = resources.displayMetrics.density; val v = TextView(this).apply { text = (if (Prefs.jarvis) "Jarvis" else Named.shown) + " está usando el teléfono · Parar"; setTextColor(Ui.BG); textSize = 14f; setPadding((18 * d).toInt(), (11 * d).toInt(), (18 * d).toInt(), (11 * d).toInt()); background = Ui.press(this@HandsService, Ui.ACCENT, 0); setOnClickListener { Assistant.stop() } }
        runCatching { wm.addView(v, WindowManager.LayoutParams(-2, -2, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT).apply { gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL; y = (40 * d).toInt() }); pill = v }
    }
    companion object { @Volatile var me: HandsService? = null; private set }
}
