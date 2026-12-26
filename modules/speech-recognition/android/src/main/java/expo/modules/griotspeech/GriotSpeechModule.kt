package expo.modules.griotspeech

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.audio.AudioSource
import com.google.mlkit.genai.speechrecognition.SpeechRecognition
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerOptions
import com.google.mlkit.genai.speechrecognition.SpeechRecognizerResponse
import com.google.mlkit.genai.speechrecognition.speechRecognizerOptions
import com.google.mlkit.genai.speechrecognition.speechRecognizerRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import android.util.Log
import java.io.File
import java.io.RandomAccessFile
import java.util.Locale

/**
 * The Android half of the platform transcription bridge.
 *
 * Every call here was written from the AAR's bytecode rather than from sample code, after three EAS
 * builds failed. The descriptors that mattered:
 *
 * - `SpeechRecognition.getClient(SpeechRecognizerOptions)` - it takes options, **not** a Context.
 * - `SpeechRecognizerOptions` carries a `Locale`, so the language tag *is* honoured, which is what the JS
 *   layer always assumed. (An earlier version of this file claimed the beta had no language at all; that
 *   was wrong.) It is set through the `speechRecognizerOptions { locale = ... }` DSL: the Java accessors
 *   `getLocale`/`setLocale` collapse into one Kotlin synthetic property, so calling `setLocale(...)` as a
 *   function is an unresolved reference. The same rule hid `setAudioSource` before it.
 * - `SpeechRecognizer.checkStatus()` is a **suspend** function; its `status` is an `Int` compared against
 *   `FeatureStatus.AVAILABLE` / `DOWNLOADABLE`.
 * - `SpeechRecognizer.download()` is a function returning a `Flow` of `DownloadStatus`.
 * - `SpeechRecognizerRequest` is assembled with the `speechRecognizerRequest { audioSource = ... }` DSL.
 * - `AudioSource` lives in `genai.common.audio`; importing it from `genai.speechrecognition` was the first
 *   compile error, and the module's `build.gradle` had to declare `compileSdk` before Gradle would
 *   configure it at all.
 *
 * The audio source holds an open file descriptor, so it is closed in `finally`.
 */
private const val TAG = "GriotSpeech"

/**
 * What the file actually is, in the terms the recogniser will see it.
 *
 * The SDK decides its audio format from the file *extension* (`AudioSource.fromFile` reads the name and
 * nothing else), so a 3-byte header check plus the size is enough to tell "a real recording" apart from
 * "an empty or unrelated file" without guessing.
 */
private fun describe(file: File): String {
  val header = StringBuilder()
  try {
    RandomAccessFile(file, "r").use { raf ->
      val bytes = ByteArray(16)
      val read = raf.read(bytes)
      for (index in 0 until maxOf(read, 0)) {
        header.append(String.format("%02x", bytes[index]))
      }
    }
  } catch (error: Throwable) {
    header.append("unreadable:").append(error.message)
  }
  val ascii = header.toString()
    .chunked(2)
    .mapNotNull { pair -> pair.toIntOrNull(16)?.toChar()?.takeIf { it.code in 32..126 } }
    .joinToString("")
  return "name=${file.name} bytes=${file.length()} header=$ascii ext=${file.extension}"
}

