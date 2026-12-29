package ia.mon.app.core

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import java.text.Normalizer

/** Calculadora: entiende cuentas dichas o escritas y las hace de verdad, sin adivinar. */
object Calc {
    private val MC = MathContext(40)
    class Bad(m: String) : Exception(m)
    private sealed interface T { data class N(val v: BigDecimal) : T; data class Op(val c: Char) : T; data class F(val n: String) : T }

    private val ASK = Regex("^(?:(?:oye|dime|me dices|sabes|a ver|y) )*(?:cuantos? (?:es|son|da|dan|seria|serian|vale|sale|hace|hacen)|calcula(?:me)?|resuelve(?:me)?|(?:cual es )?el resultado de|haz la cuenta(?: de)?|que (?:es|da)|saca(?:me)?|suma(?:me)?|dame)\\s+")
    /** La respuesta hablada, o null si lo dicho no es una cuenta completa. */
    fun answer(said: String): String? {
        val t = WakePhrase.strip(said).let(::plain).replace(ASK, ""); val k = try { tokens(t, false) } catch (e: Bad) { return null } ?: return null
        // Un número suelto no es una cuenta.
        if (k.none { it is T.F || (it is T.Op && it.c in "+-*/^%") } || k.count { it is T.N } < 1 || (k.size == 2 && k[0] == T.Op('-'))) return null
        return try { say(Parser(k).all()) } catch (e: Bad) { e.message!!.ifEmpty { null } }
    }
    /** Para la IA: una expresión con punto decimal, como «(1250*3)-15%». */
    fun exact(expression: String): String = try { show(Parser(tokens(plain(expression), true) ?: throw Bad("")).all()) } catch (e: Bad) { e.message!!.ifEmpty { "No entendí esa cuenta: escríbela con números y + - * / ^ % ( ) raiz()." } }

