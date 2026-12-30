package ia.mon.app.core

import java.text.Normalizer

/** Lo que Mon hace sin internet y sin gastar mensajes. Lo que no está aquí va a la IA. */
sealed interface Command {
    data class TvKey(val key: String, val times: Int, val say: String) : Command
    data class TvApp(val app: String) : Command
    data class TvChannel(val number: String) : Command
    data class TvPower(val on: Boolean) : Command
    data class TvText(val text: String) : Command
    data class OpenApp(val name: String) : Command
    data class Alarm(val hour: Int, val minute: Int) : Command
    data class Timer(val seconds: Int) : Command
    data class Volume(val delta: Int = 0, val percent: Int? = null) : Command
    data class Torch(val on: Boolean) : Command
    enum class Media : Command { PLAY, PAUSE, NEXT, PREVIOUS }
    enum class Nav : Command { BACK, HOME, RECENTS, NOTIFICATIONS, LOCK, SCREENSHOT }
    data class Call(val who: String) : Command
    enum class Ask : Command { TIME, DATE, BATTERY, HELP }
    /** Buscar algo dentro de una app: youtube, google, spotify, maps o play store. */
    data class Search(val app: String, val query: String) : Command
    data class Go(val place: String) : Command
    enum class Panel : Command { WIFI, BLUETOOTH, SCREEN, SOUND, BATTERY, ALL }
    data object Stop : Command
    /** Poner algo dentro de una app: «pon Thunderbolts de Netflix». */
    data class Watch(val app: String, val title: String, val tv: Boolean = false) : Command
    /** Un interruptor de los ajustes rápidos: wifi, datos, modo avión… */
    data class Tile(val name: String, val on: Boolean) : Command
    /** Una cuenta ya resuelta por la calculadora. */
    data class Sum(val answer: String) : Command
    /** Activo: escucha sin que lo llamen. Pasivo: solo atiende si lo llaman. */
    data class Mode(val active: Boolean) : Command
    data class Speak(val jarvis: Boolean) : Command
    data class Power(val restart: Boolean) : Command
}

