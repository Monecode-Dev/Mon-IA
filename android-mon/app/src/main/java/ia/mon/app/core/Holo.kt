package ia.mon.app.core

import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*

/** Una pieza del holograma: segmentos (x,y,z de a pares) y puntos sueltos. Todo cabe en un cubo de -1 a 1. */
class Part(val name: String, val tone: Int = 0) {
    var lines = FloatArray(0); private set; var dots = FloatArray(0); private set
    private var ln = 0; private var dn = 0; private var lb = FloatArray(1024); private var db = FloatArray(256)
    fun line(ax: Float, ay: Float, az: Float, bx: Float, by: Float, bz: Float) { if (ln + 6 > lb.size) lb = lb.copyOf(lb.size * 2); lb[ln++] = ax; lb[ln++] = ay; lb[ln++] = az; lb[ln++] = bx; lb[ln++] = by; lb[ln++] = bz }
    fun dot(x: Float, y: Float, z: Float) { if (dn + 3 > db.size) db = db.copyOf(db.size * 2); db[dn++] = x; db[dn++] = y; db[dn++] = z }
    fun done(): Part { lines = lb.copyOf(ln); dots = db.copyOf(dn); return this }
    val size get() = lines.size / 6 + dots.size / 3
    fun map(f: (FloatArray) -> Unit): Part { val v = FloatArray(3); for (a in listOf(lines, dots)) for (i in a.indices step 3) { v[0] = a[i]; v[1] = a[i + 1]; v[2] = a[i + 2]; f(v); a[i] = v[0]; a[i + 1] = v[1]; a[i + 2] = v[2] }; return this }
    fun center(): FloatArray { val c = FloatArray(3); val a = if (lines.isNotEmpty()) lines else dots; if (a.isEmpty()) return c; for (i in a.indices) c[i % 3] += a[i]; for (i in 0..2) c[i] = c[i] / (a.size / 3); return c }
}
data class Holo(val title: String, val parts: List<Part>, val facts: List<String> = emptyList(), val credit: String = "")

