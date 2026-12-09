import { Directory, File, Paths } from 'expo-file-system';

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
export function createFileStore(subdirectory = 'audio'): ManifestStore {
  const root = new Directory(Paths.document, subdirectory);

  const ensureRoot = () => {
    if (!root.exists) root.create({ intermediates: true, idempotent: true });
  };

  const target = (sessionId: string) => new File(root, `${sessionId}.json`);

  return {
    async write(sessionId, contents) {
      ensureRoot();
      const temporary = new File(root, `${sessionId}.json.tmp`);
      // write() creates the file itself; calling create() first makes it a collision, not a
      // safety net. A stale temp from a previous crash is the only thing to clear.
      if (temporary.exists) temporary.delete();
      temporary.write(contents);

      const destination = target(sessionId);
      if (destination.exists) destination.delete();
      temporary.move(destination);
    },

    async read(sessionId) {
      const file = target(sessionId);
      if (!file.exists) return null;
      return file.text();
    },
  };
}
