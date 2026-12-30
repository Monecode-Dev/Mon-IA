package ia.mon.app.core

import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer

/** Lo llamaron: con qué orden en la misma frase ("" si ninguna) y a cuál de los dos. */
data class Call(val order: String, val jarvis: Boolean, val pcm: ShortArray? = null)

/** Busca la llamada en el audio que le van pasando. */
class WakeSpotter(private val model: Model) {
    private fun fresh() = Recognizer(model, RATE.toFloat(), WakePhrase.grammar).apply { setWords(true) }
    private var rec = fresh()
    // Vosk cuenta el tiempo desde que se creó, no desde cada frase: por eso se lleva la cuenta de lo ya oído.
    private var fed = 0L; private var base = 0L; private val words = ArrayList<Word>()
    private val loud = Loudness(); private val pre = ArrayDeque<ShortArray>(); private val said = ArrayList<ShortArray>()
    private var quiet = 0; private var heard = false; private var after = 0; private var whole = true
    private var text = ""; private var still = 0
    /** Lo último que entendió, para enseñarlo en la app cuando alguien duda de si lo oye. */
    @Volatile var last = ""; private set
    /** Ya se oyó la llamada, aunque la frase no haya terminado: sirve para mostrar el panel cuanto antes. */
    @Volatile var near = false; private set
    fun feed(pcm: ShortArray, n: Int): Call? {
        val chunk = pcm.copyOf(n); val v = loud.isVoice(chunk, n)
        if (said.isEmpty()) {
            if (!v) { pre.addLast(chunk); while (pre.size > 5) pre.removeFirst(); whole = true; return null }
            base = fed; words.clear(); for (p in pre) push(p); pre.clear(); quiet = 0; heard = false; after = 0; text = ""; still = 0
        }
        push(chunk); quiet = if (v) 0 else quiet + 1
        val now = (words.map { it.text } + JSONObject(rec.partialResult).optString("partial")).joinToString(" ").trim()
        if (now == text) still++ else { text = now; still = 0; WakePhrase.inPartial(now)?.let { heard = true; after = it } }
        near = heard && whole && (still >= 1 || after > 0) && WakePhrase.starts(now)
        // Si solo lo llamaron responde enseguida; si venía una orden detrás, espera a que la termine. Con la tele o música de fondo nunca hay
        // silencio: entonces basta con que dejen de aparecer palabras nuevas.
        val end = if (heard && after == 0) LONE else if (heard) 6 else 6
        val done = quiet >= end || (heard && still >= if (after == 0) 6 else 10)
        if (!done && said.size < if (heard) 100 else 50) return null
        near = false; val cut = quiet < end; val got = words + heardWords(rec.finalResult); val all = join(said)
        // Si sonó parecido pero no quedó claro, lo repasa desde cero: así acierta más sin aflojar la regla.
        val hit = WakePhrase.find(got, whole) ?: if (got.any { it.text in NEAR } || WakePhrase.close(got)) WakePhrase.find(listenAgain(model, all), whole) else null
        // Una frase cortada a medias deja su final para la siguiente vuelta: la llamada podía caer justo en el corte.
        val tail = if (cut && hit == null) said.takeLast(8) else emptyList(); said.clear(); pre.clear(); pre.addAll(tail)
        if (fed > RATE * 3600L) { rec.close(); rec = fresh(); fed = 0 } else rec.reset(); whole = !cut
        if (text.isNotBlank() && text != "[unk]") last = text
        if (hit == null) return null
        val from = (hit.end * RATE).toInt().coerceIn(0, all.size)
        val tail2 = all.copyOfRange(from, all.size); val rest = if (hit.more && tail2.size > RATE * 0.6) order(model, tail2) else ""
        return Call("${hit.verb} $rest".trim(), hit.jarvis, if (rest.isEmpty()) null else all)
    }
    private fun push(c: ShortArray) { said.add(c); fed += c.size; if (rec.acceptWaveForm(c, c.size)) words.addAll(heardWords(rec.result)) }
    private fun heardWords(json: String) = (base.toDouble() / RATE).let { t -> WakePhrase.words(json).map { Word(it.text, it.start - t, it.end - t) } }
    fun close() = rec.close()
    companion object {
        private const val LONE = 5; private val NEAR = setOf("mon", "mona", "jarvis", "man")
        const val RATE = 16000; const val CHUNK = 1600 // 0,1 s
        fun join(a: List<ShortArray>): ShortArray { val o = ShortArray(a.sumOf { it.size }); var i = 0; for (x in a) { x.copyInto(o, i); i += x.size }; return o }
        private fun run(r: Recognizer, pcm: ShortArray, f: (String) -> Unit) { var i = 0; while (i < pcm.size) { val n = minOf(CHUNK, pcm.size - i); if (r.acceptWaveForm(pcm.copyOfRange(i, i + n), n)) f(r.result); i += n }; f(r.finalResult) }
        /** Las palabras que el oído de la llamada entiende en una grabación. */
        fun callWords(model: Model, pcm: ShortArray): List<String> = listenAgain(model, pcm).map { it.text }
        private fun listenAgain(model: Model, pcm: ShortArray): List<Word> = Recognizer(model, RATE.toFloat(), WakePhrase.grammar).use { r -> r.setWords(true); val out = ArrayList<Word>(); run(r, pcm + ShortArray(RATE / 2)) { out.addAll(WakePhrase.words(it)) }; out }
        /** Una orden: la oye libre y, si no queda clara, otra vez solo con palabras de órdenes. */
        fun order(model: Model, pcm: ShortArray): String { val free = transcribe(model, pcm); if (Commands.parse(free) != null) return free
            return Understand.pick(free, Recognizer(model, RATE.toFloat(), Understand.GRAMMAR).use { r -> val o = StringBuilder(); run(r, pcm) { o.append(JSONObject(it).optString("text")).append(' ') }; o.toString().trim().replace(Regex("\\s+"), " ") }) }
        fun transcribe(model: Model, pcm: ShortArray): String = Recognizer(model, RATE.toFloat()).use { r -> val out = StringBuilder(); run(r, pcm) { out.append(JSONObject(it).optString("text")).append(' ') }; out.toString().trim().replace(Regex("\\s+"), " ") }
    }
}

/** El modo activo: corta lo que se dice en frases, sin esperar ninguna llamada. */
class OpenEar {
    private val loud = Loudness(); private val pre = ArrayDeque<ShortArray>(); private val said = ArrayList<ShortArray>(); private var voiced = 0; private var quiet = 0
    /** La frase entera cuando termina, o null mientras tanto. */
    fun feed(pcm: ShortArray, n: Int): ShortArray? {
        val c = pcm.copyOf(n); val v = loud.isVoice(c, n)
        if (said.isEmpty()) { pre.addLast(c); while (pre.size > 5) pre.removeFirst(); if (!v) return null; said.addAll(pre); pre.clear(); voiced = 1; quiet = 0; return null }
        said.add(c); if (v) { voiced++; quiet = 0 } else quiet++
        if (quiet < 7 && said.size < 100) return null
        val all = WakeSpotter.join(said); val enough = voiced >= 4; said.clear(); return if (enough) all else null
    }
}
