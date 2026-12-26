package expo.modules.griotspeech

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Decodes a recorded file into raw 16 kHz mono 16-bit PCM.
 *
 * Two facts decided this design, both read off the device rather than from documentation:
 *
 * 1. ML Kit's `AudioSource.fromFile` chooses its audio format from the file *extension*, not from the bytes.
 *    Only `raw` and `pcm` map to 16-bit PCM; every other extension - `.m4a`, and to our cost `.wav` too - gets
 *    one generic "compressed" label that this build refuses with `ERROR_TYPE_NO_SPEECH_DETECTED`.
 * 2. The AAC in our own recordings decodes perfectly with MediaCodec: a 10.5 s take became 337,964 bytes of
 *    PCM at 16 kHz mono before the recogniser was even asked.
 *
 * So the recogniser is handed a file named `.pcm` containing headerless samples, and the decode happens here.
 * That keeps the recorder free to write whatever suits it and leaves no format question at the boundary.
 */
object PcmDecoder {
  private const val SAMPLE_RATE = 16_000
  private const val BYTES_PER_SAMPLE = 2
  private const val TIMEOUT_US = 10_000L

  data class Result(
    val file: File,
    val sourceRate: Int,
    val channels: Int,
    val samples: Int,
    val millis: Long,
    /** Peak absolute sample, 0..32767. A microphone that captured nothing shows up here as a zero. */
    val peak: Int,
    /** Root mean square, 0..32767: how loud the take is overall, not just its loudest moment. */
    val rms: Int,
  )

  /**
   * Writes [target] from [source], and reports what it found on the way: a decode that yields no samples must
   * say so at the boundary rather than hand the recogniser an empty file.
   */
  fun decode(source: File, target: File): Result {
    val extractor = MediaExtractor()
    extractor.setDataSource(source.absolutePath)

    var trackIndex = -1
    var found: MediaFormat? = null
    for (index in 0 until extractor.trackCount) {
      val candidate = extractor.getTrackFormat(index)
      val mime = candidate.getString(MediaFormat.KEY_MIME) ?: continue
      if (mime.startsWith("audio/")) {
        trackIndex = index
        found = candidate
        break
      }
    }
    val format = found ?: throw IllegalArgumentException("no audio track in ${source.name}")
    require(trackIndex >= 0) { "no audio track in ${source.name}" }
    extractor.selectTrack(trackIndex)

    val mime = format.getString(MediaFormat.KEY_MIME) ?: "audio/mp4a-latm"
    val sourceRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)

    val decoded = ByteArrayOutputStream()
    val codec = MediaCodec.createDecoderByType(mime)
    try {
      codec.configure(format, null, null, 0)
      codec.start()

      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false

      while (!outputDone) {
        if (!inputDone) {
          val inputIndex = codec.dequeueInputBuffer(TIMEOUT_US)
          if (inputIndex >= 0) {
            val buffer = codec.getInputBuffer(inputIndex) ?: continue
            val size = extractor.readSampleData(buffer, 0)
            if (size < 0) {
              codec.queueInputBuffer(inputIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              codec.queueInputBuffer(inputIndex, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }

        val outputIndex = codec.dequeueOutputBuffer(info, TIMEOUT_US)
        if (outputIndex >= 0) {
          val buffer = codec.getOutputBuffer(outputIndex)
          if (buffer != null && info.size > 0) {
            val chunk = ByteArray(info.size)
            buffer.position(info.offset)
            buffer.limit(info.offset + info.size)
            buffer.get(chunk)
            decoded.write(chunk)
          }
          codec.releaseOutputBuffer(outputIndex, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
        }
      }
    } finally {
      runCatching { codec.stop() }
      runCatching { codec.release() }
      runCatching { extractor.release() }
    }

    val resampled = resample(toMono(decoded.toByteArray(), channels), sourceRate, SAMPLE_RATE)
    target.writeBytes(resampled)

    val samples = resampled.size / BYTES_PER_SAMPLE
    // Measured on the samples we are about to hand over, not on the source: this is what the recogniser hears.
    var peak = 0
    var sumSquares = 0.0
    for (index in 0 until samples) {
      val value = readSample(resampled, index)
      val magnitude = kotlin.math.abs(value)
      if (magnitude > peak) peak = magnitude
      sumSquares += value.toDouble() * value.toDouble()
    }
    val rms = if (samples == 0) 0 else kotlin.math.sqrt(sumSquares / samples).toInt()

    return Result(
      file = target,
      sourceRate = sourceRate,
      channels = channels,
      samples = samples,
      millis = if (SAMPLE_RATE == 0) 0 else samples * 1000L / SAMPLE_RATE,
      peak = peak,
      rms = rms,
    )
  }

  /** Averages interleaved channels down to one: the recogniser takes mono, and dropping channel 0 loses half. */
  private fun toMono(pcm: ByteArray, channels: Int): ByteArray {
    if (channels <= 1) return pcm
    val frames = pcm.size / (BYTES_PER_SAMPLE * channels)
    val out = ByteArray(frames * BYTES_PER_SAMPLE)
    var destination = 0
    for (frame in 0 until frames) {
      var total = 0
      for (channel in 0 until channels) {
        total += readSample(pcm, frame * channels + channel)
      }
      val mixed = (total / channels).toShort()
      out[destination] = (mixed.toInt() and 0xFF).toByte()
      out[destination + 1] = ((mixed.toInt() shr 8) and 0xFF).toByte()
      destination += BYTES_PER_SAMPLE
    }
    return out
  }

  /** Linear resampling: a 44.1 kHz take read as 16 kHz would play at the wrong speed, and nothing would parse. */
  private fun resample(pcm: ByteArray, fromRate: Int, toRate: Int): ByteArray {
    if (fromRate == toRate || fromRate <= 0) return pcm
    val inputFrames = pcm.size / BYTES_PER_SAMPLE
    if (inputFrames == 0) return pcm
    val outputFrames = (inputFrames.toLong() * toRate / fromRate).toInt()
    val out = ByteArray(outputFrames * BYTES_PER_SAMPLE)

    for (frame in 0 until outputFrames) {
      val position = frame.toDouble() * fromRate / toRate
      val index = position.toInt().coerceIn(0, inputFrames - 1)
      val next = (index + 1).coerceAtMost(inputFrames - 1)
      val fraction = position - index
      val a = readSample(pcm, index)
      val b = readSample(pcm, next)
      val value = (a + (b - a) * fraction).toInt().toShort()
      out[frame * BYTES_PER_SAMPLE] = (value.toInt() and 0xFF).toByte()
      out[frame * BYTES_PER_SAMPLE + 1] = ((value.toInt() shr 8) and 0xFF).toByte()
    }
    return out
  }

  private fun readSample(pcm: ByteArray, index: Int): Int {
    val offset = index * BYTES_PER_SAMPLE
    if (offset + 1 >= pcm.size) return 0
    return ((pcm[offset + 1].toInt() shl 8) or (pcm[offset].toInt() and 0xFF)).toShort().toInt()
  }
}
