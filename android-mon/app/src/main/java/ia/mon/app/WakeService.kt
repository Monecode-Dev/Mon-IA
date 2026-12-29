package ia.mon.app

import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import ia.mon.app.core.WakeSpotter
import kotlin.concurrent.thread

/** Escucha «Hey Mon» con el teléfono en reposo o en otra app. Android obliga a mostrar un aviso fijo mientras tanto, y está bien: así siempre se ve. */
class WakeService : Service() {
    override fun onBind(i: Intent?): IBinder? = null
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        if (i?.action == "parar") { Prefs.listen = false; stopSelf(); return START_NOT_STICKY }
        val stop = PendingIntent.getService(this, 1, Intent(this, WakeService::class.java).setAction("parar"), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 2, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("escucha", "Mon está escuchando", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        val n = Notification.Builder(this, "escucha").setSmallIcon(R.drawable.ic_stat).setContentTitle("Di «Hey Mon» o «Mon IA»").setContentText("Escucho dentro del teléfono. Nada se envía hasta que me llames.").setOngoing(true).setContentIntent(open).addAction(Notification.Action.Builder(null, "Dejar de escuchar", stop).build()).build()
        try { if (Build.VERSION.SDK_INT >= 30) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(7, n) }
        catch (e: Exception) { Log.w("Mon", "Android no deja escuchar todavía", e); stopSelf(); return START_NOT_STICKY }
        if (worker == null) worker = thread(name = "mon-oido") { loop() }
        running = true; return START_NOT_STICKY
    }
    @Volatile private var worker: Thread? = null; @Volatile private var over = false
    private fun loop() {
        var spot: WakeSpotter? = null
        try {
            spot = WakeSpotter(Ear.model()); Log.i("Mon", "escuchando")
            while (!over) {
                if (held > 0 || Assistant.busy) { Thread.sleep(80); continue }
                val mic = try { Ear.mic() } catch (e: Exception) { Thread.sleep(3000); continue }
                val b = ShortArray(Ear.CHUNK); var call: String? = null
                try { while (!over && held == 0 && !Assistant.busy && call == null) { val k = mic.read(b, 0, b.size); if (k <= 0) { Thread.sleep(500); break }; call = spot.feed(b, k) } } finally { runCatching { mic.stop() }; mic.release() }
                if (call != null) { Log.i("Mon", "me llamaron"); Assistant.wake(call); Thread.sleep(300) }
            }
        } catch (e: Throwable) { Log.e("Mon", "oído", e) } finally { spot?.close() }
    }
    override fun onDestroy() { over = true; running = false; super.onDestroy() }
    companion object {
        @Volatile var running = false; private set
        @Volatile private var held = 0
        /** Otro necesita el micrófono: el oído lo suelta mientras tanto. */
        @Synchronized fun hold(on: Boolean) { held = maxOf(0, held + if (on) 1 else -1) }
        fun start(c: Context) { if (!Prefs.listen || !Ear.allowed()) return; runCatching { c.startForegroundService(Intent(c, WakeService::class.java)) }.onFailure { Log.w("Mon", "no arrancó", it) } }
        fun stop(c: Context) { c.stopService(Intent(c, WakeService::class.java)) }
    }
}
