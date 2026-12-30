package ia.mon.app.core

import org.json.JSONArray
import org.json.JSONObject

/** Una palabra reconocida, con el momento en que empieza y termina (segundos). */
data class Word(val text: String, val start: Double, val end: Double)
/** La llamada encontrada: dónde termina, si después se dijo algo más («Hey Mon, apaga la tele») y si llamaron a Jarvis. En «Mon, bloquea…» el verbo ya viene entendido. */
data class Wake(val end: Double, val more: Boolean, val jarvis: Boolean = false, val verb: String = "")

/** «Hey Mon», «Mon IA», «Jarvis» y «Mon» seguido de una orden. El reconocedor solo puede oír estas frases y unas palabras parecidas, que evitan que «montaña» o «ramón» lo despierten. */
object WakePhrase {
    private val HELLO = setOf("hey", "ey", "oye", "ok", "hola")
    /** «Mon activo», «Mon apaga la tele»: el nombre a secas solo vale si le sigue una de estas. Las cortas («pon», «sube») se confunden: «ramón, pon la mesa». */
    private val ORDERS = setOf("activo", "pasivo", "bloquea", "apaga", "enciende", "prende", "abre", "busca", "escucha", "activa", "poderes")
    val PHRASES = HELLO.map { "$it mon" } + listOf("mon modo activo", "mon modo pasivo", "mon modo", "mon todo en orden", "mon ia", "mon i a", "mon ía", "jarvis") + HELLO.map { "$it jarvis" } + ORDERS.map { "mon $it" }
    internal val DECOYS = ("montaña monte monitor montón ramón mónica moneda monedas mono mona limón jamón jabón salmón camión demonio armonía ceremonia amoniaco montar montamos mucho mundo millón corazón razón común sermón mamá amor man no me mi muy más hay hoy ahí ay ya yo tú que qué de la el los las un una unos en y a es está son por para con se te lo le al del si sí como cómo pero hermano harina bonito tres dos uno tele casa oye hey hola bueno mira ven vamos tengo tiene esto eso ese esa monja mover moto modo momento mañana simón pon sube baja llama dime modo basta suave cuidado " +
        "jarabe javier jardín servicio travis elvis harvey carlos martes vis bis volumen teléfono luz " + ORDERS.joinToString(" ")).split(" ").distinct()
    /** El nombre propio que le puso la persona, cómo lo oye el reconocedor y las palabras que se le parecen y no son él. */
    @Volatile var name = ""; private set
    @Volatile private var forms: List<List<String>> = emptyList(); @Volatile private var near: Set<String> = emptySet()
    @Volatile var grammar: String = JSONArray(PHRASES + DECOYS + "[unk]").toString(); private set
    fun call(own: String, voices: Voices?) {
        val f = if (own.isBlank()) emptyList() else voices?.forms(own).orEmpty(); val n = if (f.isEmpty()) emptyList() else voices!!.like(own.replace(" ", ""), 2.0).map { it.second }.filter { it !in f }.take(14)
        forms = f.map { it.split(" ") }; near = n.toSet(); name = own.trim(); named = pattern(f)
        val mine = f.flatMap { x -> listOf(x, "$x modo") + HELLO.map { "$it $x" } + ORDERS.map { "$x $it" } }
        grammar = JSONArray((PHRASES + mine + (DECOYS + n).filter { it !in f } + "[unk]").distinct()).toString()
    }
    /** Alguna palabra de estas se parece al nombre: vale la pena oírlo otra vez. */
    fun close(w: List<Word>) = near.isNotEmpty() && w.any { x -> x.text in near || forms.any { x.text in it } }
    private fun own(w: List<String>, i: Int): Int { for (f in forms) { val h = if (w.getOrNull(i) in HELLO) 1 else 0; if (i + h + f.size > w.size || w.subList(i + h, i + h + f.size) != f) continue; val b = w.getOrNull(i + h + f.size); if (h == 1 || b in ORDERS || b == "modo" || w.size == f.size) return h + f.size }; return 0 }
    @Volatile private var named: Regex? = null
    /** Al leer lo dictado: con saludo o sin él, y con las tildes que sea. */
    private fun pattern(f: List<String>): Regex? { if (f.isEmpty()) return null; val all = (listOf(name) + f).map { x -> Sound.bare(x).map { c -> when (c) { 'a' -> "[aá]"; 'e' -> "[eé]"; 'i' -> "[ií]"; 'o' -> "[oó]"; 'u' -> "[uúü]"; ' ' -> "\\s+"; else -> Regex.escape(c.toString()) } }.joinToString("") }.sortedByDescending { it.length }
        return Regex("^(?:(?:hey|ey|jey|hei|ei|he|hay|ay|oye|ok|okay|hola)[\\s,]+)?(?:${all.joinToString("|")})(?=[\\s,.!?]|$)[\\s,.!?]*", RegexOption.IGNORE_CASE) }
    /** El dictado escribe los nombres a su manera: tras un «hey», lo que suene casi igual también es el nombre. */
    private fun ownIn(raw: String): String? { val t = raw.trim(); val r = named ?: return null; if (r.containsMatchIn(t)) return t.replaceFirst(r, "")
        val w = t.split(Regex("\\s+")); if (Sound.bare(w[0]).trim(',', '.') !in setOf("hey", "ey", "jey", "oye", "ok", "hola")) return null; val s = Sound.of(name)
        for (n in 3 downTo 1) if (w.size > n && Sound.far(Sound.of(w.subList(1, 1 + n).joinToString("")), s) <= maxOf(1.0, s.length * 0.3)) return w.drop(1 + n).joinToString(" "); return null }

