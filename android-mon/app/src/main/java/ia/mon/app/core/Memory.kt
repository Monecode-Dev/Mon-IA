package ia.mon.app.core

import org.json.JSONArray
import org.json.JSONObject

/** Una cosa que se dijo y lo que Mon contestó. */
data class Talk(val at: Long, val you: String, val mon: String)

/** Lo que Mon recuerda: la conversación y los datos que le piden guardar. Vive solo en el teléfono; a la IA va lo último y los datos, junto con cada pregunta. */
object Memory {
    const val TALKS = 300; const val FACTS = 40
    sealed interface Request { data class Learn(val fact: String) : Request; data class Forget(val what: String) : Request; data object Facts : Request; data object Recent : Request; data object Clear : Request }
    private val SECRET = Regex("\\b(?:contraseña|clave|password|pin|cvv|codigo de seguridad|tarjeta|numero de cuenta)\\b")
    fun secret(t: String) = SECRET.containsMatchIn(Commands.plain(t)) || Regex("\\d[\\d -]{11,}\\d").containsMatchIn(t)

    fun request(said: String): Request? {
        val raw = WakePhrase.strip(said).trim().trimEnd('.', '!'); val t = Commands.bare(said)
        Regex("^(?:por favor,? )?(?:recuerda|acuérdate|acuerdate|no olvides|memoriza|apunta|anota)(?: de)? que (.{3,200})$", RegexOption.IGNORE_CASE).find(raw)?.let { return Request.Learn(it.groupValues[1].trim()) }
        if (Regex("^(?:borra|elimina|olvida) (?:el |todo el |mi )?historial$|^olvida(?:te de)? todo$|^borra tu memoria$").matches(t)) return Request.Clear
        Regex("^olvida(?:te)? (?:de )?(?:que |lo de )?(.{3,200})$").find(t)?.let { return Request.Forget(it.groupValues[1]) }
        if (Regex("^(?:que (?:recuerdas|sabes)(?: de mi)?|que te pedi que recordaras)$").matches(t)) return Request.Facts
        if (Regex("^(?:que te (?:dije|pregunte|pedi)(?: antes| hace rato| ultimo)?|de que (?:hablamos|estabamos hablando)|(?:muestra |dime )?(?:el |mi )?historial)$").matches(t)) return Request.Recent
        return null
    }
    private val SWAP = mapOf("mi" to "tu", "mis" to "tus", "mí" to "ti", "me" to "te", "conmigo" to "contigo", "soy" to "eres", "tengo" to "tienes", "vivo" to "vives", "trabajo" to "trabajas", "estoy" to "estás", "voy" to "vas", "quiero" to "quieres", "prefiero" to "prefieres", "yo" to "tú")
    /** «mi equipo es…» dicho por Mon es «tu equipo es…». */
    fun yours(fact: String) = Regex("\\p{L}+").replace(fact) { SWAP[it.value.lowercase()] ?: it.value }
    /** El recuerdo que más se parece a lo que piden olvidar. */
    fun match(what: String, facts: List<String>): String? { val w = words(what); return facts.map { it to words(it).count(w::contains) }.filter { it.second > 0 && it.second * 2 >= w.size }.maxByOrNull { it.second }?.first }
    private fun words(t: String) = Commands.plain(t).split(" ").filter { it.length > 3 }.toSet()
    fun toJson(all: List<Talk>): String = JSONArray(all.takeLast(TALKS).map { JSONObject().put("t", it.at).put("tu", it.you).put("mon", it.mon) }).toString()
    fun fromJson(s: String?): List<Talk> = runCatching { JSONArray(s!!).let { a -> (0 until a.length()).map { i -> a.getJSONObject(i).let { Talk(it.getLong("t"), it.getString("tu"), it.getString("mon")) } } } }.getOrDefault(emptyList())
    /** Lo que acompaña a una pregunta, en pares persona/Mon. Los recuerdos van en el primer mensaje, marcados como datos. */
    fun context(facts: List<String>, talks: List<Talk>, last: Int = 6): List<Pair<String, String>> {
        val out = ArrayList<Pair<String, String>>()
        if (facts.isNotEmpty()) out.add("(Datos que te pedí recordar: ${facts.joinToString("; ").take(1500)})" to "Lo tengo en cuenta.")
        for (t in talks.filter { it.mon.isNotBlank() }.takeLast(last)) out.add(t.you.take(400) to t.mon.take(400))
        return out
    }
}
