package org.voiseva.prototype

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

internal enum class VoiceLanguage(val tag: String, val title: String) {
    ENGLISH("en-IN", "English"),
    HINDI("hi-IN", "हिन्दी"),
}

internal class BrowserVoice(private val context: Context) {
    private var recognizer: SpeechRecognizer? = null

    fun listen(
        language: VoiceLanguage,
        onResult: (List<String>) -> Unit,
        onError: (String) -> Unit,
    ) {
        stop()
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            onError("Speech recognition is unavailable on this device. Type a command instead.")
            return
        }

        try {
            val active = SpeechRecognizer.createSpeechRecognizer(context)
            recognizer = active
            active.setRecognitionListener(object : RecognitionListener {
                override fun onResults(results: Bundle?) {
                    if (recognizer !== active) return
                    stop()
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty()
                    if (matches.isEmpty()) onError("No speech recognized. Try again.")
                    else onResult(matches)
                }

                override fun onError(error: Int) {
                    if (recognizer !== active) return
                    stop()
                    onError(when (error) {
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Allow microphone access to use voice."
                        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                            "No speech recognized. Try again."
                        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
                            "This speech language is unavailable. Change the voice language or type a command."
                        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                            "The speech service could not connect. Try again or type a command."
                        else -> "The speech service is unavailable. Try again or type a command."
                    })
                }

                override fun onReadyForSpeech(params: Bundle?) = Unit
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() = Unit
                override fun onPartialResults(partialResults: Bundle?) = Unit
                override fun onEvent(eventType: Int, params: Bundle?) = Unit
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, language.tag)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
            }
            active.startListening(intent)
        } catch (_: SecurityException) {
            stop()
            onError("Allow microphone access to use voice.")
        } catch (_: RuntimeException) {
            stop()
            onError("The speech service is unavailable. Type a command instead.")
        }
    }

    fun stop() {
        val active = recognizer ?: return
        recognizer = null
        active.destroy()
    }
}
