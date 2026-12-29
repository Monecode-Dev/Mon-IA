package ia.mon.app

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import ia.mon.app.core.Mascot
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
    var refresh: String? get() = p.getString("refresh", null); set(v) = p.edit().putString("refresh", v).apply()
    var verifier: String? get() = p.getString("verifier", null); set(v) = p.edit().putString("verifier", v).apply()
}
