package ia.mon.app.core

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.io.DataInputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import java.util.Base64
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import javax.net.ssl.SSLContext
import javax.net.ssl.X509TrustManager

enum class TvKind { TIZEN, OLD, UNSUPPORTED }
data class Tv(val ip: String, val id: String, val name: String, val model: String = "", val mac: String = "", val kind: TvKind = TvKind.TIZEN, val tls: Boolean = true, val token: String = "", val cert: String = "", val frame: Boolean = false) {
    fun toJson(): String = JSONObject().put("ip", ip).put("id", id).put("name", name).put("model", model).put("mac", mac).put("kind", kind.name).put("tls", tls).put("token", token).put("cert", cert).put("frame", frame).toString()
    companion object {
        fun fromJson(s: String?): Tv? = runCatching { JSONObject(s!!).let { Tv(it.getString("ip"), it.getString("id"), it.getString("name"), it.optString("model"), it.optString("mac"), TvKind.valueOf(it.getString("kind")), it.optBoolean("tls", true), it.optString("token"), it.optString("cert"), it.optBoolean("frame")) } }.getOrNull()
    }
}
class TvException(message: String, val offline: Boolean = false) : Exception(message)

/**
 * Control de teles Samsung por wifi. Las de 2016 en adelante (Tizen) usan un WebSocket: la primera vez la tele pregunta si
 * permite a «Mon IA» y entrega una clave que se guarda. Las de 2011 a 2013 usan el puerto 55000. Las de 2014 y 2015 cifran
 * la conexión con un sistema propio y no se pueden manejar. Todas las funciones esperan: se llaman fuera de la pantalla.
 */
class SamsungTv(private val http: Int = 8001, private val secure: Int = 8002, private val old: Int = 55000, private val timeoutMs: Long = 4000, private val askMs: Long = 35_000) {
    private val base = OkHttpClient.Builder().connectTimeout(timeoutMs, TimeUnit.MILLISECONDS).readTimeout(timeoutMs, TimeUnit.MILLISECONDS).build()
    private var socket: WebSocket? = null; private var socketFor = ""; @Volatile private var alive = false; private var closer = 0L

    // ───── Buscar ─────
    fun info(ip: String, waitMs: Long = timeoutMs): Tv? {
        val quick = base.newBuilder().callTimeout(waitMs, TimeUnit.MILLISECONDS).build()
        val body = runCatching { quick.newCall(Request.Builder().url("http://$ip:$http/api/v2/").build()).execute().use { if (it.isSuccessful) it.peekBody(64_000).string() else null } }.getOrNull()
        return if (body == null) null else read(ip, body)
    }
    private fun read(ip: String, body: String): Tv? {
        val o = runCatching { JSONObject(body) }.getOrNull() ?: return null; val d = o.optJSONObject("device") ?: return null
        if (!(d.optString("type") + d.optString("modelName") + o.optString("type") + d.optString("name")).contains("samsung", true)) return null
        val model = d.optString("model"); val year = model.substringBefore('_').toIntOrNull() ?: 16
        val name = d.optString("name").ifEmpty { o.optString("name") }.replace("&quot;", "\"").replace(Regex("^\\[TV]\\s*"), "").ifEmpty { "Tele Samsung" }
        return Tv(ip, d.optString("id").ifEmpty { o.optString("id") }.ifEmpty { ip }, name.take(60), d.optString("modelName").take(40), d.optString("wifiMac"), if (year in 14..15) TvKind.UNSUPPORTED else TvKind.TIZEN, d.optString("TokenAuthSupport") == "true" || year >= 18, frame = d.optString("FrameTVSupport") == "true")
    }
    fun isOn(tv: Tv): Boolean? {
        if (tv.kind == TvKind.OLD) return if (open(tv.ip, old, 800)) true else null
        val body = runCatching { base.newBuilder().callTimeout(2, TimeUnit.SECONDS).build().newCall(Request.Builder().url("http://${tv.ip}:$http/api/v2/").build()).execute().use { it.peekBody(64_000).string() } }.getOrNull() ?: return null
        return runCatching { JSONObject(body).getJSONObject("device").optString("PowerState", "on") == "on" }.getOrDefault(true)
    }
    private fun open(ip: String, port: Int, ms: Int) = runCatching { Socket().use { it.connect(InetSocketAddress(ip, port), ms) }; true }.getOrDefault(false)

