package ia.mon.app.core

import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.vosk.Model
import java.io.File
import java.util.Random

/**
 * Mide la escucha con audio de verdad: normal, lejos y con otra voz de fondo.
 * Necesita MON_AUDIO (carpeta con si_*.pcm y no_*.pcm), MON_MODELO y la librería de Vosk; sin eso se salta.
 */
class WakeSpotterTest {
    private class Tally { val out = StringBuilder(); var yes = 0; var hits = 0; var no = 0; var wrong = 0 }
    private fun read(f: File): ShortArray { val b = f.readBytes(); return ShortArray(b.size / 2) { ((b[2 * it + 1].toInt() shl 8) or (b[2 * it].toInt() and 255)).toShort() } }

    /** @param vol 1 es a un metro; 0,12 es alguien lejos. @param tele volumen de otra voz que no para (0 = silencio). */
    private fun run(model: Model, group: List<File>, vol: Double, noise: DoubleArray?): Tally {
        val t = Tally(); val r = Random(4); val spot = WakeSpotter(model); var at = 0
        for (f in group) {
            val pcm = read(f); val all = ShortArray(16000) + pcm + ShortArray(if (noise == null) 20800 else 48000)
            for (i in all.indices) all[i] = (all[i] * vol + (noise?.let { it[at++ % it.size] } ?: 0.0) + r.nextGaussian() * 25).toInt().coerceIn(-32768, 32767).toShort()
            var got: Call? = null; var i = 0
            while (i < all.size) { val c = all.copyOfRange(i, minOf(all.size, i + 1600)); spot.feed(c, c.size)?.let { got = it }; i += 1600 }
            if (f.name.startsWith("si")) { t.yes++; if (got != null) t.hits++; t.out.appendLine("${f.name} → ${got?.let { "«${it.order}» ${if (it.jarvis) "JARVIS " else ""}${Commands.parse(it.order)}" } ?: "NO OYÓ ${WakeSpotter.callWords(model, pcm)}"}") }
            else { t.no++; if (got != null) { t.wrong++; t.out.appendLine("${f.name} → FALSA «$got»") } }
        }
        spot.close(); return t
    }
    @Test fun `oye las llamadas y no se despierta solo`() {
        val dir = System.getenv("MON_AUDIO"); assumeTrue(dir != null); val model = Model(System.getenv("MON_MODELO"))
        val groups = File(dir!!).listFiles()!!.sorted().groupBy { it.name.split("_")[1] }.values.toList(); val tv = groups.flatten().filter { it.name.startsWith("no_claude0") }.flatMap { f -> read(f).map { it * 0.08 } }.toDoubleArray()
        val report = StringBuilder(); var good = true
        for ((name, vol, noise) in listOf(Triple("normal", 1.0, null), Triple("lejos", 0.12, null), Triple("con otra voz de fondo", 1.0, tv))) {
            val use = if (noise == null) groups else groups.map { g -> g.filter { it.name.startsWith("si") } }
            val all = use.parallelStream().map { run(model, it, vol, noise) }.toList(); val yes = all.sumOf { it.yes }; val hits = all.sumOf { it.hits }; val no = all.sumOf { it.no }; val wrong = all.sumOf { it.wrong }
            report.appendLine("── $name: oídas $hits de $yes; falsas $wrong de $no").append(all.joinToString("") { it.out })
            File(dir).parentFile.resolve("wake.txt").writeText("$report"); if (name == "normal") good = hits >= yes * 0.8 && wrong <= no * 0.01
        }
        assertTrue("$report".lines().filter { it.startsWith("──") }.joinToString(), good)
    }
    /** Con nombres propios: MON_NOMBRES tiene w_Nombre_n_voz.pcm; las frases trampa son las de MON_AUDIO. */
    @Test fun `oye el nombre propio`() {
        val dir = System.getenv("MON_NOMBRES"); assumeTrue(dir != null); val model = Model(System.getenv("MON_MODELO")); val voices = Voices(File("../../monpc/app/voces.txt").readText()); val out = StringBuilder(); var hits = 0; var all = 0; var wrong = 0; var no = 0
        val traps = File(System.getenv("MON_AUDIO")!!).listFiles()!!.filter { it.name.startsWith("no_") }.sorted().filterIndexed { i, _ -> i % 4 == 0 }
        try { for ((name, files) in File(dir!!).listFiles()!!.filter { it.name.startsWith("w_") }.sorted().groupBy { it.name.split("_")[1] }) {
            WakePhrase.call(name, voices); val yes = files.parallelStream().map { f -> val s = WakeSpotter(model); var got: Call? = null; val pcm = ShortArray(16000) + read(f) + ShortArray(20800); for (i in pcm.indices step 1600) { val c = pcm.copyOfRange(i, minOf(pcm.size, i + 1600)); s.feed(c, c.size)?.let { got = it } }; s.close(); f.name to got }.toList()
            val bad = traps.chunked(traps.size / 4 + 1).parallelStream().map { run(model, it, 1.0, null) }.toList(); hits += yes.count { it.second != null }; all += yes.size; wrong += bad.sumOf { it.wrong }; no += bad.sumOf { it.no }
            out.appendLine("$name: ${yes.count { it.second != null }} de ${yes.size}; falsas ${bad.sumOf { it.wrong }} de ${bad.sumOf { it.no }} | no oyó: ${yes.filter { it.second == null }.map { it.first }}").append(bad.joinToString("") { it.out })
        } } finally { WakePhrase.call("", null) }
        File(dir!!).parentFile.resolve("nombres.txt").writeText("$out"); assertTrue("$hits de $all; falsas $wrong de $no", hits >= all * 0.75 && wrong <= no * 0.02)
    }
}
