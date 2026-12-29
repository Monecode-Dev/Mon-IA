package ia.mon.app

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import ia.mon.app.core.Mascot
import ia.mon.app.core.Routine
import ia.mon.app.core.Routines
import ia.mon.app.core.Tv

class App : Application() { override fun onCreate() { super.onCreate(); me = this; runCatching { org.vosk.LibVosk.setLogLevel(org.vosk.LogLevel.WARNINGS) } }
    companion object { lateinit var me: App private set } }

/** Lo que Mon recuerda en este teléfono. No sale en copias de seguridad (allowBackup=false). */
object Prefs {
    private val p: SharedPreferences get() = App.me.getSharedPreferences("mon", Context.MODE_PRIVATE)
    var listen: Boolean get() = p.getBoolean("listen", true); set(v) = p.edit().putBoolean("listen", v).apply()
    var voice: Mascot get() = runCatching { Mascot.valueOf(p.getString("voice", "TABSY")!!) }.getOrDefault(Mascot.TABSY); set(v) = p.edit().putString("voice", v.name).apply()
    var human: Boolean get() = p.getBoolean("human", false); set(v) = p.edit().putBoolean("human", v).apply()
    var tv: Tv? get() = Tv.fromJson(p.getString("tv", null)); set(v) = p.edit().putString("tv", v?.toJson()).apply()
    var routines: List<Routine> get() = Routines.fromJson(p.getString("comandos", null)); set(v) = p.edit().putString("comandos", Routines.toJson(v)).apply()
    var facts: List<String> get() = runCatching { org.json.JSONArray(p.getString("recuerdos", "[]")).let { a -> (0 until a.length()).map(a::getString) } }.getOrDefault(emptyList()); set(v) = p.edit().putString("recuerdos", org.json.JSONArray(v).toString()).apply()
    var remember: Boolean get() = p.getBoolean("historial", true); set(v) = p.edit().putBoolean("historial", v).apply()
    /** Hoy habla Jarvis en vez de Mon. */
    var jarvis: Boolean get() = p.getBoolean("jarvis", false); set(v) = p.edit().putBoolean("jarvis", v).apply()
    /** Cómo le suena «Hey Mon» con tu voz: solo palabras, nunca audio. */
    var calls: Set<List<String>> get() = p.getStringSet("llamadas", null).orEmpty().map { it.split(" ") }.toSet(); set(v) = p.edit().putStringSet("llamadas", v.map { it.joinToString(" ") }.toSet()).apply()
    var refresh: String? get() = p.getString("refresh", null); set(v) = p.edit().putString("refresh", v).apply()
    var verifier: String? get() = p.getString("verifier", null); set(v) = p.edit().putString("verifier", v).apply()
}
