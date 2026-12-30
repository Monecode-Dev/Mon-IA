package ia.mon.app

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import kotlinx.coroutines.*

/** Lo que Android arranca cuando Mon IA es la app de asistente digital. Desde aquí sí se puede escuchar en segundo plano. */
class MonInteractionService : VoiceInteractionService() {
    override fun onReady() { super.onReady(); me = this; WakeService.start(this) }
    override fun onLaunchVoiceAssistFromKeyguard() { showSession(Bundle(), 0) }
    override fun onShutdown() { me = null; super.onShutdown() }
    override fun onDestroy() { if (me === this) me = null; super.onDestroy() }
    companion object {
        @Volatile var me: MonInteractionService? = null; private set
        var session: MonSession? = null
        fun isMine(c: Context) = isActiveService(c, ComponentName(c, MonInteractionService::class.java))
        fun show() { runCatching { me?.showSession(Bundle().apply { putBoolean("voz", true) }, 0) } }
        fun hide() { runCatching { session?.hide() } }
    }
}
class MonSessionService : VoiceInteractionSessionService() { override fun onNewSession(a: Bundle?): VoiceInteractionSession = MonSession(this) }

/** La tarjeta que aparece encima de cualquier app mientras hablas con Mon. */
class MonSession(c: Context) : VoiceInteractionSession(c) {
    private var scope: CoroutineScope? = null
    override fun onCreateContentView(): android.view.View = Ui.Card(context) { Assistant.stop(); hide() }.also { card = it }
    private var card: Ui.Card? = null
    override fun onShow(args: Bundle?, flags: Int) {
        super.onShow(args, flags); MonInteractionService.session = this; scope?.cancel(); if (!shown) card?.enter(); shown = true // el panel puede haber salido ya, mientras te oía
        scope = CoroutineScope(Dispatchers.Main).also { s -> s.launch { Assistant.view.collect { card?.show(it) } } }
        if (args?.getBoolean("voz") != true) Assistant.open()
    }
    private var shown = false
    override fun onHide() { shown = false; scope?.cancel(); super.onHide() }
    override fun onBackPressed() { Assistant.stop(); super.onBackPressed() }
    override fun onDestroy() { if (MonInteractionService.session === this) MonInteractionService.session = null; super.onDestroy() }
}
/** Para el botón o gesto de asistente cuando Android llama a la app en vez de al servicio. */
class AssistActivity : Activity() {
    private val scope = MainScope()
    override fun onCreate(s: Bundle?) {
        super.onCreate(s); val card = Ui.Card(this) { Assistant.stop(); finish() }; setContentView(card); card.enter(); Assistant.open()
        scope.launch { var began = false; Assistant.view.collect { card.show(it); if (it.mood != Mood.QUIET) began = true else if (began) finish() } }
    }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
}
