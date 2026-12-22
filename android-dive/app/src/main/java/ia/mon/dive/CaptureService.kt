package ia.mon.dive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import java.io.ByteArrayOutputStream

/** Comparte la pantalla: guarda la imagen más reciente (máx. 1280 px) para que Mon IA la pida cuando haces una pregunta. */
class CaptureService : Service() {
    companion object {
        @Volatile var running = false
        @Volatile private var latest: Bitmap? = null
        /** JPEG de la pantalla actual, o null si aún no hay imagen. */
        fun jpeg(quality: Int = 70): ByteArray? {
            val b = latest ?: return null
            return synchronized(b) { ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, quality, it) }.toByteArray() }
        }
    }
    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var thread: HandlerThread? = null
    private var server: FrameServer? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel("dive", "Mon Dive", NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 1, Intent(this, CaptureService::class.java).setAction("stop"), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 2, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, "dive") else @Suppress("DEPRECATION") Notification.Builder(this))
            .setContentTitle("Mon IA puede ver tu pantalla").setContentText("Toca Detener para dejar de compartir")
            .setSmallIcon(R.drawable.ic_mon).setContentIntent(open).setOngoing(true)
            .addAction(Notification.Action.Builder(null, "Detener", stop).build()).build()
        if (intent?.action == "stop") { stopSelf(); return START_NOT_STICKY }
        if (Build.VERSION.SDK_INT >= 29) startForeground(11, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION) else startForeground(11, n)
        val code = intent?.getIntExtra("code", 0) ?: 0
        @Suppress("DEPRECATION") val data: Intent? = intent?.getParcelableExtra("data")
        if (data == null || projection != null) return START_NOT_STICKY
        val mpm = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val p = mpm.getMediaProjection(code, data) ?: run { stopSelf(); return START_NOT_STICKY }
        projection = p
        val t = HandlerThread("dive").also { it.start() }; thread = t
        val h = Handler(t.looper)
        p.registerCallback(object : MediaProjection.Callback() { override fun onStop() { stopSelf() } }, h)
        val m = resources.displayMetrics
        val k = minOf(1f, 1280f / maxOf(m.widthPixels, m.heightPixels))
        val w = (m.widthPixels * k).toInt() and 1.inv(); val hh = (m.heightPixels * k).toInt() and 1.inv()
        val r = ImageReader.newInstance(w, hh, PixelFormat.RGBA_8888, 2); reader = r
        var last = 0L
        r.setOnImageAvailableListener({ ir ->
            val img = ir.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                val now = System.currentTimeMillis()
                if (now - last >= 500) {
                    last = now
                    val plane = img.planes[0]; val rowPad = plane.rowStride - plane.pixelStride * w
                    val full = Bitmap.createBitmap(w + rowPad / plane.pixelStride, hh, Bitmap.Config.ARGB_8888)
                    full.copyPixelsFromBuffer(plane.buffer)
                    latest = if (rowPad == 0) full else Bitmap.createBitmap(full, 0, 0, w, hh)
                }
            } finally { img.close() }
        }, h)
        display = p.createVirtualDisplay("MonDive", w, hh, m.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, h)
        server = FrameServer().also { it.start() }
        running = true
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        server?.close(); server = null
        display?.release(); display = null
        reader?.close(); reader = null
        projection?.stop(); projection = null
        thread?.quitSafely(); thread = null
        latest = null
        super.onDestroy()
    }
}
