package ia.mon.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.Gravity
import android.widget.*
import ia.mon.app.Ui.dp
import ia.mon.app.core.*
import kotlinx.coroutines.*

/** Ajustes de Mon: encenderlo como asistente, voces, tele y cuenta. */
class MainActivity : Activity() {
    private val scope = MainScope(); private lateinit var list: LinearLayout; private var speaking: Job? = null; private var work = ""; private var percent = -1
    override fun onCreate(s: Bundle?) {
        super.onCreate(s); list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(18), dp(18), dp(40)) }
        setContentView(ScrollView(this).apply { setBackgroundColor(Ui.BG); isFillViewport = true; addView(list); setOnApplyWindowInsetsListener { v, i -> @Suppress("DEPRECATION") v.setPadding(0, i.systemWindowInsetTop, 0, i.systemWindowInsetBottom); i } })
        link(intent)
    }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); setIntent(i); link(i) }
    override fun onResume() { super.onResume(); WakeService.start(this); draw() }
    override fun onRequestPermissionsResult(c: Int, p: Array<String>, r: IntArray) { WakeService.start(this); draw(); if (r.any { it != 0 } && p.none { shouldShowRequestPermissionRationale(it) }) startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
    private fun has(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun open(i: Intent) { runCatching { startActivity(i) }.onFailure { startActivity(Intent(Settings.ACTION_SETTINGS)) } }

    // ───── Piezas ─────
    private fun text(t: String, size: Float = 15f, color: Int = Ui.SOFT, top: Int = 0, bold: Boolean = false) = TextView(this).apply { text = t; textSize = size; setTextColor(color); setLineSpacing(0f, 1.15f); if (bold) typeface = android.graphics.Typeface.DEFAULT_BOLD; layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) } }
    private fun panel(title: String, f: LinearLayout.() -> Unit) = list.addView(LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = Ui.round(Ui.PANEL, dp(20).toFloat(), Ui.LINE); setPadding(dp(16), dp(16), dp(16), dp(16)); addView(text(title, 19f, Ui.TEXT, bold = true).apply { isAccessibilityHeading(this) }); f() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14) })
    private fun isAccessibilityHeading(v: TextView) { if (Build.VERSION.SDK_INT >= 28) v.isAccessibilityHeading = true }
    private fun LinearLayout.button(t: String, main: Boolean = false, on: () -> Unit) = addView(Button(context).apply { text = t; isAllCaps = false; textSize = 16f; setTextColor(if (main) Ui.BG else Ui.TEXT); background = Ui.round(if (main) Ui.BLUE else 0xFF1B2547.toInt(), dp(14).toFloat()); minHeight = dp(50); stateListAnimator = null; setOnClickListener { on() } }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
    private fun LinearLayout.step(ok: Boolean, t: String, why: String, on: () -> Unit) = addView(LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(10), 0, dp(10)); minimumHeight = dp(52); isClickable = true; setOnClickListener { on() }; contentDescription = "$t. ${if (ok) "Listo" else "Falta"}. $why"
        addView(text(if (ok) "✓" else "○", 20f, if (ok) Ui.OK else Ui.BLUE, bold = true), LinearLayout.LayoutParams(dp(34), -2))
        addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; addView(text(t, 16f, Ui.TEXT)); addView(text(why, 13f)) }, LinearLayout.LayoutParams(0, -2, 1f)); if (!ok) addView(text("Activar", 14f, Ui.BLUE), LinearLayout.LayoutParams(-2, -2)) })

    @SuppressLint("BatteryLife") private fun draw() {
        list.removeAllViews(); val mine = MonInteractionService.isMine(this); val on = WakeService.running && Prefs.listen
        list.addView(LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; addView(ImageView(context).apply { setImageResource(R.drawable.ic_mon) }, dp(46), dp(46)); addView(text("Mon IA", 26f, Ui.TEXT, bold = true).apply { setPadding(dp(12), 0, 0, 0) }) })
        panel(if (on && mine) "Te escucho" else if (on) "Te escucho por ahora" else "Mon no está escuchando") {
            addView(text(if (on && mine) "Di «Hey Mon» o «Mon IA» en cualquier momento, aunque estés en otra app." else if (on) "Elige a Mon IA como asistente para que siga escuchando aunque cierres la app." else "Completa los pasos de abajo para que te escuche.", top = 4))
            button("Hablar con Mon", true) { if (!Ear.allowed()) ask(Manifest.permission.RECORD_AUDIO) else startActivity(Intent(this@MainActivity, AssistActivity::class.java)) }
            if (Ear.allowed()) button(if (Prefs.listen) "Dejar de escuchar" else "Escuchar siempre") { Prefs.listen = !Prefs.listen; if (Prefs.listen) WakeService.start(this@MainActivity) else WakeService.stop(this@MainActivity); scope.launch { delay(500); draw() } }
        }
        panel("Encender a Mon") {
            step(Ear.allowed(), "Micrófono", "Para oírte") { ask(Manifest.permission.RECORD_AUDIO) }
            step(mine, "App de asistente digital", "Elige «Mon IA» en la lista. Así escucha siempre") { open(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)) }
            if (Build.VERSION.SDK_INT >= 33) step(has(Manifest.permission.POST_NOTIFICATIONS), "Notificación", "Muestra cuándo está escuchando") { ask(Manifest.permission.POST_NOTIFICATIONS) }
            step(getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName), "Batería sin restricciones", "Para que el teléfono no lo duerma") { open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", packageName, null))) }
            step(HandsService.me != null, "Control del teléfono", "Para tocar y escribir por ti en otras apps") { hands() }
            step(has(Manifest.permission.READ_CONTACTS) && has(Manifest.permission.CALL_PHONE), "Contactos y llamadas", "Para «llama a mamá». Siempre pregunta antes") { ask(Manifest.permission.READ_CONTACTS, Manifest.permission.CALL_PHONE) }
        }
        panel("Voz") {
            for (m in Mascot.entries) { val sel = Prefs.voice == m; addView(LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL; background = Ui.round(if (sel) 0xFF1D2C58.toInt() else 0, dp(14).toFloat(), if (sel) Ui.BLUE else 0); setPadding(dp(12), dp(8), dp(4), dp(8)); isClickable = true; contentDescription = "${m.title}. ${m.desc}. ${if (sel) "Elegida" else ""}"; setOnClickListener { Prefs.voice = m; draw(); hear(m) }
                addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; addView(text(m.title, 17f, Ui.TEXT, bold = true)); addView(text(m.desc, 13f)) }, LinearLayout.LayoutParams(0, -2, 1f))
                addView(text("▶ Oír", 15f, Ui.BLUE).apply { setPadding(dp(16), dp(12), dp(14), dp(12)); contentDescription = "Oír a ${m.title}"; setOnClickListener { hear(m) } }, LinearLayout.LayoutParams(-2, -2)) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) }) }
            addView(text("¿Cómo suenan los personajes?", 15f, Ui.TEXT, 16))
            button((if (!Prefs.human) "● " else "○ ") + "Voz original (la del teléfono, con su tono)") { Prefs.human = false; draw(); hear(Prefs.voice) }
            if (HumanVoice.ready) { button((if (Prefs.human) "● " else "○ ") + "Voz humana") { Prefs.human = true; draw(); hear(Prefs.voice) }; button("Borrar la voz humana (63 MB)") { HumanVoice.remove(); Prefs.human = false; draw() } }
            else if (percent >= 0) addView(text("Bajando la voz humana… $percent %", 15f, Ui.BLUE, 12).also { bar = it })
            else button("Bajar la voz humana (63 MB, una sola vez)") { download() }
        }
        panel("Tele Samsung") {
            val tv = Prefs.tv
            addView(text(if (tv != null) "Conectada: ${tv.name}${if (tv.model.isNotEmpty()) " (${tv.model})" else ""}. Prueba «Hey Mon, sube el volumen de la tele»." else "Enciende la tele y conecta el teléfono al mismo wifi. La primera vez, la tele te preguntará si permites a Mon IA: elige Permitir con su control.", top = 4))
            if (work.isNotEmpty()) addView(text(work, 15f, Ui.BLUE, 10)) else button(if (tv == null) "Buscar mi tele" else "Buscar otra vez", tv == null) { find() }
            if (tv != null) button("Olvidar esta tele") { TvLink.tv.close(); Prefs.tv = null; draw() }
        }
        panel("Tu cuenta") {
            addView(text(if (Cloud.linked) "Cuenta vinculada. Las preguntas y tareas usan los mensajes de tu plan; la tele, las alarmas y lo demás directo no gastan." else "Vincula tu cuenta de Mon IA para conversar y hacer tareas con varios pasos. Sin ella funcionan la tele, las alarmas, el volumen y abrir apps.", top = 4))
            if (Cloud.linked) button("Quitar la cuenta de este teléfono") { Cloud.unlink(); draw() } else button("Vincular", true) { open(Intent(Intent.ACTION_VIEW, Uri.parse(Cloud.linkUrl()))) }
        }
        panel("Tu privacidad") { addView(text("«Hey Mon» se reconoce dentro del teléfono y ese audio se descarta. Después de llamarlo, lo que dices lo pasa a texto el dictado de Google (o el del propio teléfono si no está). En una tarea, Mon IA recibe el texto de la pantalla para saber qué tocar, sin contraseñas. Antes de enviar, llamar, comprar o borrar te pide un «sí».", top = 4)) }
    }
    private var bar: TextView? = null
    private fun ask(vararg p: String) = requestPermissions(p, 1)
    private fun hands() {
        if (HandsService.me != null) { open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); return }
        AlertDialog.Builder(this).setTitle("Control del teléfono").setMessage(getString(R.string.hands) + "\n\nBusca «Mon IA: control del teléfono» y enciéndelo." + (if (Build.VERSION.SDK_INT >= 33) "\n\nSi sale «Configuración restringida», toca «Info de la app», luego los tres puntos de arriba, «Permitir configuración restringida», y vuelve a intentarlo." else ""))
            .setPositiveButton("Abrir accesibilidad") { _, _ -> open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }.setNegativeButton("Ahora no", null).apply { if (Build.VERSION.SDK_INT >= 33) setNeutralButton("Info de la app") { _, _ -> open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) } }.show()
    }
    private fun hear(m: Mascot) { val before = speaking; speaking = scope.launch { before?.cancelAndJoin(); WakeService.hold(true); try { Speaker.say(when (m) { Mascot.CODY -> "Hola, soy Cody. Así suena Mon IA con mi voz."; Mascot.PHONY -> "¡Holaaa, soy Phony! ¡Así suena Mon IA con mi voz!"; Mascot.TABSY -> "Hola, soy Tabsy. Así suena Mon IA con mi voz."; Mascot.CALC -> "Soy Calc. Así suena Mon IA con mi voz. Exacto."; Mascot.ARDUY -> "¡Bip! Soy Arduy. ¡Así suena Mon IA con mi voz!"; Mascot.SISTEMA -> "Hola, soy Mon IA. Así sueno con la voz de tu teléfono." }, m) } finally { WakeService.hold(false) } } }
    private fun download() { percent = 0; draw(); scope.launch {
        val r = runCatching { withContext(Dispatchers.IO) { HumanVoice.download { p -> runOnUiThread { percent = p; bar?.text = "Bajando la voz humana… $p %" } } } }; percent = -1
        if (r.isSuccess) { Prefs.human = true; draw(); hear(Prefs.voice) } else { draw(); toast("No se pudo bajar la voz. Revisa el internet y el espacio, y prueba otra vez.") } } }
    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()
    private fun find() {
        val ip = TvLink.myIp() ?: return toast("Conecta el teléfono al wifi de tu casa."); work = "Buscando teles… (unos 10 segundos)"; draw()
        scope.launch { val all = withContext(Dispatchers.IO) { TvLink.tv.discover(ip) }; work = ""; draw()
            if (all.isEmpty()) AlertDialog.Builder(this@MainActivity).setTitle("No encontré una tele Samsung").setMessage("Revisa que esté encendida y en el mismo wifi que el teléfono (no en la red de invitados). Las teles que no son Smart TV no se pueden controlar por wifi.").setPositiveButton("Entendido", null).show()
            else if (all.size == 1) pair(all[0]) else AlertDialog.Builder(this@MainActivity).setTitle("¿Cuál es tu tele?").setItems(all.map { "${it.name} ${it.model}" }.toTypedArray()) { _, i -> pair(all[i]) }.show() }
    }
    private fun pair(t: Tv) { work = "Mira la tele y elige Permitir…"; draw(); scope.launch {
        val r = withContext(Dispatchers.IO) { runCatching { TvLink.tv.close(); TvLink.tv.connect(t, true) } }; work = ""; r.onSuccess { Prefs.tv = it }; draw()
        r.onFailure { AlertDialog.Builder(this@MainActivity).setTitle("No se conectó").setMessage(it.message ?: "Prueba otra vez.").setPositiveButton("Entendido", null).show() }.onSuccess { toast("¡Tele conectada!") } } }
    private fun link(i: Intent?) {
        val code = i?.data?.takeIf { it.scheme == "monia" && it.host == "vinculado" }?.getQueryParameter("code") ?: return; i.data = null
        scope.launch { val r = withContext(Dispatchers.IO) { runCatching { Cloud.finishLink(code) } }; draw(); toast(if (r.isSuccess) "¡Cuenta vinculada!" else r.exceptionOrNull()?.message ?: "No se pudo vincular.") }
    }
}
