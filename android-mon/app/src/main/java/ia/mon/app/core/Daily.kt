package ia.mon.app.core

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/** Algo que Mon hace solo: a una hora, cada día, o cuando pasa algo en el teléfono. */
data class Plan(val id: Int, val kind: Kind, val say: Boolean, val text: String, val at: Long = 0, val hour: Int = 0, val minute: Int = 0, val days: Set<Int> = emptySet()) {
    enum class Kind { ONCE, REPEAT, CHARGE, UNPLUG, HEADSET, HOME }
    /** La próxima vez que toca, en milisegundos, o null si no va por hora. Los días van de 1 (lunes) a 7. */
    fun next(now: LocalDateTime, zone: ZoneId = ZoneId.systemDefault()): Long? = when (kind) {
        Kind.ONCE -> at
        Kind.REPEAT -> (0L..7L).map { now.toLocalDate().plusDays(it).atTime(LocalTime.of(hour, minute)) }.first { it.isAfter(now) && (days.isEmpty() || it.dayOfWeek.value in days) }.atZone(zone).toInstant().toEpochMilli()
        else -> null }
    fun whenText(): String = when (kind) { Kind.ONCE -> java.text.SimpleDateFormat("EEEE d, h:mm a", java.util.Locale("es")).format(java.util.Date(at)); Kind.REPEAT -> (if (days.isEmpty()) "todos los días" else if (days == (1..5).toSet()) "de lunes a viernes" else if (days == setOf(6, 7)) "los fines de semana" else "los " + days.sorted().joinToString(" y ") { Daily.DAYS[it - 1] }) + " a las $hour:${"%02d".format(minute)}"
        Kind.CHARGE -> "al conectar el cargador"; Kind.UNPLUG -> "al quitar el cargador"; Kind.HEADSET -> "al conectar los audífonos"; Kind.HOME -> "al llegar a casa" }
}

/** Recordatorios, horarios, listas y notas: lo del día a día, sin IA. */
object Daily {
    const val MAX = 60
    val DAYS = listOf("lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo")
    sealed interface Request {
        data class New(val plan: Plan) : Request
        /** «Recuérdame comprar pan», sin decir cuándo. */
        data class NeedsTime(val text: String) : Request
        data object Plans : Request; data class Cancel(val what: String) : Request
        data class Add(val items: List<String>) : Request; data class Remove(val item: String) : Request; data object Shown : Request; data object Empty : Request
        data class Note(val text: String?) : Request; data class Notes(val about: String) : Request
        data object HomeHere : Request
    }
    private const val EVENT = "(?:llegue|llego|este|entre) a (?:mi |la )?casa|(?:conecte|conecto|ponga|pongo|enchufe) (?:el |mi )?(?:cargador|telefono a cargar|telefono)|(?:quite|quito|desconecte|desconecto) (?:el |mi )?cargador|(?:conecte|conecto|ponga|pongo) (?:los |mis )?(?:audifonos|auriculares|airpods|cascos)"
    private val NUM = "(?:\\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)"
    private val HOUR = Regex("\\b(?:a|para|desde) las? ($NUM)(?::(\\d{2})| y (media|cuarto|\\p{L}+|\\d{1,2})(?= |$))?(?: (?:de|en|por) la (mañana|tarde|noche|madrugada)| (am|pm|a m|p m))?(?= |$)")
    private val EVERY = Regex("\\b(?:todos los dias|cada dia|diario|diariamente|cada noche|cada mañana|todas las (?:noches|mañanas|tardes)|(?:entre semana|de lunes a viernes)|(?:los |cada )?fin(?:es)? de semana|(?:todos )?los (?:${DAYS.joinToString("|")}|sabados|domingos)(?:(?: y| e|,)? (?:los )?(?:${DAYS.joinToString("|")}|sabados|domingos))*|cada (?:${DAYS.joinToString("|")}))\\b")

