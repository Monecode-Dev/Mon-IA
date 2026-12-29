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
    fun wake(order: String, jarvis: Boolean? = null) { busy = true; if (jarvis != null) Prefs.jarvis = jarvis; scope.launch { MonInteractionService.show(); start(order, true, true) } }
    /** Tocaron el botón o el gesto del asistente. */
    fun open() = start("", false, true)
    /** Modo activo: oyó una frase cualquiera. Devuelve si era para Mon. */
    fun overheard(text: String, pcm: ShortArray): Boolean {
        val name = WakePhrase.who(text); if (!Live.forMon(text, tvRecent, Prefs.routines)) return false
        busy = true; if (name != null) Prefs.jarvis = name
        scope.launch {
            val direct = WakePhrase.strip(text).isEmpty() || Commands.parse(text, tvRecent) != null || Routines.find(text, Prefs.routines) != null
            // Lo que va a la IA merece un oído mejor que el de dentro del teléfono.
            start(if (direct) text else Ear.better(pcm) ?: text, false, WakePhrase.strip(text).isEmpty())
        }
        return true
    }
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
    private suspend fun hear(order: Boolean = true): String { set(Mood.LISTENING, you = ""); return Ear.listen(order, { view.value = view.value.copy(you = WakePhrase.strip(it)) }) { view.value = view.value.copy(level = it) }.also { set(Mood.THINKING, you = WakePhrase.strip(it)) } }
    private suspend fun speak(t: String) { val x = Persona.style(t, Prefs.jarvis); set(Mood.SPEAKING, mon = x); Speaker.say(x); set(Mood.THINKING) }
    /** Pregunta y espera un «sí» claro, con la voz o con el botón. Si no se entendió, pregunta una vez más. Todo lo demás es no. */
    private suspend fun permit(q: String): Boolean {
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
            Routines.request(said)?.let { return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else manage(it) }
            Memory.request(said)?.let { return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else recall(it) }
            Routines.find(said, Prefs.routines)?.let { return play(it) }
        }
        val k = Commands.parse(said, tvRecent)
        if (k == null) return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else think(said, inside)
        if (k == Command.Stop) return ""
        if (k is Command.Mode) { mode(k.active); return if (k.active) "Modo activo. Te escucho sin que me llames, hasta que digas Mon pasivo." else "Modo pasivo. Llámame cuando me necesites." }
        if (k is Command.Speak) { Prefs.jarvis = k.jarvis; return if (k.jarvis) "Jarvis a su servicio." else "¡Listo, soy Mon otra vez!" }
        if (isTv(k)) { tvAt = System.currentTimeMillis(); return withContext(Dispatchers.IO) { TvLink.run(k) } }
        // Con el teléfono bloqueado cualquiera podría hablarle: solo lo que no abre ni muestra nada tuyo.
        if (Phone.locked() && (k is Command.OpenApp || k is Command.Call || k is Command.Power || k is Command.Search || k is Command.Go || k is Command.Panel || k == Command.Nav.NOTIFICATIONS || k == Command.Nav.SCREENSHOT || k == Command.Nav.RECENTS)) return "Desbloquea el teléfono y te ayudo con eso."
        if (k is Command.Call) return call(k)
        if (k is Command.Power) return power(k)
        // Si ninguna app se llama así, quizá era otra cosa: que lo entienda la IA.
        if (k is Command.OpenApp && Cloud.ready) return Phone.openApp(k.name)?.let { "Abro $it." } ?: think(said, inside)
        return Phone.run(k)
    }
    private suspend fun call(k: Command.Call): String {
        val c = withContext(Dispatchers.IO) { Phone.contact(k.who) } ?: return "No encontré a ${k.who} en tus contactos."
        return if (!permit("¿Llamo a ${c.first}?")) "Bueno, no llamo." else if (Phone.call(c.second)) "" else "No pude hacer la llamada."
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
    private suspend fun think(said: String, inside: Boolean): String {
        val turn = ArrayList<Msg>(); turn.add(Msg("user", said)); var screen: Screen? = null; var typed = ""; var pill = false
        val system = Agent.system(HandsService.me != null, Prefs.tv != null || Ir.has, if (inside) emptyList() else Prefs.routines.map { it.phrase }, Prefs.jarvis)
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
                    val k = Commands.parse(step.text)
                    when {
                        k == null || k == Command.Stop -> back("Esa orden directa no existe.")
                        k is Command.Call -> return call(k)
                        k is Command.Power -> return power(k)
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
