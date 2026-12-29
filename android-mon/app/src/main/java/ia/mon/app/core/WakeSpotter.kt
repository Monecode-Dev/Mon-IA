package ia.mon.app.core

import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer

/** Busca «Hey Mon» en el audio que le van pasando. Devuelve la orden que vino en la misma frase ("" si solo lo llamaron). */
class WakeSpotter(private val model: Model) {
    private fun fresh() = Recognizer(model, RATE.toFloat(), WakePhrase.GRAMMAR).apply { setWords(true) }
    private var rec = fresh()
    // Vosk cuenta el tiempo desde que se creó, no desde cada frase: por eso se lleva la cuenta de lo ya oído.
    private var fed = 0L; private var base = 0L; private val words = ArrayList<Word>()
    private val loud = Loudness(); private val pre = ArrayDeque<ShortArray>(); private val said = ArrayList<ShortArray>()
    private var quiet = 0; private var heard = false; private var whole = true
    fun feed(pcm: ShortArray, n: Int): String? {
        val chunk = pcm.copyOf(n); val v = loud.isVoice(chunk, n)
        if (said.isEmpty()) {
            if (!v) { pre.addLast(chunk); if (pre.size > 5) pre.removeFirst(); whole = true; return null }
            base = fed; words.clear(); for (p in pre) push(p); pre.clear(); quiet = 0; heard = false
        }
        push(chunk); quiet = if (v) 0 else quiet + 1
        if (!heard && said.size % 2 == 0) heard = WakePhrase.find(words) != null || WakePhrase.inPartial(JSONObject(rec.partialResult).optString("partial"))
        val max = if (heard) 120 else 60
        if (quiet < (if (heard) 7 else 6) && said.size < max) return null
        val cut = quiet < 6; val hit = WakePhrase.find((words + heardWords(rec.finalResult)), whole); val all = join(said); said.clear(); if (fed > RATE * 3600L) { rec.close(); rec = fresh(); fed = 0 } else rec.reset(); whole = !cut
        if (hit == null) return null
        val from = (hit.end * RATE).toInt().coerceIn(0, all.size)
        return if (hit.more && all.size - from > RATE * 0.8) transcribe(model, all.copyOfRange(from, all.size)) else ""
    }
    private fun push(c: ShortArray) { said.add(c); fed += c.size; if (rec.acceptWaveForm(c, c.size)) words.addAll(heardWords(rec.result)) }
    private fun heardWords(json: String) = (base.toDouble() / RATE).let { t -> WakePhrase.words(json).map { Word(it.text, it.start - t, it.end - t) } }
    fun close() = rec.close()
    companion object {
        const val RATE = 16000; const val CHUNK = 1600 // 0,1 s
        fun join(a: List<ShortArray>): ShortArray { val o = ShortArray(a.sumOf { it.size }); var i = 0; for (x in a) { x.copyInto(o, i); i += x.size }; return o }
        fun transcribe(model: Model, pcm: ShortArray): String = Recognizer(model, RATE.toFloat()).use { r ->
            val out = StringBuilder(); var i = 0
            while (i < pcm.size) { val n = minOf(CHUNK, pcm.size - i); if (r.acceptWaveForm(pcm.copyOfRange(i, i + n), n)) out.append(JSONObject(r.result).optString("text")).append(' '); i += n }
            (out.toString() + JSONObject(r.finalResult).optString("text")).trim()
        }
    }
}
