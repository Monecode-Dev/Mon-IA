package ia.mon.app

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import ia.mon.app.core.Holos
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Abre la pantalla de hologramas en un Android simulado (sin gráficos 3D) para que no se cierre sola. */
@RunWith(RobolectricTestRunner::class) @org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.LEGACY) @Config(sdk = [34])
class HoloScreenTest {
    private fun all(v: View): List<View> = listOf(v) + ((v as? ViewGroup)?.let { g -> (0 until g.childCount).flatMap { all(g.getChildAt(it)) } } ?: emptyList())
    @Test fun `abre, cambia de modelo, separa y cierra`() {
        Stage.scene.value = Stage.Scene(null, "Armando")
        val c = Robolectric.buildActivity(HoloActivity::class.java).setup(); val a = c.get(); val root = a.window.decorView; val canvas = Canvas(Bitmap.createBitmap(1080, 2200, Bitmap.Config.ARGB_8888))
        fun texts() = all(root).filterIsInstance<TextView>().map { it.text.toString() }
        fun step() { shadowOf(Looper.getMainLooper()).idle(); val h = all(root).first { it is Hud }; h.layout(0, 0, 1080, 2200); (h as Hud).run { onDraw(canvas) } }
        step(); assertEquals(listOf("Cerrar"), texts())
        for (n in Holos.NAMES) { Stage.scene.value = Stage.Scene(Holos.ready(n), go = "9.9,-84.0"); step() }
        assertEquals(listOf("Separar", "Color", "Con la mano", "Navegar", "Cerrar"), texts())
        all(root).filterIsInstance<TextView>().first { it.text == "Separar" }.performClick(); step(); assertTrue(Stage.explode.value); assertTrue("Juntar" in texts())
        (all(root).first { it is Hud } as Hud).run { pick = HoloView.Holos2("Casco", 1, 24, 100); at = android.graphics.PointF(500f, 900f) }; step()
        Stage.scene.value = Stage.Scene(null, "Pon la taza en el centro", "taza"); step(); assertTrue("Tomar foto (0)" in texts())
        all(root).filterIsInstance<TextView>().first { it.text == "Cerrar" }.performClick(); assertTrue(a.isFinishing); c.pause().stop().destroy(); assertNull(Stage.screen)
    }
    @Test fun `los poderes abren y mandan bien el modelo`() {
        val o = org.json.JSONObject(PowersActivity.json(Holos.ready("carro")!!)); assertEquals("Carro", o.getString("title")); assertTrue(o.getJSONArray("parts").getJSONObject(0).getJSONArray("lines").length() > 100)
        shadowOf(App.me).grantPermissions(android.Manifest.permission.CAMERA); val c = Robolectric.buildActivity(PowersActivity::class.java).setup(); val w = all(c.get().window.decorView).filterIsInstance<android.webkit.WebView>().single()
        assertEquals("https://appassets.androidplatform.net/mano.html", shadowOf(w).lastLoadedUrl)
        fun get(u: String) = shadowOf(w).webViewClient.shouldInterceptRequest(w, object : android.webkit.WebResourceRequest { override fun getUrl() = android.net.Uri.parse(u); override fun isForMainFrame() = false; override fun isRedirect() = false; override fun hasGesture() = false; override fun getMethod() = "GET"; override fun getRequestHeaders() = emptyMap<String, String>() })!!
        for ((f, t) in mapOf("mano.html" to "text/html", "estudio.js" to "text/javascript", "manual.js" to "text/javascript", "caja.html" to "text/html", "vision/vision_bundle.mjs" to "text/javascript", "vision/wasm/vision_wasm_module_internal.wasm" to "application/wasm", "vision/hand_landmarker.task" to "application/octet-stream")) { val r = get("https://appassets.androidplatform.net/$f"); assertEquals(f, 200, if (r.statusCode == 404) 404 else 200); assertEquals(f, t, r.mimeType) }
        assertEquals(404, get("https://otra.com/mano.html").statusCode); c.pause().stop().destroy()
    }
}
