package ia.mon.app.core

import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okhttp3.mockwebserver.*
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import java.io.DataInputStream
import java.net.ServerSocket
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.concurrent.thread

/** Una tele Samsung de mentira que habla igual que las de verdad. */
class SamsungTvTest {
    private val rest = MockWebServer(); private var wss = MockWebServer(); private val got = CopyOnWriteArrayList<JSONObject>(); private val paths = CopyOnWriteArrayList<String>()
    private var power = "on"; private var allow = true; private var model = "20_KANTM_UHD"; private var apps = setOf("111299001912")
    private fun cert() = HandshakeCertificates.Builder().heldCertificate(HeldCertificate.Builder().commonName("SmartViewSDK").addSubjectAlternativeName("127.0.0.1").build()).build().sslSocketFactory()
    private fun start() {
        rest.dispatcher = object : Dispatcher() { override fun dispatch(r: RecordedRequest): MockResponse { paths.add("${r.method} ${r.path}")
            return if (r.path!!.contains("applications")) MockResponse().setResponseCode(if (r.path!!.substringAfterLast('/') in apps) 200 else 404)
            else MockResponse().setBody("""{"device":{"id":"uuid:tele","name":"[TV] Samsung &quot;Sala&quot;","type":"Samsung SmartTV","model":"$model","modelName":"UN43TU7000","TokenAuthSupport":"true","PowerState":"$power","wifiMac":"a0:d0:5b:11:22:33"}}""") } }
        rest.start(); secure()
    }
    private fun secure(port: Int = 0) { wss = MockWebServer(); wss.useHttps(cert(), false); wss.dispatcher = object : Dispatcher() { override fun dispatch(r: RecordedRequest): MockResponse { paths.add("WS ${r.path}")
        return MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) { webSocket.send(if (allow) """{"event":"ms.channel.connect","data":{"token":"12345678"}}""" else """{"event":"ms.channel.unauthorized"}""") }
            override fun onMessage(webSocket: WebSocket, text: String) { got.add(JSONObject(text)) } }) } }; wss.start(port) }
    private fun tv() = SamsungTv(rest.port, wss.port, 1, 1500, 1500)
    private fun wait(n: Int) { val end = System.currentTimeMillis() + 3000; while (got.size < n && System.currentTimeMillis() < end) Thread.sleep(20) }
    @After fun stop() { runCatching { rest.shutdown() }; runCatching { wss.shutdown() } }

    @Test fun `la encuentra, guarda la clave y manda teclas`() {
        start(); val c = tv(); val found = c.scan(listOf("127.0.0.1")).single()
        assertEquals("Samsung \"Sala\"", found.name); assertEquals("uuid:tele", found.id); assertTrue(found.tls)
        val paired = c.connect(found); assertEquals("12345678", paired.token); assertEquals(64, paired.cert.length); assertEquals(paired, Tv.fromJson(paired.toJson()))
        c.key(paired, "KEY_VOLUP", 3); wait(3); assertEquals(3, got.size); assertEquals("KEY_VOLUP", got[0].getJSONObject("params").getString("DataOfCmd")); assertEquals("ms.remote.control", got[0].getString("method"))
        c.channel(paired, "42"); wait(6); assertEquals(listOf("KEY_4", "KEY_2", "KEY_ENTER"), got.drop(3).map { it.getJSONObject("params").getString("DataOfCmd") })
        assertEquals(1, paths.count { it.startsWith("WS") }); c.close()
        c.key(paired, "KEY_HOME"); assertTrue(paths.last { it.startsWith("WS") }.contains("token=12345678")); c.close()
    }
    @Test fun `avisa si en la tele no dieron permiso`() { allow = false; start(); val c = tv(); val e = assertThrows(TvException::class.java) { c.connect(c.info("127.0.0.1")!!) }; assertTrue(e.message!!.contains("no dio permiso")); assertFalse(e.offline) }
    @Test fun `otra maquina no puede hacerse pasar por la tele`() {
        start(); val c = tv(); val paired = c.connect(c.info("127.0.0.1")!!); c.close(); val before = wss; secure()
        val e = assertThrows(TvException::class.java) { SamsungTv(rest.port, wss.port, 1, 1500, 1500).key(paired, "KEY_MUTE") }; assertTrue(e.message!!, e.message!!.contains("identificación")); assertTrue(paths.count { it.startsWith("WS") } == 1); runCatching { before.shutdown() }
    }
    @Test fun `abre apps y avisa si no esta instalada`() { start(); val c = tv(); val t = c.info("127.0.0.1")!!; c.launch(t, "youtube"); assertTrue(paths.last().startsWith("POST /api/v2/applications/111299001912")); assertTrue(assertThrows(TvException::class.java) { c.launch(t, "netflix") }.message!!.contains("no está instalada")) }
    @Test fun `apagar una tele apagada no la enciende`() { power = "standby"; start(); val c = tv(); val t = c.connect(c.info("127.0.0.1")!!); c.off(t); Thread.sleep(200); assertTrue(got.isEmpty()); c.on(t); wait(1); assertEquals("KEY_POWER", got.single().getJSONObject("params").getString("DataOfCmd")); c.close() }
    @Test fun `las de 2014 y 2015 se reconocen y se explica`() { model = "15_HAWKM_2D"; start(); val c = tv(); val t = c.info("127.0.0.1")!!; assertEquals(TvKind.UNSUPPORTED, t.kind); assertTrue(assertThrows(TvException::class.java) { c.connect(t) }.message!!.contains("2014")) }
    @Test fun `sin tele en el wifi lo dice rapido`() { val e = assertThrows(TvException::class.java) { SamsungTv(1, 1, 1, 500, 500).key(Tv("127.0.0.1", "x", "Tele", token = "1"), "KEY_UP") }; assertTrue(e.offline) }
    @Test fun `habla con las teles de 2011 a 2013`() {
        val server = ServerSocket(0); val seen = CopyOnWriteArrayList<ByteArray>()
        thread { server.accept().use { s -> val i = DataInputStream(s.getInputStream()); val o = s.getOutputStream()
            fun le(): Int { val a = i.readUnsignedByte(); return a or (i.readUnsignedByte() shl 8) }
            fun frame(): ByteArray { i.readByte(); i.readFully(ByteArray(le())); return ByteArray(le()).also { i.readFully(it) } }
            seen.add(frame()); val app = "iapp.samsung".toByteArray()
            fun reply(b: ByteArray) { o.write(byteArrayOf(0, app.size.toByte(), 0) + app + byteArrayOf(b.size.toByte(), 0) + b); o.flush() }
            reply(byteArrayOf(0x0a, 0, 1, 0)); reply(byteArrayOf(0x64, 0, 1, 0)); seen.add(frame()) } }
        SamsungTv(1, 1, server.localPort, 1500, 1500).key(Tv("127.0.0.1", "x", "Vieja", kind = TvKind.OLD, tls = false), "KEY_MUTE")
        val end = System.currentTimeMillis() + 2000; while (seen.size < 2 && System.currentTimeMillis() < end) Thread.sleep(20)
        assertEquals(0x64.toByte(), seen[0][0]); assertTrue(String(seen[1]).contains(java.util.Base64.getEncoder().encodeToString("KEY_MUTE".toByteArray()))); server.close()
    }
    @Test fun `paquete para encenderla`() { val p = SamsungTv.magic("a0:d0:5b:11:22:33")!!; assertEquals(102, p.size); assertEquals((-1).toByte(), p[5]); assertEquals(0xa0.toByte(), p[6]); assertNull(SamsungTv.magic("")); assertNull(SamsungTv.magic("00:00:00:00:00:00")) }
}