    private fun plain(s: String) = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").replace(Regex("[¿?¡!=;:\"«»$₡€]"), " ").replace(Regex("[.,](?=\\s|$)"), " ").replace(Regex("\\s+"), " ").trim()
        .replace(Regex("\\b(?:por favor|colones|colon|dolares|euros|pesos)\\b"), " ").replace(Regex("\\s+"), " ").trim()

    private val SMALL = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve".split(" ").withIndex().associate { (i, w) -> w to i } + mapOf("un" to 1, "una" to 1, "veintiun" to 21)
    private val TENS = mapOf("treinta" to 30, "cuarenta" to 40, "cincuenta" to 50, "sesenta" to 60, "setenta" to 70, "ochenta" to 80, "noventa" to 90)
    private val HUNDREDS = mapOf("cien" to 100, "ciento" to 100, "doscientos" to 200, "trescientos" to 300, "cuatrocientos" to 400, "quinientos" to 500, "seiscientos" to 600, "setecientos" to 700, "ochocientos" to 800, "novecientos" to 900)
    private val PHRASES = listOf("dividido entre" to "/", "dividido por" to "/", "dividido para" to "/", "dividido" to "/", "entre" to "/", "multiplicado por" to "*", "por ciento" to "%", "porciento" to "%", "veces" to "*", "por" to "*", "mas" to "+", "menos" to "-",
        "al cuadrado" to "^2", "al cubo" to "^3", "elevado a la" to "^", "elevado al" to "^", "elevado a" to "^", "elevado" to "^", "a la potencia de" to "^", "a la potencia" to "^", "a la" to "^", "raiz cuadrada de" to "raiz", "raiz cuadrada" to "raiz", "raiz cubica de" to "cubica", "raiz de" to "raiz", "la raiz" to "raiz", "sqrt" to "raiz",
        "la mitad de" to "0.5 *", "mitad de" to "0.5 *", "el doble de" to "2 *", "doble de" to "2 *", "el triple de" to "3 *", "triple de" to "3 *", "un cuarto de" to "0.25 *", "un tercio de" to "1 / 3 *", "abre parentesis" to "(", "cierra parentesis" to ")", "×" to "*", "x" to "*", "÷" to "/", "−" to "-", "–" to "-", "**" to "^")
        .sortedByDescending { it.first.length }.map { (a, b) -> (if (a[0].isLetter()) Regex("(?<![a-z])${Regex.escape(a)}(?![a-z])") else Regex(Regex.escape(a))) to " $b " }

    private fun digits(w: String, exact: Boolean): BigDecimal {
        if (exact) return BigDecimal(w.replace(",", ""))
        val dot = w.lastIndexOf('.'); val comma = w.lastIndexOf(',')
        val s = if (dot >= 0 && comma >= 0) { if (dot > comma) w.replace(",", "") else w.replace(".", "").replace(',', '.') } else if (Regex("[1-9][0-9]{0,2}([.,][0-9]{3})+").matches(w)) w.replace(Regex("[.,]"), "") else if (w.count { it == '.' || it == ',' } > 1) throw Bad("") else w.replace(',', '.')
        return BigDecimal(s)
    }
    private fun tokens(text: String, exact: Boolean): List<T>? {
        var t = " $text "; for ((a, b) in PHRASES) t = t.replace(a, Regex.escapeReplacement(b))
        t = t.replace(Regex("([-+*/^%()])"), " $1 "); val w = t.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }; if (w.isEmpty() || w.size > 80) return null
        val out = ArrayList<T>(); var i = 0
        while (i < w.size) {
            val x = w[i]
            when {
                x.length == 1 && x[0] in "+-*/^%()" -> { out.add(T.Op(x[0])); i++ }
                x == "raiz" || x == "cubica" -> { out.add(T.F(x)); i++ }
                x == "de" || x == "del" -> { if (out.lastOrNull() != T.Op('%')) return null; out.add(T.Op('d')); i++ } // «15 % de 340»
                x == "el" || x == "la" -> i++
                else -> {
                    // Un número: cifras o palabras, con «mil», «millones» y «coma cinco».
                    var total = BigDecimal.ZERO; var part = BigDecimal.ZERO; var any = false; var low = 1000
                    while (i < w.size) { val y = w[i]
                        if (Regex("[0-9]+(?:[.,][0-9]+)*|\\.[0-9]+").matches(y)) { if (any && part.signum() != 0) return null; part = digits(y, exact); any = true; low = 0; i++ }
                        else if (y == "y" && any && low == 10 && w.getOrNull(i + 1)?.let { (SMALL[it] ?: 0) in 1..9 } == true) i++
                        else if (y in HUNDREDS && low > 100) { part += BigDecimal(HUNDREDS[y]!!); any = true; low = 100; i++ }
                        else if (y in TENS && low > 10) { part += BigDecimal(TENS[y]!!); any = true; low = 10; i++ }
                        else if (y in SMALL && (low > 10 || (low == 10 && SMALL[y]!! in 1..9 && w[i - 1] == "y"))) { part += BigDecimal(SMALL[y]!!); any = true; low = 0; i++ }
                        else if (y == "mil") { total += (if (part.signum() == 0) BigDecimal.ONE else part) * BigDecimal(1000); part = BigDecimal.ZERO; any = true; low = 1000; i++ }
                        else if ((y == "millon" || y == "millones") && any) { total = (total + part) * BigDecimal(1_000_000); part = BigDecimal.ZERO; low = 1000; i++; if (w.getOrNull(i) == "de") i++ }
                        else if ((y == "coma" || y == "punto") && any && i + 1 < w.size) { i++; val z = StringBuilder(); while (i < w.size && (w[i].all(Char::isDigit) || w[i] in SMALL || w[i] in TENS)) { z.append(if (w[i].all(Char::isDigit)) w[i] else (SMALL[w[i]] ?: TENS[w[i]]).toString()); i++ }; if (z.isEmpty()) return null; part += BigDecimal("0.$z"); break }
                        else break
                    }
                    if (!any) return null; out.add(T.N(total + part))
                }
            }
        }
        return out
    }

    private class Parser(private val k: List<T>) {
        private var i = 0
        private fun op(c: String): Char? = (k.getOrNull(i) as? T.Op)?.c?.takeIf { it in c }?.also { i++ }
        fun all(): BigDecimal { val v = sum(); if (i != k.size) throw Bad(""); return v }
        private var percent = false
        private fun sum(): BigDecimal { var a = product(); while (true) { val o = op("+-") ?: return a; percent = false; val b = product(); val x = if (percent) a.multiply(b, MC) else b; percent = false; a = if (o == '+') a.add(x, MC) else a.subtract(x, MC) } } // «200 más 10 %» es 220
        private fun product(): BigDecimal { var a = sign(); while (true) { val o = op("*/") ?: return a; percent = false; val b = sign(); percent = false; a = if (o == '*') a.multiply(b, MC) else { if (b.signum() == 0) throw Bad("No se puede dividir entre cero."); a.divide(b, MC) } } }
        private fun sign(): BigDecimal = if (op("-") != null) sign().negate() else if (op("+") != null) sign() else power()
        private fun power(): BigDecimal { val a = root(); if (op("^") == null) return a; val e = if (op("-") != null) power().negate() else power()
            if (e.stripTrailingZeros().scale() <= 0) { if (e.abs() > BigDecimal(9999)) throw Bad("Ese número es demasiado grande."); if (a.signum() == 0 && e.signum() < 0) throw Bad("No se puede dividir entre cero."); return a.pow(e.toInt(), MC) }
            if (a.signum() < 0) throw Bad("Esa raíz no tiene resultado real."); return Math.pow(a.toDouble(), e.toDouble()).let { if (it.isInfinite() || it.isNaN()) throw Bad("Ese número es demasiado grande."); BigDecimal(it, MathContext(12)) } }
        private fun root(): BigDecimal { val f = k.getOrNull(i) as? T.F ?: return atom(); i++; val v = if (op("-") != null) root().negate() else root()
            if (f.n == "raiz") { if (v.signum() < 0) throw Bad("Un número negativo no tiene raíz cuadrada real."); return v.sqrt() }
            val c = BigDecimal(Math.cbrt(v.toDouble()), MathContext(14)); val r = c.setScale(0, RoundingMode.HALF_UP); return if (r.pow(3).compareTo(v) == 0) r else c }
        private fun atom(): BigDecimal {
            val v = if (op("(") != null) sum().also { if (op(")") == null) throw Bad(""); percent = false } else (k.getOrNull(i) as? T.N)?.v?.also { i++ } ?: throw Bad("")
            if (op("%") == null) return v; val part = v.divide(BigDecimal(100), MC); if (op("d") != null) { val of = product(); percent = false; return part.multiply(of, MC) }; percent = true; return part
        }
        /** BigDecimal.sqrt no existe en los Android viejos. */
        private fun BigDecimal.sqrt(): BigDecimal { if (signum() == 0) return this; var x = BigDecimal(Math.sqrt(toDouble()).takeIf { it > 0 && it.isFinite() } ?: throw Bad("Ese número es demasiado grande."), MC); repeat(4) { x = x.add(divide(x, MC), MC).divide(BigDecimal(2), MC) }; return x }
    }

    private fun rounded(v: BigDecimal): BigDecimal { val big = v.abs() >= BigDecimal("0.001") || v.signum() == 0; return (if (big) v.setScale(6, RoundingMode.HALF_UP) else v.round(MathContext(4, RoundingMode.HALF_UP))).stripTrailingZeros() }
    private fun show(v: BigDecimal): String = if (v.abs() >= BigDecimal("1e15")) v.round(MathContext(6)).stripTrailingZeros().let { "${it.scaleByPowerOfTen(-(it.precision() - it.scale() - 1)).stripTrailingZeros().toPlainString()} por 10 a la ${it.precision() - it.scale() - 1}" } else rounded(v).toPlainString()
    /** Con coma decimal, que en español la voz lee bien. Si hubo que redondear, lo dice. */
    private fun say(v: BigDecimal): String { val r = show(v); val near = v.abs() >= BigDecimal("1e15") || rounded(v).subtract(v).abs() > v.abs().multiply(BigDecimal("1e-20")); val s = (if (near && v.abs() < BigDecimal("1e15") && v.abs() >= BigDecimal("0.01")) v.setScale(4, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString() else r).replace('.', ',').replace("-", "menos "); return if (near) "Da aproximadamente $s." else "Da $s." }
}
