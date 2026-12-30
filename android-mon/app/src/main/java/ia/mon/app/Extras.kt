package ia.mon.app

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.graphics.PixelFormat
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.net.*
import android.os.*
import android.provider.CalendarContract
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.view.Gravity
import android.view.WindowManager
import android.view.View as Shape
import android.widget.*
import ia.mon.app.core.*
import kotlinx.coroutines.*
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.time.LocalDateTime
import java.util.concurrent.TimeUnit

/** Guarda lo programado y avisa a Android de la próxima vez que toca. */
object Plans {
    private val alarms get() = App.me.getSystemService(AlarmManager::class.java)
    private fun intent(p: Plan) = PendingIntent.getBroadcast(App.me, p.id, Intent(App.me, PlanReceiver::class.java).setAction("plan").putExtra("id", p.id), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    @Synchronized fun add(p: Plan) { Prefs.plans = Prefs.plans + p; arm(p) }
    @Synchronized fun remove(p: Plan) { Prefs.plans = Prefs.plans.filter { it.id != p.id }; alarms.cancel(intent(p)) }
    fun arm(p: Plan) {
        val at = p.next(LocalDateTime.now()) ?: return; val exact = Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()
        if (exact) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(p)) else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(p))
    }
    /** Tras reiniciar o actualizar, Android olvida las alarmas. Un recordatorio que se pasó con el teléfono apagado sale ahora; una acción vieja no se hace tarde. */
    fun armAll() { val now = System.currentTimeMillis(); for (p in Prefs.plans) if (p.kind == Plan.Kind.ONCE && p.at < now) { if (p.say) run(p) else remove(p) } else arm(p) }
    fun run(p: Plan) { if (p.kind == Plan.Kind.ONCE) remove(p) else arm(p); if (p.say) note(p.id, "Recordatorio", p.text.replaceFirstChar { it.uppercase() }); Assistant.auto(p) }
    fun event(k: Plan.Kind) { for (p in Prefs.plans.filter { it.kind == k }) run(p) }
    fun note(id: Int, title: String, text: String) {
        val m = App.me.getSystemService(NotificationManager::class.java); m.createNotificationChannel(NotificationChannel("avisos", "Recordatorios", NotificationManager.IMPORTANCE_HIGH))
        m.notify(id, Notification.Builder(App.me, "avisos").setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(text).setStyle(Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(PendingIntent.getActivity(App.me, 3, Intent(App.me, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)).build())
    }
}
class PlanReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != "plan") { Prefs.safe = false; Plans.armAll(); return }
        val p = Prefs.plans.firstOrNull { it.id == i.getIntExtra("id", 0) } ?: return
        c.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "monia:plan").acquire(60_000); Plans.run(p)
    }
}
/** Cargador, audífonos, casa y desbloqueo. Vive mientras Mon escucha. */
class Watcher(private val c: Context) {
    private val born = SystemClock.elapsedRealtime(); private fun settled() = SystemClock.elapsedRealtime() - born > 4000 // al arrancar, Android repite lo que ya estaba conectado
    private val unlocks = ArrayDeque<Long>()
    private val receiver = object : BroadcastReceiver() { override fun onReceive(x: Context, i: Intent) { when (i.action) {
        Intent.ACTION_POWER_CONNECTED -> Plans.event(Plan.Kind.CHARGE); Intent.ACTION_POWER_DISCONNECTED -> Plans.event(Plan.Kind.UNPLUG)
        Intent.ACTION_USER_PRESENT -> guard() } } }
    /** Modo seguridad: cada desbloqueo se vuelve a bloquear. Quien pone bien la clave cinco veces seguidas es el dueño, así nunca se queda fuera. */
    private fun guard() {
        if (!Prefs.safe) return; val now = SystemClock.elapsedRealtime(); unlocks.addLast(now); while (unlocks.isNotEmpty() && now - unlocks.first() > 180_000) unlocks.removeFirst()
        if (unlocks.size >= 5) { unlocks.clear(); Prefs.safe = false; Plans.note(9, "Seguridad desactivada", "Desbloqueaste cinco veces con tu clave."); return }
        HandsService.me?.let { it.performGlobalAction(2); it.performGlobalAction(8) }
    }
    private val audio = object : AudioDeviceCallback() { override fun onAudioDevicesAdded(d: Array<out AudioDeviceInfo>) { if (settled() && d.any { it.isSink && it.type in setOf(AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_USB_HEADSET, 26) }) Plans.event(Plan.Kind.HEADSET) } }
    private var home = Home.here() != null && Home.here() == Prefs.home; private var left = 0L
    private val net = object : ConnectivityManager.NetworkCallback() {
        override fun onLinkPropertiesChanged(n: Network, l: LinkProperties) { val at = Prefs.home != null && Home.sign(l) == Prefs.home; if (at && !home && settled() && SystemClock.elapsedRealtime() - left > 300_000) Plans.event(Plan.Kind.HOME); if (at) home = true }
        override fun onLost(n: Network) { if (home) left = SystemClock.elapsedRealtime(); home = false } } // un corte corto del wifi no es haber salido
    fun start() {
        c.registerReceiver(receiver, IntentFilter().apply { addAction(Intent.ACTION_POWER_CONNECTED); addAction(Intent.ACTION_POWER_DISCONNECTED); addAction(Intent.ACTION_USER_PRESENT) })
        c.getSystemService(AudioManager::class.java).registerAudioDeviceCallback(audio, Handler(Looper.getMainLooper()))
        c.getSystemService(ConnectivityManager::class.java).registerNetworkCallback(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), net)
    }
    fun stop() { runCatching { c.unregisterReceiver(receiver) }; runCatching { c.getSystemService(AudioManager::class.java).unregisterAudioDeviceCallback(audio) }; runCatching { c.getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(net) } }
}
/** El wifi de casa se reconoce por cómo está configurado, sin pedir la ubicación. */
object Home {
    fun sign(l: LinkProperties): String = listOf(l.routes.firstOrNull { it.isDefaultRoute && it.gateway is java.net.Inet4Address }?.gateway?.hostAddress, l.dnsServers.mapNotNull { it.hostAddress }.sorted().joinToString(","), l.domains, l.routes.mapNotNull { r -> r.gateway?.hostAddress?.takeIf { it.startsWith("fe80") }?.substringBefore('%') }.sorted().joinToString(",")).joinToString("|")
    fun here(): String? { val m = App.me.getSystemService(ConnectivityManager::class.java); @Suppress("DEPRECATION") return m.allNetworks.firstOrNull { m.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true }?.let { m.getLinkProperties(it) }?.let(::sign) }
}
/** Las notificaciones, solo si la persona dio ese permiso. Se leen al preguntar; no se guardan ni se envían. */
class NoticeService : NotificationListenerService() {
    override fun onListenerConnected() { me = this }
    override fun onListenerDisconnected() { if (me === this) me = null }
    data class Note(val who: String, val text: String, val app: String, val reply: Notification.Action?, val at: Long)
    fun all(): List<Note> = runCatching { activeNotifications.toList() }.getOrDefault(emptyList()).filter { it.packageName != packageName && !it.isOngoing && it.notification.flags and Notification.FLAG_GROUP_SUMMARY == 0 }.mapNotNull(::read).sortedByDescending { it.at }
    private fun read(s: StatusBarNotification): Note? { val e = s.notification.extras; val who = (e.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: e.getCharSequence(Notification.EXTRA_TITLE))?.toString()?.trim().orEmpty(); val text = e.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty(); if (who.isEmpty() || text.isEmpty()) return null
        return Note(who, text, runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(s.packageName, 0)).toString() }.getOrDefault(s.packageName), s.notification.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true }, s.postTime) }
    fun reply(n: Note, text: String): Boolean = runCatching { val a = n.reply!!; val i = Intent(); RemoteInput.addResultsToIntent(a.remoteInputs, i, Bundle().apply { a.remoteInputs.forEach { putCharSequence(it.resultKey, text) } }); a.actionIntent.send(this, 0, i) }.isSuccess
    companion object { @Volatile var me: NoticeService? = null; private set }
}
/** Clima y titulares: solo sale la ciudad o el tema que se pide. */
object World {
    private val http = OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(12, TimeUnit.SECONDS).build()
    private fun get(url: String) = http.newCall(Request.Builder().url(url).build()).execute().use { if (!it.isSuccessful) throw java.io.IOException("HTTP ${it.code}"); it.body!!.string() }
    fun weather(city: String): String = try {
        val all = JSONObject(get("https://geocoding-api.open-meteo.com/v1/search?count=10&language=es&name=${Uri.encode(city)}")).optJSONArray("results"); val list = if (all == null) emptyList() else (0 until all.length()).map(all::getJSONObject); val mine = java.util.Locale.getDefault().country
        val p = list.firstOrNull { it.optString("country_code") == mine } ?: list.firstOrNull()
        if (p == null) "No encontré la ciudad $city." else { val o = JSONObject(get("https://api.open-meteo.com/v1/forecast?latitude=${p.getDouble("latitude")}&longitude=${p.getDouble("longitude")}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2")); val c = o.getJSONObject("current"); val d = o.getJSONObject("daily")
            fun n(k: String, i: Int) = Math.round(d.getJSONArray(k).optDouble(i, 0.0))
            "En ${p.getString("name")}, ${p.optString("country")}: ${Math.round(c.getDouble("temperature_2m"))} grados y ${sky(c.getInt("weather_code"))}. Hoy entre ${n("temperature_2m_min", 0)} y ${n("temperature_2m_max", 0)}, con ${n("precipitation_probability_max", 0)} por ciento de lluvia. Mañana, hasta ${n("temperature_2m_max", 1)} grados y ${n("precipitation_probability_max", 1)} por ciento de lluvia." }
    } catch (e: java.io.IOException) { "No pude ver el clima ahora. Revisa el internet." }
    private fun sky(c: Int) = when (c) { 0 -> "despejado"; 1, 2 -> "algo nublado"; 3 -> "nublado"; 45, 48 -> "con niebla"; in 51..67, in 80..82 -> "lloviendo"; in 71..77, 85, 86 -> "nevando"; in 95..99 -> "con tormenta"; else -> "tranquilo" }
    fun news(about: String, max: Int = 4): List<String> { val l = java.util.Locale.getDefault(); val cc = l.country.ifEmpty { "US" }; val tail = "hl=es-419&gl=$cc&ceid=$cc:es-419"
        val xml = get(if (about.isBlank()) "https://news.google.com/rss?$tail" else "https://news.google.com/rss/search?q=${Uri.encode(about)}&$tail"); return Regex("<item>\\s*<title>(.*?)</title>", RegexOption.DOT_MATCHES_ALL).findAll(xml).map { android.text.Html.fromHtml(it.groupValues[1].removePrefix("<![CDATA[").removeSuffix("]]>"), 0).toString().trim() }.take(max).toList() }
}
/** El panel de juego: una mira fija en el centro, el tiempo y la batería. No toca el juego ni apunta por nadie. */
object Game {
    private var tab: Shape? = null; private var panel: Shape? = null; private var cross: Cross? = null; private var kind = 0; private var tone = 0; private var size = 1
    private val TONES = intArrayOf(0xFF39FF14.toInt(), 0xFFFF3B30.toInt(), 0xFF35D6FF.toInt(), 0xFFFFFFFF.toInt())
    private class Cross(c: Context) : Shape(c) { private val p = android.graphics.Paint(1).apply { strokeCap = android.graphics.Paint.Cap.ROUND }
        override fun onDraw(g: android.graphics.Canvas) { val d = resources.displayMetrics.density; val x = width / 2f; val y = height / 2f; val r = (8 + size * 5) * d; p.color = TONES[tone]; p.strokeWidth = 2 * d; p.style = android.graphics.Paint.Style.FILL
            if (kind != 2) for ((a, b) in listOf(1 to 0, -1 to 0, 0 to 1, 0 to -1)) g.drawLine(x + a * r * 0.4f, y + b * r * 0.4f, x + a * r, y + b * r, p); if (kind != 0) g.drawCircle(x, y, 2 * d, p); if (kind == 2) { p.style = android.graphics.Paint.Style.STROKE; g.drawCircle(x, y, r, p) } } }
    private fun lp(w: Int, h: Int, g: Int, touch: Boolean) = WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or if (touch) 0 else WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, PixelFormat.TRANSLUCENT).apply { gravity = g }
    fun open(h: HandsService) = h.mainExecutor.execute { close(h); val d = h.resources.displayMetrics.density; val wm = h.getSystemService(WindowManager::class.java)
        tab = TextView(h).apply { text = "MON"; textSize = 12f; setTextColor(Ui.BG); gravity = Gravity.CENTER; contentDescription = "Abrir panel de juego"; background = Ui.press(h, Ui.ACCENT, 0); alpha = 0.75f; setOnClickListener { toggle(h) } }; wm.addView(tab, lp((48 * d).toInt(), (48 * d).toInt(), Gravity.END or Gravity.CENTER_VERTICAL, true)); toggle(h) }
    private fun toggle(h: HandsService) { val wm = h.getSystemService(WindowManager::class.java); panel?.let { runCatching { wm.removeView(it) }; panel = null; return }; val d = h.resources.displayMetrics.density
        fun b(t: String, f: (TextView) -> Unit) = TextView(h).apply { text = t; textSize = 15f; setTextColor(Ui.TEXT); setPadding((16 * d).toInt(), (13 * d).toInt(), (16 * d).toInt(), (13 * d).toInt()); setOnClickListener { f(this) } }
        val bat = h.getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        val box = LinearLayout(h).apply { orientation = LinearLayout.VERTICAL; background = Ui.press(h, 0xF00B1424.toInt(), Ui.fade(Ui.ACCENT, 90)); addView(b("Modo gaming · ${java.text.SimpleDateFormat("h:mm").format(java.util.Date())} · $bat %") {})
            addView(b(if (cross == null) "Mira: apagada" else "Mira: encendida") { v -> val c = cross; if (c == null) { cross = Cross(h).also { wm.addView(it, lp((90 * d).toInt(), (90 * d).toInt(), Gravity.CENTER, false)) } } else { wm.removeView(c); cross = null }; v.text = if (cross == null) "Mira: apagada" else "Mira: encendida" })
            addView(b("Forma de la mira") { kind = (kind + 1) % 3; cross?.invalidate() }); addView(b("Color de la mira") { tone = (tone + 1) % TONES.size; cross?.invalidate() }); addView(b("Tamaño de la mira") { size = (size + 1) % 4; cross?.invalidate() })
            addView(b("No molestar") { toggle(h); Assistant.wake("activa no molestar") }); addView(b("Cerrar modo gaming") { close(h) }) }
        panel = box; wm.addView(box, lp((230 * d).toInt(), -2, Gravity.END or Gravity.CENTER_VERTICAL, true).apply { x = (56 * d).toInt() }) }
    fun close(h: HandsService) { val wm = h.getSystemService(WindowManager::class.java); for (v in listOf(tab, panel, cross)) v?.let { runCatching { wm.removeView(it) } }; tab = null; panel = null; cross = null }
    fun shut(h: HandsService) = h.mainExecutor.execute { close(h) }
}
/** Lo que hay en el calendario del teléfono un día. */
object Agenda { fun read(tomorrow: Boolean): String {
    if (App.me.checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) return "Para eso dame permiso de calendario en la app Mon IA."
    val z = java.time.ZoneId.systemDefault(); val day = java.time.LocalDate.now().plusDays(if (tomorrow) 1 else 0); val a = day.atStartOfDay(z).toInstant().toEpochMilli(); val u = CalendarContract.Instances.CONTENT_URI.buildUpon().also { ContentUris.appendId(it, a); ContentUris.appendId(it, a + 86_399_000) }.build(); val out = ArrayList<String>(); val f = java.text.SimpleDateFormat("h:mm")
    App.me.contentResolver.query(u, arrayOf(CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.ALL_DAY), null, null, CalendarContract.Instances.BEGIN)?.use { while (it.moveToNext() && out.size < 8) out.add((it.getString(0) ?: "Algo sin título") + if (it.getInt(2) == 1) "" else " a las ${f.format(java.util.Date(it.getLong(1)))}") }
    val soon = Prefs.plans.filter { it.say }.mapNotNull { p -> p.next(LocalDateTime.now())?.takeIf { it in a until a + 86_400_000 }?.let { p.text + " a las " + f.format(java.util.Date(it)) } }; val all = out + soon
    return if (all.isEmpty()) "No tienes nada ${if (tomorrow) "mañana" else "hoy"}." else "${if (tomorrow) "Mañana" else "Hoy"} tienes: ${all.joinToString("; ")}." } }
