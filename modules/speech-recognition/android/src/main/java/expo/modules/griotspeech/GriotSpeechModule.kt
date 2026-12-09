package expo.modules.griotspeech

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.google.mlkit.genai.speechrecognition.AudioSource
import com.google.mlkit.genai.speechrecognition.SpeechRecognition
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerResponse
import com.google.mlkit.genai.speechrecognition.speechRecognizerRequest
import com.google.mlkit.genai.common.FeatureStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.io.File

/**
 * The Android half of the platform transcription bridge.
 *
 * Uses ML Kit **GenAI Speech Recognition** (`com.google.mlkit:genai-speech-recognition:1.0.0-beta1`).
 * `AudioSource.fromFile` decodes MPEG/WAV/FLAC/M4A/OGG on the device, so the `.m4a` chunks the
 * recorder writes go in as they are. The model is downloaded on first use (`FeatureStatus.DOWNLOADABLE`)
 * rather than shipped in the APK.
 *
 * Status: written, NOT compiled here — this machine has no Java runtime, no Android SDK and no
 * Gradle. Build with `npx expo prebuild -p android && npx expo run:android`.
 *
 * Three calls are marked `VERIFY:` because ML Kit GenAI is in beta and its client factory and
 * response type names are documented through samples rather than a stable reference. They are the
 * only places this file should need changing on the first real build.
 */
class GriotSpeechModule : Module() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  private fun recogniser() = SpeechRecognition.getClient(appContext.reactContext ?: throw IllegalStateException("no context")) // VERIFY: client factory name

  override fun definition() = ModuleDefinition {
    Name("GriotSpeech")

    /** Whether this device can transcribe a file, and whether the model still needs downloading. */
    AsyncFunction("capabilities") { promise: Promise ->
      scope.launch {
        try {
          val status = recogniser().checkFeatureStatus() // VERIFY: feature-status call
          promise.resolve(
            mapOf(
              "available" to (status == FeatureStatus.AVAILABLE),
              "downloadable" to (status == FeatureStatus.DOWNLOADABLE),
              "supportsOnDevice" to true,
              "authorised" to true,
              "authorizationStatus" to "granted-at-install"
            )
          )
        } catch (error: Throwable) {
          promise.resolve(
            mapOf(
              "available" to false,
              "supportsOnDevice" to false,
              "authorised" to false,
              "reason" to (error.message ?: "ML Kit speech recognition is unavailable")
            )
          )
        }
      }
    }

    /**
     * Downloads the on-device model. Separate from transcription on purpose: it needs a network once,
     * and the UI should say "preparing the model" instead of failing the first check-in.
     */
    AsyncFunction("downloadModel") { promise: Promise ->
      scope.launch {
        try {
          recogniser().download.collect { status ->
            if (status is com.google.mlkit.genai.common.DownloadStatus.DownloadCompleted) {
              promise.resolve(true)
            }
          }
        } catch (error: Throwable) {
          promise.reject("E_DOWNLOAD", error.message ?: "Model download failed", error)
        }
      }
    }

    /** Android grants RECORD_AUDIO at install of the permission dialog; nothing to ask here. */
    AsyncFunction("requestAuthorization") { promise: Promise -> promise.resolve("granted-at-install") }

    /**
     * Transcribes a recorded file.
     *
     * `onDevice` is accepted for symmetry with iOS and is always honoured: ML Kit GenAI runs on the
     * device, so there is no network path to disable.
     */
    AsyncFunction("transcribeFile") { path: String, language: String, onDevice: Boolean, promise: Promise ->
      scope.launch {
        if (!File(path).exists()) {
          promise.reject("E_NOT_FOUND", "No such file: $path", null)
          return@launch
        }

        try {
          val audioSource = AudioSource.fromFile(File(path))
          val request = speechRecognizerRequest {
            this.audioSource = audioSource
            // BCP-47: "en-US" / "fr-FR" arrive from the JS layer unchanged.
            this.languageCode = language
          }

          val builder = StringBuilder()
          var confidence: Double? = null

          recogniser().startRecognition(request).collect { response ->
            when (response) {
              is SpeechRecognizerResponse.FinalTextResponse -> {
                if (builder.isNotEmpty()) builder.append(' ')
                builder.append(response.text)
              }
              is SpeechRecognizerResponse.CompletedResponse -> {
                promise.resolve(mapOf("text" to builder.toString(), "confidence" to confidence))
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
