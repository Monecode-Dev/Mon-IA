package ia.mon.app.core

/** Mon o Jarvis: misma asistente, otra manera de hablar. */
object Persona {
    val HELLO = listOf("A la orden.", "Dígame.", "Aquí estoy.", "¿En qué le ayudo?")
    const val SYSTEM = "Ahora te llamas Jarvis: trata a la persona de usted, con calma y elegancia de mayordomo, precisión y un toque de humor seco. No uses «señor» ni «señora» salvo que te lo pida. No digas que eres Mon IA."
    /** «Te llamas Nova»: el nombre nuevo, o null si no era eso. */
    fun rename(text: String): String? = Regex("^(?:(?:ahora|desde ahora|a partir de ahora|desde hoy) )?(?:te llamas|te llamaras|tu nombre es|tu nombre sera|quiero llamarte|quiero que te llames|te voy a llamar|cambia tu nombre a|ponte de nombre) ([a-zñ ]{2,24})$").find(Commands.bare(text))?.groupValues?.get(1)?.takeIf { !Regex("^(?:como|asi|que)\\b").containsMatchIn(it) }
    private val SWAP = listOf("Listo." to "Hecho.", "Bueno, no lo hago." to "Entendido, no lo haré.", "Bueno, no llamo." to "Entendido, no llamaré.", "Bueno, lo dejo." to "Entendido, lo dejo como está.", "Bueno, no lo guardo." to "Entendido, no lo guardo.", "¿Lo hago?" to "¿Procedo?", "Te muestro" to "Le muestro", "Aquí tienes" to "Aquí tiene", "Tienes " to "Tiene ", "Desbloquea el teléfono y te ayudo con eso." to "Desbloquee el teléfono y le ayudo con eso.", "Algo falló. Inténtalo otra vez." to "Algo falló. Inténtelo de nuevo, por favor.", "Dime sí o no." to "¿Sí o no?")
    fun style(text: String, jarvis: Boolean) = if (!jarvis) text else SWAP.fold(text) { t, (a, b) -> t.replace(a, b) }
}

/** En modo activo nadie dice «Hey Mon»: hay que distinguir lo que es para Mon de una conversación o la tele. */
object Live {
    private val ASKS = Regex("^(?:que|cual|cuales|quien|quienes|como|cuando|cuanto|cuanta|cuantos|cuantas|donde|por que|dime|dame|cuentame|explicame|ayudame|enseñame|muestrame|busca|abre|escribe|escribele|manda|mandale|envia|enviale|responde|entra|lee|leeme|pon|haz|crea|quiero que|necesito que|puedes|podrias|recuerdame|traduce|calcula|resume|revisa|cierra)\\b")
    /** ¿Se atiende? Las órdenes de una sola palabra («pausa», «atrás») piden decir el nombre: la tele las dice a cada rato. */
    fun forMon(text: String, tvRecent: Boolean, mine: List<Routine>): Boolean {
        if (WakePhrase.who(text) != null) return true; val t = Commands.bare(text); if (t.isEmpty()) return false
        if (Routines.find(text, mine) != null) return true; if (t.split(" ").size < 2) return false
        return Understand.command(text, tvRecent).let { it != null && it != Command.Stop } || Routines.request(text) != null || Modes.request(text) != null || Holos.request(text) != null || Daily.request(text) != null || Memory.request(text) != null || (t.split(" ").size >= 3 && ASKS.containsMatchIn(t))
    }
}
