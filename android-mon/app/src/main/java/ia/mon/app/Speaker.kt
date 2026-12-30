package ia.mon.app

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.media.AudioFocusRequest
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import ia.mon.app.core.Mascot
import ia.mon.app.core.Phones
import ia.mon.app.core.Speech
import kotlinx.coroutines.*
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.nio.FloatBuffer
import java.nio.LongBuffer
import java.security.MessageDigest
import java.util.Locale

/** La voz humana (Piper, es_MX «claude», Apache 2.0): se baja una vez y después habla sin internet. */
object HumanVoice {
    private const val URL = "https://huggingface.co/rhasspy/piper-voices/resolve/6992629d6fdfcf57cbf19cae34e747a532a390f6/es/es_MX/claude/high/es_MX-claude-high.onnx"
    private const val SIZE = 63_122_309L; private const val SHA = "3ef40a71ea63852cd8ab7e6fa7d2ecdcfa67a0b47c9c48e3f10e02ee02083ea0"
    const val RATE = 22050
    private val file get() = File(App.me.filesDir, "voz-humana.onnx")
    private var session: OrtSession? = null
    val ready get() = file.length() == SIZE

    fun download(progress: (Int) -> Unit) {
        val part = File(App.me.filesDir, "voz-humana.part"); val sha = MessageDigest.getInstance("SHA-256")
        try {
            OkHttpClient().newCall(Request.Builder().url(URL).build()).execute().use { r ->
                if (!r.isSuccessful) throw java.io.IOException("HTTP ${r.code}")
                r.body!!.byteStream().use { i -> part.outputStream().use { o -> val b = ByteArray(64 * 1024); var n = 0L; var shown = -1
                    while (true) { val k = i.read(b); if (k < 0) break; n += k; if (n > SIZE) throw java.io.IOException("tamaño"); sha.update(b, 0, k); o.write(b, 0, k); val p = (n * 100 / SIZE).toInt(); if (p != shown) { shown = p; progress(p) } } } }
            }
            if (sha.digest().joinToString("") { "%02x".format(it) } != SHA) throw java.io.IOException("La voz llegó dañada")
            if (!part.renameTo(file)) throw java.io.IOException("No se pudo guardar")
        } finally { part.delete() }
    }
    @Synchronized fun remove() { session?.close(); session = null; file.delete() }
    private fun env() = OrtEnvironment.getEnvironment().also { it.setTelemetry(false) }
    /** Deja la voz cargada para que la primera frase salga antes. */
    @Synchronized fun load(): OrtSession = session ?: env().createSession(file.path, OrtSession.SessionOptions().apply { setIntraOpNumThreads(minOf(4, Runtime.getRuntime().availableProcessors())) }).also { session = it }
    @Synchronized fun say(text: String, who: Mascot): FloatArray {
        val env = env(); val s = load()
        val ids = Phones.ids(Phones.phones(text)); val inputs = mapOf("input" to OnnxTensor.createTensor(env, LongBuffer.wrap(ids), longArrayOf(1, ids.size.toLong())), "input_lengths" to OnnxTensor.createTensor(env, LongBuffer.wrap(longArrayOf(ids.size.toLong())), longArrayOf(1)),
            "scales" to OnnxTensor.createTensor(env, FloatBuffer.wrap(floatArrayOf(who.life, who.pace * who.tone, 0.8f)), longArrayOf(3)))
        try { s.run(inputs).use { r -> val b = (r[0] as OnnxTensor).floatBuffer; return FloatArray(b.remaining()).also { b.get(it) } } } finally { inputs.values.forEach { it.close() } }
    }
}

/** Dice las respuestas con el personaje elegido. */
object Speaker {
    private var tts: TextToSpeech? = null; private var ttsReady: CompletableDeferred<Boolean>? = null
    private val audio get() = App.me.getSystemService(AudioManager::class.java)
    private val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()

