package ia.mon.app

import android.app.Application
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
@RunWith(RobolectricTestRunner::class) @org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.LEGACY) @Config(sdk = [34], application = Application::class)
class HoloScreenTest {
    private fun all(v: View): List<View> = listOf(v) + ((v as? ViewGroup)?.let { g -> (0 until g.childCount).flatMap { all(g.getChildAt(it)) } } ?: emptyList())
    @Test fun `abre, cambia de modelo, separa y cierra`() {
        Stage.scene.value = Stage.Scene(null, "Armando")
        val c = Robolectric.buildActivity(HoloActivity::class.java).setup(); val a = c.get(); val root = a.window.decorView; val canvas = Canvas(Bitmap.createBitmap(1080, 2200, Bitmap.Config.ARGB_8888))
        fun texts() = all(root).filterIsInstance<TextView>().map { it.text.toString() }
        fun step() { shadowOf(Looper.getMainLooper()).idle(); val h = all(root).first { it is Hud }; h.layout(0, 0, 1080, 2200); (h as Hud).run { onDraw(canvas) } }
        step(); assertEquals(listOf("Cerrar"), texts())
        for (n in Holos.NAMES) { Stage.scene.value = Stage.Scene(Holos.ready(n), go = "9.9,-84.0"); step() }
        assertEquals(listOf("Separar", "Color", "En mi cuarto", "Navegar", "Cerrar"), texts())
        all(root).filterIsInstance<TextView>().first { it.text == "Separar" }.performClick(); step(); assertTrue(Stage.explode.value); assertTrue("Juntar" in texts())
        (all(root).first { it is Hud } as Hud).run { pick = HoloView.Holos2("Casco", 1, 24, 100); at = android.graphics.PointF(500f, 900f) }; step()
        Stage.scene.value = Stage.Scene(null, "Pon la taza en el centro", "taza"); step(); assertTrue("Tomar foto (0)" in texts())
        all(root).filterIsInstance<TextView>().first { it.text == "Cerrar" }.performClick(); assertTrue(a.isFinishing); c.pause().stop().destroy(); assertNull(Stage.screen)
    }
}
