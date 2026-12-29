package ia.mon.app.core

import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.vosk.Model
import java.io.File
import java.util.Random

/** Mide la escucha con audio de verdad. Necesita MON_AUDIO (carpeta con si_*.pcm y no_*.pcm), MON_MODELO y la librería de Vosk; sin eso se salta. */
class WakeSpotterTest {
    @Test fun `oye las llamadas y no se despierta solo`() {
        val dir = System.getenv("MON_AUDIO"); assumeTrue(dir != null); val model = Model(System.getenv("MON_MODELO")); val r = Random(4); val out = StringBuilder(); var yes = 0; var hits = 0; var no = 0; var wrong = 0
        for (group in File(dir!!).listFiles()!!.sorted().groupBy { it.name.split("_")[1] }.values) {
            val spot = WakeSpotter(model)
            for (f in group) {
                val b = f.readBytes(); val pcm = ShortArray(b.size / 2) { ((b[2 * it + 1].toInt() shl 8) or (b[2 * it].toInt() and 255)).toShort() }
                val all = ShortArray(16000) + pcm + ShortArray(20800); for (i in all.indices) all[i] = (all[i] + r.nextGaussian() * 25).toInt().coerceIn(-32768, 32767).toShort()
                var got: String? = null; var i = 0; while (i < all.size) { val c = all.copyOfRange(i, minOf(all.size, i + 1600)); spot.feed(c, c.size)?.let { got = it }; i += 1600 }
                if (f.name.startsWith("si")) { yes++; if (got != null) hits++; out.appendLine("${f.name} → ${got?.let { "«$it» ${Commands.parse(it)}" } ?: "NO OYÓ"}") } else { no++; if (got != null) { wrong++; out.appendLine("${f.name} → FALSA «$got»") } }
            }
            spot.close()
        }
        println("$out\nllamadas oídas $hits de $yes; falsas $wrong de $no"); File(dir).parentFile.resolve("wake.txt").writeText("$out\nllamadas oídas $hits de $yes; falsas $wrong de $no")
        assertTrue(hits >= yes * 0.8); assertTrue(wrong <= no * 0.01)
    }
}