object Holos {
    /** El tiempo entra dos veces (t y tf): una misma variable con distinta precisión en cada parte no enlaza en GLES 2. */
    const val VERTEX = """attribute vec4 a; uniform mat4 m; uniform vec3 off; uniform float t; uniform float b; uniform vec2 px; uniform float ps; varying float y; varying float e; varying float d;
void main(){ float s=a.w; float p=clamp(b*1.7-s*0.7,0.0,1.0); p=1.0-pow(1.0-p,3.0); float ang=s*40.0+(1.0-p)*5.0; vec3 far=vec3(cos(ang),sin(s*91.0),sin(ang))*(2.6+s);
 vec3 v=mix(a.xyz*0.2+far,a.xyz,p)+off; float g=step(0.985,fract(sin(floor(t*9.0)+floor(v.y*14.0)*7.3)*437.5)); v.x+=g*0.02; y=v.y; e=1.0-p; vec4 q=m*vec4(v,1.0); d=clamp(1.75-q.w*0.28,0.25,1.2); q.xy+=px*q.w; gl_Position=q; gl_PointSize=ps*(1.0+2.0*e); }"""
    const val FRAGMENT = """precision mediump float; uniform vec3 c; uniform float al; uniform float tf; varying float y; varying float e; varying float d;
void main(){ float scan=0.82+0.18*sin(y*110.0+tf*5.0); float band=smoothstep(0.10,0.0,abs(y-(fract(tf*0.22)*3.0-1.5))); vec3 k=mix(c,vec3(1.0,0.75,0.3),e*0.8)+band*0.35; float o=al*scan*d*(1.0+band+e); gl_FragColor=vec4(k*o,o*0.6); }"""
    // ───── Formas ─────
    private fun grid(p: Part, a: Int, b: Int, f: (Float, Float) -> FloatArray, stepA: Int = 1, stepB: Int = 1) { for (i in 0..a) for (j in 0..b) { val v = f(i / a.toFloat(), j / b.toFloat()); if (i < a && j % stepB == 0) { val n = f((i + 1) / a.toFloat(), j / b.toFloat()); p.line(v[0], v[1], v[2], n[0], n[1], n[2]) }; if (j < b && i % stepA == 0) { val n = f(i / a.toFloat(), (j + 1) / b.toFloat()); p.line(v[0], v[1], v[2], n[0], n[1], n[2]) } } }
    private const val T = (2 * PI).toFloat()
    /** Pieza básica: centro, medidas y giro en grados. */
    fun shape(kind: String, name: String, c: FloatArray, s: FloatArray, r: FloatArray = FloatArray(3), tone: Int = 0): Part {
        val p = Part(name, tone); fun f(x: Float, y: Float, z: Float) = floatArrayOf(x, y, z)
        when (kind) {
            "esfera" -> grid(p, 20, 10, { u, v -> val e = (v - 0.5f) * PI.toFloat(); f(cos(u * T) * cos(e) / 2, sin(e) / 2, sin(u * T) * cos(e) / 2) })
            "cilindro" -> { grid(p, 20, 4, { u, v -> f(cos(u * T) / 2, v - 0.5f, sin(u * T) / 2) }, 2); for (y in listOf(-0.5f, 0.5f)) grid(p, 20, 2, { u, v -> f(cos(u * T) / 2 * v, y, sin(u * T) / 2 * v) }, 4) }
            "cono" -> grid(p, 20, 5, { u, v -> f(cos(u * T) / 2 * (1 - v), v - 0.5f, sin(u * T) / 2 * (1 - v)) }, 2)
            "aro" -> grid(p, 28, 8, { u, v -> val q = 0.4f + 0.1f * cos(v * T); f(cos(u * T) * q, sin(u * T) * q, 0.1f * sin(v * T)) }, 2, 2)
            "piramide" -> { val b = listOf(f(-.5f, -.5f, -.5f), f(.5f, -.5f, -.5f), f(.5f, -.5f, .5f), f(-.5f, -.5f, .5f)); for (i in 0..3) { val a = b[i]; val n = b[(i + 1) % 4]; p.line(a[0], a[1], a[2], n[0], n[1], n[2]); for (k in 0..4) { val x = a[0] + (n[0] - a[0]) * k / 4; val z = a[2] + (n[2] - a[2]) * k / 4; p.line(x, -.5f, z, 0f, .5f, 0f) } } }
            else -> for (axis in 0..2) for (side in listOf(-.5f, .5f)) grid(p, 3, 3, { u, v -> FloatArray(3).also { it[axis] = side; it[(axis + 1) % 3] = u - .5f; it[(axis + 2) % 3] = v - .5f } })
        }
        val (ax, ay, az) = r.map { it * PI.toFloat() / 180 }
        return p.done().map { v -> var x = v[0] * s[0]; var y = v[1] * s[1]; var z = v[2] * s[2]
            var t = y * cos(ax) - z * sin(ax); z = y * sin(ax) + z * cos(ax); y = t; t = x * cos(ay) + z * sin(ay); z = -x * sin(ay) + z * cos(ay); x = t; t = x * cos(az) - y * sin(az); y = x * sin(az) + y * cos(az); x = t
            v[0] = x + c[0]; v[1] = y + c[1]; v[2] = z + c[2] }
    }
    private fun s(k: String, n: String, x: Double, y: Double, z: Double, w: Double, h: Double, d: Double, rx: Double = 0.0, ry: Double = 0.0, rz: Double = 0.0, tone: Int = 0) = shape(k, n, floatArrayOf(x.toFloat(), y.toFloat(), z.toFloat()), floatArrayOf(w.toFloat(), h.toFloat(), d.toFloat()), floatArrayOf(rx.toFloat(), ry.toFloat(), rz.toFloat()), tone)
    fun fit(parts: List<Part>): List<Part> { val lo = FloatArray(3) { 1e9f }; val hi = FloatArray(3) { -1e9f }; for (p in parts) for (a in listOf(p.lines, p.dots)) for (i in a.indices) { lo[i % 3] = min(lo[i % 3], a[i]); hi[i % 3] = max(hi[i % 3], a[i]) }
        val k = (0..2).maxOf { hi[it] - lo[it] }.takeIf { it > 1e-6f && it.isFinite() } ?: return parts; return parts.onEach { p -> p.map { v -> for (i in 0..2) v[i] = (v[i] - (lo[i] + hi[i]) / 2) * 2 / k } } }

