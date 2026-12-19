package ia.mon.dive

import android.util.Base64
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.SecureRandom
import kotlin.concurrent.thread

/**
 * Servidor mínimo en 127.0.0.1 (solo este teléfono) mientras se comparte la pantalla.
 * Solo responde a la página de Mon IA (cabecera Origin) y, para dar imágenes, pide la clave que se obtiene con el código de la app.
 */
class FrameServer {
    companion object {
        const val PORT = 47610
        private val rnd = SecureRandom()
        /** Código de 6 cifras que se muestra en la app; cambia cada vez que se abre la app de nuevo. */
        val pairCode: String = (100000 + rnd.nextInt(900000)).toString()
        @Volatile var token: String = ""
        val ORIGINS = setOf("https://mon-ia-system.vercel.app", "http://localhost:5173")
    }
    private var socket: ServerSocket? = null
    @Volatile private var open = true

    fun start() {
        val s = ServerSocket(PORT, 8, InetAddress.getByName("127.0.0.1")); socket = s
        thread(isDaemon = true, name = "dive-http") {
            while (open) { val c = try { s.accept() } catch (e: Exception) { break }; thread(isDaemon = true) { handle(c) } }
        }
    }
    fun close() { open = false; try { socket?.close() } catch (_: Exception) {} }

    private fun handle(c: Socket) = c.use { sock ->
        sock.soTimeout = 5000
        val inp = BufferedReader(InputStreamReader(sock.getInputStream()))
        val first = inp.readLine() ?: return
        val parts = first.split(" "); if (parts.size < 2) return
        val method = parts[0]; val path = parts[1]
        val headers = HashMap<String, String>(); var len = 0
        while (true) { val l = inp.readLine() ?: break; if (l.isEmpty()) break; val i = l.indexOf(':'); if (i > 0) headers[l.substring(0, i).trim().lowercase()] = l.substring(i + 1).trim() }
        len = headers["content-length"]?.toIntOrNull()?.coerceIn(0, 2000) ?: 0
        val body = if (len > 0) CharArray(len).also { inp.read(it, 0, len) }.concatToString() else ""
        val origin = headers["origin"] ?: ""
        val out = sock.getOutputStream()
        fun send(status: String, type: String, data: ByteArray) {
            val h = StringBuilder("HTTP/1.1 $status\r\nContent-Type: $type\r\nContent-Length: ${data.size}\r\nCache-Control: no-store\r\nConnection: close\r\n")
            if (origin in ORIGINS) h.append("Access-Control-Allow-Origin: $origin\r\nVary: Origin\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-Mon-Token\r\nAccess-Control-Allow-Private-Network: true\r\n")
            out.write(h.append("\r\n").toString().toByteArray()); out.write(data); out.flush()
        }
        fun json(status: String, s: String) = send(status, "application/json", s.toByteArray())
        if (origin !in ORIGINS) { json("403 Forbidden", "{\"error\":\"origen\"}"); return }
        if (method == "OPTIONS") { send("204 No Content", "text/plain", ByteArray(0)); return }
        when {
            method == "GET" && path.startsWith("/ping") -> json("200 OK", "{\"ok\":true,\"app\":\"mon-dive\",\"sharing\":${CaptureService.running}}")
            method == "POST" && path.startsWith("/pair") -> {
                val code = Regex("\"code\"\\s*:\\s*\"?(\\d{6})").find(body)?.groupValues?.get(1)
                if (code != null && code == pairCode) {
                    val b = ByteArray(24); rnd.nextBytes(b); token = Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_WRAP)
                    json("200 OK", "{\"token\":\"$token\"}")
                } else json("401 Unauthorized", "{\"error\":\"codigo\"}")
            }
            method == "GET" && path.startsWith("/frame") -> {
                val t = headers["x-mon-token"] ?: ""
                if (token.isEmpty() || t != token) { json("401 Unauthorized", "{\"error\":\"clave\"}"); return }
                val jpg = CaptureService.jpeg() ?: run { json("503 Service Unavailable", "{\"error\":\"sin-imagen\"}"); return }
                json("200 OK", "{\"image\":\"data:image/jpeg;base64,${Base64.encodeToString(jpg, Base64.NO_WRAP)}\"}")
            }
            else -> json("404 Not Found", "{\"error\":\"no\"}")
        }
    }
}
