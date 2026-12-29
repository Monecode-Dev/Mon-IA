package ia.mon.app.core

import org.json.JSONArray
import org.json.JSONObject

/** Un comando rápido: una frase de la persona que hace varias cosas seguidas. */
data class Routine(val phrase: String, val steps: List<String>)

object Routines {
    const val MAX = 40; const val MAX_STEPS = 10
    sealed interface Request {
        data class New(val phrase: String?, val steps: List<String>?) : Request
        data class Delete(val phrase: String) : Request
        data object Names : Request
    }
    /** Ideas para empezar; se pueden cambiar antes de guardar. */
    val IDEAS = listOf(
        Routine("Modo cine", listOf("enciende la tele", "espera 5 segundos", "abre Netflix en la tele", "pon el volumen al 0")),
        Routine("Buenas noches", listOf("apaga la tele", "pon una alarma a las 7 de la mañana", "di que descanses")),
        Routine("Buenos días", listOf("qué hora es", "qué fecha es", "cuánta batería tengo")),
        Routine("Hora de música", listOf("pon el volumen al 60", "abre Spotify", "espera 3 segundos", "play")))

    fun toJson(all: List<Routine>): String = JSONArray(all.map { JSONObject().put("frase", it.phrase).put("pasos", JSONArray(it.steps)) }).toString()
    fun fromJson(s: String?): List<Routine> = runCatching { JSONArray(s!!).let { a -> (0 until a.length()).map { i -> a.getJSONObject(i).let { o -> Routine(o.getString("frase"), o.getJSONArray("pasos").let { p -> (0 until p.length()).map(p::getString) }) } } } }.getOrDefault(emptyList())

    /** Lo que se compara: sin la llamada, tildes, signos ni cortesías. */
    fun key(t: String): String = Commands.bare(t).replace(Regex("^(?:activa|ejecuta|inicia|pon|haz) (?:el |la |mi )?(?:comando|rutina|atajo)(?: de)? "), "")
    /** El comando que calza con lo dicho. Perdona una letra mal oída, pero nunca si eso ya es otra orden. */
    fun find(said: String, all: List<Routine>): Routine? {
        val k = key(said); if (k.isEmpty()) return null
        all.firstOrNull { key(it.phrase) == k }?.let { return it }
        if (Commands.parse(said) != null) return null
        return all.filter { key(it.phrase).length >= 7 && Commands.distance(k, key(it.phrase)) <= key(it.phrase).length / 7 }.minByOrNull { Commands.distance(k, key(it.phrase)) }
    }
    /** Por qué no se puede guardar, o null si está bien. */
    fun problem(r: Routine, others: List<Routine>): String? {
        val k = key(r.phrase)
        return when {
            k.length < 3 -> "Elige una frase un poco más larga."
            k.length > 60 -> "Esa frase es muy larga."
            Commands.parse(r.phrase) == Command.Stop || Commands.isYes(r.phrase) || k in setOf("no", "que no", "espera") -> "Esa palabra ya la uso para otra cosa. Elige otra frase."
            r.steps.isEmpty() -> "Dime al menos una cosa que hacer."
            r.steps.size > MAX_STEPS -> "Son muchos pasos: caben $MAX_STEPS."
            r.steps.any { it.length > 200 } -> "Hay un paso muy largo."
            r.steps.any { key(it) == k } -> "El comando no puede llamarse a sí mismo."
            others.size >= MAX && others.none { key(it.phrase) == k } -> "Ya tienes $MAX comandos. Borra alguno primero."
            else -> null
        }
    }
    fun save(r: Routine, all: List<Routine>) = all.filter { key(it.phrase) != key(r.phrase) } + r

    private const val VERBS = "abre|abrir|abras|pon|poner|pongas|apaga|apagar|apagues|enciende|encender|enciendas|prende|prender|prendas|sube|subir|subas|baja|bajar|bajes|llama|llamar|llames|activa|desactiva|manda|mandes|silencia|silencies|pausa|di|digas|espera|toma|reproduce"
    /** Separa los pasos: uno por línea, o «… y luego …» cuando se dicta. «abre YouTube y busca gatos» queda junto porque lo segundo depende de lo primero. */
    fun split(text: String): List<String> = text.split(Regex("[\\n;]+|[.]\\s+|,?\\s+(?:y\\s+)?(?:luego|después|despues|al final|por último|por ultimo)\\s+|,\\s*(?:y\\s+)?(?=(?:$VERBS)\\b)|\\s+y\\s+(?:que\\s+)?(?=(?:me\\s+)?(?:$VERBS)\\b)", RegexOption.IGNORE_CASE))
        .map { it.trim().trim(',', '.', '-', '•').replace(Regex("^(?:y|que)\\s+(?=(?:me\\s+)?(?:$VERBS)\\b)", RegexOption.IGNORE_CASE), "").trim() }.filter { it.isNotEmpty() }

    private val NAME = "(?:comando|rutina|atajo)s?(?: rapidos?)?(?: de voz)?"
    /** ¿Está pidiendo crear, borrar o saber sus comandos? */
    fun request(said: String): Request? {
        val t = Commands.bare(said)
        if (Regex("^(?:(?:que|cuales|cuales son|dime|lee|muestra|muestrame) )?(?:son )?(?:mis |los )?$NAME(?: (?:tengo|hay|guardados|tengo guardados))?$").matches(t) && !Regex("^(?:comando|rutina|atajo)$").matches(t)) return Request.Names
        Regex("^(?:borra|borrar|elimina|eliminar|quita) (?:el |la |mi )?$NAME (?:de |llamad[oa] )?(.{2,60})$").find(t)?.let { return Request.Delete(it.groupValues[1]) }
        Regex("^cuando (?:yo )?(?:te )?dig[ao] (.{2,40}?) (?:(?:yo )?quiero que|tienes que|debes|haz esto|haz lo siguiente|haz|vas a|necesito que) (.+)$").find(t)?.let { return Request.New(it.groupValues[1], split(it.groupValues[2])) }
        Regex("^cuando (?:yo )?(?:te )?dig[ao] (.{2,40}?) ((?:me )?(?:$VERBS)\\b.*)$").find(t)?.let { return Request.New(it.groupValues[1], split(it.groupValues[2])) }
        Regex("^(?:crea|crear|creame|haz|hazme|añade|añadir|agrega|agregar|guarda|nuevo|nueva)(?: un| una)?(?: nuev[oa])? $NAME(?: (?:llamad[oa]|que se llame|que diga|para) (.{2,40}))?$").find(t)?.let { m -> return Request.New(m.groupValues[1].ifEmpty { null }, null) }
        return null
    }
    /** «espera 5 segundos» → 5, hasta un minuto. */
    fun wait(step: String): Int? = Regex("^espera (?:unos? |unas? )?(.+?) (segundos?|minutos?)$").find(Commands.plain(step))?.let { m -> Commands.number(m.groupValues[1])?.let { it * if (m.groupValues[2].startsWith("m")) 60 else 1 }?.coerceIn(1, 60) }
    /** «di buenas noches» → «buenas noches», con sus tildes. */
    fun say(step: String): String? = Regex("^\\s*(?:di|dime|decir)\\s+(.+)$", RegexOption.IGNORE_CASE).find(step)?.groupValues?.get(1)?.takeIf { Commands.parse(step) == null }
}
