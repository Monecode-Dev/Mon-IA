package ia.mon.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.util.Log
import android.view.WindowManager
import android.webkit.*
import android.widget.Toast
import ia.mon.app.core.Holo
import ia.mon.app.core.WakePhrase
import org.json.JSONArray
import org.json.JSONObject
import org.vosk.Recognizer
import java.io.ByteArrayInputStream
import kotlin.concurrent.thread

/** Los poderes y los hologramas que se mueven con la mano. La página va dentro de la app (monpc/app) y no sale a internet: la cámara se procesa aquí y no se guarda. */
class PowersActivity : Activity() {
    private lateinit var web: WebView; @Volatile private var words: List<String> = emptyList(); @Volatile private var changed = false; @Volatile private var hearing = false; private var asked = false
    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(s: Bundle?) {
        super.onCreate(s); window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS); @Suppress("DEPRECATION") run { window.decorView.systemUiVisibility = 0x1706 }
        web = WebView(this).apply {
            setBackgroundColor(0xFF02060C.toInt()); settings.javaScriptEnabled = true; settings.domStorageEnabled = true; settings.mediaPlaybackRequiresUserGesture = false; settings.allowFileAccess = false; settings.allowContentAccess = false
            addJavascriptInterface(Bridge(), "MonApp")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse {
                    val name = r.url.path.orEmpty().removePrefix("/"); val body = if (r.url.host == HOST && ".." !in name) runCatching { assets.open("estudio/$name") }.getOrNull() else null
                    if (body == null) return WebResourceResponse("text/plain", "utf-8", 404, "No", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                    val type = when (name.substringAfterLast('.')) { "html" -> "text/html"; "js", "mjs" -> "text/javascript"; "css" -> "text/css"; "wasm" -> "application/wasm"; else -> "application/octet-stream" }
                    return WebResourceResponse(type, if (type.startsWith("text")) "utf-8" else null, body)
                }
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
                override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { finish(); return true }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(r: PermissionRequest) { runOnUiThread { if (r.origin.host == HOST && r.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) && camera()) r.grant(r.resources) else r.deny() } }
                override fun onConsoleMessage(m: ConsoleMessage): Boolean { Log.i("Mon", "poderes: ${m.message().take(300)}"); return true }
            }
        }
        setContentView(web); if (camera()) load() else requestPermissions(arrayOf(Manifest.permission.CAMERA), 3)
    }
    private fun camera() = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    private fun load() { if (asked) return; asked = true; web.loadUrl("https://$HOST/mano.html") }
    override fun onRequestPermissionsResult(r: Int, p: Array<out String>, g: IntArray) = load() // sin cámara se mueve con el dedo
    override fun onNewIntent(i: Intent?) { super.onNewIntent(i); if (asked) web.reload() }
    inner class Bridge {
        @JavascriptInterface fun phone() = true
        @JavascriptInterface fun words(json: String) { val a = JSONArray(json); words = (0 until a.length()).map { a.getString(it) }; changed = true }
        @JavascriptInterface fun close() { runOnUiThread { finish() } }
        @JavascriptInterface fun idea(): String? = idea.also { idea = null }
        @JavascriptInterface fun copy(text: String) { runOnUiThread { getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Mon Poderes", text)) } }
        /** El archivo lo elige la persona: la app no necesita permiso para ver los demás. */
        @JavascriptInterface fun save(name: String, text: String) { pending = text; pick(Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), 11) }
        @JavascriptInterface fun load() = pick(Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"), 12)
        @JavascriptInterface fun ask(system: String, wish: String) { thread(name = "mon-crear") { val (text, error) = try { if (!Cloud.linked) throw CloudException("Primero vincula tu cuenta de Mon IA en la app. Mientras, usa «Copiar para ChatGPT».") else Cloud.ask(system, listOf(Msg("user", wish)), false, 2000) to null } catch (e: Exception) { null to (e.message ?: "Mon IA no pudo hacerlo.") }; js("window.monAnswer&&monAnswer(${text?.let(JSONObject::quote)},${error?.let(JSONObject::quote)})") } }
        @JavascriptInterface fun model(): String? = model?.let(::json)
    }
    private var pending: String? = null
    private fun js(code: String) = runOnUiThread { if (!isDestroyed) web.evaluateJavascript(code, null) }
    private fun pick(i: Intent, code: Int) = runOnUiThread { try { @Suppress("DEPRECATION") startActivityForResult(i.addCategory(Intent.CATEGORY_OPENABLE), code) } catch (e: Exception) { toast("Este teléfono no me deja abrir los archivos.") } }
    private fun toast(t: String) = runOnUiThread { Toast.makeText(this, t, Toast.LENGTH_LONG).show() }
    @Deprecated("") override fun onActivityResult(r: Int, ok: Int, d: Intent?) {
        val u = d?.data; if (ok != RESULT_OK || u == null) return; val out = pending
        thread { try {
            if (r == 11) { contentResolver.openOutputStream(u, "wt")!!.use { it.write(out!!.toByteArray()) }; toast("Guardado.") }
            else { val b = contentResolver.openInputStream(u)!!.use { i -> val o = java.io.ByteArrayOutputStream(); val c = ByteArray(65536); while (o.size() <= 3_000_000) { val n = i.read(c); if (n < 0) break; o.write(c, 0, n) }; o.toByteArray() }; if (b.size > 3_000_000) toast("Ese archivo es demasiado grande.") else js("window.monImport&&monImport(${JSONObject.quote(String(b))})") }
        } catch (e: Exception) { Log.w("Mon", "archivo", e); toast(if (r == 11) "No pude guardar el archivo." else "No pude leer ese archivo.") } }
    }
    private fun tell(text: String, partial: Boolean) { if (text.isNotBlank() && text != "[unk]") runOnUiThread { web.evaluateJavascript("window.monHear&&monHear(${JSONObject.quote(text)},$partial)", null) } }

    /** Dos oídos a la vez: uno solo conoce tus palabras clave y salta al instante; el otro oye libre y corrige al final de la frase. */
    private fun listen() {
        if (hearing || !Ear.allowed()) return; hearing = true; WakeService.hold(true)
        thread(name = "mon-poderes") {
            var keys: Recognizer? = null; var free: Recognizer? = null
            try {
                val model = Ear.model(); free = Recognizer(model, Ear.RATE.toFloat()); val b = ShortArray(Ear.CHUNK); var last = ""
                while (hearing) {
                    val mic = try { Ear.mic() } catch (e: Exception) { Thread.sleep(400); continue }
                    try { while (hearing) {
                        if (changed) { changed = false; keys?.close(); keys = Recognizer(model, Ear.RATE.toFloat(), JSONArray((words + words.map { "mon $it" } + WakePhrase.DECOYS + "[unk]").distinct()).toString()) }
                        val n = mic.read(b, 0, b.size); if (n <= 0) break
                        keys?.let { k -> if (k.acceptWaveForm(b, n)) { last = ""; tell(JSONObject(k.result).optString("text").replace("[unk]", " "), true) } else JSONObject(k.partialResult).optString("partial").replace("[unk]", " ").trim().let { if (it != last) { last = it; tell(it, true) } } }
                        if (free!!.acceptWaveForm(b, n)) tell(JSONObject(free!!.result).optString("text"), false)
                    } } finally { runCatching { mic.stop() }; mic.release() }
                }
            } catch (e: Throwable) { Log.e("Mon", "oído de poderes", e) } finally { keys?.close(); free?.close(); WakeService.hold(false) }
        }
    }
    override fun onResume() { super.onResume(); web.onResume(); listen() }
    override fun onPause() { hearing = false; web.onPause(); super.onPause() }
    override fun onDestroy() { model = null; web.destroy(); super.onDestroy() }
    @Deprecated("") override fun onBackPressed() { web.evaluateJavascript("window.monBack?monBack():false") { if (it != "true") finish() } }
    companion object {
        private const val HOST = "appassets.androidplatform.net"; @Volatile private var model: Holo? = null; @Volatile private var idea: String? = null
        fun open(h: Holo?, wish: String? = null) { model = h; idea = wish; val c: Context = MonInteractionService.me ?: HandsService.me ?: App.me; runCatching { c.startActivity(Intent(c, PowersActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)) } }
        fun json(h: Holo): String { fun a(l: FloatArray) = l.joinTo(StringBuilder("["), ",", "", "]")
            return JSONObject().put("title", h.title).put("credit", h.credit).toString().dropLast(1) + ",\"parts\":" + h.parts.joinToString(",", "[", "]") { "{\"name\":${JSONObject.quote(it.name)},\"tone\":${it.tone},\"lines\":${a(it.lines)},\"dots\":${a(it.dots)}}" } + "}" }
    }
}
