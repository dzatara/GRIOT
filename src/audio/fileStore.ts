import { Directory, File, Paths } from 'expo-file-system';

import { createWriteQueue } from './serialize';
import type { ManifestStore } from './types';

/**
 * Manifests on disk, one file per recording session.
 *
 * SDK 58's `expo-file-system` exposes the File/Directory API; the old `writeAsStringAsync`
 * functions are legacy shims that throw at runtime, so this uses the classes directly.
 *
 * Writes go to a temporary name and are moved into place, so a crash mid-write cannot leave a
 * half-written manifest that recovery would have to reject as corrupt.
 */
/**
 * One queue for the whole module, not one per store.
 *
 * The earlier version created the queue inside the factory, which looked safe and was not: the recorder
 * builds a store and so does the recovery path, giving two queues that cannot see each other. The Pixel
 * then reported `NoSuchFileException: s-….json.tmp` - the same bug the queue was added to fix.
 */
const manifestQueue = createWriteQueue();

export function createFileStore(subdirectory = 'audio'): ManifestStore {
  const root = new Directory(Paths.document, subdirectory);

  /** Segments live under <root>/<sessionId>/, so a session can be deleted as a unit. */
  const sessionDirectory = (sessionId: string) => new Directory(root, sessionId);

  const ensureRoot = () => {
    if (!root.exists) root.create({ intermediates: true, idempotent: true });
  };

  const target = (sessionId: string) => new File(root, `${sessionId}.json`);
  // One manifest write at a time per session, across every store built from this module.
  const queue = manifestQueue;

  return {
    write(sessionId, contents) {
      return queue(sessionId, async () => {
        ensureRoot();
        const temporary = new File(root, `${sessionId}.json.tmp`);
        // write() creates the file itself; calling create() first makes it a collision, not a
        // safety net. A stale temp from a previous crash is the only thing to clear.
        if (temporary.exists) temporary.delete();
        temporary.write(contents);

        const destination = target(sessionId);
        if (destination.exists) destination.delete();
        // The temp file can still vanish under us (an eviction, or the same session written by another
        // component). Landing the content is what matters; a missing temp is only fatal if nothing landed.
        try {
          temporary.move(destination);
          return;
        } catch {
          if (destination.exists) return;
        }

        // On this device `move` rejects often enough to matter - the Pixel left closed manifests behind
        // as .json.tmp - so the content is written straight to the destination instead. It is a hair less
        // atomic, and the reader already validates the JSON, so a torn file is rejected rather than
        // trusted. Losing the manifest is the worse failure by far.
        destination.write(contents);
        if (temporary.exists) temporary.delete();
      });
    },

    async read(sessionId) {
      const file = target(sessionId);
      if (!file.exists) return null;
      return file.text();
    },

    async adopt(sessionId, sourceUri, fileName) {
      const directory = sessionDirectory(sessionId);
      if (!directory.exists) directory.create({ intermediates: true, idempotent: true });

      const stored = new File(directory, fileName);
      if (stored.exists) stored.delete();

      const source = new File(sourceUri);
      source.move(stored);
      return `${sessionId}/${fileName}`;
    },

    async resetSession(sessionId) {
      // A fixed session id lets recovery find a crashed run; the cost is inheritance. Clearing is
      // therefore part of starting, and it lives here so the UI never touches storage itself.
      const directory = sessionDirectory(sessionId);
      if (directory.exists) {
        for (const entry of directory.list()) entry.delete();
        directory.delete();
      }
      const manifest = target(sessionId);
      if (manifest.exists) manifest.delete();
    },

    async readBase64(sessionId, storedPath) {
      return new File(root, storedPath).base64();
    },

    resolve(sessionId, storedPath) {
      // The manifest holds "<sessionId>/<file>"; rebuild the absolute URI from the audio root.
      return new File(root, storedPath).uri;
    },
  };
}
