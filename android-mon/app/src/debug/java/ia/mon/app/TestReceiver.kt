package ia.mon.app

import android.content.*
import android.util.Base64
import android.util.Log
import ia.mon.app.core.*
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread

/** Solo en la versión de pruebas (no va en el APK final): hace de persona y de IA para probar tareas completas. */
class TestReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val o = JSONObject(String(Base64.decode(i.getStringExtra("x"), 0)))
        fun list(k: String) = o.optJSONArray(k)?.let { a: JSONArray -> ArrayDeque((0 until a.length()).map { a.getString(it) }) }
        Cloud.script = list("ia"); Ear.script = list("oye") ?: ArrayDeque()
        if (o.has("tele")) { thread { runCatching { TvLink.tv.connect(TvLink.tv.info(o.getString("tele"))!!, true) }.onSuccess { Prefs.tv = it; Log.i("MonPrueba", "tele ${it.name} clave ${it.token}") }.onFailure { Log.i("MonPrueba", "tele FALLÓ", it) } }; return }
        if (o.has("vivo")) Log.i("MonPrueba", "para mí: " + Assistant.overheard(o.getString("vivo"), ShortArray(0)))
        if (o.has("orden")) Assistant.wake(o.getString("orden"))
        if (o.has("mira")) HandsService.me?.let { h -> Log.i("MonPrueba", "ventanas ${h.windows.map { "${it.type} ${it.isActive} ${it.root?.packageName}" }} raiz ${h.rootInActiveWindow?.packageName} flags ${h.serviceInfo?.flags}") }
        if (o.has("mira")) HandsService.me?.look()?.let { Log.i("MonPrueba", Agent.describe(it)) } ?: Log.i("MonPrueba", "sin manos")
        if (o.has("voz")) thread { val t = System.nanoTime(); val a = HumanVoice.say(o.getString("voz"), Mascot.TABSY); Log.i("MonPrueba", "voz humana: ${a.size / 22050.0} s de audio, pico ${a.max()}, tardó ${(System.nanoTime() - t) / 1_000_000} ms") }
    }
}
