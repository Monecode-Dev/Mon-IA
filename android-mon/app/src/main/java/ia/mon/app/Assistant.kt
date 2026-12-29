package ia.mon.app

import android.media.AudioManager
import android.media.ToneGenerator
import android.util.Log
import ia.mon.app.core.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow

enum class Mood { QUIET, LISTENING, THINKING, SPEAKING }
data class View(val mood: Mood = Mood.QUIET, val you: String = "", val mon: String = "", val level: Float = 0f)

/** El hilo de la conversación: escucha, entiende, hace y responde. */
object Assistant {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main); private var job: Job? = null
    val view = MutableStateFlow(View())
    @Volatile var busy = false; private set
    private val history = ArrayList<Msg>(); private var lastTalk = 0L; private var tvAt = 0L

    /** Lo llamaron por voz. `order` trae lo que dijeron en la misma frase. */
    fun wake(order: String) { busy = true; scope.launch { MonInteractionService.show(); start(order, true) } }
    /** Tocaron el botón o el gesto del asistente. */
    fun open() = start("", false)
    fun stop() { job?.cancel() }
    private fun set(m: Mood, mon: String? = null, you: String? = null) { val v = view.value; view.value = v.copy(mood = m, mon = mon ?: v.mon, you = you ?: v.you, level = 0f) }

    private fun start(order: String, beep: Boolean) {
        val before = job; busy = true; Speaker.warm()
        job = scope.launch {
            before?.cancelAndJoin(); busy = true; view.value = View()
            if (System.currentTimeMillis() - lastTalk > 5 * 60_000) history.clear()
            try {
                if (beep) chime(); var said = order; var tries = 0
                while (true) {
                    if (said.isBlank()) said = hear()
                    if (said.isBlank()) { if (tries++ == 0 && beep) { continue }; break }
                    val answer = handle(said); lastTalk = System.currentTimeMillis(); if (answer.isNotBlank()) speak(answer)
                    // Si Mon pregunta algo, sigue escuchando; si no, termina y vuelve a esperar que lo llamen.
                    if (!answer.trim().endsWith("?")) break
                    said = ""; tries = 1
                }
            } catch (e: CancellationException) { throw e } catch (e: Throwable) { Log.e("Mon", "asistente", e); speak("Algo falló. Inténtalo otra vez.") }
            finally { if (job === coroutineContext[Job]) { HandsService.me?.showPill(false); set(Mood.QUIET); MonInteractionService.hide(); busy = false } }
        }
    }
    private fun chime() = runCatching { val t = ToneGenerator(AudioManager.STREAM_MUSIC, 45); t.startTone(ToneGenerator.TONE_PROP_ACK, 120); scope.launch { delay(300); t.release() } }
    private suspend fun hear(): String { set(Mood.LISTENING, you = ""); return Ear.listen({ view.value = view.value.copy(you = it) }) { view.value = view.value.copy(level = it) }.also { set(Mood.THINKING, you = it) } }
    private suspend fun speak(t: String) { set(Mood.SPEAKING, mon = t); Speaker.say(t); set(Mood.THINKING) }
    /** Pregunta y espera un «sí» claro. Todo lo demás es no. */
    private suspend fun permit(q: String): Boolean { speak(q); return Commands.isYes(hear()) }

    private suspend fun handle(said: String): String {
        set(Mood.THINKING, you = said, mon = "")
        val k = Commands.parse(said, System.currentTimeMillis() - tvAt < 90_000)
        if (k == null) return if (Phone.locked()) "Desbloquea el teléfono y te ayudo con eso." else think(said)
        if (k == Command.Stop) return ""
        if (isTv(k)) { tvAt = System.currentTimeMillis(); return withContext(Dispatchers.IO) { TvLink.run(k) } }
        // Con el teléfono bloqueado cualquiera podría hablarle: solo lo que no abre ni muestra nada tuyo.
        if (Phone.locked() && (k is Command.OpenApp || k is Command.Call || k == Command.Nav.NOTIFICATIONS || k == Command.Nav.SCREENSHOT || k == Command.Nav.RECENTS)) return "Desbloquea el teléfono y te ayudo con eso."
        if (k is Command.Call) {
            val c = withContext(Dispatchers.IO) { Phone.contact(k.who) } ?: return "No encontré a ${k.who} en tus contactos."
            return if (!permit("¿Llamo a ${c.first}?")) "Bueno, no llamo." else if (Phone.call(c.second)) "" else "No pude hacer la llamada."
        }
        // Si ninguna app se llama así, quizá era otra cosa: que lo entienda la IA.
        if (k is Command.OpenApp && Cloud.ready) return Phone.openApp(k.name)?.let { "Abro $it." } ?: think(said)
        return Phone.run(k)
    }
    private fun isTv(k: Command?) = k is Command.TvKey || k is Command.TvApp || k is Command.TvChannel || k is Command.TvPower || k is Command.TvText

    /** Lo que pide pensar o varios pasos: la IA propone y el teléfono comprueba cada paso. */
    private suspend fun think(said: String): String {
        val turn = ArrayList<Msg>(); turn.add(Msg("user", said)); var screen: Screen? = null; var typed = ""; var pill = false
        val system = Agent.system(HandsService.me != null, Prefs.tv != null)
        fun back(t: String) { turn.add(Msg("user", t)) }
        suspend fun see(note: String) { // las pantallas viejas ya no sirven: se quitan para no gastar de más
            for (i in turn.indices) if (turn[i].content.contains("<pantalla>")) turn[i] = Msg(turn[i].role, "(pantalla anterior)")
            var s = Screen("", "", emptyList()); for (k in 1..10) { s = withContext(Dispatchers.Default) { HandsService.me?.look() } ?: s; if (s.items.isNotEmpty()) break; delay(400) } // recién abierta, la pantalla puede llegar vacía
            screen = s; back(note + "\n" + Agent.describe(s))
        }
        for (n in 1..Agent.MAX_STEPS) {
            val raw = try { withContext(Dispatchers.IO) { Cloud.ask(system, history + turn) } } catch (e: CloudException) { return e.message!! }
            val step = Agent.parse(raw); turn.add(Msg("assistant", raw.take(1500)))
            if (step.type == "listo") { history.add(Msg("user", said)); history.add(Msg("assistant", step.say)); while (history.size > 8) history.removeAt(0); return step.say }
            if (Phone.locked()) return "El teléfono se bloqueó, así que paré."
            if (step.say.isNotBlank()) set(Mood.THINKING, mon = step.say)
            val h = HandsService.me
            // La tarjeta de Mon taparía la app: se esconde y queda solo el aviso de arriba.
            if (h != null && step.type != "tele" && !pill) { pill = true; MonInteractionService.hide(); h.showPill(true); delay(500) }
            when (step.type) {
                "abrir" -> { val a = Phone.openApp(step.text); delay(1800); if (a == null) back("No hay una app llamada así.") else if (h == null) return "Abro $a." else see("Se abrió $a.") }
                "tele" -> { val k = Commands.parse(step.text, true); if (isTv(k)) { tvAt = System.currentTimeMillis(); back("La tele: " + withContext(Dispatchers.IO) { TvLink.run(k!!) }) } else back("Esa orden de tele no existe.") }
                else -> {
                    if (h == null) return "Para eso enciende Control del teléfono en la app Mon IA."
                    val s = screen; if (step.type in setOf("tocar", "escribir") && s != null && Risk.forbidden(s.packageName)) return "Esa pantalla la tienes que tocar tú, por seguridad."
                    val ask = if (s == null) null else Risk.reason(step, s)
                    if (s == null && step.type in setOf("tocar", "escribir")) { see("Primero mira la pantalla."); continue }
                    if (ask != null && s!!.items.any { it.id == step.id } && !permit((if (step.type == "tocar" && typed.isNotEmpty()) "Escribí «${typed.take(120)}». " else "") + "Voy a $ask. ¿Lo hago?")) return "Bueno, no lo hago."
                    val ok = withContext(Dispatchers.Default) { when (step.type) { "tocar" -> h.tap(step.id); "escribir" -> h.type(step.id, step.text).also { if (it) typed = step.text }; "bajar" -> h.scroll(true); "subir" -> h.scroll(false); "atras" -> h.performGlobalAction(1); "inicio" -> h.performGlobalAction(2); else -> true } }
                    if (step.type != "mirar") delay(1100); see(if (step.type == "mirar") "La pantalla ahora:" else if (ok) "Hecho." else "No se pudo: la pantalla cambió o eso no se puede tocar.")
                }
            }
        }
        return "Son muchos pasos y preferí parar aquí. Dime cómo seguimos."
    }
}
