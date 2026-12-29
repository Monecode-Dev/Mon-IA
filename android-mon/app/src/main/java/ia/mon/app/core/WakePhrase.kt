package ia.mon.app.core

import org.json.JSONArray
import org.json.JSONObject

/** Una palabra reconocida, con el momento en que empieza y termina (segundos). */
data class Word(val text: String, val start: Double, val end: Double)
/** La llamada encontrada: dónde termina y si después se dijo algo más («Hey Mon, apaga la tele»). */
data class Wake(val end: Double, val more: Boolean)

/** «Hey Mon» y «Mon IA». El reconocedor solo puede oír estas frases y unas palabras parecidas, que evitan que «montaña» o «ramón» lo despierten. */
object WakePhrase {
    val PHRASES = listOf("hey mon", "ey mon", "oye mon", "ok mon", "hola mon", "mon ia", "mon i a", "mon ía")
    private val DECOYS = ("montaña monte monitor montón ramón mónica moneda monedas mono mona limón jamón jabón salmón camión demonio armonía ceremonia amoniaco montar montamos mucho mundo millón corazón razón común sermón mamá amor man no me mi muy más hay hoy ahí ay ya yo tú que qué de la el los las un una unos en y a es está son por para con se te lo le al del si sí como cómo pero hermano harina bonito tres dos uno tele casa oye hey hola bueno mira ven vamos tengo tiene esto eso ese esa monja mover moto modo momento mañana").split(" ")
    val GRAMMAR: String = JSONArray(PHRASES + DECOYS + "[unk]").toString()

    fun words(resultJson: String): List<Word> {
        val a = runCatching { JSONObject(resultJson).optJSONArray("result") }.getOrNull() ?: return emptyList()
        return (0 until a.length()).map { i -> a.getJSONObject(i).let { Word(it.getString("word"), it.getDouble("start"), it.getDouble("end")) } }
    }
    private val HELLO = setOf("hey", "ey", "oye", "ok", "hola")
    /** Cuántas palabras ocupa la llamada si empieza en i (0 = no es). */
    private fun lengthAt(w: List<String>, i: Int): Int {
        val a = w.getOrNull(i); val b = w.getOrNull(i + 1); val c = w.getOrNull(i + 2)
        if (a in HELLO && b == "mon") return if (c == "ia" || c == "ía") 3 else if (c == "i" && w.getOrNull(i + 3) == "a") 4 else 2
        if (a == "hey" && b == "mona") return 2
        if (a == "mon" && (b == "ia" || b == "ía")) return 2
        if (a == "mon" && b == "i" && c == "a") return 3
        return 0
    }
    /** La llamada solo vale al empezar a hablar: al principio de lo que se oye o tras una pausa. */
    fun find(all: List<Word>, fresh: Boolean = true): Wake? {
        val texts = all.map { it.text }
        for (i in all.indices) {
            val n = lengthAt(texts, i); if (n == 0) continue
            val before = all.getOrNull(i - 1)
            if (before != null && before.text != "[unk]" && all[i].start - before.end < 0.3) continue
            if (before == null && !fresh && all[i].start < 0.3) continue // el audio venía cortado de una frase más larga
            val last = all[i + n - 1]
            return Wake(last.end, i + n < all.size)
        }
        return null
    }
    fun inPartial(text: String): Boolean { val w = text.split(" "); return w.indices.any { lengthAt(w, it) > 0 } }
    /** Quita la llamada de un texto dictado: «hey mon apaga la tele» → «apaga la tele». */
    fun strip(text: String): String = text.trim().replace(Regex("^(?:(?:hey|ey|oye|ok|okay|hola)[\\s,]+)?(?:mon|moon|mom)(?:[\\s,]+(?:ia|i\\.?a\\.?|ía|i a))?(?=[\\s,.!?]|$)[\\s,.!?]*", RegexOption.IGNORE_CASE), "").trim()
}

/** Separa la voz del ruido de fondo, para no gastar batería escuchando silencio. */
class Loudness {
    private var floor = 200.0
    /** ¿Este trozo de audio suena a alguien hablando? El suelo de ruido baja rápido y sube despacio. */
    fun isVoice(pcm: ShortArray, n: Int): Boolean {
        if (n <= 0) return false
        var sum = 0.0; for (i in 0 until n) sum += pcm[i].toDouble() * pcm[i]
        val rms = Math.sqrt(sum / n)
        floor = (if (rms < floor) floor * 0.7 + rms * 0.3 else floor * 0.995 + rms * 0.005).coerceIn(30.0, 1500.0)
        return rms > maxOf(floor * 1.8, 90.0)
    }
}
