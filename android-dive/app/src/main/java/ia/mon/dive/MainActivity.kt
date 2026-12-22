package ia.mon.dive

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Pantalla única: explica qué hace, pide permiso para compartir la pantalla y muestra el código para vincular Mon IA. */
class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var code: TextView
    private lateinit var button: Button
    private val REQ = 7

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (20 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad * 2, pad, pad); setBackgroundColor(Color.parseColor("#060a18")); gravity = Gravity.CENTER_HORIZONTAL }
        fun text(s: String, size: Float, bold: Boolean = false, color: String = "#e8ecff") = TextView(this).apply { this.text = s; textSize = size; setTextColor(Color.parseColor(color)); gravity = Gravity.CENTER; if (bold) setTypeface(typeface, Typeface.BOLD); setPadding(0, pad / 3, 0, pad / 3) }
        root.addView(text("Mon Dive", 28f, true))
        root.addView(text("Deja que Mon IA vea tu pantalla mientras hablas con ella en el modo voz, también cuando usas otras apps.", 16f, color = "#aab3d6"))
        status = text("", 16f); code = text("", 40f, true, "#7cc4ff")
        button = Button(this).apply { textSize = 17f; setOnClickListener { toggle() } }
        root.addView(status); root.addView(code); root.addView(button)
        root.addView(text("1. Toca «Compartir pantalla» y acepta el aviso de Android.\n2. Abre Mon IA en Chrome, entra al modo voz y toca el botón de la pantalla.\n3. La primera vez, escribe el código que ves aquí.\nPara dejar de compartir, toca «Detener» aquí o en el aviso de la barra de notificaciones.", 14f, color = "#aab3d6"))
        root.addView(Button(this).apply { text = "Abrir Mon IA"; setOnClickListener { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://mon-ia-system.vercel.app/?voz=1"))) } })
        setContentView(root)
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 3)
    }
    override fun onResume() { super.onResume(); refresh() }
    private fun refresh() {
        val on = CaptureService.running
        status.text = if (on) "Compartiendo tu pantalla con Mon IA" else "No estás compartiendo la pantalla"
        code.text = if (on) "Código: ${FrameServer.pairCode}" else ""
        button.text = if (on) "Detener" else "Compartir pantalla"
    }
    private fun toggle() {
        if (CaptureService.running) { stopService(Intent(this, CaptureService::class.java)); CaptureService.running = false; refresh(); return }
        val mpm = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        startActivityForResult(mpm.createScreenCaptureIntent(), REQ)
    }
    @Deprecated("Activity API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ || resultCode != RESULT_OK || data == null) { refresh(); return }
        val i = Intent(this, CaptureService::class.java).putExtra("code", resultCode).putExtra("data", data)
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i) else startService(i)
        status.postDelayed({ refresh() }, 600)
    }
}
