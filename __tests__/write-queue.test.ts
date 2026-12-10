import { createWriteQueue } from '../src/audio/serialize';

/**
 * Two writes to the same manifest must not race.
 *
 * Measured on the Pixel: `FileSystemFile.move` rejected with `NoSuchFileException: .../s-abc.json.tmp`
 * because two persists for one session overlapped - the first had already moved the temp file. The
 * recorder retried nothing, so the session's manifest stayed behind while the audio moved on.
 */
describe('createWriteQueue', () => {
  it('runs writes to one key in order, never overlapping', async () => {
    const run = createWriteQueue();
    const events: string[] = [];

    const first = run('s1', async () => {
      events.push('a:start');
      await new Promise((resolve) => setTimeout(resolve, 20));
      events.push('a:end');
    });
    const second = run('s1', async () => {
      events.push('b:start');
      events.push('b:end');
    });

    await Promise.all([first, second]);
    expect(events).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
  });

  it('lets a failed write fail alone, without blocking the one behind it', async () => {
    const run = createWriteQueue();
    const failed = run('s1', async () => {
      throw new Error('disk is full');
    });
    const next = run('s1', async () => 'saved');

    await expect(failed).rejects.toThrow('disk is full');
    await expect(next).resolves.toBe('saved');
  });

  it('does not serialise different sessions', async () => {
    const run = createWriteQueue();
    const order: string[] = [];

    await Promise.all([
      run('s1', async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        order.push('s1');
      }),
      run('s2', async () => {
        order.push('s2');
      }),
    ]);

    // s2 finished while s1 was still working: proof the keys are independent.
    expect(order).toEqual(['s2', 's1']);
  });
});
