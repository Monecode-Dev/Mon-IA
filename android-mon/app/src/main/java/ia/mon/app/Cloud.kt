package ia.mon.app

import okhttp3.FormBody
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.TimeUnit

class CloudException(message: String) : Exception(message)
data class Msg(val role: String, val content: String)

/** La cuenta y el cerebro de Mon IA. Gasta los mensajes del plan de la persona, igual que la web. */
object Cloud {
    const val WEB = "https://mon-ia-system.vercel.app"
    private const val KEY = "AIzaSyDL1Gg_QX-QcVRdrrA7c4z-K6zYcCgxodc" // clave pública de Firebase, la misma que recibe cualquier navegador
    private const val FAST = "Mon-5.3-flash"; private const val MODEL = "Mon-5.5" // el rápido contesta; si falla o la tarea se alarga, el general
    private val http = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(90, TimeUnit.SECONDS).build()
    private val json = "application/json".toMediaType()
    private var idToken = ""; private var expires = 0L
    val linked get() = Prefs.refresh != null
    val ready get() = linked || script != null

    /** Página donde la persona, ya con su sesión, permite este teléfono. La clave (verifier) no sale de aquí hasta terminar. */
    fun linkUrl(): String {
        val e = Base64.getUrlEncoder().withoutPadding(); val v = e.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) }); Prefs.verifier = v
        return "$WEB/?vincular=" + e.encodeToString(MessageDigest.getInstance("SHA-256").digest(v.toByteArray()))
    }
    fun finishLink(code: String) {
        val v = Prefs.verifier ?: throw CloudException("El vínculo venció. Toca «Vincular» otra vez."); Prefs.verifier = null
        val token = fn("phoneLinkFinish", JSONObject().put("code", code).put("verifier", v), null).getString("token")
        val o = send(Request.Builder().url("https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=$KEY").post(JSONObject().put("token", token).put("returnSecureToken", true).toString().toRequestBody(json)).build()) { "No se pudo iniciar la sesión." }
        idToken = o.getString("idToken"); expires = System.currentTimeMillis() + 50 * 60_000; Prefs.refresh = o.getString("refreshToken")
    }
    fun unlink() { Prefs.refresh = null; idToken = "" }
    @Synchronized private fun token(): String {
        if (idToken.isNotEmpty() && System.currentTimeMillis() < expires) return idToken
        val r = Prefs.refresh ?: throw CloudException("Para eso necesito tu cuenta. Abre la app Mon IA y toca Vincular.")
        val o = send(Request.Builder().url("https://securetoken.googleapis.com/v1/token?key=$KEY").post(FormBody.Builder().add("grant_type", "refresh_token").add("refresh_token", r).build()).build()) { code -> if (code == 400) { unlink(); "Tu sesión se cerró. Abre la app Mon IA y vincula tu cuenta otra vez." } else "No pude entrar a tu cuenta ahora." }
        idToken = o.getString("id_token"); expires = System.currentTimeMillis() + 50 * 60_000; Prefs.refresh = o.getString("refresh_token"); return idToken
    }
    /** Solo en pruebas: respuestas preparadas en vez de la IA. */
    var script: ArrayDeque<String>? = null
    fun ask(system: String, messages: List<Msg>, fast: Boolean = true, tokens: Int = 500): String {
        if (!fast || script != null) return ask(MODEL, system, messages, tokens)
        val t = System.currentTimeMillis(); return try { ask(FAST, system, messages) } catch (e: CloudException) { if (!linked || System.currentTimeMillis() - t > 20_000) throw e; ask(MODEL, system, messages) }
    }
    /** Deja la sesión lista mientras la persona todavía habla. */
    fun warm() { if (linked) runCatching { token() } }
    private fun ask(model: String, system: String, messages: List<Msg>, tokens: Int = 500): String = script?.let { android.util.Log.i("MonPrueba", messages.last().content); it.removeFirst() } ?: fn("appAI", JSONObject().put("model", model).put("appName", "Mon asistente").put("system", system).put("maxTokens", tokens)
        .put("messages", JSONArray(messages.takeLast(30).dropWhile { it.role != "user" }.map { JSONObject().put("role", it.role).put("content", it.content) })), token()).getString("text")

    private fun fn(name: String, data: JSONObject, token: String?): JSONObject {
        val r = Request.Builder().url("$WEB/api/$name").post(JSONObject().put("data", data).toString().toRequestBody(json)); if (token != null) r.header("Authorization", "Bearer $token")
        return send(r.build()) { "Mon IA no respondió bien. Prueba en un momento." }.getJSONObject("result")
    }
    private fun send(r: Request, fail: (Int) -> String): JSONObject {
        val (code, body) = try { http.newCall(r).execute().use { it.code to it.body!!.string() } } catch (e: java.io.IOException) { throw CloudException("No tengo internet ahora mismo.") }
        val o = runCatching { JSONObject(body) }.getOrNull()
        if (code !in 200..299 || o == null || o.has("error")) { val said = fail(code); throw CloudException(o?.optJSONObject("error")?.takeIf { r.url.host == "mon-ia-system.vercel.app" }?.optString("message")?.takeIf { it.isNotEmpty() } ?: said) }
        return o
    }
}
