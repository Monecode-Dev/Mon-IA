package ia.mon.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import ia.mon.app.core.Choose
import ia.mon.app.core.Loudness
import ia.mon.app.core.WakeSpotter
import kotlinx.coroutines.*
import org.vosk.Model
import java.io.File
import java.util.Locale

/** Todo lo que Mon oye. La frase de activación se reconoce dentro del teléfono; ese audio no se guarda ni se envía. */
object Ear {
    const val RATE = WakeSpotter.RATE; const val CHUNK = WakeSpotter.CHUNK
    /** Solo en pruebas: lo que «dice» la persona, en orden. */
    var script: ArrayDeque<String>? = null
    private var model: Model? = null
    fun allowed() = App.me.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    @Synchronized fun model(): Model = model ?: run {
        val dir = File(App.me.filesDir, "vosk-es"); val a = App.me.assets; val v = a.open("vosk-es/version").bufferedReader().readText()
        if (File(dir, "version").takeIf { it.exists() }?.readText() != v) {
            dir.deleteRecursively()
            fun copy(p: String) { val kids = a.list(p).orEmpty(); if (kids.isEmpty()) { val f = File(App.me.filesDir, p); f.parentFile!!.mkdirs(); a.open(p).use { i -> f.outputStream().use { i.copyTo(it) } } } else kids.filter { it != "version" }.forEach { copy("$p/$it") } }
            copy("vosk-es"); File(dir, "version").writeText(v)
        }
        Model(dir.path).also { model = it }
    }
    @SuppressLint("MissingPermission") fun mic(): AudioRecord {
        val r = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), RATE * 8)) // 4 s de margen, para no perder nada mientras se piensa
        if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); throw IllegalStateException("El micrófono está ocupado") }
        return r.also { it.startRecording() }
    }
    fun transcribe(pcm: ShortArray): String = WakeSpotter.order(model(), pcm)
    /** Las otras versiones de lo último que se dictó, para que la IA pueda deducir una palabra mal oída. */
    @Volatile var doubts: List<String> = emptyList()

    // ───── Lo que se dice después de la llamada ─────
    /** Escucha una frase y la devuelve en texto ("" si nadie habló). Usa el dictado de Google si está y, si falla, el del teléfono. */
    /** @param order se espera una orden: puede cortar antes de tiempo y elegir entre lo que dudó el dictado. Para un permiso va en false y se toma tal cual. */
    suspend fun listen(order: Boolean, partial: (String) -> Unit, level: (Float) -> Unit): String {
        script?.let { delay(300); val t = it.removeFirstOrNull().orEmpty(); if (t == "(espera)") { delay(40_000); return "" }; return t }
        doubts = emptyList(); if (!allowed()) return ""
        google()?.let { c -> runCatching { withTimeoutOrNull(20_000) { fromGoogle(c, order, partial, level) } }.onFailure { if (it is CancellationException) throw it }.getOrNull()?.let { return it } }
        val pcm = withContext(Dispatchers.IO) { record(level) { isActive } }; if (pcm.isEmpty()) return ""
        return withContext(Dispatchers.Default) { transcribe(pcm) }
    }
    /** Repasa con el dictado de Google una frase ya grabada (Android 13 en adelante, si lo admite). Null si no se puede: queda lo que entendió el teléfono. */
    suspend fun better(pcm: ShortArray): String? {
        if (android.os.Build.VERSION.SDK_INT < 33 || misses >= 2) return null; val c = google() ?: return null
        val t = runCatching { withTimeoutOrNull(2800) { fromGoogle(c, false, {}, {}, pcm) } }.onFailure { if (it is CancellationException) throw it }.getOrNull()
        if (t.isNullOrBlank()) misses++ else misses = 0; return t?.ifBlank { null }
    }
    /** Otro idioma para el dictado, solo mientras traduce. */
    @Volatile var lang: String? = null
    private var misses = 0
    private fun google(): ComponentName? = App.me.packageManager.queryIntentServices(Intent(RecognitionService.SERVICE_INTERFACE), 0).map { it.serviceInfo }.filter { it.packageName != App.me.packageName }
        .let { all -> listOf("com.google.android.googlequicksearchbox", "com.google.android.tts", "com.google.android.as").firstNotNullOfOrNull { p -> all.firstOrNull { it.packageName == p } } }?.let { ComponentName(it.packageName, it.name) }
    /** null = el servicio no sirve ahora y hay que usar el del teléfono. */
    private suspend fun fromGoogle(c: ComponentName, order: Boolean, partial: (String) -> Unit, level: (Float) -> Unit, pcm: ShortArray? = null): String? = withContext(Dispatchers.Main) {
        val out = CompletableDeferred<String?>(); val r = SpeechRecognizer.createSpeechRecognizer(App.me, c)
        fun all(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
        val mine = Prefs.routines; var last = ""; var since = 0L; var top = 0f; var loudAt = 0L
        // Google espera un par de segundos de silencio. Si la orden ya está completa y la persona calló, no hace falta.
        val early = if (!order) null else launch { while (isActive) { delay(80); val now = System.currentTimeMillis(); if (last.isNotEmpty() && Choose.wait(last, mine)?.let { w -> now - since > w && now - loudAt > w } == true) { out.complete(last); break } } }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(p: Bundle?) {}; override fun onBeginningOfSpeech() {}; override fun onBufferReceived(b: ByteArray?) {}; override fun onEndOfSpeech() {}; override fun onEvent(t: Int, p: Bundle?) {}
            override fun onRmsChanged(v: Float) = ((v + 2) / 12).coerceIn(0f, 1f).let { l -> top = maxOf(top * 0.995f, l); if (l > top * 0.55f) loudAt = System.currentTimeMillis(); level(l) }
            override fun onPartialResults(b: Bundle?) { all(b).firstOrNull()?.takeIf { it.isNotEmpty() }?.let { if (it != last) { last = it; since = System.currentTimeMillis() }; partial(it) } }
            override fun onResults(b: Bundle?) { out.complete(all(b).let { doubts = it.drop(1).take(3); if (order) Choose.best(it, mine) else it.firstOrNull().orEmpty() }) }
            override fun onError(e: Int) { out.complete(if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) "" else null) }
        })
        val lang = Ear.lang ?: Locale.getDefault().takeIf { it.language == "es" }?.toLanguageTag() ?: "es-US"
        try {
            val pipe = if (pcm != null && android.os.Build.VERSION.SDK_INT >= 33) android.os.ParcelFileDescriptor.createPipe() else null
            if (pipe != null) launch(Dispatchers.IO) { runCatching { android.os.ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]).use { o -> val b = java.nio.ByteBuffer.allocate(pcm!!.size * 2 + RATE).order(java.nio.ByteOrder.LITTLE_ENDIAN); for (x in pcm) b.putShort(x); o.write(b.array()) } } }
            r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true).putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 900L).putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 900L)
                .apply { if (android.os.Build.VERSION.SDK_INT >= 33) putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(listOfNotNull(Prefs.name.ifEmpty { null }?.let { "Hey $it" }, "Hey Mon", "Mon IA", "Jarvis", "Mon activo", "Mon pasivo", "la tele", "Netflix", "YouTube", "Spotify", "WhatsApp", "baja el volumen", "sube el volumen", "baja", "sube", "apaga", "enciende", "prende el flash", "apaga el flash", "la linterna", "pon", "bloquea mi teléfono") + mine.map { it.phrase }))
                    if (pipe != null) putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0]).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT).putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE) }.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, App.me.packageName))
            out.await()
        } finally { early?.cancel(); runCatching { r.cancel() }; r.destroy() }
    }
    /** Graba hasta que la persona deja de hablar. Vacío si en 6 s no habló nadie. */
    fun record(level: (Float) -> Unit = {}, go: () -> Boolean): ShortArray {
        val m = mic(); val all = ArrayList<ShortArray>(); val loud = Loudness(); val buf = ShortArray(CHUNK); var voiced = 0; var quiet = 0; var t = 0
        try {
            while (go() && t < 150) {
                val n = m.read(buf, 0, CHUNK); if (n <= 0) break; t++
                val v = loud.isVoice(buf, n); level(if (v) 0.7f else 0.1f); all.add(buf.copyOf(n))
                if (v) { voiced++; quiet = 0 } else quiet++
                if (voiced < 2) { if (t > 60) break; if (all.size > 8) all.removeAt(0) } else if (quiet > 7) break
            }
        } finally { runCatching { m.stop() }; m.release() }
        return if (voiced < 2) ShortArray(0) else WakeSpotter.join(all)
    }
}

