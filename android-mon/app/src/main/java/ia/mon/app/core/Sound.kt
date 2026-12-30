package ia.mon.app.core

import java.text.Normalizer

/** El reconocedor solo oye palabras de su diccionario. Una que no conoce se escribe aquí con otras que sí conoce y suenan igual. Es el mismo algoritmo que monpc/app/sonido.js. */
object Sound {
    fun bare(t: String): String = Normalizer.normalize(t.lowercase().replace("ñ", "\u0001"), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace("\u0001", "ñ")
    private val RULES = listOf("[^a-zñ]" to "", "[cs]h" to "C", "ph" to "f", "h" to "", "qu(?=[ei])" to "k", "gu(?=[ei])" to "G", "g(?=[ei])" to "j", "G" to "g", "c(?=[ei])" to "s", "[cq]" to "k", "z" to "s", "v" to "b", "w" to "gu", "x" to "ks", "ll" to "y", "y$" to "i", "(.)\\1+" to "$1").map { Regex(it.first) to it.second }
    /** Cómo suena en español de América: «vaca» y «baca» son lo mismo. */
    fun of(t: String): String = RULES.fold(bare(t)) { s, (r, to) -> r.replace(s, to) }
    private val NEAR = listOf("bp", "dt", "gk", "mn", "nñ", "lr", "ei", "ou", "sC", "iy", "bg", "jg")
    private fun cost(a: Char, b: Char) = if (a == b) 0.0 else if (NEAR.any { a in it && b in it }) 0.5 else 1.0
    /** Distancia entre dos sonidos; se rinde en cuanto pasa de max. */
    fun far(a: String, b: String, max: Double = 9.0): Double {
        var r = DoubleArray(b.length + 1) { it.toDouble() }
        for (i in 1..a.length) { val n = DoubleArray(b.length + 1); n[0] = i.toDouble(); var low = n[0]; for (j in 1..b.length) { n[j] = minOf(r[j] + 1, n[j - 1] + 1, r[j - 1] + cost(a[i - 1], b[j - 1])); if (n[j] < low) low = n[j] }; if (low > max) return 99.0; r = n }
        return r[b.length]
    }
    private val TAKEN = "hey ey oye ok hola activo pasivo bloquea apaga enciende prende abre busca escucha activa poderes modo todo jarvis mon simon ramon que como cuando donde este esta para por con los las una uno bueno mira ven vamos hoy hay muy mas".split(" ").toSet()
    /** null si el nombre sirve; si no, el motivo. */
    fun problem(name: String): String? { val t = bare(name).replace(Regex("[^a-zñ ]+"), " ").trim()
        return if (t.replace(" ", "").length < 3) "El nombre necesita al menos 3 letras." else if (t.length > 20 || t.split(" ").size > 2) "Elige un nombre más corto, de una o dos palabras." else if (t in TAKEN) "Ese nombre se confunde con otras palabras que digo. Elige otro." else null }
}

class Voices(text: String) {
    private val words = text.split("\n").filter { it.isNotBlank() }; private val sounds = words.map(Sound::of); private val by = words.indices.groupBy({ sounds[it] }, { words[it] })
    /** Las palabras conocidas que suenan igual o casi, de la más parecida a la menos. */
    fun like(word: String, max: Double): List<Pair<Double, String>> { val s = Sound.of(word); return words.indices.mapNotNull { i -> if (Math.abs(sounds[i].length - s.length) > max) null else Sound.far(s, sounds[i], max).takeIf { it <= max }?.let { it to words[i] } }.sortedBy { it.first } }
    /** Formas de decir una palabra: ella misma si la conoce; si no, partida en trozos conocidos o la que más se le parece. */
    fun one(word: String): List<String> {
        val s = Sound.of(word); if (s.isEmpty()) return emptyList(); val same = by[s].orEmpty(); val mine = same.filter { Sound.bare(it) == Sound.bare(word) }; if (mine.isNotEmpty()) return mine.take(3)
        val cuts = ArrayList<List<String>>()
        fun go(i: Int, parts: List<String>) { if (i == s.length) { cuts.add(parts); return }; if (parts.size == 3) return; for (j in s.length downTo i + 2) if (!(i == 0 && j == s.length)) by[s.substring(i, j)]?.let { go(j, parts + it.minBy(String::length)) } }
        go(0, emptyList())
        val best = cuts.sortedWith(compareBy<List<String>> { it.size }.thenByDescending { c -> c.minOf { it.length } }).take(3).map { it.joinToString(" ") }
        return (same.take(3) + best + like(word, if (s.length >= 7) 1.5 else 1.0).filter { it.first > 0 }.take(3).map { it.second }).distinct().take(6)
    }
    fun forms(phrase: String): List<String> { var all = listOf(""); for (w in Sound.bare(phrase).replace(Regex("[^a-zñ ]+"), " ").split(" ").filter { it.isNotEmpty() }) { val f = one(w); if (f.isEmpty()) return emptyList(); all = all.flatMap { a -> f.map { "$a $it".trim() } }.take(8) }; return all.filter { it.isNotEmpty() } }
}
