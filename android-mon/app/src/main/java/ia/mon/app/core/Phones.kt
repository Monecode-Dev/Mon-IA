package ia.mon.app.core

import java.text.Normalizer

/** De texto en español a los sonidos de la voz humana. Es la misma lógica de src/lib/mascots/phones.ts: si cambia una, cambia la otra (PhonesTest las compara). */
object Phones {
    private val UNO = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(" ")
    private val DIEZ = listOf("", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa")
    private val CIEN = listOf("", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos")
    private fun short(t: String) = t.replace(Regex("veintiuno$"), "veintiún").replace(Regex("uno$"), "un")
    fun inFull(n: Long): String {
        fun big(size: Long, one: String, many: String): String { val k = n / size; val r = n % size; return (if (k == 1L) one else "${short(inFull(k))} $many") + if (r != 0L) " ${inFull(r)}" else "" }
        return when {
            n < 30 -> UNO[n.toInt()]
            n < 100 -> DIEZ[(n / 10).toInt()] + if (n % 10 != 0L) " y ${UNO[(n % 10).toInt()]}" else ""
            n == 100L -> "cien"
            n < 1000 -> CIEN[(n / 100).toInt()] + if (n % 100 != 0L) " ${inFull(n % 100)}" else ""
            n < 1_000_000 -> big(1000, "mil", "mil")
            n < 1_000_000_000_000 -> big(1_000_000, "un millón", "millones")
            else -> digits(n.toString())
        }
    }
    private fun digits(s: String) = s.map { UNO[it - '0'] }.joinToString(" ")
    private val LINK = Regex("^(a|y|o|e|u|por|más|menos|es|son|de|del|en|entre|con|igual|mayor|menor|elevado|se|que|para|si|no|dos|tres|punto|coma|como|solo|cada|al|cuando|porque|ya)$", RegexOption.IGNORE_CASE)
    private val NUM = Regex("([0-9]+)(?:([.,])([0-9]+))?(\\s+(\\p{L}+))?")
    fun numbers(t: String): String {
        val a = t.replace(Regex("(\\p{L})(?=[0-9])|([0-9])(?=\\p{L})")) { it.value + " " }
            .replace(Regex("(?<![A-Za-z0-9_])([0-9]{1,2}):([0-5][0-9])(?![A-Za-z0-9_])")) { "${it.groupValues[1]} ${if (it.groupValues[2].toInt() != 0) "y ${it.groupValues[2].toInt()}" else "en punto"}" }
            .replace(Regex("([0-9])\\.(?=[0-9]{3}(?:[^0-9]|$))(?![0-9]{3}\\.[0-9]{1,2}(?![A-Za-z0-9_]))"), "$1")
        return NUM.replace(a) { m ->
            val x = m.groupValues[1]; val mark = m.groupValues[2]; val b = m.groupValues[3]; val tail = m.groupValues[4]; val next = m.groupValues[5]
            var w = if (x.length > 1 && x[0] == '0' || x.length > 12) digits(x) else inFull(x.toLong())
            if (b.isNotEmpty()) w += " ${if (mark == ",") "coma" else "punto"} ${if (b.length > 3 || b[0] == '0') digits(b) else inFull(b.toLong())}"
            else if (next.isNotEmpty() && !LINK.matches(next)) w = if (Regex("(a|as|ión|iones|dad|dades)$").containsMatchIn(next) && !Regex("(ma|mas|día|días)$").containsMatchIn(next)) w.replace(Regex("uno$"), "una").replace(Regex("cientos(?![A-Za-z0-9_])"), "cientas") else short(w)
            w + tail
        }
    }

    private val LETTER = mapOf('a' to "a", 'b' to "be", 'c' to "ce", 'd' to "de", 'e' to "e", 'f' to "efe", 'g' to "ge", 'h' to "hache", 'i' to "i", 'j' to "jota", 'k' to "ka", 'l' to "ele", 'm' to "eme", 'n' to "ene", 'ñ' to "eñe", 'o' to "o", 'p' to "pe", 'q' to "cu", 'r' to "erre", 's' to "ese", 't' to "te", 'u' to "u", 'v' to "ve", 'w' to "doble u", 'x' to "equis", 'y' to "ye", 'z' to "zeta")
    private val SPELL = setOf("ESP", "DNI", "ADN", "PDF", "PNG", "GPS")
    private val SOFT = "el la los las lo le les me te se nos al del de a en con por para sin y e o u ni que si mi tu su mis tus sus un porque como cuando donde pues aunque mientras desde hasta entre sobre pero".split(" ").toSet()
    private val ACUTE = mapOf('á' to 'a', 'é' to 'e', 'í' to 'i', 'ó' to 'o', 'ú' to 'u')
    private class S(val p: String, val v: Boolean = false, val hit: Boolean = false)

    private fun sounds(w: String): List<S> {
        val out = ArrayList<S>()
        fun at(i: Int): Char? = w.getOrNull(i)
        fun plain(c: Char): Char = ACUTE[c] ?: if (c == 'ü') 'u' else c
        fun isV(c: Char?): Boolean = c != null && plain(c) in "aeiou"
        fun add(p: String) { out.add(S(p)) }
        var i = -1
        while (++i < w.length) {
            val c = w[i]; val n = at(i + 1); val soft = n != null && n in "eiéí"
            if (isV(c)) {
                val b = plain(c); val prev = out.lastOrNull()
                if ((c == 'i' || c == 'u' || c == 'ü') && isV(n) && c != n && prev?.v != true) { add(if (c == 'i') "j" else "w"); continue }
                if ((c == 'i' || c == 'u') && prev?.v == true && prev.p != b.toString() && !(isV(n) && n!! !in "iu") && prev.p != "i" && prev.p != "u") { add(if (c == 'i') "ɪ" else "ʊ"); continue }
                if ((c == 'i' || c == 'u') && prev?.v == true && isV(n)) { add(if (c == 'i') "ʝ" else "w"); continue }
                out.add(S(b.toString(), true, c in ACUTE)); continue
            }
            when (c) {
                'h' -> Unit
                'c' -> if (n == 'h') { add("tʃ"); i++ } else if (!(soft && out.lastOrNull()?.p == "s")) add(if (soft) "s" else "k")
                'z', 'ç' -> add("s")
                'q' -> { add("k"); if (n == 'u') i++ }
                'g' -> if (soft) add("x") else { add("ɡ"); if (n == 'u' && at(i + 2)?.let { it in "eiéí" } == true) i++ }
                'j' -> add("x")
                'l' -> if (n == 'l') { add(if (i > 0) "jj" else "ʝ"); i++ } else if (out.lastOrNull()?.p != "l") add("l")
                'p' -> if (n == 'h') { add("f"); i++ } else if (out.lastOrNull()?.p != "p") add("p")
                'ñ' -> add("ɲ"); 'v', 'b' -> add("b"); 'w' -> add("w")
                'x' -> { if (i > 0) add("k"); add("s") }
                's' -> if (n == 'h') { add("ʃ"); i++ } else if (out.lastOrNull()?.p != "s") add("s")
                'r' -> if (n == 'r') { add("r"); i++ } else add(if (i == 0 || w[i - 1] in "nls") "r" else "ɾ")
                'y' -> { val prev = out.lastOrNull(); if (isV(n)) add("ʝ") else if (prev?.v == true) add(if (prev.p == "u") "j" else "ɪ") else out.add(S("i", true)) }
                else -> if (c in "dfkmnt" && out.lastOrNull()?.p != c.toString()) add(c.toString())
            }
        }
        return out
    }
    private fun word(raw: String, end: Boolean): String {
        val w = raw.lowercase(); val s = sounds(w); val v = s.indices.filter { s[it].v }; if (v.isEmpty()) return s.joinToString("") { it.p }
        var hit = v.indexOfFirst { s[it].hit }; val soft = hit < 0 && !end && w in SOFT
        if (hit < 0) hit = if (v.size == 1) 0 else if (Regex("[aeiouns]$|[^aeiou]y$").containsMatchIn(w)) v.size - 2 else v.size - 1
        return s.mapIndexed { i, x ->
            val k = v.indexOf(i); val p = if (x.p == "e" && k == hit && s.getOrNull(i + 1)?.p == "n" && s.getOrNull(i + 2)?.v == false) "ɛ" else x.p
            (if (soft || k < 0) "" else if (k == hit) "ˈ" else if ((k == 0 && hit >= 2) || (w.endsWith("mente") && w.length > 7 && k == v.size - 2)) "ˌ" else "") + p
        }.joinToString("")
    }
    private val WORDS = Regex("\\p{L}+"); private val END = Regex("^\\s*([.,;:!?]|$)")
    fun phones(text: String): String {
        var t = WORDS.replace(numbers(text)) { m -> val w = m.value
            if (w.length > 1 && w == w.uppercase() && (w in SPELL || !Regex("[AEIOUÁÉÍÓÚ]").containsMatchIn(w))) w.lowercase().map { LETTER[it] ?: it.toString() }.joinToString(" ")
            else if (w.length == 1 && !Regex("[aeouyáéíóú]", RegexOption.IGNORE_CASE).containsMatchIn(w)) LETTER[w.lowercase()[0]] ?: w else w }
        t = t.replace(Regex("\\.{2,}"), ".").replace(Regex("([!?])[.!?]+"), "$1").replace(Regex("[-–—_'’]"), " ")
        val all = t; t = WORDS.replace(all) { word(Normalizer.normalize(it.value, Normalizer.Form.NFC), END.containsMatchIn(all.substring(it.range.last + 1))) }
        t = t.replace(Regex("[^\\p{L}ˈˌ .,;:!?]"), " ").replace(Regex("\\s+([.,;:!?])"), "$1").replace(Regex("\\s+"), " ").trim()
        return t.replace(Regex("n(?=[ˈˌ ]*[bpm])"), "m").replace(Regex("n(?= ?[ˈˌ]?ɡ| [ˈˌ]?w)"), "ŋ")
            .replace(Regex("([^\\s.,;:!?ˈˌmnŋ])([ ˈˌ]*)([bdɡ])")) { val (a, gap, c) = it.destructured; if (c == "d" && a == "l") it.value else a + gap + when (c) { "b" -> "β"; "d" -> "ð"; else -> "ɣ" } }
            .replace(Regex("ð(?=$|[ .,;:!?s])"), "d")
    }
    private val ID = mapOf(' ' to 3, '.' to 10, ',' to 8, ';' to 12, ':' to 11, '!' to 4, '?' to 13, 'a' to 14, 'b' to 15, 'd' to 17, 'e' to 18, 'f' to 19, 'i' to 21, 'j' to 22, 'k' to 23, 'l' to 24, 'm' to 25, 'n' to 26, 'o' to 27, 'p' to 28, 'r' to 30, 's' to 31, 't' to 32, 'u' to 33, 'w' to 35, 'x' to 36, 'ɲ' to 82, 'ɾ' to 92, 'ʝ' to 115, 'β' to 125, 'ð' to 41, 'ɣ' to 68, 'ŋ' to 44, 'ʃ' to 96, 'ɡ' to 66, 'ɪ' to 74, 'ʊ' to 100, 'ɛ' to 61, 'ˈ' to 120, 'ˌ' to 121)
    fun ids(sound: String): LongArray { val o = arrayListOf(1L, 0L); for (c in sound) ID[c]?.let { o.add(it.toLong()); o.add(0) }; o.add(2); return o.toLongArray() }
}

/** Prepara lo que se dice en voz alta: sin Markdown, enlaces ni emojis. */
object Speech {
    fun clean(t: String): String = t.replace(Regex("```[\\s\\S]*?(```|$)"), " ").replace(Regex("\\[([^\\]]+)]\\([^)]*\\)"), "$1").replace(Regex("https?://\\S+"), " el enlace ")
        .replace(Regex("[\\p{So}\\p{Cn}\\p{Cs}\\u200d\\ufe0f]"), " ").replace(Regex("[*_`#>|~«»\"“”]"), "").replace(Regex("\\bMon IA\\b"), "Mon i a").replace(Regex("\\bIA\\b"), "inteligencia artificial")
        .replace(Regex("(\\d)\\s?%"), "$1 por ciento").replace(Regex("\\s+"), " ").trim()
    /** Frases cortas, para que la voz empiece pronto. */
    fun phrases(t: String, max: Int = 200): List<String> {
        val out = ArrayList<String>()
        for (s in Regex("[^.!?]+(?:[.!?]+|$)").findAll(t).map { it.value.trim() }) {
            var rest = s
            while (rest.length > max) { val cut = rest.lastIndexOf(", ", max).takeIf { it > 50 }?.plus(1) ?: rest.lastIndexOf(' ', max).takeIf { it > 40 } ?: max; out.add(rest.substring(0, cut).trim()); rest = rest.substring(cut).trim() }
            if (rest.none { it.isLetterOrDigit() }) continue
            if (out.isNotEmpty() && !(out.size == 1 && out[0].length > 12) && out.last().length + rest.length < 100) out[out.size - 1] = out.last() + " " + rest else out.add(rest)
        }
        // La primera parte sale sola y corta: así empieza a hablar antes.
        out.firstOrNull()?.takeIf { it.length > 70 }?.let { f -> val cut = Regex("[,;:] ").findAll(f).map { it.range.first + 1 }.firstOrNull { it in 20..90 }; if (cut != null) { out[0] = f.substring(0, cut); out.add(1, f.substring(cut).trim()) } }
        return out
    }
}

/** Los personajes de Codyslearn, más Jarvis: tono de su voz original y ajustes de su voz humana (los mismos de la web). */
enum class Mascot(val title: String, val desc: String, val pitch: Float, val tone: Float, val pace: Float, val life: Float) {
    CODY("Cody", "Curioso y paciente", 1.3f, 1.05f, 0.96f, 0.7f), PHONY("Phony", "Acelerado y fiestero", 1.6f, 1.16f, 0.9f, 0.8f), TABSY("Tabsy", "Tranquila y clara", 1.15f, 1f, 1f, 0.667f),
    JARVIS("Jarvis", "Sereno y elegante", 0.72f, 0.86f, 0.98f, 0.5f), CALC("Calc", "Seria y grave", 0.8f, 0.9f, 1.02f, 0.55f), ARDUY("Arduy", "Inventora y muy aguda", 1.75f, 1.12f, 0.94f, 0.75f), SISTEMA("Voz del teléfono", "La voz normal en español", 1f, 1f, 1f, 0.667f)
}
