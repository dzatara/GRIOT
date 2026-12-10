package expo.modules.griotspeech

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.audio.AudioSource
import com.google.mlkit.genai.speechrecognition.SpeechRecognition
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerRequest
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerResponse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.io.File

/**
 * The Android half of the platform transcription bridge.
 *
 * Uses ML Kit **GenAI Speech Recognition** (`com.google.mlkit:genai-speech-recognition:1.0.0-beta1`).
 * `AudioSource.fromFile` decodes the recorded chunk on the device, so the `.m4a` files the recorder
 * writes go in unchanged. The model is downloaded on first use rather than shipped in the APK.
 *
 * Corrected against the AAR itself rather than against sample code: the class list in
 * `genai-speech-recognition-1.0.0-beta1.aar` puts `AudioSource` in `genai.common.audio` (not in
 * `genai.speechrecognition`, which is where this file originally imported it from - a compile error that
 * failed the first EAS build). `SpeechRecognizerRequest.Builder` exposes `setAudioSource` / `build`.
 *
 * **Language is not settable on this API.** `RecognitionOptions.Builder` offers only
 * `setEnableWordTiming`; there is no language code, so the beta recognises what it recognises. The JS
 * layer still passes a BCP-47 tag and this module deliberately ignores it, returning `languageKnown=false`
 * so the app does not claim a language it never selected.
 *
 * Still never compiled on the machine this was written on - the dev build is the check.
 */
class GriotSpeechModule : Module() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  private fun recogniser() = SpeechRecognition.getClient(
    appContext.reactContext ?: throw IllegalStateException("no React context")
  )

  override fun definition() = ModuleDefinition {
    Name("GriotSpeech")

    /** Whether this device can transcribe a file, and whether the model still needs downloading. */
    AsyncFunction("capabilities") { promise: Promise ->
      scope.launch {
        try {
          val status = recogniser().getFeatureStatus()
          promise.resolve(
            mapOf(
              "available" to (status == FeatureStatus.AVAILABLE),
              "downloadable" to (status == FeatureStatus.DOWNLOADABLE),
              "supportsOnDevice" to true,
              // ML Kit GenAI runs on the device; there is no cloud path to authorise.
              "authorised" to true,
              "languageKnown" to false
            )
          )
        } catch (error: Throwable) {
          promise.resolve(
            mapOf(
              "available" to false,
              "supportsOnDevice" to false,
              "authorised" to false,
              "languageKnown" to false,
              "reason" to (error.message ?: "ML Kit speech recognition is unavailable")
            )
          )
        }
      }
    }

    /**
     * Downloads the on-device model. Separate from transcription on purpose: it needs a network once, and
     * the UI should say "preparing the model" instead of failing the first check-in.
     */
    AsyncFunction("downloadModel") { promise: Promise ->
      scope.launch {
        try {
          var settled = false
          recogniser().download.collect { status ->
            when (status) {
              is DownloadStatus.DownloadCompleted -> if (!settled) {
                settled = true
                promise.resolve(true)
              }
              is DownloadStatus.DownloadFailed -> if (!settled) {
                settled = true
                promise.reject("E_DOWNLOAD", "Model download failed", null)
              }
              else -> Unit
            }
          }
        } catch (error: Throwable) {
          promise.reject("E_DOWNLOAD", error.message ?: "Model download failed", error)
        }
      }
    }

    /** Android grants RECORD_AUDIO through the runtime permission dialog; nothing to ask here. */
    AsyncFunction("requestAuthorization") { promise: Promise -> promise.resolve("granted-at-install") }

    /**
     * Transcribes a recorded file.
     *
     * `language` and `onDevice` are accepted for symmetry with iOS. `onDevice` is always honoured because
     * ML Kit GenAI has no other mode; `language` cannot be honoured, see the class comment.
     */
    AsyncFunction("transcribeFile") { path: String, language: String, onDevice: Boolean, promise: Promise ->
      scope.launch {
        if (!File(path).exists()) {
          promise.reject("E_NOT_FOUND", "No such file: $path", null)
          return@launch
        }

        try {
          val request = SpeechRecognizerRequest.Builder()
            .setAudioSource(AudioSource.fromFile(File(path)))
            .build()

          val text = StringBuilder()
          var settled = false

          recogniser().startRecognition(request).collect { response ->
            when (response) {
              is SpeechRecognizerResponse.FinalTextResponse -> {
                if (text.isNotEmpty()) text.append(' ')
                text.append(response.text)
              }
              is SpeechRecognizerResponse.CompletedResponse -> if (!settled) {
                settled = true
                promise.resolve(
                  mapOf(
                    "text" to text.toString(),
                    "languageKnown" to false,
                    "engine" to "mlkit-genai"
                  )
                )
              }
              is SpeechRecognizerResponse.ErrorResponse -> if (!settled) {
                settled = true
                promise.reject("E_TRANSCRIBE", "Recognition failed", null)
              }
              else -> Unit
            }
          }
        } catch (error: Throwable) {
          promise.reject("E_TRANSCRIBE", error.message ?: "Transcription failed", error)
        }
      }
    }
  }
}