    private val MADE: Map<String, () -> Holo> = mapOf(
        "armadura" to { Holo("Armadura", listOf(s("esfera", "Casco", .0, .82, .0, .3, .36, .34), s("caja", "Visor", .0, .83, .15, .2, .05, .06, tone = 1), s("cilindro", "Cuello", .0, .62, .0, .16, .08, .16), s("caja", "Pecho", .0, .4, .0, .56, .36, .3), s("aro", "Reactor", .0, .43, .17, .18, .18, .18, tone = 1), s("caja", "Abdomen", .0, .12, .0, .4, .2, .24), s("caja", "Cadera", .0, -.05, .0, .44, .14, .26)) +
            listOf(-1.0, 1.0).flatMap { q -> val l = if (q < 0) "izquierdo" else "derecho"; listOf(s("esfera", "Hombro $l", q * .38, .5, .0, .24, .24, .26), s("cilindro", "Brazo $l", q * .5, .27, .0, .14, .3, .14, .0, .0, q * 14), s("cilindro", "Antebrazo $l", q * .58, -.03, .04, .17, .3, .17, -8.0, .0, q * 8), s("caja", "Guante $l", q * .61, -.25, .06, .12, .14, .1), s("esfera", "Propulsor $l", q * .61, -.26, .12, .07, .07, .05, tone = 1), s("cilindro", "Muslo $l", q * .15, -.3, .0, .2, .36, .22), s("cilindro", "Bota $l", q * .16, -.68, .0, .2, .38, .2), s("caja", "Pie $l", q * .16, -.92, .06, .18, .1, .32)) }, listOf("Estructura: 24 piezas", "Reactor: en línea", "Toca «Separar» para verla por dentro")) },
        "reactor" to { Holo("Reactor", listOf(s("aro", "Anillo exterior", .0, .0, .0, 2.0, 2.0, 1.4), s("aro", "Anillo medio", .0, .0, .05, 1.35, 1.35, 1.2), s("aro", "Anillo interior", .0, .0, .1, .8, .8, 1.0, tone = 1), s("esfera", "Núcleo", .0, .0, .1, .4, .4, .4, tone = 1)) + (0 until 10).map { val a = it * PI / 5; s("caja", "Bobina ${it + 1}", cos(a) * .86, sin(a) * .86, .0, .22, .16, .3, .0, .0, a * 180 / PI) }, listOf("Bobinas: 10", "Núcleo: estable")) },
        "carro" to { Holo("Carro", listOf(s("caja", "Carrocería", .0, -.05, .0, 2.0, .28, .8), s("caja", "Cabina", -.08, .24, .0, .95, .3, .7), s("caja", "Capó", .72, .12, .0, .5, .08, .72), s("caja", "Motor", .7, .0, .0, .36, .22, .4, tone = 1), s("caja", "Asientos", -.1, .15, .0, .5, .22, .56, tone = 1)) + listOf(-.62, .64).flatMap { x -> listOf(-.42, .42).map { z -> s("aro", "Rueda", x, -.22, z, .46, .46, .8) } }, listOf("Ruedas: 4", "Motor: resaltado")) },
        "moto" to { Holo("Moto", listOf(s("aro", "Rueda trasera", -.62, -.3, .0, .72, .72, .9), s("aro", "Rueda delantera", .66, -.3, .0, .72, .72, .9), s("caja", "Motor", .0, -.18, .0, .4, .34, .28, tone = 1), s("esfera", "Tanque", .14, .16, .0, .54, .26, .28), s("caja", "Asiento", -.36, .16, .0, .5, .08, .24), s("cilindro", "Horquilla", .52, .02, .0, .07, .74, .2, .0, .0, 24.0), s("cilindro", "Manubrio", .38, .4, .0, .05, .66, .05, 90.0), s("cilindro", "Escape", -.34, -.34, .16, .09, .7, .09, .0, .0, 86.0), s("esfera", "Faro", .52, .28, .0, .16, .16, .16, tone = 1)), listOf("Piezas: 9", "Motor: resaltado")) },
        "cohete" to { Holo("Cohete", listOf(s("cono", "Punta", .0, .82, .0, .36, .36, .36, tone = 1), s("cilindro", "Etapa superior", .0, .42, .0, .36, .42, .36), s("cilindro", "Etapa principal", .0, -.18, .0, .42, .74, .42), s("cono", "Tobera", .0, -.66, .0, .3, .24, .3, tone = 1)) + (0..3).map { val a = it * PI / 2; s("piramide", "Aleta ${it + 1}", cos(a) * .3, -.45, sin(a) * .3, .22, .36, .05, .0, -a * 180 / PI, .0) }, listOf("Etapas: 2")) },
        "casa" to { Holo("Casa", listOf(s("caja", "Paredes", .0, -.25, .0, 1.3, .7, 1.0), s("piramide", "Techo", .0, .35, .0, 1.6, .5, 1.3), s("caja", "Puerta", .0, -.38, .51, .24, .44, .03, tone = 1), s("caja", "Ventana izquierda", -.4, -.18, .51, .24, .22, .03, tone = 1), s("caja", "Ventana derecha", .4, -.18, .51, .24, .22, .03, tone = 1), s("caja", "Chimenea", .4, .45, -.2, .14, .4, .14)), emptyList()) },
        "planeta" to { val d = Part("Superficie"); for (i in 0 until 900) { val y = 1 - 2 * (i + .5f) / 900; val r = sqrt(1 - y * y); val a = i * 2.39996f; d.dot(cos(a) * r * .69f, y * .69f, sin(a) * r * .69f) }; Holo("Planeta", listOf(s("esfera", "Red", .0, .0, .0, 1.36, 1.36, 1.36), d.done(), s("esfera", "Núcleo", .0, .0, .0, .45, .45, .45, tone = 1), s("aro", "Órbita", .0, .0, .0, 2.3, 2.3, .1, 75.0), s("esfera", "Luna", .98, .2, .0, .16, .16, .16, tone = 1)), listOf("Núcleo: visible")) },
        "adn" to { val a = Part("Cadena A"); val b = Part("Cadena B", 1); val m = Part("Pares"); fun q(i: Int, o: Float) = floatArrayOf(cos(i * .16f + o) * .32f, i / 60f - 1, sin(i * .16f + o) * .32f)
            for (i in 0 until 120) { for ((p, o) in listOf(a to 0f, b to 3.1f)) { val x = q(i, o); val y = q(i + 1, o); p.line(x[0], x[1], x[2], y[0], y[1], y[2]); p.dot(x[0], x[1], x[2]) }; if (i % 5 == 0) { val x = q(i, 0f); val y = q(i, 3.1f); m.line(x[0], x[1], x[2], y[0], y[1], y[2]) } }; Holo("ADN", listOf(a.done(), b.done(), m.done()), listOf("Doble hélice")) },
        "atomo" to { Holo("Átomo", (0..2).map { s("aro", "Órbita ${it + 1}", .0, .0, .0, 2.0, 2.0, .15, 70.0, it * 60.0) } + (0 until 9).map { val a = it * 2.4; s("esfera", if (it % 2 == 0) "Protón" else "Neutrón", cos(a) * .13, (it - 4) * .045, sin(a) * .13, .2, .2, .2, tone = it % 2) }, listOf("Núcleo: 9 partículas")) },
        "corazon" to { val p = Part("Corazón", 1); val d = Part("Pulso", 1); grid(p, 28, 14, { u, v -> val t = u * T; val e = sin(v * PI.toFloat()); val k = cos(v * PI.toFloat()); floatArrayOf(16 * sin(t).pow(3) * e / 17, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) * e / 17, k * .42f) }); for (i in 0 until 200) { val a = i * 2.4f; val r = (i % 20) / 60f; d.dot(cos(a) * r, sin(a) * r, sin(i * 1.7f) * .25f) }; Holo("Corazón", listOf(p.done(), d.done())) })
    private val ALIAS = mapOf("armadura" to "armadura|traje|iron ?man|robot|mark \\w+|casco", "reactor" to "reactor.*|reactor arc", "carro" to "carro|auto|coche|automovil|vehiculo", "moto" to "moto|motocicleta|harley", "cohete" to "cohete|nave espacial|transbordador", "casa" to "casa|hogar", "planeta" to "planeta|tierra|planeta tierra|mundo|globo terraqueo|luna|marte|saturno", "adn" to "adn|a d n|cadena de adn", "atomo" to "atomo", "corazon" to "corazon")
    /** Un modelo ya hecho, sin IA. */
    fun ready(what: String): Holo? { val t = Commands.plain(what); return ALIAS.entries.firstOrNull { Regex("(?:${it.value})").matches(t) }?.let { MADE[it.key]!!() }?.let { Holo(what.replaceFirstChar { c -> c.uppercase() }, fit(it.parts), it.facts) } }
    val NAMES get() = MADE.keys

    // ───── Diseñado por la IA ─────
    const val SYSTEM = """Diseñas modelos 3D para un holograma con piezas simples. Responde SOLO un objeto JSON en una línea, sin Markdown:
{"titulo":"…","datos":["dato corto","…"],"p":[["forma","nombre",x,y,z,ancho,alto,fondo,rx,ry,rz,tono],…]}
"forma": caja, esfera, cilindro, cono, aro o piramide. x,y,z es el centro entre -1 y 1 (y hacia arriba, z hacia quien mira). Medidas entre 0.03 y 2. rx,ry,rz son giros en grados. El cilindro y el cono apuntan hacia arriba; el aro mira de frente. tono: 0 azul, 1 dorado para lo importante.
Usa de 10 a 26 piezas, bien colocadas y proporcionadas, para que se reconozca a primera vista desde cualquier lado. "datos": 2 o 3 datos reales y cortos en español; si no estás seguro, no los pongas."""
    /** Nunca confía en los números: fuera de rango se recortan, y lo que no sirve se ignora. */
    fun parse(answer: String, title: String): Holo? {
        val a = answer.indexOf('{'); if (a < 0) return null; val text = answer.substring(a)
        val o = runCatching { JSONObject(text.substring(0, text.lastIndexOf('}') + 1)) }.getOrNull()
            ?: runCatching { JSONObject(text.substring(0, text.lastIndexOf("]") + 1).let { if (it.endsWith("]]")) "$it}" else "$it]}" }) }.getOrNull() ?: return null // se quedó a medias: vale lo que llegó
        val p = o.optJSONArray("p") ?: return null; val parts = ArrayList<Part>()
        for (i in 0 until min(p.length(), 40)) { val x = p.optJSONArray(i) ?: continue; if (x.length() < 8) continue; fun n(k: Int, lo: Double, hi: Double) = x.optDouble(k, 0.0).let { if (it.isNaN()) 0.0 else it }.coerceIn(lo, hi).toFloat()
            parts.add(shape(Commands.plain(x.optString(0)), x.optString(1).take(40), floatArrayOf(n(2, -3.0, 3.0), n(3, -3.0, 3.0), n(4, -3.0, 3.0)), floatArrayOf(n(5, .02, 4.0), n(6, .02, 4.0), n(7, .02, 4.0)), floatArrayOf(n(8, -360.0, 360.0), n(9, -360.0, 360.0), n(10, -360.0, 360.0)), x.optInt(11, 0).coerceIn(0, 1))) }
        if (parts.size < 3) return null; val d = o.optJSONArray("datos") ?: JSONArray(); return Holo(o.optString("titulo").ifBlank { title }.take(40), fit(parts), (0 until min(d.length(), 3)).map { d.optString(it).take(60) }.filter { it.isNotBlank() })
    }

    // ───── Fotos ─────
    /** @param g brillo de 0 a 255 por píxel. Cada foto es un relieve de puntos y contornos; varias se colocan alrededor, como vistas del mismo objeto. */
    fun photos(title: String, all: List<Triple<Int, Int, IntArray>>): Holo {
        val parts = ArrayList<Part>(); val n = all.size
        all.forEachIndexed { k, (w, h, g) -> val dots = Part("Vista ${k + 1}"); val edge = Part("Contorno ${k + 1}", 1); val m = max(w, h).toFloat(); val turn = if (n == 1) 0f else k * T / n; val out = if (n == 1) 0f else .62f; val size = if (n == 1) 1f else .62f
            fun put(x: Int, y: Int): FloatArray { val a = (x - w / 2f) / m * 2 * size; val b = -(y - h / 2f) / m * 2 * size; val c = out + (g[y * w + x] / 255f - .5f) * .34f; return floatArrayOf(a * cos(turn) + c * sin(turn), b, -a * sin(turn) + c * cos(turn)) }
            fun slope(x: Int, y: Int): Int { if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return 0; return abs(g[y * w + x + 1] - g[y * w + x - 1]) + abs(g[(y + 1) * w + x] - g[(y - 1) * w + x]) }
            for (y in 0 until h) for (x in 0 until w) { val e = slope(x, y); if (e > 58) { for ((i, j) in listOf(1 to 0, 0 to 1, 1 to 1)) if (x + i < w && y + j < h && slope(x + i, y + j) > 58) { val a = put(x, y); val b = put(x + i, y + j); edge.line(a[0], a[1], a[2], b[0], b[1], b[2]) } } else if (g[y * w + x] > 40 && (x + y) % 2 == 0) { val a = put(x, y); dots.dot(a[0], a[1], a[2]) } }
            parts.add(dots.done()); parts.add(edge.done()) }
        return Holo(title, fit(parts), listOf(if (n == 1) "1 vista" else "$n vistas", "Hecho con tus fotos"))
    }

    // ───── Mapas y rutas ─────
    private const val M = 111_320.0
    /** @param ways JSON de Overpass con edificios y calles alrededor del punto. */
    fun city(title: String, lat: Double, lon: Double, radius: Double, json: String, route: List<Pair<Double, Double>> = emptyList(), facts: List<String> = emptyList()): Holo? {
        val k = cos(lat * PI / 180); fun x(o: Double) = ((o - lon) * M * k / radius).toFloat()
        fun z(a: Double) = (-(a - lat) * M / radius).toFloat()
        val build = Part("Edificios"); val road = Part("Calles"); val e = runCatching { JSONObject(json).getJSONArray("elements") }.getOrDefault(JSONArray())
        for (i in 0 until e.length()) { val w = e.getJSONObject(i); val g = w.optJSONArray("geometry") ?: continue; val t = w.optJSONObject("tags") ?: JSONObject(); val b = t.has("building"); val h = if (b) ((t.optString("height").takeWhile { it.isDigit() || it == '.' }.toDoubleOrNull() ?: ((t.optString("building:levels").toDoubleOrNull() ?: (2.0 + w.optLong("id") % 3)) * 3.4)) * 1.6 / radius).toFloat() else 0f
            for (j in 0 until g.length() - 1) { val a = g.optJSONObject(j) ?: continue; val c = g.optJSONObject(j + 1) ?: continue; val ax = x(a.getDouble("lon")); val az = z(a.getDouble("lat")); val bx = x(c.getDouble("lon")); val bz = z(c.getDouble("lat")); if (max(max(abs(ax), abs(az)), max(abs(bx), abs(bz))) > 1.15f) continue
                if (b) { build.line(ax, 0f, az, bx, 0f, bz); build.line(ax, h, az, bx, h, bz); build.line(ax, 0f, az, ax, h, az) } else road.line(ax, 0f, az, bx, 0f, bz) } }
        val parts = ArrayList<Part>(); if (build.done().size > 0) parts.add(build); if (road.done().size > 0) parts.add(road)
        if (route.size > 1) { val r = Part("Ruta", 1); for (i in 0 until route.size - 1) { val (a, b) = route[i]; val (c, d) = route[i + 1]; for (up in listOf(.015f, .03f)) r.line(x(b), up, z(a), x(d), up, z(c)) }
            for ((p, n) in listOf(route.first() to "Salida", route.last() to "Llegada")) { val q = Part(n, 1); q.line(x(p.second), 0f, z(p.first), x(p.second), .35f, z(p.first)); for (i in 0 until 16) for ((rr, y) in listOf(.05f to .02f, .09f to .02f, .04f to .35f)) { val u = i * T / 16; val v = (i + 1) * T / 16; q.line(x(p.second) + cos(u) * rr, y, z(p.first) + sin(u) * rr, x(p.second) + cos(v) * rr, y, z(p.first) + sin(v) * rr) }; parts.add(q.done()) }; parts.add(r.done()) }
        if (parts.isEmpty()) return null; val base = Part("Base"); for (i in -5..5) { base.line(i / 5f, -.01f, -1f, i / 5f, -.01f, 1f); base.line(-1f, -.01f, i / 5f, 1f, -.01f, i / 5f) }; parts.add(base.done())
        return Holo(title, parts, facts, "© OpenStreetMap")
    }

    sealed interface Request { data class Show(val what: String) : Request; data class Map(val where: String) : Request; data class Route(val to: String, val from: String?) : Request; data class Capture(val name: String) : Request; data object Close : Request; data object Explode : Request; data object Join : Request; data object Help : Request; data class Powers(val idea: String? = null) : Request }
    private const val DO = "(?:arma|armame|haz|has|hazme|hasme|crea|creame|muestra|muestrame|pon|ponme|dame|enseñame|genera|proyecta|quiero|construye|construyeme|dibuja|dibujame)"
    private const val H = "(?:holograma|olograma|hologramas|ologramas|3d|tres de)"
    fun request(said: String): Request? {
        val t = Commands.bare(said); fun g(r: String) = Regex("^(?:$r)$").find(t)?.groupValues?.drop(1)?.firstOrNull { it.isNotBlank() }
        if (Regex("^(?:(?:abre|activa|pon|muestra|muestrame|quiero|usa|usar) )?(?:los |mis |el |la )?(?:modo |enciclopedia de )?poderes(?: del? (?:el )?clan peluche)?$").matches(t)) return Request.Powers()
        Regex("^(?:crea|creame|haz|hazme|inventa|inventame|programa|programame) (?:un |el )?(?:nuevo )?poder (?:de |que |con )?(.{3,200})$").find(t)?.let { return Request.Powers(it.groupValues[1]) }
        if (Regex("^(?:cierra|quita|apaga|borra) (?:el |la )?(?:$H|mapa)$").matches(t)) return Request.Close
        if (Regex("^(?:separa|separalo|desarma|desarmalo|explota|abre) ?(?:el $H|las piezas|lo)?$").matches(t)) return Request.Explode
        if (Regex("^(?:junta|juntalo|armalo|une|unelo|vuelve a armarlo) ?(?:el $H|las piezas)?$").matches(t)) return Request.Join
        g("(?:toma|saca|tomar|sacar|tomale|sacale|haz|hazle) (?:varias |unas |una )?fotos? (?:de|a|para) (?:un $H de |el $H de )?(?:mi |el |la |un |una |este |esta )?(.{2,40}?)(?: para (?:el |un )?$H)")?.let { return Request.Capture(it) }
        g("(?:escanea|escaneame) (?:mi |el |la |un |una |este |esta )?(.{2,40})")?.let { return Request.Capture(it) }
        Regex("^(?:$DO )?(?:la |una )?ruta (?:en $H |de $H )?(?:(?:desde|de) (.{2,60}?) )?(?:a |al |hasta |hacia |para )(.{2,60}?)(?: (?:en|como) (?:un )?$H)?$").find(t)?.let { m -> return Request.Route(m.groupValues[2].removePrefix("la ").removePrefix("el "), m.groupValues[1].ifBlank { null }) }
        g("(?:$DO )?(?:un |el )?mapa (?:en $H )?(?:de |del )(?:la |el )?(.{2,60}?)(?: (?:en|como) (?:un )?$H)?")?.let { return Request.Map(it.removePrefix("$H de ")) }
        g("(?:$DO )?(?:un |el |una )?$H (?:de |del )(?:un |una |mi |el |la |los |las )?(.{2,60}?)(?: en (?:la |mi )?pantalla)?")?.let { x -> return if (x.startsWith("mapa de ")) Request.Map(x.removePrefix("mapa de ")) else Request.Show(x) }
        g("$DO (?:un |una |mi |el |la )?(.{2,60}?) (?:en|como) (?:un )?$H(?: en (?:la |mi )?pantalla)?")?.let { return Request.Show(it) }
        return if (Regex("^(?:$DO )?(?:un |los |modo )?$H$").matches(t)) Request.Help else null
    }
}