    fun words(resultJson: String): List<Word> {
        val a = runCatching { JSONObject(resultJson).optJSONArray("result") }.getOrNull() ?: return emptyList()
        return (0 until a.length()).map { i -> a.getJSONObject(i).let { Word(it.getString("word"), it.getDouble("start"), it.getDouble("end")) } }
    }
    /** Cuántas palabras ocupa la llamada si empieza en i (0 = no es). */
    private fun lengthAt(w: List<String>, i: Int): Int = maxOf(standard(w, i), own(w, i), mine.maxOfOrNull { m -> if (m.size == 1) (if (w.size == 1 && w[i] == m[0]) 1 else 0) else if (w.subList(i, minOf(w.size, i + m.size)) == m) m.size else 0 } ?: 0)
    /** Cómo le suena «Hey Mon» dicho por esta persona. Se aprende en la app con unas repeticiones. Una sola palabra solo vale si se dijo sin nada más. */
    @Volatile var mine: Set<List<String>> = emptySet()
    /** De varias repeticiones saca las formas que el oído todavía no aceptaba. */
    fun learn(takes: List<List<String>>): Set<List<String>> = takes.map { t -> t.filter { it != "[unk]" } }.filter { it.size in 1..3 && standard(it, 0) == 0 && own(it, 0) == 0 && it.any { x -> x in SOUNDS || x in near } }
        .groupingBy { it }.eachCount().filter { (w, n) -> n >= 2 || (w.size > 1 && "mon" in w) }.keys
    fun known(take: List<String>): Boolean { val w = take.filter { it != "[unk]" }; return w.indices.any { standard(w, it) > 0 || own(w, it) > 0 } }
    private val SOUNDS = setOf("mon", "mona", "monte", "montón", "simón", "ramón", "limón", "salmón", "jamón", "mono", "común", "amor")
    private fun standard(w: List<String>, i: Int): Int {
        val a = w.getOrNull(i); val b = w.getOrNull(i + 1); val c = w.getOrNull(i + 2)
        if (a == "jarvis") return 1
        if (a in HELLO && b == "jarvis") return 2
        if (a in HELLO && b == "mon") return if (c == "ia" || c == "ía") 3 else if (c == "i" && w.getOrNull(i + 3) == "a") 4 else 2
        if (a == "hey" && b == "mona") return 2
        if (a == "mon" && (b == "ia" || b == "ía")) return 2
        if (a == "mon" && b == "i" && c == "a") return 3
        if (a == "mon" && (b in ORDERS || b == "modo" || (b == "todo" && c == "en"))) return 1
        return 0
    }
    /** La llamada solo vale al empezar a hablar: al principio de lo que se oye o tras una pausa. */
    fun find(all: List<Word>, fresh: Boolean = true): Wake? {
        val texts = all.map { it.text }
        for (i in all.indices) {
            val n = lengthAt(texts, i); if (n == 0) continue
            val before = all.getOrNull(i - 1)
            if (before != null && before.text != "[unk]" && all[i].start - before.end < 0.2) continue
            if (before == null && !fresh && all[i].start < 0.3) continue // el audio venía cortado de una frase más larga
            val verb = all.getOrNull(i + n)?.takeIf { (n == 1 && texts[i] == "mon") || texts.subList(i, i + n) in forms }; val m = if (verb == null) n else n + 1; val last = all[i + m - 1]
            return Wake(last.end, i + m < all.size, "jarvis" in texts.subList(i, i + n), verb?.text.orEmpty())
        }
        return null
    }
    /** Lo que se va oyendo: null si aún no está la llamada; si está, cuántas palabras vienen después. */
    fun inPartial(text: String): Int? { val w = text.split(" ").filter { it.isNotEmpty() }; for (i in w.indices) { val n = lengthAt(w, i); if (n > 0) return w.size - i - n }; return null }

