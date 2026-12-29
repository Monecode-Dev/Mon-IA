package ia.mon.app.core

/** Control remoto por infrarrojo, para teléfonos que traen el emisor. Son las señales del control Samsung: sirven en casi cualquier tele de la marca, aunque no tenga wifi. */
object Infrared {
    const val HZ = 38_000
    private const val T = 560
    private val CODES = mapOf("ON" to 0x99, "OFF" to 0x98, "KEY_POWER" to 0x02, "KEY_SOURCE" to 0x01, "KEY_VOLUP" to 0x07, "KEY_VOLDOWN" to 0x0B, "KEY_MUTE" to 0x0F, "KEY_CHUP" to 0x12, "KEY_CHDOWN" to 0x10,
        "KEY_1" to 0x04, "KEY_2" to 0x05, "KEY_3" to 0x06, "KEY_4" to 0x08, "KEY_5" to 0x09, "KEY_6" to 0x0A, "KEY_7" to 0x0C, "KEY_8" to 0x0D, "KEY_9" to 0x0E, "KEY_0" to 0x11,
        "KEY_UP" to 0x60, "KEY_DOWN" to 0x61, "KEY_LEFT" to 0x65, "KEY_RIGHT" to 0x62, "KEY_ENTER" to 0x68, "KEY_RETURN" to 0x58, "KEY_HOME" to 0x79, "KEY_MENU" to 0x1A)
    /** Los 32 bits que salen: la marca dos veces, la tecla y su contrario; de cada byte, primero el bit bajo. */
    fun bits(key: String): List<Boolean>? = CODES[key]?.let { c -> listOf(7, 7, c, c xor 255).flatMap { b -> (0..7).map { (b shr it) and 1 == 1 } } }
    /** Encendido y apagado alternos, en microsegundos. */
    fun pattern(key: String): IntArray? = bits(key)?.let { b -> intArrayOf(4500, 4500) + b.flatMap { listOf(T, if (it) 1690 else T) } + intArrayOf(T, 45_000) }
}