    /** Busca teles en la red del teléfono. @param mine la dirección del propio teléfono, p. ej. 192.168.1.20 */
    fun discover(mine: String): List<Tv> {
        val net = mine.substringBeforeLast('.', ""); if (net.isEmpty()) return emptyList()
        return scan((1..254).map { "$net.$it" }.filter { it != mine })
    }
    fun scan(ips: List<String>): List<Tv> {
        val pool = Executors.newFixedThreadPool(48)
        try {
            return ips.map { ip -> pool.submit<Tv?> {
                if (open(ip, http, 700)) info(ip, 3000)?.let { return@submit it }
                if (open(ip, old, 500)) Tv(ip, ip, "Tele Samsung", kind = TvKind.OLD, tls = false) else null
            } }.mapNotNull { runCatching { it.get(12, TimeUnit.SECONDS) }.getOrNull() }
        } finally { pool.shutdownNow() }
    }

    // ───── Conectar ─────
    /** Conecta y devuelve la tele con su clave. La primera vez espera a que la persona acepte en la tele. */
    @Synchronized fun connect(tv: Tv, first: Boolean = tv.token.isEmpty()): Tv = when (tv.kind) {
        TvKind.UNSUPPORTED -> throw TvException("Esta tele es de 2014 o 2015. Samsung cifró el control de esos años y no puedo manejarla.")
        TvKind.OLD -> { legacy(tv, null, first); tv }
        TvKind.TIZEN -> tizen(tv, first)
    }
    private fun tizen(tv: Tv, first: Boolean): Tv {
        val key = "${tv.ip}|${tv.token}"; if (alive && socketFor == key) return tv
        close()
        var seen = ""
        val trust = object : X509TrustManager {
            override fun checkClientTrusted(c: Array<X509Certificate>, a: String) = throw CertificateException()
            // La tele usa un certificado propio. Se guarda su huella la primera vez y después solo se acepta esa.
            override fun checkServerTrusted(c: Array<X509Certificate>, a: String) {
                seen = MessageDigest.getInstance("SHA-256").digest(c[0].encoded).joinToString("") { "%02x".format(it) }
                if (tv.cert.isNotEmpty() && tv.cert != seen) throw CertificateException("otra tele")
            }
            override fun getAcceptedIssuers() = emptyArray<X509Certificate>()
        }
        val client = if (!tv.tls) base else base.newBuilder().sslSocketFactory(SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), SecureRandom()) }.socketFactory, trust).hostnameVerifier { h, _ -> h == tv.ip }.build()
        val name = b64("Mon IA"); val url = "${if (tv.tls) "https" else "http"}://${tv.ip}:${if (tv.tls) secure else http}/api/v2/channels/samsung.remote.control?name=$name" + if (tv.tls && tv.token.isNotEmpty()) "&token=${tv.token}" else ""
        val ready = CompletableFuture<String>()
        val ws = client.newBuilder().readTimeout(0, TimeUnit.MILLISECONDS).build().newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                val o = runCatching { JSONObject(text) }.getOrNull() ?: return
                when (o.optString("event")) {
                    "ms.channel.connect" -> ready.complete(o.optJSONObject("data")?.opt("token")?.toString()?.takeIf { it != "null" } ?: "")
                    "ms.channel.unauthorized" -> ready.completeExceptionally(TvException("La tele no dio permiso. En la tele abre Configuración, General, Administrador de dispositivos externos, y permite a Mon IA."))
                    "ms.channel.timeOut" -> ready.completeExceptionally(TvException("No aceptaste el aviso en la tele a tiempo. Inténtalo otra vez y elige Permitir."))
                }
            }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { if (socket === webSocket || socket == null) alive = false; ready.completeExceptionally(if (seen.isNotEmpty() && tv.cert.isNotEmpty() && tv.cert != seen) TvException("La tele cambió su identificación. Vuelve a conectarla en la app Mon IA.") else TvException("No encuentro la tele en el wifi. Revisa que esté encendida.", true)) }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); if (socket === webSocket) alive = false; ready.completeExceptionally(TvException("La tele cerró la conexión.", true)) }
        })
        val token = try { ready.get(if (first) askMs else timeoutMs + 2000, TimeUnit.MILLISECONDS) }
        catch (e: TimeoutException) { ws.cancel(); throw if (first) TvException("No aceptaste el aviso en la tele a tiempo. Inténtalo otra vez y elige Permitir.") else TvException("La tele no respondió.", true) }
        catch (e: java.util.concurrent.ExecutionException) { ws.cancel(); throw (e.cause as? TvException ?: TvException("No pude conectar con la tele.", true)) }
        val now = tv.copy(token = token.ifEmpty { tv.token }, cert = if (tv.tls) seen.ifEmpty { tv.cert } else "")
        socket = ws; alive = true; socketFor = "${now.ip}|${now.token}"; return now
    }
    @Synchronized fun close() { alive = false; socketFor = ""; socket?.close(1000, null); socket = null }

    // ───── Mandar ─────
    @Synchronized fun key(tv: Tv, key: String, times: Int = 1): Tv {
        if (tv.kind == TvKind.OLD) { legacy(tv, List(times.coerceIn(1, 30)) { key }, false); return tv }
        val now = connect(tv)
        repeat(times.coerceIn(1, 30)) { i -> if (i > 0) Thread.sleep(180); send(JSONObject().put("Cmd", "Click").put("DataOfCmd", key).put("Option", "false").put("TypeOfRemote", "SendRemoteKey")) }
        return now
    }
    fun channel(tv: Tv, number: String): Tv { var now = tv; for (d in number) { now = key(now, "KEY_$d"); Thread.sleep(220) }; return key(now, "KEY_ENTER") }
    @Synchronized fun text(tv: Tv, text: String): Tv {
        if (tv.kind == TvKind.OLD) throw TvException("Esta tele no deja escribir desde el teléfono.")
        val now = connect(tv); send(JSONObject().put("Cmd", b64(text)).put("DataOfCmd", "base64").put("TypeOfRemote", "SendInputString")); return now
    }
    private fun send(params: JSONObject) {
        val ok = socket?.send(JSONObject().put("method", "ms.remote.control").put("params", params).toString()) ?: false
        if (!ok || !alive) { close(); throw TvException("Se cortó la conexión con la tele.", true) }
    }
    fun launch(tv: Tv, app: String) {
        if (tv.kind != TvKind.TIZEN) throw TvException("En esta tele no puedo abrir apps, pero sí usar el control.")
        val ids = APPS[app] ?: throw TvException("No sé abrir $app en la tele.")
        var offline = true
        for (id in ids) {
            val code = runCatching { base.newCall(Request.Builder().url("http://${tv.ip}:$http/api/v2/applications/$id").post("".toRequestBody("application/json".toMediaType())).build()).execute().use { it.code } }.getOrNull()
            if (code != null) offline = false
            if (code in 200..299) return
        }
        throw if (offline) TvException("No encuentro la tele en el wifi. Revisa que esté encendida.", true) else TvException("Esa app no está instalada en la tele.")
    }
    /** Apaga sin volver a encenderla por error: la tecla de encendido cambia de un estado al otro. */
    @Synchronized fun off(tv: Tv): Tv {
        if (isOn(tv) != true) return tv
        // Las «The Frame» con un toque pasan a mostrar cuadros: para apagarlas se mantiene pulsado.
        if (tv.frame && tv.kind == TvKind.TIZEN) { val now = connect(tv); for (c in listOf("Press", "Release")) { send(JSONObject().put("Cmd", c).put("DataOfCmd", "KEY_POWER").put("Option", "false").put("TypeOfRemote", "SendRemoteKey")); if (c == "Press") Thread.sleep(3200) }; return now }
        return key(tv, if (tv.kind == TvKind.OLD) "KEY_POWEROFF" else "KEY_POWER")
    }
    /** Enciende. Devuelve la tele si ya responde o null si no despertó. */
    fun on(tv: Tv, waitMs: Long = 15_000): Tv? {
        when (isOn(tv)) { true -> return tv; false -> runCatching { return key(tv, "KEY_POWER") }; null -> Unit }
        val packet = magic(tv.mac) ?: return null; val end = System.currentTimeMillis() + waitMs
        close()
        while (System.currentTimeMillis() < end) {
            runCatching { DatagramSocket().use { s -> s.broadcast = true; for (to in listOf("255.255.255.255", tv.ip.substringBeforeLast('.') + ".255", tv.ip)) for (port in intArrayOf(9, 7)) runCatching { s.send(DatagramPacket(packet, packet.size, InetAddress.getByName(to), port)) } } }
            Thread.sleep(700)
            when (isOn(tv)) { true -> return tv; false -> return runCatching { key(tv, "KEY_POWER") }.getOrNull(); null -> Unit }
        }
        return null
    }

    // ───── Teles de 2011 a 2013 ─────
    private fun legacy(tv: Tv, keys: List<String>?, first: Boolean) {
        val s = Socket()
        try {
            s.connect(InetSocketAddress(tv.ip, old), timeoutMs.toInt()); s.soTimeout = (if (first) askMs else timeoutMs).toInt()
            val out = s.getOutputStream(); val inp = DataInputStream(s.getInputStream())
            out.write(frame(byteArrayOf(0x64, 0) + str(b64("Mon IA")) + str(b64("mon-ia")) + str(b64("Mon IA")))); out.flush()
            while (true) {
                inp.readByte(); skip(inp, le(inp)); val body = ByteArray(le(inp)); inp.readFully(body)
                if (body.size >= 4 && body[0] == 0x64.toByte()) { if (body[2] == 1.toByte()) break; throw TvException("La tele no dio permiso. Acepta el aviso en la tele e inténtalo otra vez.") }
                if (body.isNotEmpty() && body[0] == 0x65.toByte()) throw TvException("No aceptaste el aviso en la tele a tiempo. Inténtalo otra vez y elige Permitir.")
            }
            keys?.forEachIndexed { i, k -> if (i > 0) Thread.sleep(250); out.write(frame(byteArrayOf(0, 0, 0) + str(b64(k)))); out.flush() }
            if (keys != null) Thread.sleep(150)
        } catch (e: java.io.IOException) { throw TvException(if (first) "La tele no contestó. Revisa que esté encendida y acepta el aviso." else "No encuentro la tele en el wifi. Revisa que esté encendida.", true) }
        finally { runCatching { s.close() } }
    }
    private fun le(i: DataInputStream): Int { val a = i.readUnsignedByte(); return a or (i.readUnsignedByte() shl 8) }
    private fun skip(i: DataInputStream, n: Int) { i.readFully(ByteArray(n)) }
    private fun len(n: Int) = byteArrayOf((n and 255).toByte(), (n shr 8).toByte())
    private fun str(s: String) = s.toByteArray().let { len(it.size) + it }
    private fun frame(body: ByteArray) = byteArrayOf(0) + str("iphone..iapp.samsung") + len(body.size) + body

    companion object {
        private fun b64(s: String): String = Base64.getEncoder().encodeToString(s.toByteArray())
        val APPS = mapOf("youtube" to listOf("111299001912"), "netflix" to listOf("3201907018807", "11101200001"), "prime video" to listOf("3201910019365", "3201512006785"), "disney" to listOf("3201901017640"), "disney plus" to listOf("3201901017640"),
            "spotify" to listOf("3201606009684"), "apple tv" to listOf("3201807016597"), "max" to listOf("3202301029760", "3201601007230"), "hbo max" to listOf("3202301029760", "3201601007230"))
        fun magic(mac: String): ByteArray? { val m = mac.split(":", "-").mapNotNull { it.toIntOrNull(16)?.toByte() }; if (m.size != 6 || m.all { it == 0.toByte() }) return null; return ByteArray(6) { -1 } + (0 until 16).flatMap { m } }
    }
}