    fun request(said: String, now: LocalDateTime = LocalDateTime.now(), id: Int = (System.nanoTime() and 0x3fffffff).toInt()): Request? {
        val t = Commands.bare(said)
        if (Regex("^(?:esta es mi casa|estoy en (?:mi )?casa|aqui es mi casa|guarda (?:esta|mi) casa)$").matches(t)) return Request.HomeHere
        if (Regex("^(?:que |cuales |cuales son )?(?:mis |los |tengo )?(?:recordatorios|automatizaciones|cosas programadas|tareas programadas|pendientes)(?: (?:tengo|hay|pendientes))?$|^que (?:tengo|hay) (?:pendiente|programado)$|^(?:dime|lee|muestra) (?:mis |los )?(?:recordatorios|automatizaciones|pendientes)$").matches(t)) return Request.Plans
        Regex("^(?:borra|quita|cancela|elimina) (?:el |la |mi )?(?:recordatorio|automatizacion|programacion|horario)(?: (?:de|para))?(?: (.+))?$").find(t)?.let { return Request.Cancel(it.groupValues[1]) }
        list(t)?.let { return it }
        if (Regex("^(?:anota|apunta|toma nota|nueva nota|escribe una nota)(?: esta idea| una idea| esto| una nota)?$").matches(t)) return Request.Note(null)
        Regex("^(?:anota|apunta|toma nota de|nueva nota|nota)(?: (?:esta idea|una idea|esto|que))? (.{3,1500})$").find(t)?.let { return Request.Note(raw(said, it.groupValues[1])) }
        Regex("^(?:lee|dime|muestra|muestrame|leeme|cuales son|que dicen) (?:mis |las )?(?:notas|ideas)(?: (?:de|sobre) (.+))?$").find(t)?.let { return Request.Notes(it.groupValues[1]) }
        return plan(t, said, now, id)
    }
    /** Lo mismo que se dijo, con sus tildes, si se encuentra tal cual. */
    private fun raw(said: String, clean: String): String { val w = said.trim().split(Regex("\\s+")); val n = clean.split(" ").size; return w.takeLast(n).joinToString(" ").takeIf { Commands.plain(it) == clean } ?: clean }