    suspend fun prepare(): Boolean = withContext(Dispatchers.Main) {
        ttsReady ?: CompletableDeferred<Boolean>().also { d -> ttsReady = d
            val google = "com.google.android.tts"; val has = runCatching { App.me.packageManager.getPackageInfo(google, 0) }.isSuccess
            tts = TextToSpeech(App.me, { st -> d.complete(st == TextToSpeech.SUCCESS && spanish()) }, if (has) google else null) }
    }.let { d -> val ok = withTimeoutOrNull(8000) { d.await() } ?: false; if (!ok) ttsReady = null; ok }
    private fun spanish(): Boolean {
        val t = tts ?: return false; t.setAudioAttributes(attrs)
        val voices = runCatching { t.voices }.getOrNull().orEmpty().filter { it.locale.language == "es" && !it.features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) }
        val best = voices.sortedWith(compareBy({ it.isNetworkConnectionRequired }, { when (it.locale.country) { "MX", "US", "419" -> 0; else -> 1 } }, { -it.quality }, { it.name })).firstOrNull()
        if (best != null) return t.setVoice(best) == TextToSpeech.SUCCESS
        return listOf(Locale("es", "US"), Locale("es", "MX"), Locale("es", "ES")).any { t.setLanguage(it) >= TextToSpeech.LANG_AVAILABLE }
    }

    /** Habla y espera a terminar. Si se cancela la corrutina, se calla. */
    suspend fun say(text: String, who: Mascot = if (Prefs.jarvis) Mascot.JARVIS else Prefs.voice, human: Boolean = Prefs.human) {
        val clean = Speech.clean(text); if (clean.none { it.isLetterOrDigit() }) return
        val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).build(); audio.requestAudioFocus(focus)
        try {
            var said = 0; val parts = Speech.phrases(clean)
            if (human && who != Mascot.SISTEMA && HumanVoice.ready && System.currentTimeMillis() > slowUntil) try { person(parts, who) { said = it }; return } catch (e: CancellationException) { throw e } catch (e: Throwable) { android.util.Log.w("Mon", "voz humana", e) }
            if (prepare()) for (p in parts.drop(said)) device(p, who)
        } finally { audio.abandonAudioFocusRequest(focus) }
    }
    /** Dice algo en otro idioma con la voz del teléfono y vuelve al español. */
    suspend fun foreign(text: String, code: String) { if (!prepare()) return; val t = tts ?: return; if (t.setLanguage(Locale.forLanguageTag(code)) < TextToSpeech.LANG_AVAILABLE) { spanish(); return }; try { for (p in Speech.phrases(text)) device(p, Mascot.SISTEMA) } finally { spanish() } }
    @Volatile private var slowUntil = 0L
    private val maker = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    fun warm() { maker.launch { runCatching { prepare() } }; if (Prefs.human && HumanVoice.ready) maker.launch { runCatching { HumanVoice.load() } } }
    /** Cada frase se prepara mientras suena la anterior. Si el teléfono es muy lento, sigue la voz original en vez de quedarse callado. */
    private suspend fun person(parts: List<String>, who: Mascot, done: (Int) -> Unit) {
        val made = parts.mapIndexed { i, p -> maker.async(start = if (i == 0) CoroutineStart.DEFAULT else CoroutineStart.LAZY) { HumanVoice.say(p, who) } }
        try { for (i in made.indices) { val pcm = withTimeoutOrNull(4500) { made[i].await() } ?: run { slowUntil = System.currentTimeMillis() + 10 * 60_000; throw IllegalStateException("voz humana muy lenta") }; made.getOrNull(i + 1)?.start(); play(pcm, (HumanVoice.RATE * who.tone).toInt()); done(i + 1) } } finally { made.forEach { it.cancel() } }
    }
    private suspend fun play(pcm: FloatArray, rate: Int) = withContext(Dispatchers.IO) {
        val fmt = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()
        val t = AudioTrack(attrs, fmt, maxOf(AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT), rate / 2), AudioTrack.MODE_STREAM, AudioManager.AUDIO_SESSION_ID_GENERATE)
        try {
            t.play(); val b = ShortArray(pcm.size) { (pcm[it].coerceIn(-1f, 1f) * 32000).toInt().toShort() }; var i = 0
            while (i < b.size) { ensureActive(); val n = t.write(b, i, minOf(rate / 10, b.size - i)); if (n < 0) throw IllegalStateException("audio $n"); i += n }
            t.stop(); val end = System.currentTimeMillis() + 1500; while (t.playbackHeadPosition < b.size && System.currentTimeMillis() < end) delay(20)
        } finally { runCatching { t.pause(); t.flush() }; t.release() }
    }
    private suspend fun device(text: String, who: Mascot) {
        val t = tts ?: return; val id = System.nanoTime().toString(); val end = CompletableDeferred<Unit>()
        t.setPitch(who.pitch); t.setSpeechRate(1f)
        t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(u: String?) {}
            override fun onDone(u: String?) { if (u == id) end.complete(Unit) }
            @Deprecated("") override fun onError(u: String?) { if (u == id) end.complete(Unit) }
            override fun onStop(u: String?, interrupted: Boolean) { if (u == id) end.complete(Unit) }
        })
        try { if (t.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle(), id) == TextToSpeech.SUCCESS) withTimeoutOrNull(6000L + text.length * 150) { end.await() } } catch (e: CancellationException) { t.stop(); throw e }
    }
}
