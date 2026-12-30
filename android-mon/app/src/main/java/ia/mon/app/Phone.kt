package ia.mon.app

import android.Manifest
import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.BatteryManager
import android.provider.AlarmClock
import android.provider.ContactsContract
import android.provider.Settings
import android.view.KeyEvent
import ia.mon.app.core.*
import java.net.Inet4Address
import java.text.SimpleDateFormat
import java.util.*

/** Las órdenes directas del teléfono. Devuelve lo que Mon dice. */
object Phone {
    private val c: Context get() = MonInteractionService.me ?: HandsService.me ?: App.me
    fun locked() = App.me.getSystemService(KeyguardManager::class.java).isDeviceLocked
    private fun go(i: Intent) = runCatching { c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess

    fun openApp(name: String): String? {
        val pm = App.me.packageManager; val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { it.loadLabel(pm).toString() to it.activityInfo.packageName }
        val pkg = Commands.bestApp(name, apps) ?: return null
        return if (go(pm.getLaunchIntentForPackage(pkg) ?: return null)) apps.first { it.second == pkg }.first else null
    }
    /** Abre la app y devuelve su nombre y su paquete, para comprobar luego que la pantalla es la suya. */
    fun launch(name: String): Pair<String, String>? {
        val pm = App.me.packageManager; val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { it.loadLabel(pm).toString() to it.activityInfo.packageName }
        val pkg = Commands.bestApp(name, apps) ?: (if (name == "hbo max") Commands.bestApp("max", apps) else null) ?: return null
        // Desde cero: así empieza en el inicio y no en lo último que quedó abierto.
        val i = pm.getLaunchIntentForPackage(pkg)?.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK) ?: return null; return if (go(i)) apps.first { it.second == pkg } else null
    }
    /** Spotify y otras apps de música ponen directamente lo que se les pide. */
    fun playSearch(pkg: String, q: String) = go(Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).setPackage(pkg).putExtra(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*").putExtra(android.app.SearchManager.QUERY, q))
    /** La pantalla de ajustes de un interruptor, cuando no se puede cambiar directo. */
    fun tileSettings(name: String) = go(Intent(when { name.startsWith("wi") -> Settings.ACTION_WIFI_SETTINGS; name == "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS; name.startsWith("datos") -> Settings.ACTION_DATA_ROAMING_SETTINGS; name == "modo avion" -> Settings.ACTION_AIRPLANE_MODE_SETTINGS; name == "ubicacion" || name == "gps" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS; name.contains("ahorro") -> Settings.ACTION_BATTERY_SAVER_SETTINGS; name.startsWith("rotacion") || name == "modo oscuro" -> Settings.ACTION_DISPLAY_SETTINGS; else -> Settings.ACTION_SETTINGS }))
    /** Enciende o apaga la luz de la cámara. Prueba primero la de atrás. */
    private fun torch(on: Boolean): String {
        val m = App.me.getSystemService(CameraManager::class.java)
        val ids = runCatching { m.cameraIdList.filter { m.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }.sortedByDescending { m.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK } }.getOrDefault(emptyList())
        if (ids.isEmpty()) return "Este teléfono no tiene flash."; var why: Throwable? = null
        for (id in ids) { runCatching { m.setTorchMode(id, on) }.onSuccess { return if (on) "Linterna encendida." else "Linterna apagada." }.onFailure { why = it } }
        return if ((why as? android.hardware.camera2.CameraAccessException)?.reason in setOf(android.hardware.camera2.CameraAccessException.CAMERA_IN_USE, android.hardware.camera2.CameraAccessException.MAX_CAMERAS_IN_USE)) "Otra app está usando la cámara. Ciérrala y lo intento otra vez." else "No pude usar la linterna."
    }
    fun run(k: Command): String = when (k) {
        is Command.Search -> { val q = Uri.encode(k.query); val (pkg, url) = when (k.app) { "youtube" -> "com.google.android.youtube" to "https://www.youtube.com/results?search_query=$q"; "spotify" -> "com.spotify.music" to "spotify:search:$q"; "maps" -> "com.google.android.apps.maps" to "geo:0,0?q=$q"; "play store" -> "com.android.vending" to "market://search?q=$q"; else -> null to "https://www.google.com/search?q=$q" }
            val i = { Intent(Intent.ACTION_VIEW, Uri.parse(url)) }; if ((pkg != null && go(i().setPackage(pkg))) || go(i())) "Busco ${k.query}." else "No pude abrir ${k.app}." }
        is Command.Go -> { val q = Uri.encode(k.place); if (go(Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$q"))) || go(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$q")))) "Te muestro cómo llegar a ${k.place}." else "No encontré una app de mapas." }
        is Command.Panel -> { val (a, name) = when (k) { Command.Panel.WIFI -> Settings.ACTION_WIFI_SETTINGS to "el wifi"; Command.Panel.BLUETOOTH -> Settings.ACTION_BLUETOOTH_SETTINGS to "el bluetooth"; Command.Panel.SCREEN -> Settings.ACTION_DISPLAY_SETTINGS to "los ajustes de pantalla"; Command.Panel.SOUND -> Settings.ACTION_SOUND_SETTINGS to "los ajustes de sonido"; Command.Panel.BATTERY -> Intent.ACTION_POWER_USAGE_SUMMARY to "los ajustes de batería"; Command.Panel.ALL -> Settings.ACTION_SETTINGS to "los ajustes" }
            if (go(Intent(a)) || go(Intent(Settings.ACTION_SETTINGS))) "Aquí tienes $name." else "No pude abrir los ajustes." }
        is Command.Sum -> k.answer
        Command.Ask.HELP -> Guide.SPOKEN
        is Command.OpenApp -> openApp(k.name)?.let { "Abro $it." } ?: "No encuentro la app ${k.name}."
        is Command.Alarm -> if (go(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, k.hour).putExtra(AlarmClock.EXTRA_MINUTES, k.minute).putExtra(AlarmClock.EXTRA_SKIP_UI, true))) "Listo, alarma a ${time(k.hour, k.minute)}." else "No encontré una app de reloj que ponga alarmas."
        is Command.Timer -> if (go(Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, k.seconds).putExtra(AlarmClock.EXTRA_SKIP_UI, true))) "Temporizador en marcha." else "No encontré una app de reloj con temporizador."
        is Command.Volume -> { val a = App.me.getSystemService(AudioManager::class.java); val s = AudioManager.STREAM_MUSIC; val max = a.getStreamMaxVolume(s); a.setStreamVolume(s, (k.percent?.let { Math.round(it * max / 100f) } ?: (a.getStreamVolume(s) + k.delta)).coerceIn(0, max), AudioManager.FLAG_SHOW_UI); if (k.percent == 0) "Silencio." else "Listo." }
        is Command.Torch -> torch(k.on)
        is Command.Media -> { val a = App.me.getSystemService(AudioManager::class.java); val code = when (k) { Command.Media.PLAY -> KeyEvent.KEYCODE_MEDIA_PLAY; Command.Media.PAUSE -> KeyEvent.KEYCODE_MEDIA_PAUSE; Command.Media.NEXT -> KeyEvent.KEYCODE_MEDIA_NEXT; Command.Media.PREVIOUS -> KeyEvent.KEYCODE_MEDIA_PREVIOUS }
            for (x in intArrayOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) a.dispatchMediaKeyEvent(KeyEvent(x, code)); "Listo." }
        is Command.Nav -> { val h = HandsService.me; val action = when (k) { Command.Nav.BACK -> 1; Command.Nav.HOME -> 2; Command.Nav.RECENTS -> 3; Command.Nav.NOTIFICATIONS -> 4; Command.Nav.LOCK -> if (android.os.Build.VERSION.SDK_INT >= 28) AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN else 0; Command.Nav.SCREENSHOT -> if (android.os.Build.VERSION.SDK_INT >= 28) AccessibilityService.GLOBAL_ACTION_TAKE_SCREENSHOT else 0 }
            when { k == Command.Nav.HOME && h == null -> { go(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)); "" }; h == null -> "Para eso enciende Control del teléfono en la app Mon IA."; action != 0 && h.performGlobalAction(action) -> ""; else -> "Tu teléfono no me deja hacer eso." } }
        Command.Ask.TIME -> Calendar.getInstance().let { val t = time(it[Calendar.HOUR_OF_DAY], it[Calendar.MINUTE]); if (t.startsWith("la 1")) "Es $t." else "Son $t." }
        Command.Ask.DATE -> "Hoy es ${SimpleDateFormat("EEEE d 'de' MMMM", Locale("es")).format(Date())}."
        Command.Ask.BATTERY -> { val b = App.me.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)); val p = (b?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0) * 100 / maxOf(1, b?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100); "Tienes $p por ciento de batería${if ((b?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0) ", y está cargando" else ""}." }
        else -> ""
    }
    private fun time(h: Int, m: Int): String { val x = if (h % 12 == 0) 12 else h % 12; return (if (x == 1) "la 1" else "las $x") + (if (m == 0) "" else if (m == 30) " y media" else if (m == 15) " y cuarto" else " y $m") + (if (h < 12) " de la mañana" else if (h < 19) " de la tarde" else " de la noche") }

    /** Contacto que mejor calza: nombre y número, o null. */
    fun contact(who: String): Pair<String, String>? {
        val digits = who.replace(" ", ""); if (digits.matches(Regex("\\d{3,15}"))) return who to digits
        if (App.me.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) return null
        val all = ArrayList<Pair<String, String>>()
        App.me.contentResolver.query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI, arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER), null, null, null)?.use { while (it.moveToNext()) all.add((it.getString(0) ?: continue) to (it.getString(1) ?: continue)) }
        return Commands.bestApp(who, all.map { it.first to it })
    }
    fun call(number: String): Boolean = go(Intent(if (App.me.checkSelfPermission(Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED) Intent.ACTION_CALL else Intent.ACTION_DIAL, Uri.fromParts("tel", number, null)))
}