    private fun plan(t: String, said: String, now: LocalDateTime, id: Int): Request? {
        val remind = Regex("^(?:recuerdame|recordarme|hazme acordar|avisame|acuerdame)(?: que| de)? ").find(t); val body = if (remind != null) t.substring(remind.range.last + 1) else t
        // Cuando pase algo.
        (Regex("^(?:cuando|al|cada vez que) (?:yo )?($EVENT|llegar a (?:mi )?casa|conectar (?:el cargador|los audifonos)|quitar el cargador) (.+)$").find(body)?.let { it.groupValues[1] to it.groupValues[2] }
            ?: Regex("^(.+?) (?:cuando|al|cada vez que) (?:yo )?($EVENT|llegar a (?:mi )?casa|conectar (?:el cargador|los audifonos)|quitar el cargador)$").find(body)?.let { it.groupValues[2] to it.groupValues[1] })?.let { (e, what) ->
            val again = Regex("^(?:recuerdame|avisame)(?: que| de)? ").find(what); val kind = when { e.contains("casa") -> Plan.Kind.HOME; e.startsWith("qui") || e.startsWith("desc") -> Plan.Kind.UNPLUG; e.contains("carg") || e.contains("telefono") -> Plan.Kind.CHARGE; else -> Plan.Kind.HEADSET }
            return Request.New(Plan(id, kind, remind != null || again != null, if (again != null) what.substring(again.range.last + 1) else what)) }
        // En un rato.
        Regex("\\b(?:en|dentro de) (\\p{L}+|\\d+|media)(?: (minutos?|horas?|dias?|hora))(?= |$)").find(body)?.let { m ->
            val n = if (m.groupValues[1] == "media") 30 else Commands.number(m.groupValues[1]) ?: return@let; val what = rest(body, m.range); if (what.isEmpty() || (remind == null && Understand.command(what) == null && Understand.several(what) == null)) return@let
            val at = if (m.groupValues[1] == "media") now.plusMinutes(30) else when (m.groupValues[2][0]) { 'm' -> now.plusMinutes(n.toLong()); 'h' -> now.plusHours(n.toLong()); else -> now.plusDays(n.toLong()) }
            return Request.New(Plan(id, Plan.Kind.ONCE, remind != null, what, at.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli())) }
        val h = HOUR.find(body); val every = EVERY.find(body)
        if (h == null) return if (remind != null && body.length > 2) Request.NeedsTime(body) else null
        var hour = Commands.number(h.groupValues[1]) ?: return null; val x = h.groupValues[3]; val min = if (h.groupValues[2].isNotEmpty()) h.groupValues[2].toInt() else when (x) { "" -> 0; "media" -> 30; "cuarto" -> 15; else -> Commands.number(x) ?: return null }
        if (hour > 23 || min > 59) return null; val part = h.groupValues[4]; val ap = h.groupValues[5]; val night = body.contains(Regex("\\b(?:esta noche|cada noche|todas las noches)\\b"))
        val pm = part == "tarde" || part == "noche" || ap.startsWith("p") || night; val am = part == "mañana" || part == "madrugada" || ap.startsWith("a") || body.contains(Regex("cada mañana|todas las mañanas"))
        if (pm && hour in 1..11) hour += 12; if (am && hour == 12) hour = 0; if (part == "noche" && hour == 12) hour = 0
        var what = body.replaceRange(h.range, " "); if (every != null) what = what.replace(EVERY, " ")
        val day = Regex("\\b(?:pasado mañana|mañana|hoy|esta noche|esta tarde|(?:el |este )?(?:proximo )?(${DAYS.joinToString("|")}))\\b").find(what); if (every == null && day != null) what = what.replaceRange(day.range, " ") else what = what.replace(Regex("\\besta noche\\b"), " ")
        what = what.replace(Regex("\\s+"), " ").trim().replace(Regex("^(?:que|de|y) | (?:y|que|de)$"), "").trim(); if (what.length < 2) return if (remind != null) null else null
        // «Pon una alarma a las 7» ya tiene su orden, y una pregunta con hora no es un horario.
        if (remind == null && (Regex("alarma|despiertame|despertador|temporizador").containsMatchIn(what) || (Understand.command(what) == null && Understand.several(what) == null && every == null) || Regex("^(?:que|quien|como|cual|por que|cuando)\\b").containsMatchIn(what))) return null
        val clear = pm || am || hour > 12 || hour == 0
        if (every != null) { val e = every.value; val days = when { e.contains("lunes a viernes") || e.contains("entre semana") -> (1..5).toSet(); e.contains("fin") -> setOf(6, 7); else -> DAYS.indices.filter { e.contains(DAYS[it]) }.map { it + 1 }.toSet() }; return Request.New(Plan(id, Plan.Kind.REPEAT, remind != null, what, 0, if (!clear && hour in 1..6) hour + 12 else hour, min, days)) }
        var at = now.toLocalDate().atTime(hour, min); val d = day?.value.orEmpty()
        val shift = when { d.startsWith("pasado") -> 2L; d == "mañana" -> 1L; day != null && day.groupValues[1].isNotEmpty() -> ((DAYS.indexOf(day.groupValues[1]) + 1 - now.dayOfWeek.value + 7) % 7).let { if (it == 0) 7L else it.toLong() }; else -> 0L }
        at = at.plusDays(shift); if (!clear && shift > 0 && hour in 1..6) at = at.plusHours(12)
        // «a las 5» sin decir de la tarde es la próxima vez que sean las 5.
        if (shift == 0L && !at.isAfter(now)) at = if (!clear && at.plusHours(12).isAfter(now) && hour <= 12) at.plusHours(12) else at.plusDays(1)
        return Request.New(Plan(id, Plan.Kind.ONCE, remind != null, what, at.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()))
    }
    private fun rest(t: String, r: IntRange) = t.replaceRange(r, " ").replace(Regex("\\s+"), " ").trim().replace(Regex("^(?:que|de) "), "")
    private const val LIST = "(?:la |mi )?lista(?: (?:de|del) (?:la |las )?(?:compras?|super|supermercado|mandado|pulperia))?"
    private fun list(t: String): Request? {
        Regex("^(?:agrega|agregar|añade|añadir|pon|apunta|anota|mete|suma) (.{2,300}) (?:a|en) $LIST$").find(t)?.let { return Request.Add(it.groupValues[1].split(Regex(" y |, ")).map { x -> x.trim() }.filter { x -> x.isNotEmpty() }) }
        Regex("^(?:quita|borra|elimina|tacha|saca|ya compre) (?:el |la |los |las )?(.{2,60}?)(?: de $LIST)$").find(t)?.let { return Request.Remove(it.groupValues[1]) }
        if (Regex("^(?:que (?:hay|tengo) en|lee|leeme|dime|muestra|muestrame|cual es) $LIST$|^que tengo que comprar$|^lista de (?:la )?compras?$").matches(t)) return Request.Shown
        return if (Regex("^(?:borra|vacia|limpia) $LIST$").matches(t)) Request.Empty else null
    }
    fun toJson(all: List<Plan>): String = JSONArray(all.map { JSONObject().put("id", it.id).put("k", it.kind.name).put("s", it.say).put("t", it.text).put("a", it.at).put("h", it.hour).put("m", it.minute).put("d", JSONArray(it.days.toList())) }).toString()
    fun fromJson(s: String?): List<Plan> = runCatching { JSONArray(s!!).let { a -> (0 until a.length()).map { i -> a.getJSONObject(i).let { o -> Plan(o.getInt("id"), Plan.Kind.valueOf(o.getString("k")), o.getBoolean("s"), o.getString("t"), o.getLong("a"), o.getInt("h"), o.getInt("m"), o.getJSONArray("d").let { d -> (0 until d.length()).map(d::getInt).toSet() }) } } } }.getOrDefault(emptyList())
}

