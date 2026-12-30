package ia.mon.app

import android.Manifest
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import ia.mon.app.core.*
import kotlinx.coroutines.*
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.math.*

/** Mapas y rutas con OpenStreetMap. Solo sale el lugar pedido y, para una ruta, el punto de salida y el de llegada. */
object Geo {
    data class Place(val name: String, val lat: Double, val lon: Double)
    private val http = OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(25, TimeUnit.SECONDS).build()
    private fun run(r: Request.Builder) = http.newCall(r.header("User-Agent", "MonIA-Android/1.2").build()).execute().use { if (!it.isSuccessful) throw java.io.IOException("HTTP ${it.code}"); it.body!!.string() }
    fun find(q: String): Place? { val cc = java.util.Locale.getDefault().country.lowercase()
        for (only in listOf(true, false)) { val a = JSONArray(run(Request.Builder().url("https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=es&q=${Uri.encode(q)}${if (only && cc.isNotEmpty()) "&countrycodes=$cc" else ""}"))); if (a.length() > 0) return a.getJSONObject(0).let { Place(it.getString("display_name").substringBefore(','), it.getString("lat").toDouble(), it.getString("lon").toDouble()) }; Thread.sleep(1000) }
        return null }
    fun around(lat: Double, lon: Double, r: Double): String { val at = "(around:${(r * 1.1).toInt()},$lat,$lon)"; val what = when { r <= 700 -> "way[building]$at;way[highway]$at;"; r <= 2500 -> "way[highway~\"^(motorway|trunk|primary|secondary|tertiary|residential)$\"]$at;"; r <= 15000 -> "way[highway~\"^(motorway|trunk|primary|secondary)$\"]$at;"; else -> return "{}" }
        // Son servidores públicos y a ratos están llenos: se prueba dos veces en cada uno.
        for (n in 0..3) { runCatching { val a = run(Request.Builder().url(if (n % 2 == 0) "https://overpass-api.de/api/interpreter" else "https://overpass.kumi.systems/api/interpreter").post(FormBody.Builder().add("data", "[out:json][timeout:20];($what);out tags geom 4000;").build())); if (a.trimStart().startsWith("{")) return a }; if (n == 1) Thread.sleep(3000) }
        return "{}" }
    /** Camino en carro: puntos, kilómetros y minutos. */
    fun route(a: Place, b: Place): Triple<List<Pair<Double, Double>>, Double, Double>? { val o = JSONObject(run(Request.Builder().url("https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson"))).optJSONArray("routes")?.optJSONObject(0) ?: return null; val c = o.getJSONObject("geometry").getJSONArray("coordinates"); val step = max(1, c.length() / 1500)
        return Triple((0 until c.length()).filter { it % step == 0 || it == c.length() - 1 }.map { c.getJSONArray(it).let { p -> p.getDouble(1) to p.getDouble(0) } }, o.getDouble("distance") / 1000, o.getDouble("duration") / 60) }
    fun allowed() = App.me.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED || App.me.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    @android.annotation.SuppressLint("MissingPermission") suspend fun here(): Place? {
        if (!allowed()) return null; val m = App.me.getSystemService(LocationManager::class.java); fun p(l: Location) = Place("Mi ubicación", l.latitude, l.longitude)
        val old = m.getProviders(true).mapNotNull { runCatching { m.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
        if (old != null && System.currentTimeMillis() - old.time < 120_000) return p(old); val by = listOf("fused", "network", "gps").firstOrNull { it in m.getProviders(true) }
        val new = if (by == null) null else withTimeoutOrNull(10_000) { suspendCancellableCoroutine<Location?> { c -> if (Build.VERSION.SDK_INT >= 30) m.getCurrentLocation(by, null, App.me.mainExecutor) { if (c.isActive) c.resume(it) } else @Suppress("DEPRECATION") m.requestSingleUpdate(by, object : android.location.LocationListener { override fun onLocationChanged(l: Location) { if (c.isActive) c.resume(l) }; @Deprecated("") override fun onStatusChanged(a: String?, b: Int, e: android.os.Bundle?) {}; override fun onProviderEnabled(a: String) {}; override fun onProviderDisabled(a: String) {} }, android.os.Looper.getMainLooper()) } }
        return (new ?: old)?.let(::p) }
}

internal suspend fun Assistant.holo(q: Holos.Request): String {
    if (Phone.locked()) return "Desbloquea el teléfono y te ayudo con eso."
    fun show(h: Holo, go: String? = null) { Stage.scene.value = Stage.Scene(h, go = go) }
    fun fail(t: String): String { Stage.close(); return t }
    suspend fun open(t: String) { Stage.open(t); MonInteractionService.hide(); delay(60) }
    val me = Regex("^(?:aqui|donde estoy|mi (?:ubicacion|zona|barrio)|mi ubicacion actual|ubicacion actual)\$")
    val house = Regex("^(?:mi )?casa\$")
    /** «mi casa», «aquí» o un lugar con nombre. */
    suspend fun place(t: String): Pair<Geo.Place?, String> = when {
        house.matches(t) -> Prefs.homeAt?.let { Geo.Place("Mi casa", it.first, it.second) } to "Todavía no sé dónde está tu casa. Cuando estés ahí, di «esta es mi casa»."
        me.matches(t) -> { if (!Geo.allowed()) { Stage.screen?.requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 6); for (n in 1..40) { if (Geo.allowed()) break; delay(500) } }; if (!Geo.allowed()) null to "Sin permiso de ubicación no sé dónde estás. Actívalo en la app Mon IA." else Geo.here() to "No pude saber dónde estás. Revisa que la ubicación esté encendida." }
        else -> withContext(Dispatchers.IO) { Geo.find(t) } to "No encontré $t en el mapa." }
    return try { when (q) {
        is Holos.Request.Powers -> { MonInteractionService.hide(); PowersActivity.open(null, q.idea); "" }
        Holos.Request.Close -> { Stage.close(); "" }
        Holos.Request.Explode -> if (Stage.screen == null) "No hay ningún holograma abierto." else { Stage.explode.value = true; "" }
        Holos.Request.Join -> if (Stage.screen == null) "No hay ningún holograma abierto." else { Stage.explode.value = false; "" }
        Holos.Request.Help -> "¿Holograma de qué? Prueba: hazme un holograma de una armadura, o un mapa de San José en holograma."
        is Holos.Request.Capture -> { Stage.open("Pon ${q.name} en el centro, con fondo liso, y toma de 1 a 6 fotos", q.name); MonInteractionService.hide(); "" }
        is Holos.Request.Show -> {
            open("Armando ${q.what}"); val mine = withContext(Dispatchers.IO) { Shots.load(q.what) }?.let { withContext(Dispatchers.Default) { Holos.photos(q.what.replaceFirstChar { it.uppercase() }, it) } }; val h = mine ?: Holos.ready(q.what)
            if (h != null) { delay(250); show(h); "" } else if (!Cloud.ready) fail("Para diseñar eso necesito tu cuenta. Sin ella puedo armar: ${Holos.NAMES.joinToString(", ")}.")
            else { val a = withContext(Dispatchers.IO) { Cloud.ask(Holos.SYSTEM, listOf(Msg("user", "Holograma de: ${q.what.take(100)}")), false, 2200) }; val made = Holos.parse(a, q.what.replaceFirstChar { it.uppercase() }); if (made == null) fail("No me salió ese holograma. Pídemelo con otras palabras.") else { show(made); "" } } }
        is Holos.Request.Map -> { open("Leyendo el mapa de ${q.where}"); delay(300); val (p, why) = place(q.where); if (p == null) fail(why) else { val h = withContext(Dispatchers.IO) { Holos.city(p.name, p.lat, p.lon, 260.0, Geo.around(p.lat, p.lon, 260.0), facts = listOf("Radio: 260 metros")) }; if (h == null) fail("No pude bajar ese mapa ahora. Prueba en un momento.") else { show(h, "${p.lat},${p.lon}"); "" } } }
        is Holos.Request.Route -> { open("Trazando la ruta a ${q.to}"); delay(300); val (a, w1) = place(q.from ?: "aqui"); if (a == null) fail(w1) else { val (b, w2) = place(q.to); if (b == null) fail(w2) else {
            val r = withContext(Dispatchers.IO) { Geo.route(a, b) }; if (r == null) fail("No encontré un camino en carro hasta ${b.name}.") else { val pts = r.first; val la = (pts.minOf { it.first } + pts.maxOf { it.first }) / 2; val lo = (pts.minOf { it.second } + pts.maxOf { it.second }) / 2; val rad = max(250.0, max((pts.maxOf { it.first } - la), (pts.maxOf { it.second } - lo) * cos(la * PI / 180)) * 111_320 * 1.12)
                val time = r.third.roundToInt().let { if (it >= 60) "${it / 60} h ${it % 60} min" else "$it min" }; val km = String.format(java.util.Locale("es"), "%.1f", r.second); val h = withContext(Dispatchers.IO) { Holos.city("${a.name} → ${b.name}", la, lo, rad, Geo.around(la, lo, rad), pts, listOf("$km km", "$time en carro, sin contar el tráfico")) }
                if (h == null) fail("No pude armar la ruta.") else { show(h, "${b.lat},${b.lon}"); "La ruta a ${b.name} es de $km kilómetros, unos $time." } } } } }
    } } catch (e: CloudException) { fail(e.message!!) } catch (e: java.io.IOException) { fail("No pude bajar los datos. Revisa el internet.") }
}
