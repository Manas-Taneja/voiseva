package org.voiseva.prototype

import android.content.Context
import android.media.AudioAttributes
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

internal class BrowserSpeech(private val context: Context) {
    private data class Request(val text: String, val onDone: () -> Unit, val onError: (String) -> Unit)
    private data class Playback(val id: String, val request: Request, var started: Boolean = false)

    private val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var generation = 0
    private var nextId = 0
    private var ready = false
    private var pending: Request? = null
    private var playback: Playback? = null

    fun speak(text: String, onDone: () -> Unit = {}, onError: (String) -> Unit) {
        if (text.isBlank()) return
        stop()
        pending = Request(text.take(TextToSpeech.getMaxSpeechInputLength()), onDone, onError)
        when {
            ready -> playPending()
            engine == null -> initialize()
        }
    }

    private fun initialize() {
        val attempt = ++generation
        try {
            engine = TextToSpeech(context) { status ->
                // Even a synchronous initialization callback runs after the engine is assigned.
                main.post { onInitialized(attempt, status) }
            }
        } catch (_: RuntimeException) {
            initializationFailed()
            return
        }
        main.postDelayed({
            if (generation == attempt && !ready) initializationFailed()
        }, 8_000)
    }

    private fun onInitialized(attempt: Int, status: Int) {
        if (attempt != generation) return
        val active = engine ?: return
        if (status != TextToSpeech.SUCCESS) {
            initializationFailed()
            return
        }
        active.setAudioAttributes(AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build())
        active.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String) {
                main.post { playback?.takeIf { it.id == utteranceId }?.started = true }
            }
            override fun onDone(utteranceId: String) { main.post { finish(utteranceId) } }
            @Deprecated("Use the callback with an error code")
            override fun onError(utteranceId: String) { onError(utteranceId, TextToSpeech.ERROR) }
            override fun onError(utteranceId: String, errorCode: Int) {
                main.post { finish(utteranceId, errorCode) }
            }
        })
        ready = true
        playPending()
    }

    private fun playPending() {
        val active = engine ?: return
        val request = pending ?: return
        pending = null
        val defaultLocale = active.voice?.locale ?: Locale.getDefault()
        val languages = speechLocales(request.text, defaultLocale)
        val installed = active.voices.orEmpty().filter { voice ->
            !voice.isNetworkConnectionRequired && TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in voice.features.orEmpty()
        }
        val hasVoice = languages.any { locale ->
            installed.filter { it.locale.language == locale.language }
                .sortedByDescending { it.locale == locale }
                .any { active.setVoice(it) == TextToSpeech.SUCCESS }
        } || languages.any { active.setLanguage(it) >= TextToSpeech.LANG_AVAILABLE }
        if (!hasVoice) {
            request.onError("No speech voice is available. Install a voice in Android’s text-to-speech settings.")
            return
        }
        val id = "voiseva-${++nextId}"
        playback = Playback(id, request)
        if (active.speak(request.text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) {
            finish(id, TextToSpeech.ERROR)
            return
        }
        main.postDelayed({
            if (playback?.let { it.id == id && !it.started } == true) {
                finish(id, TextToSpeech.ERROR)
                active.stop()
            }
        }, 12_000)
    }

    private fun finish(id: String, error: Int? = null) {
        val current = playback?.takeIf { it.id == id } ?: return
        playback = null
        if (error == null) current.request.onDone()
        if (error != null) current.request.onError(when (error) {
            TextToSpeech.ERROR_NOT_INSTALLED_YET -> "This speech voice is still downloading in Android’s text-to-speech settings."
            TextToSpeech.ERROR_OUTPUT -> "Android couldn’t play the speech. Check the media volume or audio output."
            TextToSpeech.ERROR_NETWORK, TextToSpeech.ERROR_NETWORK_TIMEOUT ->
                "The speech voice needs a connection. Try again or select an offline voice in Android settings."
            else -> "Android couldn’t read this aloud. Try again or check the text-to-speech engine in Android settings."
        })
    }

    private fun initializationFailed() {
        val request = pending
        close()
        request?.onError("Android’s text-to-speech engine couldn’t start. Check the engine in Android settings.")
    }

    fun stop() {
        pending = null
        playback = null
        if (ready) engine?.stop()
    }

    fun close() {
        stop()
        generation++
        engine?.shutdown()
        engine = null
        ready = false
    }
}

internal fun speechLocales(text: String, defaultLocale: Locale): List<Locale> {
    val letters = text.filter(Char::isLetter)
    val hindi = letters.isNotEmpty() && letters.count { it in '\u0900'..'\u097F' } * 2 >= letters.length
    val preferred = if (hindi) listOf(Locale.forLanguageTag("hi-IN"), Locale.forLanguageTag("hi"))
        else listOf(Locale.forLanguageTag("en-IN"), Locale.US, Locale.ENGLISH)
    return (preferred + defaultLocale + Locale.US).distinct()
}
