import type { MediaRecord, MediaRepo } from '../../data/repositories/media';

/**
 * Attaching a photo to an entry.
 *
 * The picker, the image pipeline and the file store arrive as ports: this file decides the order and what
 * counts as success, and the native pieces stay behind an interface that a test can replace. That is the same
 * shape as the recorder and the transcriber, for the same reason — the rule "never record a photo you did not
 * store" is worth testing without a camera.
 *
 * Order is deliberate:
 *
 * 1. **Re-encode first.** ImageManipulator writes a new file from pixels, which drops EXIF — including the GPS
 *    coordinates of wherever the person was standing. The database records `exif_stripped` as true only
 *    because the file it points at was produced this way.
 * 2. **Store, then name.** The row is written after the files exist, so a row can never point at nothing.
 * 3. **A failed store writes no row.** A photo that could not be saved is reported, not half-recorded.
 */

/** What the image pipeline hands back: a file in the cache, already re-encoded. */
export interface ProcessedImage {
  uri: string;
  width: number;
  height: number;
  bytes: number;
}

export interface AttachPorts {
  /** Opens the library and returns what was processed, or null when the person backed out. */
  pickImage: (source: 'library' | 'camera') => Promise<ProcessedImage | null>;
  /** Copies a processed file into the app's own storage and returns its path relative to the document root. */
  storeImage: (entryId: string, processed: ProcessedImage) => Promise<{ relPath: string; thumbRelPath: string }>;
  media: MediaRepo;
  now: () => number;
}

export type AttachResult =
  | { ok: true; record: MediaRecord }
  | { ok: false; reason: 'cancelled' }
  | { ok: false; reason: 'failed'; message: string };

export async function attachPhoto(
  entryId: string,
  source: 'library' | 'camera',
  ports: AttachPorts,
): Promise<AttachResult> {
  let processed: ProcessedImage | null;
  try {
    processed = await ports.pickImage(source);
  } catch (error) {
    return { ok: false, reason: 'failed', message: error instanceof Error ? error.message : 'picker failed' };
  }

  // Backing out of the picker is not a failure and must not produce an error message.
  if (!processed) return { ok: false, reason: 'cancelled' };

  try {
    const stored = await ports.storeImage(entryId, processed);
    const record = ports.media.add(entryId, {
      kind: 'image',
      relPath: stored.relPath,
      thumbRelPath: stored.thumbRelPath,
      width: processed.width,
      height: processed.height,
      bytes: processed.bytes,
      capturedAt: ports.now(),
      // True because the file was produced by the image pipeline, not copied from the camera roll.
      exifStripped: true,
    });
    return { ok: true, record };
  } catch (error) {
    return { ok: false, reason: 'failed', message: error instanceof Error ? error.message : 'store failed' };
  }
}
