import ExpoModulesCore

/**
 * The iOS half of the platform transcription bridge.
 *
 * `SFSpeechRecognizer` is the same recogniser Siri uses, it accepts a recorded file
 * (`SFSpeechURLRecognitionRequest`), and with `requiresOnDeviceRecognition = true` it runs without a
 * network — which is what makes the "nothing leaves the phone" level true rather than aspirational.
 *
 * Status: written, NOT compiled here (this machine has no CocoaPods and no iOS simulator runtimes).
 * Build with `npx expo prebuild -p ios && npx expo run:ios`. Verify on first build:
 *   - `SFSpeechRecognizer.requestAuthorization` must be answered before the first transcription
 *   - `NSSpeechRecognitionUsageDescription` must be in Info.plist (added by the config plugin)
 */
public class GriotSpeechModule: Module {
  private var recognizers: [String: SFSpeechRecognizer] = [:]

  public func definition() -> ModuleDefinition {
    Name("GriotSpeech")

    /// Whether this device can transcribe a recorded file at all, and whether it can do so offline.
    AsyncFunction("capabilities") { () -> [String: Any] in
      let locale = Locale(identifier: "en-US")
      guard let recognizer = SFSpeechRecognizer(locale: locale) else {
        return ["available": false, "reason": "No speech recogniser for this locale"]
      }
      let auth = SFSpeechRecognizer.authorizationStatus()
      return [
        "available": recognizer.isAvailable,
        "supportsOnDevice": recognizer.supportsOnDeviceRecognition,
        "authorised": auth == .authorized,
        "authorizationStatus": Self.describe(auth),
      ]
    }

    /// Asks for permission once. Resolves to the resulting status; never throws on refusal.
    AsyncFunction("requestAuthorization") { () -> String in
      await withCheckedContinuation { continuation in
        SFSpeechRecognizer.requestAuthorization { status in
          continuation.resume(returning: Self.describe(status))
        }
      }
    }

    /**
     * Transcribes a recorded file.
     *
     * `onDevice` is passed through rather than assumed: on-device recognition is unavailable on some
     * older hardware, and silently falling back to the network would break the privacy promise this
     * route exists to keep. If it is requested and unsupported, this rejects instead.
     */
    AsyncFunction("transcribeFile") { (path: String, language: String, onDevice: Bool) async throws -> [String: Any] in
      let locale = Locale(identifier: language)
      guard let recognizer = SFSpeechRecognizer(locale: locale) else {
        throw SpeechError("unsupported-language", "No recogniser for \(language)")
      }
      guard recognizer.isAvailable else {
        throw SpeechError("provider", "The recogniser is not available right now")
      }
      if onDevice && !recognizer.supportsOnDeviceRecognition {
        throw SpeechError("model-unavailable", "This device cannot transcribe on-device")
      }

      let request = SFSpeechURLRecognitionRequest(url: URL(fileURLWithPath: path))
      request.shouldReportPartialResults = false
      // Prefer the local model; if the caller demanded it, refuse to touch the network.
      request.requiresOnDeviceRecognition = onDevice

      return try await withCheckedThrowingContinuation { continuation in
        var finished = false
        recognizer.recognitionTask(with: request) { result, error in
          if finished { return }
          if let error {
            finished = true
            continuation.resume(throwing: SpeechError("provider", error.localizedDescription))
            return
          }
          guard let result, result.isFinal else { return }
          finished = true
          let best = result.bestTranscription
          // Per-segment confidence is not exposed; Apple gives per-word confidence.
          let confidence = best.segments.isEmpty
            ? nil
            : best.segments.map { Double($0.confidence) }.reduce(0, +) / Double(best.segments.count)
          continuation.resume(returning: [
            "text": best.formattedString,
            "confidence": confidence as Any,
          ])
        }
      }
    }
  }

  private static func describe(_ status: SFSpeechRecognizerAuthorizationStatus) -> String {
    switch status {
    case .authorized: return "authorised"
    case .denied: return "denied"
    case .restricted: return "restricted"
    case .notDetermined: return "not-determined"
    @unknown default: return "unknown"
    }
  }
}

struct SpeechError: Error {
  let code: String
  let message: String
  init(_ code: String, _ message: String) {
    self.code = code
    self.message = message
  }
}
