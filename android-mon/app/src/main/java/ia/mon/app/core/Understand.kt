package ia.mon.app.core

import org.json.JSONArray

/** Entiende lo que se quiso decir aunque el dictado haya escrito mal una palabra: «base el volumen» es «baja el volumen». */
object Understand {
    /** Palabras de las órdenes y cómo las escribe a veces el dictado. */
    private val HEARD = mapOf(
        "baja" to "base vaja paja bajo baje bajan bache vaca basa pasa bajar baga bajas ha va", "sube" to "suv nube suba subo suben subes sub cube zube su", "apaga" to "paga apague apago apagar haga apagas apagan traga aplaga", "enciende" to "entiende enciendo encienda enciendes ciende asiende prende aprende atiende",
        "pon" to "bon por pan pom don con ponga pone", "abre" to "habre abra abren habra sobre cabre", "volumen" to "volume bolumen volumenes boluma resumen", "tele" to "tela teles telle dele kele", "linterna" to "interna linternas eterna externa", "flash" to "flas flaz flax plash flah flat clash flasg", "pausa" to "causa pausas pauso gausa",
        "silencio" to "silencia silencios", "canal" to "canales final", "bloquea" to "bloque bloqueo bloquear", "telefono" to "telefonos", "pantalla" to "pantallas", "musica" to "musicas", "siguiente" to "siguientes", "netflix" to "netflis neflix neflis", "alarma" to "arma alarmas", "brillo" to "brillos grillo",
    ).flatMap { (w, l) -> l.split(" ").map { it to w } }.groupBy({ it.first }, { it.second })
    private val GOOD = HEARD.values.flatten().toSet() + "el la los las de del en al a mi un una y mas cancion captura inicio atras temporizador minutos wifi bluetooth hora bateria".split(" ")

    /** La orden, tal cual o con una o dos palabras corregidas. Lo que llama, apaga el teléfono, abre o busca algo con nombre no se adivina. */
    fun command(raw: String, tvRecent: Boolean = false): Command? {
        Commands.parse(raw, tvRecent)?.let { return it }
        val w = Commands.bare(raw).split(" "); if (w.size !in 1..9) return null
        val options = w.map { x -> if (x in GOOD) emptyList() else HEARD[x] ?: if (x.length >= 5) GOOD.filter { it.length >= 5 && Commands.distance(sound(x), sound(it)) <= 1 } else emptyList() }
        val spots = w.indices.filter { options[it].isNotEmpty() }.take(4); if (spots.isEmpty()) return null
        fun tryWith(changes: Map<Int, String>): Command? = Commands.parse(w.mapIndexed { i, x -> changes[i] ?: x }.joinToString(" "), tvRecent)?.takeIf(::safe)
        for (i in spots) for (o in options[i]) tryWith(mapOf(i to o))?.let { return it }
        for (i in spots) for (j in spots) if (i < j) for (a in options[i]) for (b in options[j]) tryWith(mapOf(i to a, j to b))?.let { return it }
        return null
    }
    /** «Prende el flash y sube el volumen»: varias órdenes claras en una frase, para hacerlas seguidas sin la IA. Null si alguna no se entiende. */
    fun several(raw: String): List<String>? = clear(Routines.split(WakePhrase.strip(raw))) ?: clear(WakePhrase.strip(raw).split(Regex(",\\s*(?:y\\s+)?|\\s+y\\s+")))
    private fun clear(parts: List<String>) = parts.takeIf { p -> p.size in 2..6 && p.all { x -> Modes.request(x) != null || command(x).let { it != null && it !is Command.Stop && it !is Command.Mode && it !is Command.Sum } } }
    private fun safe(k: Command) = k !is Command.Call && k !is Command.OpenApp && k !is Command.Power && k !is Command.TvText && k !is Command.Search && k !is Command.Go && k !is Command.Watch && k !is Command.Sum && k != Command.Stop
    /** Una palabra escrita como suena: v=b, z=s, ll=y, sin h. */
    fun sound(t: String) = t.replace("qu", "k").replace(Regex("c(?=[ei])"), "s").replace("c", "k").replace('z', 's').replace('v', 'b').replace("ll", "y").replace("h", "").replace(Regex("g(?=[ei])"), "j")

    /** Lo que el segundo oído puede entender: solo palabras de órdenes. */
    val GRAMMAR: String = JSONArray((listOf("baja el volumen", "sube el volumen", "baja el volumen de la tele", "sube el volumen de la tele", "apaga la tele", "enciende la tele", "prende la tele", "prende la linterna", "apaga la linterna", "enciende la linterna", "enciende el flash", "apaga el flash", "prende el flash", "bloquea el teléfono", "pausa la música", "siguiente canción", "qué hora es", "cuánta batería tengo", "pon la tele en silencio", "toma una captura", "enciende el flash de mi teléfono", "apaga el flash de mi teléfono") +
        ("sube baja apaga enciende prende pon quita activa desactiva pausa abre bloquea reproduce siguiente anterior canción música el la de del mi en al a un una y más poco por ciento volumen tele televisión teléfono celular pantalla linterna flash wifi bluetooth silencio canal alarma temporizador minutos segundos hora horas las media cuarto mañana tarde noche inicio atrás captura notificaciones brillo batería netflix youtube spotify whatsapp modo avión datos " +
            "uno dos tres cuatro cinco seis siete ocho nueve diez once doce quince veinte veinticinco treinta cuarenta cincuenta sesenta setenta ochenta noventa cien").split(" ")).distinct() + "[unk]").toString()

    /** Junta los dos oídos: manda el que oye de todo; el de órdenes solo corrige si suena parecido y la orden tiene sentido completo. */
    fun pick(free: String, orders: String): String {
        if (Commands.parse(free) != null || orders.isBlank() || orders.contains("[unk]") || orders.trim().split(" ").size < 2) return free
        val k = Commands.parse(orders) ?: return free; if (!safe(k)) return free
        val a = sound(Commands.bare(free)).replace(" ", ""); val b = sound(Commands.bare(orders)).replace(" ", ""); return if (a.isEmpty() || Commands.distance(a, b) <= maxOf(a.length, b.length) * 0.45) orders else free
    }
}