class GriotSpeechModule : Module() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

  /**
   * Recogniser options.
   *
   * `preferredMode` is not optional in practice: every example in Google's own documentation sets it, and
   * leaving it unset produced an engine that started, streamed the file and then reported
   * ERROR_TYPE_INSUFFICIENT_PERMISSION (no permission) or ERROR_TYPE_NO_SPEECH_DETECTED (permission, model
   * downloaded, clean speech). MODE_BASIC is the on-device transcription mode that works from API 26;
   * MODE_ADVANCED falls back to basic where it is unsupported.
   */
  private fun options(languageTag: String?): SpeechRecognizerOptions {
    val resolved =
      if (languageTag.isNullOrBlank()) Locale.getDefault() else Locale.forLanguageTag(languageTag)
    // Property assignment, not setLocale(...): Kotlin merges the Java getter/setter pair into a property
    // and hides the individual accessors. `resolved` is a distinct name because `locale` would read as the
    // receiver's own property on the right-hand side.
    return speechRecognizerOptions {
      locale = resolved
      preferredMode = SpeechRecognizerOptions.Mode.MODE_BASIC
    }
  }

  private fun recogniser(languageTag: String? = null) = SpeechRecognition.getClient(options(languageTag))

  override fun definition() = ModuleDefinition {
    Name("GriotSpeech")

    /** Whether this device can transcribe a file, and whether the model still needs downloading. */
    AsyncFunction("capabilities") { promise: Promise ->
      scope.launch {
        try {
          // checkStatus() is `suspend fun checkStatus(): Int` - the FeatureStatus value itself, not a
          // wrapper object, so there is no `.status` to read.
          val status = recogniser().checkStatus()
          promise.resolve(
            mapOf(
              "available" to (status == FeatureStatus.AVAILABLE),
              "downloadable" to (status == FeatureStatus.DOWNLOADABLE),
              "supportsOnDevice" to true,
              // ML Kit GenAI runs on the device; there is no cloud path to authorise.
              "authorised" to true,
              "languageKnown" to true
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
          recogniser().download().collect { status ->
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
     * `onDevice` is accepted for symmetry with iOS and is always honoured: ML Kit GenAI has no other mode.
     * `language` is a BCP-47 tag and becomes the recogniser's locale.
     */
    AsyncFunction("transcribeFile") { path: String, language: String, onDevice: Boolean, promise: Promise ->
      scope.launch {
        if (!File(path).exists()) {
          promise.reject("E_NOT_FOUND", "No such file: $path", null)
          return@launch
        }

        var audio: AudioSource? = null
        var decoded: File? = null
        try {
          val file = File(path)
          Log.i(TAG, "transcribeFile ${describe(file)} lang=$language")

          /*
           * The recogniser is handed raw PCM named `.pcm`, always.
           *
           * `AudioSource.fromFile` derives its format from the file name: only `raw` and `pcm` become 16-bit PCM;
           * every other extension gets a "compressed" label this build refuses with NO_SPEECH_DETECTED - after a
           * decode that had already produced 10.5 s of correct audio. The decode itself lives in PcmDecoder.
           */
          val recognised: File
          if (file.extension.equals("pcm", ignoreCase = true) || file.extension.equals("raw", ignoreCase = true)) {
            recognised = file
          } else {
            val cacheDir = (appContext.reactContext ?: throw IllegalStateException("no Android context")).cacheDir
            val target = File(cacheDir, "griotspeech-${System.currentTimeMillis()}.pcm")
            val result = PcmDecoder.decode(file, target)
            decoded = target
            recognised = target
            Log.i(
              TAG,
              "decoded pcm bytes=${result.file.length()} rate=${result.sourceRate}->16000 " +
                "channels=${result.channels} samples=${result.samples} ms=${result.millis} " +
                "peak=${result.peak}/${Short.MAX_VALUE} rms=${result.rms}"
            )
          }

          audio = AudioSource.fromFile(recognised)
          Log.i(
            TAG,
            "audioSource mode=${audio.mode} encoding=${audio.audioFormat.encoding} " +
              "rate=${audio.audioFormat.sampleRate} mask=${audio.audioFormat.channelMask}"
          )
          // Bound to a non-null local: the DSL expects an AudioSource, and the outer `audio` is nullable
          // so it can be closed in `finally`.
          val source = audio
          val request = speechRecognizerRequest { audioSource = source }

          val text = StringBuilder()
          var settled = false
          // The engine's own view of loudness. If this stays at zero, the failure is silence and no amount of
          // container or codec work will help; if it climbs, the audio arrived and the failure is elsewhere.
          var peakLevel = 0

          recogniser(language).startRecognition(request).collect { response ->
            Log.i(TAG, "response ${response.javaClass.simpleName}")
            when (response) {
              is SpeechRecognizerResponse.FinalTextResponse -> {
                if (text.isNotEmpty()) text.append(' ')
                text.append(response.text)
              }
              is SpeechRecognizerResponse.AudioLevelResponse -> {
                if (response.audioLevel > peakLevel) peakLevel = response.audioLevel
              }
              is SpeechRecognizerResponse.CompletedResponse -> if (!settled) {
                settled = true
                Log.i(TAG, "completed peakLevel=$peakLevel chars=${text.length}")
                promise.resolve(
                  mapOf(
                    "text" to text.toString(),
                    "engine" to "mlkit-genai",
                    "languageKnown" to true
                  )
                )
              }
              is SpeechRecognizerResponse.ErrorResponse -> if (!settled) {
                settled = true
                val e = response.e
                Log.e(
                  TAG,
                  "error code=${e.errorCode} aiCoreType=${e.aiCoreErrorType} aiCoreCode=${e.aiCoreErrorCode} " +
                    "peakLevel=$peakLevel " +
                    "msg=${e.message}"
                )
                val reason = e.message ?: "Recognition failed"
                promise.reject("E_TRANSCRIBE", reason, null)
              }
              else -> Unit
            }
          }
        } catch (error: Throwable) {
          promise.reject("E_TRANSCRIBE", error.message ?: "Transcription failed", error)
        } finally {
          // One leak per check-in otherwise: the decoded WAV is only needed for the length of the recognition.
          audio?.close()
          decoded?.delete()
        }
      }
    }
  }
}
