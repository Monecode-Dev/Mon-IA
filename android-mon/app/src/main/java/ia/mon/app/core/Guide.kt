package ia.mon.app.core

/** La mini guía. Es la misma que ve la persona en la app y la que conoce la IA, para que nunca digan cosas distintas. */
object Guide {
    /** @param free funciona sin cuenta y sin gastar mensajes. */
    data class Section(val title: String, val free: Boolean, val examples: List<String>)
    val ALL = listOf(
        Section("Llamarme", true, listOf("Mon activo", "Mon pasivo", "Jarvis, modo activo", "Mon, bloquea mi teléfono", "Mon, apaga mi teléfono", "Vuelve a ser Mon IA")),
        Section("Tele Samsung", true, listOf("Enciende la tele", "Apaga la tele", "Sube el volumen de la tele 5", "Pon la tele en silencio", "Canal 7 en la tele", "Abre Netflix en la tele", "Pausa la tele", "Pon HDMI 1 en la tele")),
        Section("Abrir y buscar", true, listOf("Abre WhatsApp", "Busca recetas fáciles en YouTube", "Busca mi canción favorita en Spotify", "Llévame a la farmacia más cercana", "Abre los ajustes de wifi")),
        Section("Teléfono", true, listOf("Pon una alarma a las 7 y media", "Pon un temporizador de 10 minutos", "Pon el volumen al 50", "Prende la linterna", "Siguiente canción", "Toma una captura", "Muestra las notificaciones", "Bloquea la pantalla", "Llama a mamá")),
        Section("Preguntas rápidas", true, listOf("¿Qué hora es?", "¿Qué fecha es?", "¿Cuánta batería tengo?", "¿Qué puedes hacer?")),
        Section("Comandos rápidos", true, listOf("Crea un comando", "Cuando diga modo cine enciende la tele y luego abre Netflix en la tele", "¿Qué comandos tengo?", "Borra el comando modo cine")),
        Section("Calculadora", true, listOf("¿Cuánto es 25 por 48?", "¿Cuánto es el 15 % de 3400?", "Raíz cuadrada de 144", "Dos mil quinientos entre 4 más 10", "80 menos 20 por ciento")),
        Section("Memoria", true, listOf("Recuerda que mi equipo es Saprissa", "¿Qué recuerdas de mí?", "Olvida lo de mi equipo", "¿Qué te dije antes?", "Borra el historial")),
        Section("Usar otras apps por ti", false, listOf("Abre WhatsApp y escríbele a Ana que ya voy", "Entra a YouTube y pon el primer video de gatos", "Lee lo que dice la pantalla", "Abre ajustes y entra a batería")),
        Section("Conversar", false, listOf("Explícame qué es un volcán", "Dame una idea para la cena", "¿Cómo se dice gracias en japonés?")))
    const val SPOKEN = "Puedo manejar tu tele, abrir apps, buscar videos y lugares, poner alarmas, cambiar el volumen y llamar. También uso otras apps por ti, recuerdo lo que me pides y hago tus comandos rápidos. En la app Mon IA está la mini guía con ejemplos."
    /** Las órdenes directas, para que la IA las use en vez de tocar la pantalla. */
    val ORDERS = ALL.filter { it.title in setOf("Abrir y buscar", "Teléfono") }.flatMap { it.examples }.joinToString("; ") { it.trim('¿', '?').lowercase() }
}
