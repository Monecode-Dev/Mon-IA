package ia.mon.app

import ia.mon.app.core.Memory
import ia.mon.app.core.Talk
import java.io.File

/** El historial y los recuerdos, guardados en este teléfono. */
object Memo {
    private val file get() = File(App.me.filesDir, "historial.json"); private var all: List<Talk>? = null
    @get:Synchronized val talks: List<Talk> get() = all ?: Memory.fromJson(runCatching { file.readText() }.getOrNull()).also { all = it }
    @Synchronized fun add(you: String, mon: String) { if (!Prefs.remember || you.isBlank() || Memory.secret(you)) return; val now = (talks + Talk(System.currentTimeMillis(), you.take(500), mon.take(1000))).takeLast(Memory.TALKS); all = now; runCatching { val t = File(file.path + ".n"); t.writeText(Memory.toJson(now)); t.renameTo(file) } }
    @Synchronized fun clear() { all = emptyList(); file.delete() }
}
