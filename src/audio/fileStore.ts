import * as FileSystem from 'expo-file-system';

import type { ManifestStore } from './types';

/**
 * Manifests on disk, one file per recording session.
 *
 * Written to a temporary name and renamed into place, so a crash mid-write cannot leave a
 * half-written manifest that recovery would reject as corrupt and treat as "nothing recorded".
 */
export function createFileStore(directory: string): ManifestStore {
  const pathFor = (sessionId: string) => `${directory}${sessionId}.json`;

  return {
    async write(contractId, contents) {
      const target = pathFor(contractId);
      const temporary = `${target}.tmp`;
      await FileSystem.writeAsStringAsync(temporary, contents);
      await FileSystem.moveAsync({ from: temporary, to: target });
    },

    async read(sessionId) {
      const target = pathFor(sessionId);
      const info = await FileSystem.getInfoAsync(target);
      if (!info.exists) return null;
      return FileSystem.readAsStringAsync(target);
    },
  };
}
