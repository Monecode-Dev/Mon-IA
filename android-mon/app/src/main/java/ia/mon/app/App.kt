package ia.mon.app

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import ia.mon.app.core.Mascot
import ia.mon.app.core.Routine
import ia.mon.app.core.Routines
import ia.mon.app.core.Tv

class App : Application() { override fun onCreate() { super.onCreate(); me = this; Named.load(); runCatching { org.vosk.LibVosk.setLogLevel(org.vosk.LogLevel.WARNINGS) } }
    companion object { lateinit var me: App private set } }

/** El nombre propio: lo guarda y le enseña al oído cómo suena. */
object Named {
    val shown get() = Prefs.name.ifEmpty { "Mon" }
    private val words by lazy { ia.mon.app.core.Voices(App.me.assets.open("estudio/voces.txt").use { String(it.readBytes()) }) }
    @Synchronized private fun apply() = ia.mon.app.core.WakePhrase.call(Prefs.name, if (Prefs.name.isEmpty()) null else words)
    fun load() { if (Prefs.name.isNotEmpty()) kotlin.concurrent.thread(name = "mon-nombre") { runCatching { apply() }.onFailure { android.util.Log.e("Mon", "nombre", it) } } }
    /** Tarda un momento: se llama fuera de la pantalla. Devuelve lo que hay que contestar. */
    fun set(raw: String): String {
        val n = raw.trim().replace(Regex("\\s+"), " ").split(" ").joinToString(" ") { it.replaceFirstChar(Char::uppercase) }; val own = if (n.equals("Mon", true) || n.equals("Mon IA", true)) "" else n
        if (own.isNotEmpty()) ia.mon.app.core.Sound.problem(own)?.let { return it }
        Prefs.name = own; Prefs.jarvis = false; apply(); return if (own.isEmpty()) "Listo, vuelvo a ser Mon." else "Listo, ahora me llamo $own. Di: Hey $own. También sigo respondiendo a Hey Mon."
    }
}

/** Lo que Mon recuerda en este teléfono. No sale en copias de seguridad (allowBackup=false). */
object Prefs {
    private val p: SharedPreferences get() = App.me.getSharedPreferences("mon", Context.MODE_PRIVATE)
    var listen: Boolean get() = p.getBoolean("listen", true); set(v) = p.edit().putBoolean("listen", v).apply()
    var voice: Mascot get() = runCatching { Mascot.valueOf(p.getString("voice", "TABSY")!!) }.getOrDefault(Mascot.TABSY); set(v) = p.edit().putString("voice", v.name).apply()
    var human: Boolean get() = p.getBoolean("human", false); set(v) = p.edit().putBoolean("human", v).apply()
    var tv: Tv? get() = Tv.fromJson(p.getString("tv", null)); set(v) = p.edit().putString("tv", v?.toJson()).apply()
    var routines: List<Routine> get() = Routines.fromJson(p.getString("comandos", null)); set(v) = p.edit().putString("comandos", Routines.toJson(v)).apply()
    private fun strings(k: String): List<String> = runCatching { org.json.JSONArray(p.getString(k, "[]")).let { a -> (0 until a.length()).map(a::getString) } }.getOrDefault(emptyList())
    var plans: List<ia.mon.app.core.Plan> get() = ia.mon.app.core.Daily.fromJson(p.getString("planes", null)); set(v) = p.edit().putString("planes", ia.mon.app.core.Daily.toJson(v)).apply()
    var shopping: List<String> get() = strings("compras"); set(v) = p.edit().putString("compras", org.json.JSONArray(v).toString()).apply()
    var notes: List<String> get() = strings("notas"); set(v) = p.edit().putString("notas", org.json.JSONArray(v).toString()).apply()
    var city: String? get() = p.getString("ciudad", null); set(v) = p.edit().putString("ciudad", v).apply()
    var home: String? get() = p.getString("casa", null); set(v) = p.edit().putString("casa", v).apply()
    /** Dónde está la casa, para las rutas. Solo si la persona lo dijo y dio permiso de ubicación. */
    var homeAt: Pair<Double, Double>? get() = p.getString("casa_punto", null)?.split(",")?.mapNotNull { it.toDoubleOrNull() }?.takeIf { it.size == 2 }?.let { it[0] to it[1] }; set(v) = p.edit().putString("casa_punto", v?.let { "${it.first},${it.second}" }).apply()
    /** Modo seguridad: el teléfono se vuelve a bloquear cada vez que lo abren. */
    var safe: Boolean get() = p.getBoolean("seguridad", false); set(v) = p.edit().putBoolean("seguridad", v).apply()
    /** El perfil que la persona elige en cada app de películas: paquete → nombre. */
    var profiles: Map<String, String> get() = runCatching { org.json.JSONObject(p.getString("perfiles", "{}")!!).let { o -> o.keys().asSequence().associateWith(o::getString) } }.getOrDefault(emptyMap()); set(v) = p.edit().putString("perfiles", org.json.JSONObject(v).toString()).apply()
    var facts: List<String> get() = runCatching { org.json.JSONArray(p.getString("recuerdos", "[]")).let { a -> (0 until a.length()).map(a::getString) } }.getOrDefault(emptyList()); set(v) = p.edit().putString("recuerdos", org.json.JSONArray(v).toString()).apply()
    var remember: Boolean get() = p.getBoolean("historial", true); set(v) = p.edit().putBoolean("historial", v).apply()
    /** Hoy habla Jarvis en vez de Mon. */
    var jarvis: Boolean get() = p.getBoolean("jarvis", false); set(v) = p.edit().putBoolean("jarvis", v).apply()
    /** Cómo le suena «Hey Mon» con tu voz: solo palabras, nunca audio. */
    var calls: Set<List<String>> get() = p.getStringSet("llamadas", null).orEmpty().map { it.split(" ") }.toSet(); set(v) = p.edit().putStringSet("llamadas", v.map { it.joinToString(" ") }.toSet()).apply()
    /** El nombre propio que la persona le puso. Vacío: Mon. */
    var name: String get() = p.getString("nombre", "").orEmpty(); set(v) = p.edit().putString("nombre", v).apply()
    var refresh: String? get() = p.getString("refresh", null); set(v) = p.edit().putString("refresh", v).apply()
    var verifier: String? get() = p.getString("verifier", null); set(v) = p.edit().putString("verifier", v).apply()
}
