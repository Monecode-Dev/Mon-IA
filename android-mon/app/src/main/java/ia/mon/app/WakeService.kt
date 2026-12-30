package ia.mon.app

import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import ia.mon.app.core.OpenEar
import ia.mon.app.core.WakeSpotter
import kotlin.concurrent.thread

/** Escucha «Hey Mon» con el teléfono en reposo o en otra app. Android obliga a mostrar un aviso fijo mientras tanto, y está bien: así siempre se ve. */
class WakeService : Service() {
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        if (i?.action == "parar") { Assistant.mode(false); Prefs.listen = false; stopSelf(); return START_NOT_STICKY }
        if (i?.action == "pasivo") Assistant.mode(false)
        val n = notice()
        try { if (Build.VERSION.SDK_INT >= 30) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(7, n) }
        catch (e: Exception) { Log.w("Mon", "Android no deja escuchar todavía", e); stopSelf(); return START_NOT_STICKY }
        me = this; if (watcher == null) watcher = Watcher(applicationContext).also { it.start() }; if (worker?.isAlive != true) worker = thread(name = "mon-oido") { loop() }
        // Si Android lo cierra por memoria y Mon es el asistente, vuelve solo.
        running = true; return if (MonInteractionService.me != null) START_STICKY else START_NOT_STICKY
    }
    private fun notice(): Notification {
        val stop = PendingIntent.getService(this, 1, Intent(this, WakeService::class.java).setAction("parar"), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 2, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("escucha", "Mon está escuchando", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        val n = Notification.Builder(this, "escucha").setSmallIcon(R.drawable.ic_stat).setContentTitle(if (Assistant.live) "Modo activo: te estoy escuchando" else if (Prefs.name.isNotEmpty()) "Di «Hey ${Prefs.name}» o «Hey Mon»" else "Di «Hey Mon», «Mon IA» o «Jarvis»").setContentText(if (Assistant.live) "Di «Mon pasivo» para que solo atienda cuando lo llames." else "Escucho dentro del teléfono. Nada se envía hasta que me llames.").setOngoing(true).setContentIntent(open).apply { if (Assistant.live) addAction(Notification.Action.Builder(null, "Modo pasivo", PendingIntent.getService(this@WakeService, 3, Intent(this@WakeService, WakeService::class.java).setAction("pasivo"), PendingIntent.FLAG_IMMUTABLE)).build()) }.addAction(Notification.Action.Builder(null, "Dejar de escuchar", stop).build()).build()
        return n
    }
    @Volatile private var worker: Thread? = null; @Volatile private var over = false
    private fun loop() {
        var ear: WakeSpotter? = null
        // Con la pantalla apagada el procesador se duerme y dejaría de oír.
        val awake = getSystemService(android.os.PowerManager::class.java).newWakeLock(android.os.PowerManager.PARTIAL_WAKE_LOCK, "monia:oido").apply { setReferenceCounted(false) }
        try {
            @Suppress("WakelockTimeout") awake.acquire()
            ia.mon.app.core.WakePhrase.mine = Prefs.calls; var spot = WakeSpotter(Ear.model()); ear = spot; Log.i("Mon", "escuchando")
            var known = ia.mon.app.core.WakePhrase.grammar
            while (!over) {
                if (known !== ia.mon.app.core.WakePhrase.grammar) { known = ia.mon.app.core.WakePhrase.grammar; ear = null; spot.close(); spot = WakeSpotter(Ear.model()); ear = spot } // le cambiaron el nombre
                if (held > 0 || Assistant.busy) { Thread.sleep(40); continue }
                val mic = try { Ear.mic() } catch (e: Exception) { Thread.sleep(3000); continue }
                val b = ShortArray(Ear.CHUNK); var call: ia.mon.app.core.Call? = null; val live = Assistant.live; val open = OpenEar(); var zeros = 0; var peeking = false
                try {
                    while (!over && held == 0 && !Assistant.busy && call == null && live == Assistant.live && known === ia.mon.app.core.WakePhrase.grammar) {
                        val k = mic.read(b, 0, b.size); if (k <= 0) { Thread.sleep(500); break }
                        // Todo ceros: Android le dio el micrófono a otra app (una llamada, una grabadora).
                        zeros = if ((0 until k).all { b[it].toInt() == 0 }) zeros + 1 else 0; state = if (zeros > 20) "Otra app está usando el micrófono" else ""
                        if (!live) { call = spot.feed(b, k); heard = spot.last
                            // El panel sale en cuanto se oye la llamada, sin esperar el final de la frase. Si no era, se va.
                            if (spot.near && !peeking) { peeking = true; Assistant.peek(true) } else if (peeking && !spot.near && call == null) { peeking = false; Assistant.peek(false) } }
                        else open.feed(b, k)?.let { pcm -> val t = Ear.transcribe(pcm); if (t.isNotBlank()) heard = t; if (Assistant.overheard(t, pcm)) Thread.sleep(200) }
                    }
                } finally { runCatching { mic.stop() }; mic.release(); if (peeking && call == null && !Assistant.busy) Assistant.peek(false) }
                call?.let { Log.i("Mon", "me llamaron"); Assistant.wake(it.order, it.jarvis, it.pcm); Thread.sleep(150) }
            }
        } catch (e: Throwable) { Log.e("Mon", "oído", e) } finally { ear?.close(); if (awake.isHeld) awake.release() }
    }
    private var watcher: Watcher? = null
    override fun onDestroy() { over = true; watcher?.stop(); watcher = null; running = false; if (me === this) me = null; super.onDestroy() }
    companion object {
        @Volatile var running = false; private set
        @Volatile private var held = 0
        /** Lo último que entendió y si algo le impide oír, para la pantalla de la app. No se guarda. */
        @Volatile var heard = ""; private set
        @Volatile var state = ""; private set
        @Volatile private var me: WakeService? = null
        /** Vuelve a mirar el wifi después de decir cuál es la casa. */
        fun rewatch() { me?.let { s -> s.watcher?.stop(); s.watcher = Watcher(s.applicationContext).also { it.start() } } }
        /** Suelta el micrófono un rato para que otra app pueda oír. */
        fun rest(ms: Long) { hold(true); android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ hold(false) }, ms) }
        fun refresh() { me?.let { s -> runCatching { s.getSystemService(NotificationManager::class.java).notify(7, s.notice()) } } }
        /** Otro necesita el micrófono: el oído lo suelta mientras tanto. */
        @Synchronized fun hold(on: Boolean) { held = maxOf(0, held + if (on) 1 else -1) }
        fun start(c: Context) { if (!Prefs.listen || !Ear.allowed()) return; runCatching { c.startForegroundService(Intent(c, WakeService::class.java)) }.onFailure { Log.w("Mon", "no arrancó", it) } }
        fun stop(c: Context) { c.stopService(Intent(c, WakeService::class.java)) }
    }
}