    /** La llamada está justo al empezar, no en medio de otra frase. */
    fun starts(text: String) = lengthAt(text.split(" ").filter { it.isNotEmpty() }, 0) > 0
    private const val JARVIS = "(?:jarvis|yarvis|jarbis|yarbis|harvis|jervis|yervis|garvis|charvis|jarvís|járvis)"
    private val NAME = Regex("^(?:(?:hey|ey|oye|ok|okay|hola)[\\s,]+)?$JARVIS(?=[\\s,.!?]|$)[\\s,.!?]*", RegexOption.IGNORE_CASE)
    private val CALL = Regex("^(?:(?:(?:hey|ey|jey|hei|ei|he|hay|ay|oye|ok|okay|hola)[\\s,]+)?(?:mon|món|moon|mom)|(?:hey|ey|jey)[\\s,]+(?:man|mona|mont)|(?:si|sí|hey|ey|hei|ei|ai|hai|jai|jei|jey|rei|rai|ray)m[oó]nd?)(?:[\\s,]+(?:ia|i\\.?a\\.?|ía|i a))?(?=[\\s,.!?]|$)[\\s,.!?]*", RegexOption.IGNORE_CASE)
    /** A quién llaman al empezar: true a Jarvis, false a Mon, null a nadie. «Simón» también limpia el texto, pero no cambia de personaje: podría ser un nombre. */
    fun who(text: String): Boolean? = if (NAME.containsMatchIn(text.trim())) true else if (ownIn(text) != null) false else if (CALL.containsMatchIn(text.trim()) && !text.trim().startsWith("sim", true)) false else null
    /** Quita la llamada de un texto dictado: «hey mon apaga la tele» → «apaga la tele». El dictado escribe «Hey Mon» como «Simón», «Raymond» o «hey man». */
    fun strip(text: String): String = (ownIn(text) ?: text).trim().replace(NAME, "").replace(CALL, "").trim()
}

/** Separa la voz del ruido de fondo, para no gastar batería escuchando silencio. */
class Loudness {
    private var floor = 200.0
    /** ¿Este trozo de audio suena a alguien hablando? El suelo de ruido baja rápido y sube despacio. */
    fun isVoice(pcm: ShortArray, n: Int): Boolean {
        if (n <= 0) return false
        var sum = 0.0; for (i in 0 until n) sum += pcm[i].toDouble() * pcm[i]
        val rms = Math.sqrt(sum / n)
        floor = (if (rms < floor) floor * 0.7 + rms * 0.3 else floor * 0.995 + rms * 0.005).coerceIn(15.0, 1500.0)
        return rms > maxOf(floor * 1.6, 45.0)
    }
}