object Commands {
    /** Minúsculas, sin tildes ni signos. La ñ se conserva. */
    fun plain(s: String): String = Normalizer.normalize(s.lowercase().replace("ñ", "\u0001"), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace("\u0001", "ñ").replace(Regex("[^\\p{L}\\p{N}: ]"), " ").replace(Regex("\\s+"), " ").trim()

    private val UNITS = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve".split(" ")
    private val TENS = mapOf("treinta" to 30, "cuarenta" to 40, "cincuenta" to 50, "sesenta" to 60, "setenta" to 70, "ochenta" to 80, "noventa" to 90)
    private val NUM = "(?:\\d+|(?:" + TENS.keys.joinToString("|") + ")(?: y (?:un|una|" + UNITS.subList(1, 10).joinToString("|") + "))?|cien|un|una|" + UNITS.sortedByDescending { it.length }.joinToString("|") + ")"
    fun number(s: String): Int? {
        val t = s.trim(); t.toIntOrNull()?.let { return it }
        if (t == "un" || t == "una") return 1; if (t == "cien") return 100
        val i = UNITS.indexOf(t); if (i >= 0) return i
        val p = t.split(" y "); val ten = TENS[p[0]] ?: return null
        return if (p.size == 1) ten else ten + (number(p[1]) ?: return null)
    }
    private val TV = Regex("\\b(?:(?:en|de|a|por) )?(?:la |el |mi )?(?:tele|television|televisor|tv|smart tv)\\b")
    private val POLITE = Regex("^(?:por favor |oye |mon |puedes |podrias |me puedes |quiero que |necesito que )+|(?: por favor| porfa| gracias)+$")
    private val INFINITIVE = mapOf("abrir" to "abre", "poner" to "pon", "ponerme" to "pon", "ponme" to "pon", "subir" to "sube", "bajar" to "baja", "subele" to "sube", "bajale" to "baja", "apagar" to "apaga", "encender" to "enciende", "prende" to "enciende", "prender" to "enciende", "llamar" to "llama", "cambiar" to "cambia", "pausar" to "pausa", "quitar" to "quita", "abreme" to "abre", "escribir" to "escribe", "buscar" to "busca", "buscame" to "busca", "llevarme" to "llevame",
        "apagame" to "apaga", "prendeme" to "enciende", "enciendeme" to "enciende", "apagues" to "apaga", "enciendas" to "enciende", "prendas" to "enciende", "abras" to "abre", "pongas" to "pon", "subas" to "sube", "bajes" to "baja", "llames" to "llama", "pauses" to "pausa", "silencies" to "silencia", "bajalo" to "baja", "subelo" to "sube", "prendo" to "enciende", "prendan" to "enciende", "dale" to "dale", "miremos" to "pon", "veamos" to "pon", "ponte" to "pon", "colocar" to "pon", "coloca" to "pon", "prendela" to "enciendela", "prendelo" to "enciendela")
    /** La orden limpia: sin la llamada, tildes, signos ni cortesías. */
    fun bare(raw: String): String { var t = plain(WakePhrase.strip(raw)); var before: String; do { before = t; t = t.replace(POLITE, "").trim() } while (t != before); return t }
    /** Teclas del control Samsung por como se piden. */
    private val KEYS = listOf(
        Regex("^(?:arriba|flecha arriba)$") to ("KEY_UP" to "Arriba"), Regex("^(?:abajo|flecha abajo)$") to ("KEY_DOWN" to "Abajo"),
        Regex("^(?:a la )?izquierda$") to ("KEY_LEFT" to "Izquierda"), Regex("^(?:a la )?derecha$") to ("KEY_RIGHT" to "Derecha"),
        Regex("^(?:ok|okey|enter|entra|entrar|selecciona|seleccionar|aceptar|acepta)$") to ("KEY_ENTER" to "Listo"),
        Regex("^(?:atras|vuelve|regresa|volver|regresar|ve atras|vuelve atras)$") to ("KEY_RETURN" to "Atrás"),
        Regex("^(?:inicio|ve al inicio|pantalla de inicio|home|menu principal)$") to ("KEY_HOME" to "Inicio"),
        Regex("^(?:menu|abre el menu|ajustes|abre los ajustes)$") to ("KEY_MENU" to "Menú"),
        Regex("^(?:pausa|pausala|pon pausa|para el video|pausa (?:el video|la pelicula|la serie))$") to ("KEY_PAUSE" to "En pausa"),
        Regex("^(?:play|dale play|reproduce|sigue|continua|quita la pausa|pon play)$") to ("KEY_PLAY" to "Sigue"),
        Regex("^(?:adelanta|adelantar|avanza)$") to ("KEY_FF" to "Adelanto"), Regex("^(?:retrocede|atrasa|rebobina)$") to ("KEY_REWIND" to "Retrocedo"),
        Regex("^(?:(?:pon(?:la|le|lo)? )?(?:en )?silencio|quitale el volumen|silencia|silenciala|mute|quita el sonido|quitale el sonido|pon el sonido|quita el silencio|quita el volumen)$") to ("KEY_MUTE" to "Listo, cambié el silencio"),
        Regex("^(?:sube (?:el |de )?canal|siguiente canal|canal siguiente|sube de canal|cambia (?:el|de) canal)$") to ("KEY_CHUP" to "Siguiente canal"),
        Regex("^(?:baja (?:el |de )?canal|canal anterior|baja de canal)$") to ("KEY_CHDOWN" to "Canal anterior"),
        Regex("^(?:cambia (?:la )?(?:entrada|fuente)|abre las (?:entradas|fuentes)|fuente|entrada)$") to ("KEY_SOURCE" to "Aquí están las entradas"))
    private val TV_APPS = listOf("netflix", "youtube", "prime video", "disney plus", "disney", "spotify", "max", "hbo max", "apple tv")
    private val VOL = Regex("^(sube|baja|aumenta|reduce)(?: (?:mas|un poco|poquito|un poquito))?(?: (?:el|al))?(?: (?:volumen|sonido))?(?: (?:a la|a el|al))?(?: (?:en )?($NUM)(?: puntos| veces| niveles)?)?(?: (?:mas|un poco|un poquito))?$")

    fun mentionsTv(text: String) = TV.containsMatchIn(plain(text))

    /** @param tvRecent hace poco se habló de la tele: «sube el volumen» o «pausa» siguen siendo para ella. */
    fun parse(raw: String, tvRecent: Boolean = false): Command? {
        var t = bare(raw)
        if (t.isEmpty()) return null
        Calc.answer(raw)?.let { return Command.Sum(it) }
        t = t.split(" ").let { w -> (listOf(INFINITIVE[w[0]] ?: w[0]) + w.drop(1)).joinToString(" ") }
        t = t.replace(Regex("^(apaga|enciende|pausa|silencia) (?:la tela|la teli|la telle|tele|latele)$"), "$1 la tele") // así lo oye a veces el dictado
        if (Regex("^(?:mon |mont |monte )?(?:modo )?(?:activo|activa|activate|activado|escucha siempre|sigue escuchando|quedate escuchando|no dejes de escuchar)$").matches(t)) return Command.Mode(true)
        if (Regex("^(?:mon |mont |monte )?(?:modo )?(?:pasivo|pasiva|pasivate|deja de escuchar|deja de escucharme|ya no escuches|no escuches mas|duermete|descansa)$").matches(t)) return Command.Mode(false)
        if (Regex("^(?:modo |activa (?:el modo |a )?|se |habla como |actua como |conviertete en |cambia a )(?:jarvis|yarvis|jarbis)$").matches(t)) return Command.Speak(true)
        if (Regex("^(?:modo |vuelve a ser |se |habla como |actua como |conviertete en |cambia a )(?:mon|mon ia)$").matches(t)) return Command.Speak(false)
        if (Regex("^(?:para|callate|silencio|cancela|cancelar|detente|olvidalo|nada|ya no|adios|chao)$").matches(t) && !(tvRecent && t == "silencio")) return Command.Stop
        WATCH_IN.find(t)?.let { m -> title(m.groupValues[1], m.groupValues[2], m.groupValues[3])?.let { return it } }
        // Dos órdenes en una («abre YouTube y busca gatos») las resuelve la IA paso a paso.
        if (Regex(" (?:y|e) (?:luego |despues )?(?:busca|pon|abre|escribe|manda|envia|toca|dile|reproduce|sube|baja|apaga|enciende|llama|entra|ve|dime|cierra|quita|activa|desactiva|cambia|borra|mira|lee|dale|sigue|crea|comparte|responde|contesta)(?:le|lo|la|me)?\\b").containsMatchIn(t)) return null
        val tv = TV.containsMatchIn(t)
        watch(t)?.let { return it }
        if (tv) { val r = t.replace(TV, " ").replace(Regex("\\s+"), " ").trim(); return tv(r, true) }
        if (tvRecent) tv(t, false)?.let { return it }
        return phone(t)
    }

    private fun tv(t: String, sure: Boolean): Command? {
        if (sure && Regex("^(?:enciende|conecta)$").matches(t)) return Command.TvPower(true)
        if (sure && Regex("^(?:apaga|desconecta)$").matches(t)) return Command.TvPower(false)
        if (Regex("^(?:apagala|apagalo)$").matches(t)) return Command.TvPower(false)
        if (Regex("^enciendela$").matches(t)) return Command.TvPower(true)
        VOL.find(t)?.takeIf { it.value == t }?.let { m ->
            val up = m.groupValues[1] in setOf("sube", "aumenta"); val n = number(m.groupValues[2])?.coerceIn(1, 30) ?: 3
            return Command.TvKey(if (up) "KEY_VOLUP" else "KEY_VOLDOWN", n, if (up) "Subo el volumen de la tele" else "Bajo el volumen de la tele")
        }
        Regex("^(?:pon|cambia|ve|pasa)?(?: ?(?:el|al|a|en el))? ?canal ($NUM(?: $NUM)*)$").find(t)?.let { m ->
            val whole = number(m.groupValues[1])?.toString() ?: m.groupValues[1].split(" ").map { number(it) ?: return null }.joinToString("")
            return if (whole.length in 1..4) Command.TvChannel(whole) else null
        }
        Regex("^(?:pon|cambia|ve|pasa)?(?: ?(?:el|al|a|en el))? ?(?:hdmi|h d m i)(?: ($NUM))?$").find(t)?.let { m ->
            val n = number(m.groupValues[1]); return if (n != null && n in 1..4) Command.TvKey("KEY_HDMI$n", 1, "HDMI $n") else Command.TvKey("KEY_HDMI", 1, "HDMI")
        }
        for ((r, k) in KEYS) if (r.matches(t)) return Command.TvKey(k.first, 1, k.second)
        Regex("^(arriba|abajo|izquierda|derecha) ($NUM)(?: veces)?$").find(t)?.let { m ->
            val k = mapOf("arriba" to "KEY_UP", "abajo" to "KEY_DOWN", "izquierda" to "KEY_LEFT", "derecha" to "KEY_RIGHT")[m.groupValues[1]]!!
            return Command.TvKey(k, number(m.groupValues[2])?.coerceIn(1, 20) ?: 1, "Listo")
        }
        if (sure) {
            Regex("^(?:abre|pon|entra a|entra en|quiero ver) (.+)$").find(t)?.let { m -> val a = m.groupValues[1]; TV_APPS.firstOrNull { it == a }?.let { return Command.TvApp(it) } }
            Regex("^escribe (.{1,80})$").find(t)?.let { return Command.TvText(it.groupValues[1]) }
        }
        return null
    }

    private const val STREAM = "netflix|disney plus|disney|prime video|amazon prime|prime|hbo max|max|hbo|crunchyroll|vix|paramount plus|paramount|apple tv|pluto tv|tubi|youtube|you tube|spotify|youtube music"
    private val WATCH = Regex("^(?:pon|reproduce|quiero ver|quiero oir|quiero escuchar|ver|mira|vamos a ver|busca y pon|dale play a) (?:la pelicula |la serie |el video |la cancion |el anime |la musica )?(?:de )?(.{2,80}?) (?:en|de|por|desde) (?:el |la )?(?:app de )?($STREAM)((?: (?:en|de|a) (?:la |el |mi )?(?:tele|television|televisor|tv|smart tv))?)$")
    private val WATCH_IN = Regex("^(?:pon|abre|entra a|entra en|en) ($STREAM) y (?:pon|reproduce|busca y pon|ponme) (?:la pelicula |la serie |el video |la cancion )?(.{2,80}?)((?: en (?:la |el |mi )?(?:tele|television|televisor|tv))?)$")
    private val NAMES = mapOf("disney" to "disney plus", "prime" to "prime video", "amazon prime" to "prime video", "max" to "hbo max", "hbo" to "hbo max", "you tube" to "youtube", "paramount" to "paramount plus")
    private fun watch(t: String): Command? {
        val m = WATCH.find(t) ?: return null; return title(m.groupValues[2], m.groupValues[1], m.groupValues[3])
    }
    private fun title(app: String, title: String, tv: String): Command? {
        // Un capítulo concreto, «el primer video» o algo relativo pide pensar.
        if (Regex("\\b(?:capitulo|episodio|temporada|primer|primera|segundo|segunda|ultimo|ultima|algo|cualquier|recomend\\w*|volumen|que|quien)\\b").containsMatchIn(title)) return null
        return Command.Watch(NAMES[app] ?: app, title, tv.isNotEmpty())
    }

    private val APPS = mapOf("youtube" to "youtube", "google" to "google", "internet" to "google", "spotify" to "spotify", "maps" to "maps", "google maps" to "maps", "el mapa" to "maps", "la play store" to "play store", "play store" to "play store")
    private val WHERE = APPS.keys.sortedByDescending { it.length }.joinToString("|")
    private val SEARCH = Regex("^(?:busca|pon|reproduce|quiero ver|quiero oir|quiero escuchar) (.{2,120}) en ($WHERE)$")
    private val SEARCH_IN = Regex("^busca en ($WHERE) (.{2,120})$")
    private fun phone(t: String): Command? {
        VOL.find(t)?.takeIf { it.value == t && Regex("volumen|sonido").containsMatchIn(t) }?.let { m ->
            val up = m.groupValues[1] in setOf("sube", "aumenta"); val n = number(m.groupValues[2])
            return if (n != null && Regex("(?:al|a el) ").containsMatchIn(t) && n in 0..100) Command.Volume(percent = n) else Command.Volume(delta = (n ?: 2).coerceIn(1, 15) * if (up) 1 else -1)
        }
        Regex("^pon (?:el )?volumen al? ($NUM)(?: por ciento)?$").find(t)?.let { m -> return number(m.groupValues[1])?.takeIf { it in 0..100 }?.let { Command.Volume(percent = it) } }
        if (Regex("^(?:pon el volumen al maximo|volumen al maximo)$").matches(t)) return Command.Volume(percent = 100)
        if (Regex("^(?:quita el volumen|silencia (?:el telefono|el celular)|quita el sonido)$").matches(t)) return Command.Volume(percent = 0)
        if (Regex("^apaga (?:el |mi |este )?(?:telefono|celular|movil|cel)$").matches(t)) return Command.Power(false)
        if (Regex("^(?:reinicia|reiniciar) (?:el |mi |este )?(?:telefono|celular|movil|cel)$").matches(t)) return Command.Power(true)
        Regex("^(enciende|apaga|quita|activa|desactiva|pon|saca) (?:el |la |mi |un )?(?:linterna|lampara|flash|foco|luz(?= d)|flashlight)(?: (?:de |del )?(?:el |la |mi )?(?:flash|linterna|camara))?(?: (?:de |del |en |a )?(?:el |la |mi |este )?(?:telefono|celular|movil|cel|camara))?$").find(t)?.let { return Command.Torch(it.groupValues[1] in setOf("enciende", "activa", "pon")) }
        if (Regex("^(?:alumbra|alumbrame|dame luz)$").matches(t)) return Command.Torch(true)
        Regex("^(sube|baja)(?: (?:un poco|un poquito|mas|mucho|le|al volumen))?$").find(t)?.let { return Command.Volume(delta = (if (t.endsWith("mucho")) 5 else 2) * if (it.groupValues[1] == "sube") 1 else -1) }
        Regex("^(enciende|activa|pon|apaga|desactiva|quita) (?:el |la |los |las )?(wifi|wi fi|bluetooth|datos(?: moviles)?|modo avion|no molestar|modo no molestar|ahorro de bateria|modo ahorro|rotacion(?: automatica)?|ubicacion|gps|modo oscuro|punto de acceso|hotspot)$").find(t)?.let { return Command.Tile(it.groupValues[2], it.groupValues[1] in setOf("enciende", "activa", "pon")) }
        when {
            Regex("^(?:pausa|pausa (?:la musica|el video|la cancion)|para la musica|quita la musica)$").matches(t) -> return Command.Media.PAUSE
            Regex("^(?:play|reproduce|sigue la musica|continua la musica|reproduce la musica)$").matches(t) -> return Command.Media.PLAY
            Regex("^(?:siguiente(?: cancion)?|pasa la cancion|cambia la cancion|otra cancion)$").matches(t) -> return Command.Media.NEXT
            Regex("^(?:cancion anterior|la cancion anterior|anterior)$").matches(t) -> return Command.Media.PREVIOUS
            Regex("^(?:atras|ve atras|vuelve|vuelve atras|regresa)$").matches(t) -> return Command.Nav.BACK
            Regex("^(?:inicio|ve al inicio|pantalla de inicio|vete al inicio|minimiza)$").matches(t) -> return Command.Nav.HOME
            Regex("^(?:apps recientes|aplicaciones recientes|abre las recientes|recientes)$").matches(t) -> return Command.Nav.RECENTS
            Regex("^(?:abre|muestra|baja|muestrame) (?:las |mis )?notificaciones$").matches(t) -> return Command.Nav.NOTIFICATIONS
            Regex("^(?:bloquea(?:te|r)? ?(?:el |mi |este )?(?:telefono|celular|movil|cel)|bloquea la pantalla|apaga la pantalla)$").matches(t) -> return Command.Nav.LOCK
            Regex("^(?:toma|haz|saca) (?:una )?captura(?: de pantalla)?$").matches(t) -> return Command.Nav.SCREENSHOT
            Regex("^(?:que hora es|dime la hora|que horas son|la hora)$").matches(t) -> return Command.Ask.TIME
            Regex("^(?:que (?:dia|fecha) es(?: hoy)?|dime la fecha|a que estamos)$").matches(t) -> return Command.Ask.DATE
            Regex("^(?:cuanta (?:bateria|pila|carga) (?:tengo|me queda|queda|tiene)|como esta la bateria|dime la bateria|bateria)$").matches(t) -> return Command.Ask.BATTERY
            Regex("^(?:ayuda|que (?:puedes|sabes) hacer|que cosas (?:puedes|sabes) hacer|que te puedo (?:pedir|decir)|que puedo (?:pedirte|decirte)|como funcionas)$").matches(t) -> return Command.Ask.HELP
        }
        alarm(t)?.let { return it }
        SEARCH.find(t)?.let { m -> return Command.Search(APPS[m.groupValues[2]]!!, m.groupValues[1]) }
        SEARCH_IN.find(t)?.let { m -> return Command.Search(APPS[m.groupValues[1]]!!, m.groupValues[2]) }
        Regex("^(?:llevame|navega|guiame|como llego|como llegar|como se llega|pon la ruta) (?:a |al |hasta |hacia |para )(.{2,80})$").find(t)?.let { return Command.Go(it.groupValues[1]) }
        Regex("^(?:abre|activa|desactiva|enciende|apaga|ve a|entra a|muestra) (?:el |la |los |las )?(?:(?:ajustes|configuracion|opciones)(?: (?:de|del))?(?: (?:el |la )?)?)?(wifi|wi fi|bluetooth|pantalla|brillo|sonido|bateria)$").find(t)?.let { m -> if (m.groupValues[1] !in setOf("pantalla", "bateria", "sonido") || Regex("ajustes|configuracion|opciones").containsMatchIn(t))
            return when (m.groupValues[1]) { "bluetooth" -> Command.Panel.BLUETOOTH; "pantalla", "brillo" -> Command.Panel.SCREEN; "sonido" -> Command.Panel.SOUND; "bateria" -> Command.Panel.BATTERY; else -> Command.Panel.WIFI } }
        if (Regex("^(?:abre|ve a|entra a) (?:los |la )?(?:ajustes|configuracion)(?: del (?:telefono|celular))?$").matches(t)) return Command.Panel.ALL
        Regex("^(?:pon |crea |inicia |haz )?(?:un |una )?(?:temporizador|cronometro|cuenta regresiva|timer) (?:de |por |para )?($NUM) (segundos?|minutos?|horas?)$").find(t)?.let { m ->
            val n = number(m.groupValues[1]) ?: return null; val s = n * when { m.groupValues[2].startsWith("h") -> 3600; m.groupValues[2].startsWith("m") -> 60; else -> 1 }
            return if (s in 1..86400) Command.Timer(s) else null
        }
        Regex("^(?:llama|marca|haz una llamada) (?:a |al )?(?:mi )?(.{2,40})$").find(t)?.let { return Command.Call(it.groupValues[1]) }
        Regex("^(?:abre|entra a|entra en|ve a|inicia|lanza) (?:la app (?:de )?|la aplicacion (?:de )?|el |la )?(.{2,40})$").find(t)?.let { return Command.OpenApp(it.groupValues[1]) }
        return null
    }

    private fun alarm(t: String): Command? {
        val m = Regex("^(?:(?:pon|con|por|sono|crea|programa) )?(?:una? |la )?(?:alarma|despertador|despiertame)(?: para)?(?: a)?(?: las?)? (.+)$").find(t) ?: return null
        val x = Regex("^($NUM)(?::(\\d{2})| y (media|cuarto|$NUM)| menos (cuarto|$NUM)| ($NUM))?(?: en punto)?(?: (?:de|en|por) la (mañana|tarde|noche)| (am|pm|a m|p m))?$").find(m.groupValues[1]) ?: return null
        val g = x.groupValues; var h = number(g[1]) ?: return null; var min = 0
        when { g[2].isNotEmpty() -> min = g[2].toInt(); g[3] == "media" -> min = 30; g[3] == "cuarto" -> min = 15; g[3].isNotEmpty() -> min = number(g[3]) ?: return null; g[5].isNotEmpty() -> min = number(g[5]) ?: return null }
        if (h !in 0..23 || min !in 0..59) return null
        val late = g[6] == "tarde" || g[6] == "noche" || g[7].startsWith("p"); val early = g[6] == "mañana" || g[7].startsWith("a")
        if (late && h in 1..11) h += 12; if (early && h == 12) h = 0; if (g[6] == "noche" && h == 12) h = 0
        if (g[4].isNotEmpty()) { val less = if (g[4] == "cuarto") 15 else number(g[4]) ?: return null; if (less !in 1..59) return null; h = (h + 23) % 24; min = 60 - less }
        return Command.Alarm(h, min)
    }

    private val YES = Regex("^(?:si|claro|dale|hazlo|confirmo|confirmado|ok|okey|okay|esta bien|de acuerdo|envialo|mandalo|adelante|correcto|por supuesto|si si|claro que si|si dale|si hazlo|si por favor|si envialo|si mandalo|si claro|si confirmo|dale si|si llama|si llamalo|si llamala)$")
    private val NO = Regex("^(?:no|nop|mejor no|no gracias|no lo hagas|cancela|cancelar|para|dejalo|olvidalo|nada|negativo|todavia no|no no)$")
    fun isNo(text: String?): Boolean = text != null && NO.matches(plain(WakePhrase.strip(text)))
    /** Solo un «sí» claro cuenta como permiso. Lo dudoso, el silencio o un «no» no hacen nada. */
    fun isYes(text: String?): Boolean = text != null && YES.matches(plain(WakePhrase.strip(text)).replace(Regex("(?: por favor| porfa| gracias| mon(?: ia)?)+$"), ""))

    /** La app instalada que mejor calza con lo que se dijo, o null si ninguna se parece de verdad. */
    fun <T> bestApp(said: String, apps: List<Pair<String, T>>): T? {
        val a = plain(said).replace(" ", ""); if (a.length < 2) return null
        val named = apps.map { plain(it.first).replace(" ", "") to it.second }.filter { it.first.isNotEmpty() }
        named.firstOrNull { it.first == a }?.let { return it.second }
        named.filter { a.length >= 3 && it.first.startsWith(a) }.minByOrNull { it.first.length }?.let { return it.second }
        named.filter { a.length >= 4 && (it.first.contains(a) || (it.first.length >= 4 && a.contains(it.first))) }.minByOrNull { Math.abs(it.first.length - a.length) }?.let { return it.second }
        return named.map { it to distance(a, it.first) }.filter { it.second <= maxOf(1, a.length / 5) && a.length >= 4 }.minByOrNull { it.second }?.first?.second
    }
    fun distance(a: String, b: String): Int {
        var p = IntArray(b.length + 1) { it }
        for (i in 1..a.length) { val c = IntArray(b.length + 1); c[0] = i; for (j in 1..b.length) c[j] = minOf(p[j] + 1, c[j - 1] + 1, p[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1); p = c }
        return p[b.length]
    }
}
