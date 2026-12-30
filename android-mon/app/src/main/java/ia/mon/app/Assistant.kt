package ia.mon.app

import android.media.AudioManager
import android.media.ToneGenerator
import android.util.Log
import ia.mon.app.core.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.selects.select

enum class Mood { QUIET, LISTENING, THINKING, SPEAKING }
data class View(val mood: Mood = Mood.QUIET, val you: String = "", val mon: String = "", val level: Float = 0f, val ask: Boolean = false)

/** El hilo de la conversación: escucha, entiende, hace y responde. */
object Assistant {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main); private var job: Job? = null
    val view = MutableStateFlow(View())
    @Volatile var busy = false; private set
    /** Modo activo: atiende lo que se dice sin que lo llamen, hasta «Mon pasivo». */
    @Volatile var live = false; private set
    private var tvAt = 0L; private var card = false; private var choice: CompletableDeferred<Boolean>? = null
    private val tvRecent get() = System.currentTimeMillis() - tvAt < 90_000

    /** Lo llamaron por voz. `order` trae lo que dijeron en la misma frase. */
    fun wake(order: String, jarvis: Boolean? = null, pcm: ShortArray? = null) { busy = true; if (jarvis != null) Prefs.jarvis = jarvis; scope.launch {
        MonInteractionService.show(); if (order.isNotBlank()) set(Mood.THINKING, you = WakePhrase.strip(order), mon = "")
        start(if (order.isBlank() || pcm == null || clear(order)) order else Ear.better(pcm)?.takeIf { WakePhrase.strip(it).isNotBlank() } ?: order, true, true)
    } }
    /** Parece que lo llaman: enseña el panel ya, mientras termina de oír. */
    fun peek(on: Boolean) { scope.launch { if (busy) return@launch; if (on) { view.value = View(Mood.LISTENING); MonInteractionService.show() } else { view.value = View(); MonInteractionService.hide() } } }
    /** Órdenes cerradas, que el oído del teléfono entiende bien. Un título, un nombre o un lugar merecen el dictado de Google. */
    private fun clear(t: String) = Modes.request(t) != null || Routines.find(t, Prefs.routines) != null || Understand.command(t, tvRecent).let { it != null && it !is Command.Watch && it !is Command.Search && it !is Command.Go && it !is Command.OpenApp && it !is Command.Call && it !is Command.TvText }
    /** Tocaron el botón o el gesto del asistente. */
    fun open() = start("", false, true)
    /** Modo activo: oyó una frase cualquiera. Devuelve si era para Mon. */
    fun overheard(text: String, pcm: ShortArray): Boolean {
        val name = WakePhrase.who(text); if (!Live.forMon(text, tvRecent, Prefs.routines)) return false
        busy = true; if (name != null) Prefs.jarvis = name
        scope.launch {
            val direct = WakePhrase.strip(text).isEmpty() || clear(text)
            // Lo que va a la IA merece un oído mejor que el de dentro del teléfono.
            start(if (direct) text else Ear.better(pcm) ?: text, false, WakePhrase.strip(text).isEmpty())
        }
        return true
    }
    /** Algo programado: se hace solo, a su hora. Espera a que termine lo que esté pasando. */
    fun auto(p: Plan) { WakeService.start(App.me); scope.launch {
        for (n in 1..60) { if (!busy) break; delay(1000) }; busy = true
        if (p.say) { job = scope.launch { try { speak("Recordatorio: ${p.text}.") } finally { set(Mood.QUIET); busy = false } } } else start(p.text, false, false)
    } }
    internal suspend fun foreign(t: String, code: String) { set(Mood.SPEAKING, mon = t); Speaker.foreign(t, code); set(Mood.THINKING) }
    fun mode(active: Boolean) { live = active; WakeService.refresh() }
    fun stop() { job?.cancel() }
    fun answer(yes: Boolean) { choice?.complete(yes) }
    private fun set(m: Mood, mon: String? = null, you: String? = null) { val v = view.value; view.value = v.copy(mood = m, mon = mon ?: v.mon, you = you ?: v.you, level = 0f) }

    private fun start(order: String, beep: Boolean, show: Boolean) {
        val before = job; busy = true; card = show; Speaker.warm(); scope.launch(Dispatchers.IO) { Cloud.warm() }
        val mine = scope.launch(start = CoroutineStart.LAZY) {
            before?.cancelAndJoin(); busy = true; view.value = View()
            try {
                var said = order; var tries = 0; var again = 0
                if (WakePhrase.strip(order).isEmpty() && Prefs.jarvis) { if (show) MonInteractionService.show(); speak(Persona.HELLO.random()) } else if (beep) chime()
                while (true) {
                    if (said.isBlank()) said = hear()
                    if (said.isNotBlank()) WakePhrase.who(said)?.let { Prefs.jarvis = it }
                    if (said.isNotBlank() && WakePhrase.strip(said).isEmpty()) { said = ""; if (again++ < 2) continue } // volvieron a llamarlo
                    if (said.isBlank()) { if (tries++ == 0 && beep) { continue }; break }
                    val answer = handle(said); Memo.add(WakePhrase.strip(said), answer); if (answer.isNotBlank()) speak(answer)
                    // Si Mon pregunta algo, sigue escuchando; si no, termina y vuelve a esperar.
                    if (!answer.trim().endsWith("?")) break
                    said = ""; tries = 1; if (!card) { card = true; MonInteractionService.show() }
                }
            } catch (e: CancellationException) { throw e } catch (e: Throwable) { Log.e("Mon", "asistente", e); speak("Algo falló. Inténtalo otra vez.") }
        }
        job = mine
        // También si lo cancelan antes de empezar: si no, se quedaría «ocupado» y no volvería a oír nada.
        mine.invokeOnCompletion { scope.launch { if (job === mine) { HandsService.me?.showPill(false); set(Mood.QUIET); MonInteractionService.hide(); busy = false } } }
        mine.start()
    }
    private fun chime() = runCatching { val t = ToneGenerator(AudioManager.STREAM_MUSIC, 45); t.startTone(ToneGenerator.TONE_PROP_ACK, 120); scope.launch { delay(300); t.release() } }
    internal suspend fun hear(order: Boolean = true): String { set(Mood.LISTENING, you = ""); return Ear.listen(order, { view.value = view.value.copy(you = WakePhrase.strip(it)) }) { view.value = view.value.copy(level = it) }.also { set(Mood.THINKING, you = WakePhrase.strip(it)) } }
    internal suspend fun speak(t: String) { val x = Persona.style(t, Prefs.jarvis); set(Mood.SPEAKING, mon = x); Speaker.say(x); set(Mood.THINKING) }
    /** Pregunta y espera un «sí» claro, con la voz o con el botón. Si no se entendió, pregunta una vez más. Todo lo demás es no. */
    internal suspend fun permit(q: String): Boolean {
        val tap = CompletableDeferred<Boolean>(); choice = tap; val was = card; if (!card || HandsService.me?.working == true) { MonInteractionService.show(); delay(150) }
        view.value = view.value.copy(ask = true)
        try {
            return coroutineScope {
                val voice = async { speak(q); for (n in 0..1) { val a = hear(false); if (Commands.isYes(a)) return@async true; if (Commands.isNo(a)) return@async false; if (n == 0) speak("Dime sí o no.") }; false }
                select { tap.onAwait { voice.cancel(); it }; voice.onAwait { it } }
            }
        } finally { choice = null; view.value = view.value.copy(ask = false); if (!was || HandsService.me?.working == true) { MonInteractionService.hide() } }
    }

    /** @param inside es un paso de un comando rápido: ahí no se abren ni se crean otros comandos. */
    private suspend fun handle(said: String, inside: Boolean = false): String {
        if (!inside) {
            set(Mood.THINKING, you = WakePhrase.strip(said), mon = "")
            Persona.rename(said)?.let { n -> return withContext(Dispatchers.Default) { Named.set(n) } }
            Routines.request(said)?.let { return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else manage(it) }
            Holos.request(said)?.let { return holo(it) }
            Modes.request(said)?.let { q -> mode(q, said)?.let { return it } }
            Daily.request(said)?.let { return daily(it) }
            Memory.request(said)?.let { return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else recall(it) }
            Routines.find(said, Prefs.routines)?.let { return play(it) }
            if (Regex("^(?:cambia|cambiar|olvida|borra) (?:de |mi |el )?perfil(?: de .*)?$").matches(Commands.bare(said))) { Prefs.profiles = emptyMap(); return "Listo. La próxima vez te pregunto qué perfil usar." }
        } else { Holos.request(said)?.let { return holo(it) }; Modes.request(said)?.let { q -> mode(q, said)?.let { return it } } } // también dentro de «esto y lo otro» y de los horarios
        val k = Understand.command(said, tvRecent)
        if (k == null && !inside) Understand.several(said)?.let { return play(Routine("Van varias cosas", it)) }
        if (k == null) return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else think(said, inside)
        if (k == Command.Stop) return ""
        if (k is Command.Mode) { mode(k.active); return if (k.active) "Modo activo. Te escucho sin que me llames, hasta que digas Mon pasivo." else "Modo pasivo. Llámame cuando me necesites." }
        if (k is Command.Speak) { Prefs.jarvis = k.jarvis; return if (k.jarvis) "Jarvis a su servicio." else "¡Listo, soy ${Named.shown} otra vez!" }
        if (isTv(k)) { tvAt = System.currentTimeMillis(); return withContext(Dispatchers.IO) { TvLink.run(k) } }
        // Con el teléfono bloqueado cualquiera podría hablarle: solo lo que no abre ni muestra nada tuyo.
        if (Phone.locked() && (k is Command.OpenApp || k is Command.Call || k is Command.Power || k is Command.Search || k is Command.Go || k is Command.Panel || k is Command.Watch || k is Command.Tile || k == Command.Nav.NOTIFICATIONS || k == Command.Nav.SCREENSHOT || k == Command.Nav.RECENTS)) return "Desbloquea el teléfono y te ayudo con eso."
        if (k is Command.Call) return call(k)
        if (k is Command.Power) return power(k)
        if (k is Command.Watch) return watch(k, said, inside)
        if (k is Command.Tile) return tile(k)
        // Si ninguna app se llama así, quizá era otra cosa: que lo entienda la IA.
        if (k is Command.OpenApp && Cloud.ready) return Phone.openApp(k.name)?.let { "Abro $it." } ?: think(said, inside)
        return Phone.run(k)
    }
    private suspend fun call(k: Command.Call): String {
        val c = withContext(Dispatchers.IO) { Phone.contact(k.who) } ?: return "No encontré a ${k.who} en tus contactos."
        return if (!permit("¿Llamo a ${c.first}?")) "Bueno, no llamo." else if (Phone.call(c.second)) "" else "No pude hacer la llamada."
    }

    /** Wifi, datos, modo avión…: Android solo deja cambiarlos desde los ajustes rápidos, así que se abren y se toca el botón. */
    private suspend fun tile(k: Command.Tile): String {
        val h = HandsService.me; if (h == null) { Phone.tileSettings(k.name); return "Aquí lo cambias. Para hacerlo yo, enciende Control del teléfono en la app Mon IA." }
        val name = Regex(when { k.name.startsWith("wi") -> "^(?:wi ?fi|internet)\\b"; k.name.startsWith("datos") -> "^datos|^mobile data"; k.name == "modo avion" -> "avion|airplane"; k.name.contains("molestar") -> "no molestar|do not disturb"; k.name.contains("ahorro") -> "ahorro"; k.name.startsWith("rotacion") -> "rota(?:cion|r)|auto ?rotate|^vertical"; k.name == "ubicacion" || k.name == "gps" -> "^ubicacion|^location"; k.name == "modo oscuro" -> "(?:modo|tema) oscuro|dark"; k.name == "punto de acceso" || k.name == "hotspot" -> "hotspot|zona wi ?fi|punto de acceso|anclaje"; else -> "^" + k.name })
        MonInteractionService.hide(); h.performGlobalAction(5); var done: Boolean? = null
        for (n in 1..8) { delay(250); done = withContext(Dispatchers.Default) { h.tile(name, k.on) }; if (done != null) break }
        if (done == null) { h.performGlobalAction(1); delay(200); Phone.tileSettings(k.name); return "No encontré ese botón, así que te abrí los ajustes para que lo cambies tú." }
        delay(500); h.performGlobalAction(1); delay(150); h.performGlobalAction(1); return if (!done) "Ya estaba ${if (k.on) "encendido" else "apagado"}." else "Listo."
    }
    /** «Pon Thunderbolts de Netflix»: abre la app, elige el perfil, busca el título y le da a reproducir. Lo que no salga por el camino rápido lo resuelve la IA. */
    private suspend fun watch(k: Command.Watch, said: String, inside: Boolean): String {
        if (k.tv) { tvAt = System.currentTimeMillis(); val a = withContext(Dispatchers.IO) { TvLink.run(Command.TvApp(k.app)) }; return if (a.startsWith("Abro")) "$a No puedo ver la pantalla de la tele, así que ahí muévete diciendo arriba, abajo o entra. En el teléfono sí te la pongo completa." else a }
        if (k.app == "spotify" || k.app == "youtube music") { val pkg = if (k.app == "spotify") "com.spotify.music" else "com.google.android.apps.youtube.music"; return if (Phone.playSearch(pkg, k.title)) "Pongo ${k.title}." else "No encuentro ${k.app} en tu teléfono." }
        val h = HandsService.me
        if (k.app == "youtube") {
            val a = Phone.run(Command.Search("youtube", k.title)); if (h == null || !a.startsWith("Busco")) return a
            MonInteractionService.hide(); h.showPill(true)
            for (n in 1..20) { delay(300); val s = withContext(Dispatchers.Default) { h.look() }; if (!s.packageName.contains("youtube")) continue; val id = Pilot.firstVideo(s) ?: continue; if (withContext(Dispatchers.Default) { h.tap(id) }) return "" }
            return "Aquí tienes los resultados de ${k.title}."
        }
        val app = Phone.launch(k.app) ?: return "No tienes ${k.app} en el teléfono."
        if (h == null) return "Abrí ${app.first}. Para que yo busque y la ponga, enciende Control del teléfono en la app Mon IA."
        set(Mood.THINKING, mon = "Pongo ${k.title} en ${app.first}"); MonInteractionService.hide(); h.showPill(true)
        val pilot = Pilot(k.title, Prefs.profiles[app.second]); var lost = 0; var field = -1; var entered = false; var warned = false; val end = System.currentTimeMillis() + 90_000
        while (System.currentTimeMillis() < end) {
            delay(if (lost == 0) 350 else 500); if (Phone.locked()) return "El teléfono se bloqueó, así que paré."
            val s = withContext(Dispatchers.Default) { h.look() }; if (s.packageName != app.second || s.items.isEmpty()) { if (++lost > 24) break; continue }
            if (Pilot.locked(s)) { if (!warned) { warned = true; speak("${app.first} te pide tu clave o PIN. Ponlo tú y yo sigo.") }; delay(1000); continue }
            when (val m = pilot.next(s)) {
                is Pilot.Move.Tap -> { lost = 0; withContext(Dispatchers.Default) { h.tap(m.id) }; delay(450) }
                is Pilot.Move.Type -> { lost = 0; field = m.id; withContext(Dispatchers.Default) { h.type(m.id, m.text) }; delay(900) }
                is Pilot.Move.Play -> { if (withContext(Dispatchers.Default) { h.tap(m.id) }) return ""; lost++ }
                is Pilot.Move.Ask -> {
                    MonInteractionService.show(); val names = m.names; speak("¿Qué perfil uso: ${names.dropLast(1).joinToString(", ")} o ${names.last()}?"); var who: String? = null
                    for (n in 0..1) { val a = hear(false); if (Commands.isNo(a)) return "Bueno, lo dejo ahí."; who = Commands.bestApp(Commands.bare(a).replace(Regex("^(?:el |la |con |en |usa |el de |la de |perfil |de )+"), ""), names.map { it to it }); if (who != null || n == 1) break; speak("No te oí bien. ¿Cuál?") }
                    MonInteractionService.hide(); if (who == null) return "Toca tu perfil y me lo pides otra vez."
                    pilot.choose(who); Prefs.profiles = Prefs.profiles + (app.second to who); delay(300)
                }
                Pilot.Move.Lost -> { lost++; if (lost == 4 && field > 0 && !entered) { entered = true; withContext(Dispatchers.Default) { h.enter(field) } }; if (lost > 14) break }
            }
        }
        return if (Cloud.ready) think("$said\n(Ya abrí ${app.first}. Mira la pantalla y termina de poner «${k.title}». No abras la app otra vez.)", inside, false) else "Abrí ${app.first}, pero no encontré ${k.title}."
    }

    /** Android no deja que una app lo apague: se abre su menú de apagado y se toca el botón. */
    private suspend fun power(k: Command.Power): String {
        val h = HandsService.me ?: return "Para eso enciende Control del teléfono en la app Mon IA."
        if (!permit(if (k.restart) "¿Reinicio el teléfono?" else "¿Apago el teléfono?")) return "Bueno, no lo hago."
        MonInteractionService.hide(); delay(300); if (!h.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_POWER_DIALOG)) return "Tu teléfono no me deja hacer eso."
        val name = Regex(if (k.restart) "(?:reiniciar|restart|reboot)\\.?" else "(?:apagar|apagar teléfono|apagar dispositivo|power off|shut down)\\.?", RegexOption.IGNORE_CASE); var pressed = 0
        for (n in 1..14) { delay(350); if (withContext(Dispatchers.Default) { h.press(name) }) { if (++pressed == 2) break; delay(700) } } // Samsung pide tocarlo dos veces
        return if (pressed > 0) "" else "Abrí el menú de apagado, pero en este teléfono el último toque lo tienes que dar tú."
    }
    private suspend fun recall(q: Memory.Request): String { val all = Prefs.facts
        return when (q) {
            is Memory.Request.Learn -> if (Memory.secret(q.fact)) "Por seguridad no guardo contraseñas ni datos de tarjetas." else if (all.size >= Memory.FACTS) "Ya recuerdo muchas cosas. Dime cuál olvidar primero." else { Prefs.facts = all.filter { Commands.plain(it) != Commands.plain(q.fact) } + q.fact; "Listo, lo recordaré." }
            is Memory.Request.Forget -> { val f = Memory.match(q.what, all) ?: return "No tengo nada guardado sobre eso."; if (!permit("¿Olvido que ${Memory.yours(f)}?")) return "Bueno, lo dejo."; Prefs.facts = Prefs.facts - f; "Olvidado." }
            Memory.Request.Facts -> if (all.isEmpty()) "Todavía nada. Dime: recuerda que, y lo que quieras." else "Recuerdo que ${all.takeLast(8).joinToString("; que ", transform = Memory::yours)}."
            Memory.Request.Recent -> Memo.talks.takeLast(3).let { l -> if (l.isEmpty()) "Todavía no hemos hablado." else "Lo último que me dijiste: ${l.joinToString("; ") { it.you }}. El resto está en la app, en Memoria." }
            Memory.Request.Clear -> if (!permit("¿Borro todo el historial y lo que recuerdo de ti?")) "Bueno, lo dejo." else { Memo.clear(); Prefs.facts = emptyList(); "Borrado." }
        }
    }

    // ───── Comandos rápidos ─────
    /** Hace los pasos en orden y al final cuenta lo que pasó. Cada paso pasa por los mismos permisos que si se dijera suelto. */
    private suspend fun play(r: Routine): String {
        val out = LinkedHashSet<String>()
        for (s in r.steps) {
            set(Mood.THINKING, mon = "${r.phrase}: $s"); val w = Routines.wait(s); if (w != null) { delay(w * 1000L); continue }
            val say = Routines.say(s); if (say != null) { speak(say); continue }
            handle(s, true).takeIf { it.isNotBlank() && it != "Listo." }?.let(out::add); delay(250)
        }
        return if (out.isEmpty()) "Listo." else out.joinToString(" ")
    }
    private suspend fun manage(q: Routines.Request): String {
        val all = Prefs.routines
        when (q) {
            Routines.Request.Names -> return if (all.isEmpty()) "Todavía no tienes comandos rápidos. Di: crea un comando." else "Tienes ${all.size}: ${all.take(12).joinToString(", ") { it.phrase }}."
            is Routines.Request.Delete -> { val r = Routines.find(q.phrase, all) ?: return "No tienes un comando llamado ${q.phrase}."; if (!permit("¿Borro el comando ${r.phrase}?")) return "Bueno, lo dejo."; Prefs.routines = Prefs.routines - r; return "Borrado." }
            is Routines.Request.New -> {
                val phrase = q.phrase ?: run { speak("¿Con qué frase lo activas?"); WakePhrase.strip(hear(false)).trim('.', ' ') }; if (phrase.isBlank()) return "No te oí. Prueba otra vez."
                val steps = q.steps ?: run { speak("¿Qué hago cuando digas $phrase? Si son varias cosas, di «y luego» entre una y otra."); Routines.split(hear(false)) }
                return keep(Routine(phrase, steps))
            }
        }
    }
    private suspend fun keep(r: Routine): String {
        Routines.problem(r, Prefs.routines)?.let { return it }; val old = Prefs.routines.any { Routines.key(it.phrase) == Routines.key(r.phrase) }
        if (!permit("Cuando digas ${r.phrase} haré esto: ${r.steps.joinToString("; ")}. ${if (old) "¿Cambio el que ya tenías?" else "¿Lo guardo?"}")) return "Bueno, no lo guardo."
        Prefs.routines = Routines.save(r, Prefs.routines); return "Guardado. Di: Hey Mon, ${r.phrase}."
    }
    private fun isTv(k: Command?) = k is Command.TvKey || k is Command.TvApp || k is Command.TvChannel || k is Command.TvPower || k is Command.TvText

    /** Lo que pide pensar o varios pasos: la IA propone y el teléfono comprueba cada paso. */
    internal suspend fun think(said: String, inside: Boolean, quick: Boolean = true): String {
        val doubts = Ear.doubts.filter { it != said }; Ear.doubts = emptyList()
        val turn = ArrayList<Msg>(); turn.add(Msg("user", if (doubts.isEmpty()) said else "$said\n(El dictado dudó y también oyó: ${doubts.joinToString(" / ")})")); var screen: Screen? = null; var typed = ""; var pill = false
        val system = Agent.system(HandsService.me != null, Prefs.tv != null || Ir.has, if (inside) emptyList() else Prefs.routines.map { it.phrase }, Prefs.jarvis, Prefs.name)
        val past = Memory.context(Prefs.facts, Memo.talks).flatMap { (you, mon) -> listOf(Msg("user", you), Msg("assistant", org.json.JSONObject().put("decir", mon).put("accion", "listo").toString())) }; var next: Step? = null
        fun back(t: String) { turn.add(Msg("user", t)) }
        suspend fun see(note: String) { // las pantallas viejas ya no sirven: se quitan para no gastar de más
            for (i in turn.indices) if (turn[i].content.contains("<pantalla>")) turn[i] = Msg(turn[i].role, "(pantalla anterior)")
            var s = Screen("", "", emptyList()); for (k in 1..10) { s = withContext(Dispatchers.Default) { HandsService.me?.look() } ?: s; if (s.items.isNotEmpty()) break; delay(300) } // recién abierta, la pantalla puede llegar vacía
            screen = s; back(note + "\n" + Agent.describe(s))
        }
        /** Espera a que la pantalla deje de cambiar, en vez de un tiempo fijo. */
        suspend fun settle(max: Long) { val end = System.currentTimeMillis() + max; var was = ""; delay(250); while (System.currentTimeMillis() < end) { val now = withContext(Dispatchers.Default) { HandsService.me?.look() }?.let { s -> s.packageName + s.items.joinToString { it.label } }.orEmpty(); if (now.length > 30 && now == was) return; was = now; delay(200) } }
        for (n in 1..Agent.MAX_STEPS) {
            val step = next ?: run {
                val raw = try { withContext(Dispatchers.IO) { Cloud.ask(system, past + turn, n <= 6) } } catch (e: CloudException) { return e.message!! }
                turn.add(Msg("assistant", raw.take(1500))); Agent.parse(raw)
            }
            next = step.next
            if (step.type == "listo") return step.say
            if (Phone.locked()) return "El teléfono se bloqueó, así que paré."
            if (step.say.isNotBlank()) set(Mood.THINKING, mon = step.say)
            val h = HandsService.me
            // La tarjeta de Mon taparía la app: se esconde y queda solo el aviso de arriba.
            if (h != null && step.type !in setOf("tele", "orden", "comando", "calcular") && !pill) { pill = true; MonInteractionService.hide(); h.showPill(true); delay(250) }
            when (step.type) {
                "abrir" -> { val a = Phone.openApp(step.text); if (h != null) settle(2500); if (a == null) back("No hay una app llamada así.") else if (h == null) return "Abro $a." else see("Se abrió $a.") }
                "tele" -> { val k = Commands.parse(step.text, true); if (isTv(k)) { tvAt = System.currentTimeMillis(); back("La tele: " + withContext(Dispatchers.IO) { TvLink.run(k!!) }) } else back("Esa orden de tele no existe.") }
                "calcular" -> back("Resultado exacto de ${step.text.take(200)}: ${Calc.exact(step.text)}")
                "comando" -> { val x = step.text.split("=>", limit = 2)
                    if (inside) return "Eso no lo puedo hacer dentro de un comando."
                    if (x.size == 2) return keep(Routine(x[0].trim(), Routines.split(x[1]))); back("Escríbelo así: frase => paso; paso") }
                "orden" -> {
                    val mine = if (inside) null else Routines.find(step.text, Prefs.routines); if (mine != null) return play(mine)
                    Daily.request(step.text)?.let { return daily(it) }
                    val k = Commands.parse(step.text)
                    when {
                        k == null || k == Command.Stop -> back("Esa orden directa no existe.")
                        k is Command.Call -> return call(k)
                        k is Command.Power -> return power(k)
                        k is Command.Watch -> if (quick) return watch(k, said, inside) else back("Esa orden ya se intentó. Hazlo mirando la pantalla.")
                        k is Command.Tile -> back(tile(k))
                        k is Command.Mode || k is Command.Speak -> return handle(step.text, true)
                        isTv(k) -> { tvAt = System.currentTimeMillis(); back("La tele: " + withContext(Dispatchers.IO) { TvLink.run(k) }) }
                        else -> { val a = Phone.run(k).ifEmpty { "Hecho." }; if (h != null && (k is Command.OpenApp || k is Command.Search || k is Command.Go || k is Command.Panel || k is Command.Nav)) { if (!pill) { pill = true; MonInteractionService.hide(); h.showPill(true) }; settle(2500); see(a) } else { back(a); if (next?.type == "listo") return a } }
                    }
                }
                else -> {
                    if (h == null) return "Para eso enciende Control del teléfono en la app Mon IA."
                    val s = screen; if (step.type in setOf("tocar", "escribir", "enter") && s != null && Risk.forbidden(s.packageName)) return "Esa pantalla la tienes que tocar tú, por seguridad."
                    val ask = if (s == null) null else Risk.reason(step, s)
                    if (s == null && step.type in setOf("tocar", "escribir", "enter")) { see("Primero mira la pantalla."); continue }
                    if (ask != null && s!!.items.any { it.id == step.id } && !permit((if (step.type != "escribir" && typed.isNotEmpty()) "Escribí «${typed.take(120)}». " else "") + "Voy a $ask. ¿Lo hago?")) return "Bueno, no lo hago."
                    if (ask != null) delay(350) // la tarjeta del permiso se va antes de tocar
                    val ok = withContext(Dispatchers.Default) { when (step.type) { "tocar" -> h.tap(step.id); "escribir" -> h.type(step.id, step.text).also { if (it) typed = step.text }; "enter" -> h.enter(step.id); "bajar" -> h.scroll(true); "subir" -> h.scroll(false); "atras" -> h.performGlobalAction(1); "inicio" -> h.performGlobalAction(2); else -> true } }
                    if (step.type == "escribir" && ok && next?.type == "enter") continue
                    if (step.type != "mirar") settle(1800); see(if (step.type == "mirar") "La pantalla ahora:" else if (ok) "Hecho." else if (step.type == "enter") "No se pudo con intro: toca el botón de buscar o una sugerencia." else "No se pudo: la pantalla cambió o eso no se puede tocar.")
                }
            }
        }
        return "Son muchos pasos y preferí parar aquí. Dime cómo seguimos."
    }
}
