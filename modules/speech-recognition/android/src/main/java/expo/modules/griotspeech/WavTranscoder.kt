package expo.modules.griotspeech

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile

/**
 * Decodes a recorded file to 16 kHz mono 16-bit PCM in a WAV container.
 *
 * Why this exists: ML Kit's `AudioSource.fromFile` decides its audio format from the file's *extension* -
 * `raw`/`pcm` become PCM_16BIT, anything else becomes a single "compressed" constant. On the Pixel that
 * constant produced `ERROR_TYPE_NO_SPEECH_DETECTED` on a file we know contained speech (71 KB of MP4/AAC at
 * 16 kHz mono, and the recogniser emitted 40 audio-level frames before giving up).
 *
 * Decoding here means the recogniser is always handed the one format every engine on both platforms accepts,
 * whatever the recorder produced. It also means the platform's own decoder does the work, so no extra
 * dependency is added for it.
 */
object WavTranscoder {
  private const val TARGET_RATE = 16_000
  private const val BYTES_PER_SAMPLE = 2
  private const val TIMEOUT_US = 10_000L

  data class Result(val wav: File, val sourceRate: Int, val channels: Int, val samples: Int, val ms: Long)

  /**
   * Writes [target] from [source]. Returns what it found on the way, so the caller can log a decode that
   * produced no samples instead of silently handing over an empty file.
   */
  fun toFile(source: File, target: File): Result {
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
        when {
          outputIndex >= 0 -> {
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
          outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> Unit
          else -> Unit
        }
      }
    } finally {
      runCatching { codec.stop() }
      runCatching { codec.release() }
      runCatching { extractor.release() }
    }

    val pcm = decoded.toByteArray()
    val downmixed = toMono(pcm, channels)
    val resampled = resample(downmixed, sourceRate, TARGET_RATE)
    writeWav(target, resampled, TARGET_RATE)

    val samples = resampled.size / BYTES_PER_SAMPLE
    return Result(
      wav = target,
      sourceRate = sourceRate,
      channels = channels,
      samples = samples,
      ms = if (TARGET_RATE == 0) 0 else samples * 1000L / TARGET_RATE,
    )
  }

  /** Averages interleaved channels down to one: the recogniser takes mono, and picking channel 0 loses half. */
  private fun toMono(pcm: ByteArray, channels: Int): ByteArray {
    if (channels <= 1) return pcm
    val frames = pcm.size / (BYTES_PER_SAMPLE * channels)
    val out = ByteArray(frames * BYTES_PER_SAMPLE)
    var destination = 0
    for (frame in 0 until frames) {
      var total = 0
      for (channel in 0 until channels) {
        val offset = (frame * channels + channel) * BYTES_PER_SAMPLE
        val sample = ((pcm[offset + 1].toInt() shl 8) or (pcm[offset].toInt() and 0xFF)).toShort().toInt()
        total += sample
      }
      val mixed = (total / channels).toShort()
      out[destination] = (mixed.toInt() and 0xFF).toByte()
      out[destination + 1] = ((mixed.toInt() shr 8) and 0xFF).toByte()
      destination += BYTES_PER_SAMPLE
    }
    return out
  }

  /** Linear resampling. The model wants 16 kHz; a 44.1 kHz recording would otherwise be read at the wrong speed. */
  private fun resample(pcm: ByteArray, fromRate: Int, toRate: Int): ByteArray {
    if (fromRate == toRate || fromRate <= 0) return pcm
    val inputFrames = pcm.size / BYTES_PER_SAMPLE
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

  /** A canonical 44-byte WAV header, then the samples. Mono, 16-bit, little-endian. */
  private fun writeWav(file: File, pcm: ByteArray, rate: Int) {
    RandomAccessFile(file, "rw").use { out ->
      out.setLength(0)
      val dataSize = pcm.size
      val byteRate = rate * BYTES_PER_SAMPLE

      fun writeAscii(value: String) = out.write(value.toByteArray(Charsets.US_ASCII))
      fun writeIntLE(value: Int) {
        out.write(value and 0xFF)
        out.write((value shr 8) and 0xFF)
        out.write((value shr 16) and 0xFF)
        out.write((value shr 24) and 0xFF)
      }
      fun writeShortLE(value: Int) {
        out.write(value and 0xFF)
        out.write((value shr 8) and 0xFF)
      }

      writeAscii("RIFF")
      writeIntLE(36 + dataSize)
      writeAscii("WAVE")
      writeAscii("fmt ")
      writeIntLE(16)
      writeShortLE(1) // PCM
      writeShortLE(1) // mono
      writeIntLE(rate)
      writeIntLE(byteRate)
      writeShortLE(BYTES_PER_SAMPLE)
      writeShortLE(16)
      writeAscii("data")
      writeIntLE(dataSize)
      out.write(pcm)
    }
  }
}
