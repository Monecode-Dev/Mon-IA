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
import ia.mon.app.Ui.glass
import ia.mon.app.core.*
import kotlinx.coroutines.*

/** Ajustes de Mon: encenderlo como asistente, voces, tele y cuenta. */
class MainActivity : Activity() {
    private val scope = MainScope(); private lateinit var list: LinearLayout; private var speaking: Job? = null; private var work = ""; private var percent = -1
    private lateinit var page: ScrollView; private lateinit var bar2: LinearLayout; private lateinit var root: LinearLayout; private var tab = "Inicio"; private var core: Ui.Core? = null; private var ear: TextView? = null
    override fun onCreate(s: Bundle?) {
        super.onCreate(s); tab = s?.getString("tab") ?: "Inicio"; list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(10), dp(16), dp(28)) }
        page = ScrollView(this).apply { isFillViewport = true; addView(list) }; bar2 = LinearLayout(this)
        root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; addView(page, LinearLayout.LayoutParams(-1, 0, 1f)); addView(bar2, -1, -2); setOnApplyWindowInsetsListener { v, i -> @Suppress("DEPRECATION") v.setPadding(0, i.systemWindowInsetTop, 0, i.systemWindowInsetBottom); i } }
        setContentView(root)
        // El núcleo se mueve con la conversación y debajo se ve lo que va oyendo: así se nota si escucha de verdad.
        scope.launch { var was = Prefs.jarvis to Assistant.live; Assistant.view.collect { core?.set(it.mood, it.level); val now = Prefs.jarvis to Assistant.live; if (it.mood == Mood.QUIET && now != was) { was = now; draw() } } }
        scope.launch { while (true) { delay(400); ear?.text = hearing() } }
        link(intent)
    }
    override fun onSaveInstanceState(o: Bundle) { super.onSaveInstanceState(o); o.putString("tab", tab) }
    private fun hearing() = when { !WakeService.running -> ""; WakeService.state.isNotEmpty() -> WakeService.state; WakeService.heard.isEmpty() -> "Di algo y aquí verás lo que oigo."; else -> "Lo último que oí: «${WakeService.heard.replace("[unk]", "…").take(80)}»" }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); setIntent(i); link(i) }
    override fun onResume() { super.onResume(); WakeService.start(this); draw() }
    override fun onRequestPermissionsResult(c: Int, p: Array<String>, r: IntArray) { WakeService.start(this); draw(); if (r.any { it != 0 } && p.none { shouldShowRequestPermissionRationale(it) }) startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
    private fun has(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun open(i: Intent) { runCatching { startActivity(i) }.onFailure { startActivity(Intent(Settings.ACTION_SETTINGS)) } }

    // ───── Piezas ─────
    private fun text(t: String, size: Float = 15f, color: Int = Ui.SOFT, top: Int = 0, bold: Boolean = false) = TextView(this).apply { text = t; textSize = size; setTextColor(color); setLineSpacing(0f, 1.15f); if (bold) typeface = android.graphics.Typeface.DEFAULT_BOLD; layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) } }
    private fun panel(title: String, f: LinearLayout.() -> Unit) = list.addView(LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = Ui.Glass(context, 0xD90A1422.toInt(), Ui.fade(Ui.ACCENT, 60), true, true); setPadding(dp(16), dp(16), dp(16), dp(18)); addView(text(title, 19f, Ui.TEXT, bold = true).apply { isAccessibilityHeading(this) }); f() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14) })
    private fun isAccessibilityHeading(v: TextView) { if (Build.VERSION.SDK_INT >= 28) v.isAccessibilityHeading = true }
    private fun LinearLayout.button(t: String, main: Boolean = false, on: () -> Unit) = addView(Button(context).apply { text = t; isAllCaps = false; textSize = 16f; setTextColor(if (main) Ui.BG else Ui.TEXT); background = Ui.press(context, if (main) Ui.ACCENT else 0xFF101E33.toInt(), if (main) 0 else Ui.fade(Ui.ACCENT, 90)); minHeight = dp(50); stateListAnimator = null; setOnClickListener { on() } }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
    private fun LinearLayout.step(ok: Boolean, t: String, why: String, on: () -> Unit) = addView(LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(10), 0, dp(10)); minimumHeight = dp(52); isClickable = true; setOnClickListener { on() }; contentDescription = "$t. ${if (ok) "Listo" else "Falta"}. $why"
        addView(text(if (ok) "✓" else "○", 20f, if (ok) Ui.OK else Ui.ACCENT, bold = true), LinearLayout.LayoutParams(dp(34), -2))
        addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; addView(text(t, 16f, Ui.TEXT)); addView(text(why, 13f)) }, LinearLayout.LayoutParams(0, -2, 1f)); if (!ok) addView(text("Activar", 14f, Ui.ACCENT), LinearLayout.LayoutParams(-2, -2)) })

    private fun draw() {
        list.removeAllViews(); core = null; ear = null; root.background = Ui.Space(this); val mine = MonInteractionService.isMine(this); val on = WakeService.running && Prefs.listen
        bar2.removeAllViews(); bar2.setBackgroundColor(0xF0050B14.toInt())
        for (t in listOf("Inicio", "Comandos", "Voz", "Tele", "Memoria")) bar2.addView(TextView(this).apply { text = t; textSize = 13f; maxLines = 1; gravity = Gravity.CENTER; val sel = t == tab; setTextColor(if (sel) Ui.ACCENT else Ui.SOFT); if (sel) typeface = android.graphics.Typeface.DEFAULT_BOLD; isSelected = sel; minHeight = dp(56); isClickable = true
            background = android.graphics.drawable.LayerDrawable(arrayOf(android.graphics.drawable.ColorDrawable(if (sel) Ui.fade(Ui.ACCENT, 26) else 0), android.graphics.drawable.ColorDrawable(if (sel) Ui.ACCENT else 0))).apply { setLayerGravity(1, Gravity.TOP); setLayerHeight(1, dp(2)) }
            setOnClickListener { if (tab != t) { tab = t; draw(); page.scrollTo(0, 0) } } }, LinearLayout.LayoutParams(0, -2, 1f))
        when (tab) { "Comandos" -> commands(); "Voz" -> voices(); "Tele" -> telly(); "Memoria" -> memory(); else -> home(mine, on) }
    }
    @SuppressLint("BatteryLife") private fun home(mine: Boolean, on: Boolean) {
        list.addView(LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL
            addView(text(if (Prefs.jarvis) "JARVIS" else Prefs.name.uppercase().ifEmpty { "MON IA" }, 22f, Ui.TEXT, bold = true).apply { letterSpacing = 0.2f; isAccessibilityHeading(this) }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(android.view.View(context).apply { background = Ui.dot(if (on && mine) Ui.OK else if (on) Ui.ACCENT else Ui.BAD) }, dp(9), dp(9)); addView(text(if (on && Assistant.live) "Modo activo" else if (on) "Escuchando" else "Apagado", 14f, Ui.TEXT).apply { setPadding(dp(8), 0, 0, 0) }, LinearLayout.LayoutParams(-2, -2)) })
        core = Ui.Core(this).apply { contentDescription = "Hablar con ${if (Prefs.jarvis) "Jarvis" else Named.shown}"; isClickable = true; isFocusable = true; accessibilityDelegate = object : android.view.View.AccessibilityDelegate() { override fun onInitializeAccessibilityNodeInfo(h: android.view.View, i: android.view.accessibility.AccessibilityNodeInfo) { super.onInitializeAccessibilityNodeInfo(h, i); i.className = Button::class.java.name } }; setOnClickListener { if (!Ear.allowed()) ask(Manifest.permission.RECORD_AUDIO) else startActivity(Intent(this@MainActivity, AssistActivity::class.java)) } }
        list.addView(core, LinearLayout.LayoutParams(dp(250), dp(250)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(6) })
        list.addView(text(if (!on) "Completa los pasos de abajo para que te escuche." else if (Assistant.live) "Háblame directo. Di «Mon pasivo» para descansar." else if (Prefs.name.isNotEmpty()) "Toca el núcleo o di «Hey ${Prefs.name}»." else "Toca el núcleo o di «Hey Mon», «Mon IA» o «Jarvis».", 16f, Ui.TEXT, 6).apply { gravity = Gravity.CENTER })
        ear = text(hearing(), 14f, Ui.SOFT, 6).apply { gravity = Gravity.CENTER; minLines = 2 }; list.addView(ear)
        if (on && !mine) list.addView(text("Sin el paso «App de asistente digital», Android me quita el micrófono cuando sales de la app.", 14f, Ui.BAD, 4).apply { gravity = Gravity.CENTER })
        list.addView(LinearLayout(this).apply { for (j in listOf(false, true)) { val sel = Prefs.jarvis == j; addView(Button(context).apply { text = if (j) "Jarvis" else Named.shown; isAllCaps = false; textSize = 16f; isSelected = sel; setTextColor(if (sel) Ui.BG else Ui.TEXT); background = Ui.press(context, if (sel) Ui.ACCENT else 0xFF101E33.toInt(), if (sel) 0 else Ui.fade(Ui.ACCENT, 90)); minHeight = dp(50); stateListAnimator = null; setOnClickListener { Prefs.jarvis = j; draw(); hear(if (j) Mascot.JARVIS else Prefs.voice) } }, LinearLayout.LayoutParams(0, -2, 1f).apply { if (j) marginStart = dp(10) }) } }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(12) })
        panel("Poderes y hologramas") {
            addView(text("Di «Hey Mon, poderes» o «hazme un holograma de una moto». Con la cámara salen de tu mano.", top = 4))
            button("Abrir los poderes", true) { PowersActivity.open(null) }
        }
        if (Ear.allowed()) panel("Cómo te escucho") {
            toggle("Escuchar siempre", "Espero a que me llames, también con otras apps abiertas", Prefs.listen) { Prefs.listen = it; if (it) WakeService.start(this@MainActivity) else { Assistant.mode(false); WakeService.stop(this@MainActivity) }; scope.launch { delay(500); draw() } }
            if (on) toggle("Modo activo", "Me hablas sin decir «Hey Mon». Por voz: «Mon activo» y «Mon pasivo»", Assistant.live) { Assistant.mode(it); draw() }
        }
        val missing = listOf(Ear.allowed(), mine, Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS), getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName), HandsService.me != null, has(Manifest.permission.READ_CONTACTS) && has(Manifest.permission.CALL_PHONE)).count { !it }
        panel(if (missing == 0) "Todo encendido" else "Falta${if (missing == 1) "" else "n"} $missing paso${if (missing == 1) "" else "s"}") {
            step(Ear.allowed(), "Micrófono", "Para oírte") { ask(Manifest.permission.RECORD_AUDIO) }
            step(mine, "App de asistente digital", "Elige «Mon IA» en la lista. Así escucha siempre") { open(Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)) }
            if (Build.VERSION.SDK_INT >= 33) step(has(Manifest.permission.POST_NOTIFICATIONS), "Notificación", "Muestra cuándo está escuchando") { ask(Manifest.permission.POST_NOTIFICATIONS) }
            step(getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName), "Batería sin restricciones", "Para que el teléfono no lo duerma") { open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", packageName, null))) }
            step(HandsService.me != null, "Control del teléfono", "Para tocar y escribir por ti en otras apps") { hands() }
            step(NoticeService.me != null, "Leer notificaciones", "Opcional. Para «¿quién me escribió?» y responder con tu permiso") { open(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
            step(Geo.allowed(), "Ubicación", "Opcional. Para rutas y mapas de donde estás") { ask(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION) }
            step(has(Manifest.permission.READ_CALENDAR), "Calendario", "Opcional. Para «¿qué tengo mañana?»") { ask(Manifest.permission.READ_CALENDAR) }
            step(has(Manifest.permission.READ_CONTACTS) && has(Manifest.permission.CALL_PHONE), "Contactos y llamadas", "Para «llama a mamá». Siempre pregunta antes") { ask(Manifest.permission.READ_CONTACTS, Manifest.permission.CALL_PHONE) }
        }
        if (mine && Build.MANUFACTURER.lowercase() in setOf("samsung", "xiaomi", "redmi", "poco", "huawei", "honor", "oppo", "realme", "vivo", "oneplus", "tecno", "infinix")) panel("Si deja de oírte al rato") {
            addView(text(if (Build.MANUFACTURER.equals("samsung", true)) "Tu Samsung puede dormir las apps. En Ajustes → Batería → Límites de uso en segundo plano → Apps que nunca se suspenden, agrega Mon IA." else "Algunos teléfonos cierran las apps para ahorrar. En la información de la app, activa «Inicio automático» y pon la batería «Sin restricciones».", top = 4)); button("Abrir info de la app") { open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) }
        }
        panel("Su nombre") {
            addView(text(if (Prefs.name.isEmpty()) "Ponle el nombre que quieras y llámalo así. También por voz: «Hey Mon, te llamas Nova»." else "Se llama ${Prefs.name}. Di «Hey ${Prefs.name}». «Hey Mon» sigue funcionando.", top = 4)); button(if (Prefs.name.isEmpty()) "Ponerle nombre" else "Cambiar nombre") { rename() }
        }
        panel("Tu forma de decir «Hey ${Named.shown}»") {
            addView(text(if (teach.isNotEmpty()) teach else "Si no te oye o entiende otra cosa, como «Simón», dilo cuatro veces y se acostumbra a tu voz. Solo guarda cómo le suena, no el audio.", 15f, if (teach.isNotEmpty()) Ui.ACCENT else Ui.SOFT, 4))
            if (!teaching) button(if (Prefs.calls.isEmpty()) "Enseñarle mi voz" else "Enseñarle otra vez") { if (!Ear.allowed()) ask(Manifest.permission.RECORD_AUDIO) else teach() }
        }
        panel("Tu cuenta") {
            addView(text(if (Cloud.linked) "Cuenta vinculada. Las preguntas y tareas usan los mensajes de tu plan; la tele, las alarmas y lo demás directo no gastan." else "Vincula tu cuenta de Mon IA para conversar y hacer tareas con varios pasos. Sin ella funcionan la tele, las alarmas, el volumen y abrir apps.", top = 4))
            if (Cloud.linked) button("Quitar la cuenta de este teléfono") { Cloud.unlink(); draw() } else button("Vincular", true) { open(Intent(Intent.ACTION_VIEW, Uri.parse(Cloud.linkUrl()))) }
        }
        panel("Tu privacidad") { addView(text("«Hey Mon» se reconoce dentro del teléfono y ese audio se descarta. Después de llamarlo, lo que dices lo pasa a texto el dictado de Google (o el del propio teléfono si no está).\n\nEn modo activo oigo todo dentro del teléfono y solo atiendo lo que parece para mí; una pregunta puede repasarla el dictado de Google.\n\nPara contestar, la IA recibe tu pregunta, lo último que hablamos y lo que me pediste recordar. En una tarea, también el texto de la pantalla, sin contraseñas. Antes de enviar, llamar, comprar, borrar o apagar el teléfono te pido un «sí».", top = 4)) }
    }
    private fun commands() {
        panel("Comandos rápidos") {
            val all = Prefs.routines; addView(text(if (all.isEmpty()) "Una frase tuya hace varias cosas seguidas. Créalo aquí o dile «Hey Mon, crea un comando»." else "Toca uno para cambiarlo o borrarlo.", top = 4))
            for (r in all) row(r.phrase, r.steps.joinToString(" → "), "▶ Probar", "Probar ${r.phrase}", { edit(r, r) }) { if (!Ear.allowed()) ask(Manifest.permission.RECORD_AUDIO) else { Assistant.wake(r.phrase); toast("Haciendo «${r.phrase}»…") } }
            button("Crear un comando", all.isEmpty()) { edit(null, Routine("", emptyList())) }
            val ideas = Routines.IDEAS.filter { i -> all.none { Routines.key(it.phrase) == Routines.key(i.phrase) } }
            if (ideas.isNotEmpty()) { addView(text("Ideas para empezar", 15f, Ui.TEXT, 16)); for (i in ideas) row(i.phrase, i.steps.joinToString(" → "), "+ Usar", "Usar la idea ${i.phrase}", { edit(null, i) }) { edit(null, i) } }
        }
        panel("Programado") {
            val all = Prefs.plans; addView(text(if (all.isEmpty()) "Dile «Hey Mon, recuérdame comprar pan a las 5» o «todos los días a las 10 de la noche apaga la tele»." else "Lo que haré solo:", top = 4))
            for (p in all) row(p.text.replaceFirstChar { it.uppercase() }, p.whenText(), "Borrar", "Borrar ${p.text}", {}) { sure("¿Lo borro?", "${p.text}, ${p.whenText()}", "Borrar") { Plans.remove(p); draw() } }
        }
        panel("Qué puedes decirle") {
            addView(text("Primero «Hey Mon» y después, por ejemplo:", top = 4))
            for (s in Guide.ALL) { val shown = guide == s.title
                row((if (shown) "▾ " else "▸ ") + s.title, if (s.free) "No gasta mensajes" else "Usa tu cuenta y los mensajes de tu plan", null, "", { guide = if (shown) "" else s.title; draw() })
                if (shown) addView(text(s.examples.joinToString("\n") { "«$it»" }, 15f, Ui.TEXT, 2).apply { setPadding(dp(14), 0, 0, dp(6)); setLineSpacing(0f, 1.5f) }) }
        }
    }
    private fun voices() {
        panel("Voz") {
            addView(text(if (Prefs.jarvis) "Ahora habla Jarvis con su propia voz. Esta es la de Mon." else "La voz de Mon.", top = 4)); for (m in Mascot.entries.filter { it != Mascot.JARVIS }) { val sel = Prefs.voice == m; addView(LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL; background = Ui.press(context, if (sel) Ui.fade(Ui.ACCENT, 40) else 0xFF0F1B2E.toInt(), if (sel) Ui.ACCENT else Ui.fade(Ui.ACCENT, 45)); setPadding(dp(12), dp(8), dp(4), dp(8)); isClickable = true; contentDescription = "${m.title}. ${m.desc}. ${if (sel) "Elegida" else ""}"; setOnClickListener { Prefs.voice = m; draw(); hear(m) }
                addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; addView(text(m.title, 17f, Ui.TEXT, bold = true)); addView(text(m.desc, 13f)) }, LinearLayout.LayoutParams(0, -2, 1f))
                addView(text("▶ Oír", 15f, Ui.ACCENT).apply { setPadding(dp(16), dp(12), dp(14), dp(12)); contentDescription = "Oír a ${m.title}"; setOnClickListener { hear(m) } }, LinearLayout.LayoutParams(-2, -2)) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) }) }
            addView(text("¿Cómo suenan los personajes?", 15f, Ui.TEXT, 16))
            button((if (!Prefs.human) "● " else "○ ") + "Voz original (la del teléfono, con su tono)") { Prefs.human = false; draw(); hear(Prefs.voice) }
            if (HumanVoice.ready) { button((if (Prefs.human) "● " else "○ ") + "Voz humana") { Prefs.human = true; draw(); hear(Prefs.voice) }; button("Borrar la voz humana (63 MB)") { HumanVoice.remove(); Prefs.human = false; draw() } }
            else if (percent >= 0) addView(text("Bajando la voz humana… $percent %", 15f, Ui.ACCENT, 12).also { bar = it })
            else button("Bajar la voz humana (63 MB, una sola vez)") { download() }
        }
    }
    private fun telly() {
        panel("Tele Samsung") {
            val tv = Prefs.tv
            addView(text(if (tv != null) "Conectada: ${tv.name}${if (tv.model.isNotEmpty()) " (${tv.model})" else ""}. Prueba «Hey Mon, sube el volumen de la tele»." else "Enciende la tele y conecta el teléfono al mismo wifi. La primera vez, la tele te preguntará si permites a Mon IA: elige Permitir con su control.", top = 4))
            if (work.isNotEmpty()) addView(text(work, 15f, Ui.ACCENT, 10)) else button(if (tv == null) "Buscar mi tele" else "Buscar otra vez", tv == null) { find() }
            if (tv != null || Ir.has) for (on in listOf(true, false)) button(if (on) "Probar: encender la tele" else "Probar: apagar la tele") { toast(if (on) "Encendiendo… puede tardar 15 segundos" else "Apagando…"); scope.launch { toast(withContext(Dispatchers.IO) { TvLink.run(Command.TvPower(on)) }) } }
            if (tv != null) addView(text("Para que se deje encender: en la tele, Ajustes → General → Red → Configuración avanzada → Encender con el móvil. No todos los modelos lo traen.", 13f, top = 10))
            if (Ir.has) addView(text("Tu teléfono tiene infrarrojo: también puede manejar la tele como un control, apuntándole.", 13f, top = 8))
            if (tv != null) button("Olvidar esta tele") { TvLink.tv.close(); Prefs.tv = null; draw() }
        }
    }
    private fun memory() {
        panel("Lo que recuerdo de ti") {
            val all = Prefs.facts; addView(text(if (all.isEmpty()) "Dime «Hey Mon, recuerda que mi equipo es Saprissa» y lo tendré en cuenta siempre. No guardo contraseñas." else "Lo tengo en cuenta en cada respuesta.", top = 4))
            for (f in all) row(f, "Me pediste recordarlo", "Olvidar", "Olvidar: $f", {}) { sure("¿Olvido esto?", f, "Olvidar") { Prefs.facts = Prefs.facts - f; draw() } }
        }
        panel("Lista de compras") { val all = Prefs.shopping; if (all.isEmpty()) addView(text("Dile «agrega leche a la lista de compras».", top = 4)); for (x in all) row(x, "", "Quitar", "Quitar $x", {}) { Prefs.shopping = Prefs.shopping - x; draw() } }
        panel("Notas") { val all = Prefs.notes.reversed(); if (all.isEmpty()) addView(text("Dile «anota esta idea».", top = 4)); for (x in all.take(50)) row(x.take(80), if (x.length > 80) "Toca para leerla completa" else "", "Borrar", "Borrar nota", { AlertDialog.Builder(this@MainActivity).setMessage(x).setPositiveButton("Cerrar", null).glass() }) { sure("¿Borro esta nota?", x.take(200), "Borrar") { Prefs.notes = Prefs.notes - x; draw() } } }
        panel("Historial") {
            toggle("Guardar lo que hablamos", "Queda en este teléfono. Sirve para seguir la conversación", Prefs.remember) { Prefs.remember = it }
            val all = Memo.talks.takeLast(60).reversed(); if (all.isEmpty()) addView(text("Aún no hay nada. Lo que me digas aparecerá aquí.", top = 12))
            val f = java.text.SimpleDateFormat("d MMM, h:mm a", java.util.Locale("es"))
            for (t in all) addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(0, dp(12), 0, dp(2)); addView(text(f.format(java.util.Date(t.at)), 12f)); addView(text(t.you, 16f, Ui.TEXT, 2)); if (t.mon.isNotBlank()) addView(text(t.mon, 15f, Ui.ACCENT, 3)) })
            if (all.isNotEmpty()) button("Borrar el historial") { sure("¿Borro el historial?", "Se borra de este teléfono y no se puede recuperar.", "Borrar") { Memo.clear(); draw() } }
        }
    }
    private fun sure(title: String, body: String, yes: String, act: () -> Unit) { AlertDialog.Builder(this).setTitle(title).setMessage(body).setPositiveButton(yes) { _, _ -> act() }.setNegativeButton("Cancelar", null).glass() }
    private fun LinearLayout.toggle(t: String, why: String, on: Boolean, act: (Boolean) -> Unit) = addView(LinearLayout(context).apply { gravity = Gravity.CENTER_VERTICAL; minimumHeight = dp(60); setPadding(0, dp(8), 0, 0)
        val s = Switch(context).apply { isChecked = on; contentDescription = t; thumbTintList = android.content.res.ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(Ui.ACCENT, Ui.SOFT)); trackTintList = android.content.res.ColorStateList(arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf()), intArrayOf(Ui.fade(Ui.ACCENT, 130), Ui.fade(Ui.SOFT, 90))); setPadding(dp(10), dp(10), 0, dp(10)); setOnCheckedChangeListener { _, v -> act(v) } }
        addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; addView(text(t, 16f, Ui.TEXT)); addView(text(why, 13f)) }, LinearLayout.LayoutParams(0, -2, 1f)); addView(s); setOnClickListener { s.toggle() } })
    private var bar: TextView? = null; private var guide = "Tele Samsung"; private var teach = ""; private var teaching = false
    private fun LinearLayout.row(title: String, desc: String, action: String?, spoken: String, on: () -> Unit, act: () -> Unit = {}) = addView(LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL; background = Ui.press(context, 0xFF0F1B2E.toInt(), Ui.fade(Ui.ACCENT, 45)); setPadding(dp(12), dp(8), dp(4), dp(8)); minimumHeight = dp(52); isClickable = true; setOnClickListener { on() }
        addView(LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; addView(text(title, 16f, Ui.TEXT, bold = true)); addView(text(desc, 13f)) }, LinearLayout.LayoutParams(0, -2, 1f))
        if (action != null) addView(text(action, 15f, Ui.ACCENT).apply { setPadding(dp(14), dp(14), dp(12), dp(14)); contentDescription = spoken; setOnClickListener { act() } }, LinearLayout.LayoutParams(-2, -2)) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
    private fun rename() {
        val f = EditText(this).apply { hint = "Nova"; setText(Prefs.name); textSize = 16f; inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_WORDS }
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(8), dp(22), 0); addView(f); addView(text("Los nombres de dos o más sílabas se oyen mejor. Déjalo vacío para volver a Mon.", 13f, top = 8)) }
        fun save(n: String) { scope.launch { toast(withContext(Dispatchers.Default) { runCatching { Named.set(n) }.getOrDefault("No pude cambiar el nombre.") }); draw() } }
        AlertDialog.Builder(this).setTitle("¿Cómo se llama?").setView(box).setPositiveButton("Guardar") { _, _ -> save(f.text.toString()) }.setNegativeButton("Cancelar", null).glass()
    }
    /** @param old el que se cambia, o null si es nuevo. */
    private fun edit(old: Routine?, from: Routine) {
        fun field(hint: String, value: String, lines: Int) = EditText(this).apply { this.hint = hint; setText(value); textSize = 16f; inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or (if (lines > 1) android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE else 0); if (lines > 1) { minLines = lines; gravity = Gravity.TOP } }
        val name = field("Por ejemplo: modo cine", from.phrase, 1); val steps = field("apaga la linterna\nabre Netflix en la tele", from.steps.joinToString("\n"), 4)
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(22), dp(8), dp(22), 0); addView(text("Cuando diga «Hey Mon» y…", 14f)); addView(name); addView(text("Haz esto, un paso por línea:", 14f, top = 12)); addView(steps); addView(text("También valen «espera 5 segundos» y «di buenas noches». Lo que no esté en la guía lo hace la IA con tu cuenta.", 13f, top = 8)) }
        val d = AlertDialog.Builder(this).setTitle(if (old == null) "Nuevo comando" else "Cambiar comando").setView(ScrollView(this).apply { addView(box) }).setPositiveButton("Guardar", null).setNegativeButton("Cancelar", null)
            .apply { if (old != null) setNeutralButton("Borrar") { _, _ -> Prefs.routines = Prefs.routines - old; draw(); toast("Comando borrado") } }.glass()
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val r = Routine(name.text.toString().trim(), steps.text.toString().lines().map { it.trim() }.filter { it.isNotEmpty() }); val rest = if (old == null) Prefs.routines else Prefs.routines - old
            val bad = Routines.problem(r, rest) ?: if (rest.any { Routines.key(it.phrase) == Routines.key(r.phrase) }) "Ya tienes un comando con esa frase." else null
            if (bad != null) toast(bad) else { Prefs.routines = Routines.save(r, rest); d.dismiss(); draw(); toast("Listo. Di «Hey Mon, ${r.phrase}»") }
        }
    }
    private fun teach() { teaching = true; scope.launch {
        WakeService.hold(true)
        try {
            delay(400); val takes = ArrayList<List<String>>()
            for (n in 1..4) { teach = "Di «Hey ${Named.shown}» ahora ($n de 4)"; draw(); val pcm = withContext(Dispatchers.IO) { Ear.record { isActive } }; teach = "Un momento…"; draw(); takes.add(if (pcm.isEmpty()) emptyList() else withContext(Dispatchers.Default) { WakeSpotter.callWords(Ear.model(), pcm) }); delay(350) }
            val said = takes.filter { it.isNotEmpty() }; val already = said.count { WakePhrase.known(it) }; val more = WakePhrase.learn(said); Prefs.calls = Prefs.calls + more; WakePhrase.mine = Prefs.calls
            teach = when { said.isEmpty() -> "No te oí. Acércate un poco e inténtalo otra vez."; already == 4 -> "Te entendí las cuatro veces. ¡Ya está listo!"; more.isNotEmpty() -> "Aprendí tu forma de decirlo. Pruébalo: «Hey ${Named.shown}»."; already > 0 -> "Te entendí $already de 4. Prueba más despacio, separando un poco: «Hey… ${Named.shown}»."; else -> "Todavía no lo distingo bien. Prueba más cerca y despacio, o di «Mon IA»." }
        } catch (e: CancellationException) { throw e } catch (e: Throwable) { teach = "No pude usar el micrófono. Inténtalo otra vez." }
        finally { WakeService.hold(false); teaching = false; if (!isDestroyed) draw() }
    } }
    private fun ask(vararg p: String) = requestPermissions(p, 1)
    private fun hands() {
        if (HandsService.me != null) { open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); return }
        AlertDialog.Builder(this).setTitle("Control del teléfono").setMessage(getString(R.string.hands) + "\n\nBusca «Mon IA: control del teléfono» y enciéndelo." + (if (Build.VERSION.SDK_INT >= 33) "\n\nSi sale «Configuración restringida», toca «Info de la app», luego los tres puntos de arriba, «Permitir configuración restringida», y vuelve a intentarlo." else ""))
            .setPositiveButton("Abrir accesibilidad") { _, _ -> open(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }.setNegativeButton("Ahora no", null).apply { if (Build.VERSION.SDK_INT >= 33) setNeutralButton("Info de la app") { _, _ -> open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null))) } }.glass()
    }
    private fun hear(m: Mascot) { val before = speaking; speaking = scope.launch { before?.cancelAndJoin(); WakeService.hold(true); try { Speaker.say(when (m) { Mascot.CODY -> "Hola, soy Cody. Así suena Mon IA con mi voz."; Mascot.PHONY -> "¡Holaaa, soy Phony! ¡Así suena Mon IA con mi voz!"; Mascot.TABSY -> "Hola, soy Tabsy. Así suena Mon IA con mi voz."; Mascot.JARVIS -> "Jarvis a su servicio. Todos los sistemas en línea."; Mascot.CALC -> "Soy Calc. Así suena Mon IA con mi voz. Exacto."; Mascot.ARDUY -> "¡Bip! Soy Arduy. ¡Así suena Mon IA con mi voz!"; Mascot.SISTEMA -> "Hola, soy Mon IA. Así sueno con la voz de tu teléfono." }, m) } finally { WakeService.hold(false) } } }
    private fun download() { percent = 0; draw(); scope.launch {
        val r = runCatching { withContext(Dispatchers.IO) { HumanVoice.download { p -> runOnUiThread { percent = p; bar?.text = "Bajando la voz humana… $p %" } } } }; percent = -1
        if (r.isSuccess) { Prefs.human = true; draw(); hear(Prefs.voice) } else { draw(); toast("No se pudo bajar la voz. Revisa el internet y el espacio, y prueba otra vez.") } } }
    private fun toast(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()
    private fun find() {
        val ip = TvLink.myIp() ?: return toast("Conecta el teléfono al wifi de tu casa."); work = "Buscando teles… (unos 10 segundos)"; draw()
        scope.launch { val all = withContext(Dispatchers.IO) { TvLink.tv.discover(ip) }; work = ""; draw()
            if (all.isEmpty()) AlertDialog.Builder(this@MainActivity).setTitle("No encontré una tele Samsung").setMessage("Revisa que esté encendida y en el mismo wifi que el teléfono (no en la red de invitados). Las teles que no son Smart TV no se pueden controlar por wifi.").setPositiveButton("Entendido", null).glass()
            else if (all.size == 1) pair(all[0]) else AlertDialog.Builder(this@MainActivity).setTitle("¿Cuál es tu tele?").setItems(all.map { "${it.name} ${it.model}" }.toTypedArray()) { _, i -> pair(all[i]) }.glass() }
    }
    private fun pair(t: Tv) { work = "Mira la tele y elige Permitir…"; draw(); scope.launch {
        val r = withContext(Dispatchers.IO) { runCatching { TvLink.tv.close(); TvLink.tv.connect(t, true) } }; work = ""; r.onSuccess { Prefs.tv = it }; draw()
        r.onFailure { AlertDialog.Builder(this@MainActivity).setTitle("No se conectó").setMessage(it.message ?: "Prueba otra vez.").setPositiveButton("Entendido", null).glass() }.onSuccess { toast("¡Tele conectada!") } } }
    private fun link(i: Intent?) {
        val code = i?.data?.takeIf { it.scheme == "monia" && it.host == "vinculado" }?.getQueryParameter("code") ?: return; i.data = null
        scope.launch { val r = withContext(Dispatchers.IO) { runCatching { Cloud.finishLink(code) } }; draw(); toast(if (r.isSuccess) "¡Cuenta vinculada!" else r.exceptionOrNull()?.message ?: "No se pudo vincular.") }
    }
}
