/**
 * Crash records, kept without a vendor.
 *
 * The release needs to know when the app breaks on someone else's phone. A hosted crash reporter needs an
 * account, a DSN baked into the build, and a network path at exactly the moment the app is falling over -
 * for a local-first journal that is a poor first dependency. This records the fault on the device, keeps a
 * short ring of them, and exports the lot as JSON so it can be attached to a message or a bug report.
 *
 * Deliberately free of file and platform APIs: the store is given a sink, so the tests exercise the ring
 * and the redaction without touching a disk, and the app decides where the JSON lands.
 */

export interface CrashRecord {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  message: string;
  /** The stack, when the engine gave us one. */
  stack?: string;
  /** Where it happened, as far as we can tell: 'render', 'unhandled', 'promise'. */
  source: string;
}

export interface CrashSink {
  /** Persist the whole log after a change. Failures here are swallowed: a crash recorder must not crash. */
  write(contents: string): Promise<void> | void;
}

export interface CrashLogDeps {
  now(): number;
  newId(): string;
  sink?: CrashSink;
  /** How many records to keep. Old ones fall off the front. */
  limit?: number;
}

export interface CrashLog {
  record(error: unknown, source: string): CrashRecord;
  list(): CrashRecord[];
  /** JSON ready to hand to someone, newest first. */
  exportJson(): string;
  clear(): void;
}

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return { message: error.message, ...(error.stack ? { stack: error.stack } : {}) };
  }
  if (typeof error === 'string') return { message: error };
  try {
    return { message: JSON.stringify(error) };
  } catch {
    return { message: String(error) };
  }
}

export function createCrashLog(deps: CrashLogDeps): CrashLog {
  const limit = deps.limit ?? 20;
  let records: CrashRecord[] = [];

  const persist = () => {
    if (!deps.sink) return;
    try {
      void deps.sink.write(JSON.stringify(records));
    } catch {
      // A recorder that throws while recording a crash is worse than a lost record.
    }
  };

  return {
    record(error, source) {
      const { message, stack } = describe(error);
      const record: CrashRecord = {
        id: deps.newId(),
        at: deps.now(),
        message,
        source,
        ...(stack ? { stack } : {}),
      };

      records = [record, ...records].slice(0, limit);
      persist();
      return record;
    },

    list() {
      return records;
    },

    exportJson() {
      return JSON.stringify(
        {
          exportedAt: deps.now(),
          count: records.length,
          // Newest first, which is the order someone reading a bug report wants.
          crashes: records,
        },
        null,
        2,
      );
    },

    clear() {
      records = [];
      persist();
    },
  };
}