/** Dictado para otras apps cuando Mon es el asistente del teléfono: Android usa este servicio y no debe quedarse sin voz. */
class MonRecognitionService : RecognitionService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main); private var job: Job? = null; @Volatile private var done = false
    override fun onStartListening(i: Intent?, cb: Callback) {
        job?.cancel(); done = false; WakeService.hold(true)
        job = scope.launch {
            try {
                cb.readyForSpeech(Bundle()); var begun = false
                val pcm = withContext(Dispatchers.IO) { Ear.record({ l -> scope.launch { runCatching { if (l > 0.5f && !begun) { begun = true; cb.beginningOfSpeech() }; cb.rmsChanged(l * 10) } } }) { isActive && !done } }
                cb.endOfSpeech(); if (pcm.isEmpty()) { cb.error(SpeechRecognizer.ERROR_SPEECH_TIMEOUT); return@launch }
                val t = withContext(Dispatchers.Default) { Ear.transcribe(pcm) }
                if (t.isEmpty()) cb.error(SpeechRecognizer.ERROR_NO_MATCH) else cb.results(Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(t)); putFloatArray(SpeechRecognizer.CONFIDENCE_SCORES, floatArrayOf(0.8f)) })
            } catch (e: CancellationException) { throw e } catch (e: Throwable) { runCatching { cb.error(SpeechRecognizer.ERROR_AUDIO) } }
            finally { WakeService.hold(false) }
        }
    }
    override fun onStopListening(cb: Callback) { done = true }
    override fun onCancel(cb: Callback) { job?.cancel() }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
}
