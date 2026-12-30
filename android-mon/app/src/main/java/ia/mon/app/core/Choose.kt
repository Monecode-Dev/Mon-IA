package ia.mon.app.core

/** Decide con lo que devuelve el dictado: cuál de sus versiones usar y si ya se puede dejar de esperar. */
object Choose {
    private fun known(t: String, mine: List<Routine>) = Routines.find(t, mine) != null || Commands.parse(t).let { it != null && it !is Command.Call && it !is Command.OpenApp }
    /** La primera versión manda, salvo que sea corta, no signifique nada y otra sí sea una orden: «apaga la vela» / «apaga la tele». */
    fun best(all: List<String>, mine: List<Routine>): String {
        val top = all.firstOrNull().orEmpty(); if (top.isEmpty() || Commands.parse(top) != null || known(top, mine) || Commands.bare(top).split(" ").size > 6) return top
        return all.drop(1).firstOrNull { known(it, mine) } ?: all.firstOrNull { Commands.parse(it) == null && Understand.command(it) != null } ?: top
    }
    /** Órdenes que no cambian de sentido si la persona sigue hablando. Alarmas, llamadas, búsquedas y números esperan. */
    fun complete(t: String, mine: List<Routine>): Boolean = wait(t, mine) == SURE
    const val SURE = 500L
    /** Cuánto silencio basta para no esperar más, en milisegundos, o null si hay que dejar terminar al dictado. */
    fun wait(t: String, mine: List<Routine>): Long? {
        val k = Routines.key(t); if (mine.any { Routines.key(it.phrase) == k }) return if (mine.none { Routines.key(it.phrase).startsWith("$k ") }) SURE else 900
        return when (Commands.parse(t)) { is Command.TvPower, is Command.TvApp, is Command.Torch, is Command.Media, is Command.Nav, is Command.Ask, is Command.Panel, is Command.Mode, is Command.Speak -> SURE; is Command.Tile -> SURE; is Command.Watch, is Command.Sum, is Command.TvKey, is Command.Volume, is Command.Search, is Command.Go, is Command.TvChannel, is Command.Timer -> 900; else -> null }
    }
}