/** El emisor de infrarrojo de algunos teléfonos (Xiaomi, Huawei y otros). Hay que apuntarlo a la tele. */
object Ir {
    private val m by lazy { App.me.getSystemService(android.hardware.ConsumerIrManager::class.java) }
    val has get() = runCatching { m?.hasIrEmitter() == true }.getOrDefault(false)
    fun send(key: String, times: Int = 1): Boolean = Infrared.pattern(key)?.let { p -> runCatching { repeat(times.coerceIn(1, 30)) { m!!.transmit(Infrared.HZ, p); Thread.sleep(60) } }.isSuccess } ?: false
    fun run(k: Command): String? { val ok = when (k) { is Command.TvPower -> send(if (k.on) "ON" else "OFF", 2); is Command.TvKey -> send(k.key, k.times); is Command.TvChannel -> k.number.all { val x = send("KEY_$it"); Thread.sleep(250); x } && send("KEY_ENTER"); else -> false }
        return if (ok) "Le mandé la señal a la tele. Si no hizo caso, apunta el teléfono hacia ella." else null }
}
/** La tele guardada. Si cambió de dirección en el wifi, la busca de nuevo. */
object TvLink {
    val tv = SamsungTv()
    fun myIp(): String? { val m = App.me.getSystemService(ConnectivityManager::class.java); return m.allNetworks.filter { m.getNetworkCapabilities(it)?.let { c -> c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET) } == true }.firstNotNullOfOrNull { n -> m.getLinkProperties(n)?.linkAddresses?.map { it.address }?.filterIsInstance<Inet4Address>()?.firstOrNull()?.hostAddress } }
    fun run(k: Command): String {
        val t = Prefs.tv ?: return (if (Ir.has) Ir.run(k) else null) ?: "Todavía no conecto tu tele. Abre la app Mon IA y toca Buscar mi tele."
        if (myIp() == null) return (if (Ir.has) Ir.run(k) else null) ?: "Conecta el teléfono al mismo wifi que la tele."
        return try { again(t, k) { act(it, k) } } catch (e: TvException) { e.message!! }
    }
    private fun again(t: Tv, k: Command, f: (Tv) -> String): String = try { f(t) } catch (e: TvException) {
        if (!e.offline || k is Command.TvPower) throw e
        // Puede haberse cortado la conexión, o el wifi le dio otra dirección a la tele.
        tv.close(); val now = if (tv.isOn(t) != null) t else tv.discover(myIp()!!).firstOrNull { it.id == t.id }?.let { t.copy(ip = it.ip) } ?: throw e
        Prefs.tv = now; f(now)
    }
    private fun act(t: Tv, k: Command): String = when (k) {
        is Command.TvKey -> { keep(tv.key(t, k.key, k.times)); k.say + "." }
        is Command.TvChannel -> { keep(tv.channel(t, k.number)); "Canal ${k.number}." }
        is Command.TvText -> { keep(tv.text(t, k.text)); "Listo." }
        is Command.TvApp -> { tv.launch(t, k.app); "Abro ${k.app} en la tele." }
        is Command.TvPower -> if (!k.on) { if (tv.isOn(t) == true) { keep(tv.off(t)); "Apago la tele." } else (if (Ir.has) Ir.run(k) else null) ?: "La tele ya está apagada." } else tv.on(t)?.let { keep(it); "Tele encendida." } ?: (if (Ir.has) Ir.run(k) else null) ?: "No respondió. Con la tele encendida, entra en sus ajustes: General, Red, Configuración avanzada, y activa Encender con el móvil. Si no sale esa opción, ese modelo no se deja encender por wifi."
        else -> ""
    }
    private fun keep(t: Tv) { if (t != Prefs.tv) Prefs.tv = t }
}
