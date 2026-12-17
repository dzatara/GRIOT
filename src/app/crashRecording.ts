import { File, Paths } from 'expo-file-system';

import { createCrashLog, parseCrashLog } from '../features/diagnostics/crashLog';

/**
 * The app's one crash log, and the hooks that feed it.
 *
 * Kept outside React so a fault during boot - before any provider exists - still lands somewhere. The sink
 * writes to the document directory next to the journal, so the record survives a restart and can be
 * exported from Settings without a network.
 */

const CRASH_FILE = 'crash-log.json';

export const crashLog = createCrashLog({
  now: () => Date.now(),
  newId: () => `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  limit: 20,
  sink: {
    write(contents) {
      try {
        const file = new File(Paths.document, CRASH_FILE);
        if (file.exists) file.delete();
        file.write(contents);
      } catch {
        // Deliberately silent: the recorder existing to survive failures must not create one.
      }
    },
  },
});

/**
 * The JSON a person can attach to a message.
 *
 * Deliberately a function rather than a UI concern: the Settings action and any future upload path both
 * want the same string, and neither should reimplement it.
 */
export function exportCrashJson(): string {
  return crashLog.exportJson();
}

/**
 * The file is read asynchronously, so the log starts empty and is seeded a tick later. A crash in that
 * window is recorded first and the merge keeps both, ordered by time.
 */
void (async () => {
  try {
    const file = new File(Paths.document, CRASH_FILE);
    if (!file.exists) return;
    crashLog.restore(parseCrashLog(await file.text()));
  } catch {
    // An unreadable log is not worth a crash; the next record will rewrite the file.
  }
})();

interface ErrorUtilsLike {
  getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
}

/**
 * Records faults that never reach a component tree: promise rejections, native bridge errors, timer
 * callbacks. React's boundary cannot see those, and they are the ones that surface as a red box on a phone
 * with no trace afterwards.
 *
 * Installed once. The previous handler is still called, so the development red box keeps working.
 */
export function installCrashHandler(): void {
  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!errorUtils?.setGlobalHandler) return;

  const previous = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error, isFatal) => {
    crashLog.record(error, isFatal ? 'unhandled:fatal' : 'unhandled');
    previous?.(error, isFatal);
  });
}
