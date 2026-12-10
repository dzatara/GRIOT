/**
 * One writer at a time, per key.
 *
 * The manifest is written to `<session>.json.tmp` and then moved into place. Two writes racing on the
 * same session - the recorder persisting a rotation while recovery rewrites the same manifest - meant the
 * second one moved a temporary file the first had already consumed, and the device reported
 * `NoSuchFileException: .../s-abc.json.tmp` for a write that looks perfectly ordinary in the code.
 *
 * A queue per session is enough: different sessions are independent, and a failed write must not block
 * the next one, so the queue absorbs failures while each caller still sees its own.
 */
export type WriteQueue = <T>(key: string, task: () => Promise<T>) => Promise<T>;

export function createWriteQueue(): WriteQueue {
  const tails = new Map<string, Promise<unknown>>();

  return function run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = tails.get(key) ?? Promise.resolve();
    const queued = previous.catch(() => undefined).then(task);

    const tail: Promise<unknown> = queued.then(
      () => undefined,
      () => undefined,
    );
    tails.set(key, tail);
    void tail.then(() => {
      // Nothing is waiting behind this write: forget the key, so the map cannot grow with sessions.
      if (tails.get(key) === tail) tails.delete(key);
    });

    return queued;
  };
}