/** Modos y servicios que se piden con una frase fija. */
object Modes {
    enum class Ask { WHO_WROTE, REPLY, WHERE_ARE_YOU, SONG, TRANSLATE, SAFE_ON, SAFE_OFF, GAME_ON, GAME_OFF, MEETING_ON, WEATHER, NEWS, AGENDA, SUMMARY, RESULT }
    /** @return el pedido y lo que lo acompaña (la ciudad, el idioma, el equipo, a quién). */
    fun request(said: String): Pair<Ask, String>? {
        val t = Commands.bare(said)
        fun m(r: String) = Regex("^(?:$r)$").find(t)
        fun g(x: MatchResult) = x.groupValues.drop(1).firstOrNull { it.isNotEmpty() }.orEmpty()
        m("(?:quien me (?:escribio|ha escrito|hablo)|(?:que|cuales) (?:mensajes|notificaciones) tengo|(?:lee|leeme|dime) (?:mis |las |los )?(?:notificaciones|mensajes)|tengo mensajes(?: nuevos)?)")?.let { return Ask.WHO_WROTE to "" }
        m("(?:responde|respondele|contesta|contestale)(?: a)? ?(.*)")?.let { return Ask.REPLY to g(it) }
        m("(?:donde estas|donde esta mi (?:telefono|celular)|busca mi (?:telefono|celular)|encuentra mi (?:telefono|celular)|suena)")?.let { return Ask.WHERE_ARE_YOU to "" }
        m("(?:que cancion es(?: esta| esa)?|que (?:esta sonando|suena)|como se llama (?:esta|esa) cancion|reconoce (?:esta|la) cancion)")?.let { return Ask.SONG to "" }
        m("(?:modo traductor|traductor|traduce la conversacion|se mi traductor|activa el traductor)(?: (?:de|a|al|en|con) ?(\\p{L}+))?")?.let { return Ask.TRANSLATE to g(it).ifEmpty { "ingles" } }
        m("(?:activa|activar|pon|enciende) (?:la |el modo |modo )?seguridad|modo seguridad")?.let { return Ask.SAFE_ON to "" }
        m("(?:todo en orden|todo esta en orden|desactiva (?:la |el modo )?seguridad|quita la seguridad)")?.let { return Ask.SAFE_OFF to "" }
        m("(?:(?:activa|pon|abre) (?:el )?)?modo (?:gaming|gamin|geimin|gaiming|juego|juegos|gamer)")?.let { return Ask.GAME_ON to "" }
        m("(?:quita|cierra|desactiva|apaga|sal del|salir del) (?:el )?modo (?:gaming|gamin|geimin|gaiming|juego|juegos|gamer)")?.let { return Ask.GAME_OFF to "" }
        m("(?:modo (?:presentacion|reunion|clase)|toma nota de (?:la|esta) (?:reunion|clase|presentacion)|graba (?:la|esta) (?:reunion|clase|presentacion))")?.let { return Ask.MEETING_ON to "" }
        m("(?:(?:como (?:esta|va a estar)|que tal|cual es|dime|que) (?:el )?(?:clima|tiempo|temperatura)(?: (?:hace|hay|hara))?|va a llover|(?:el )?clima|hace (?:frio|calor)|que temperatura hace)(?: (?:hoy|ahora|mañana))?(?: en (.{2,50}?))?(?: (?:hoy|ahora|mañana))?")?.let { return Ask.WEATHER to g(it) }
        m("(?:(?:dame|dime|lee|leeme|cuales son|que) (?:las |hay de )?noticias|noticias)(?: (?:de|del|sobre)(?: hoy)? ?(.{2,60})?)?(?: de hoy)?")?.let { return Ask.NEWS to g(it).removePrefix("hoy").trim() }
        m("(?:como (?:va|quedo|esta|le fue (?:a|al))|(?:que |cual fue el )?resultado (?:de|del)|gano) (?:el |la |los )?(saprissa|alajuelense|la liga|la liga deportiva alajuelense|heredia(?:no)?|cartagines|la sele(?:ccion)?|sele(?:ccion)?|barcelona|barca|real madrid|partido.*|.{3,40}(?: vs | contra | en el partido).*)(?: hoy| ayer)?")?.let { return Ask.RESULT to g(it) }
        m("(?:que tengo (?:hoy|mañana|en (?:el |mi )?calendario|en (?:la |mi )?agenda)|(?:lee|dime|muestra) (?:mi |el )?(?:agenda|calendario))(?: (hoy|mañana))?")?.let { return Ask.AGENDA to if (t.contains("mañana")) "mañana" else "" }
        m("(?:resume|resumeme|resumen de|de que trata|explicame) (?:lo que (?:hay|tengo|dice|sale) (?:en )?(?:la )?pantalla|(?:la |esta )?pantalla|(?:este|esta|el|la) (?:articulo|pagina|texto|pdf|documento|noticia)|esto)")?.let { return Ask.SUMMARY to "" }
        return null
    }
    val LANGS = mapOf("ingles" to "en-US", "frances" to "fr-FR", "portugues" to "pt-BR", "italiano" to "it-IT", "aleman" to "de-DE", "japones" to "ja-JP", "chino" to "zh-CN", "coreano" to "ko-KR")
}
