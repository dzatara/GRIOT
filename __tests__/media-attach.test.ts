import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createMediaRepo } from '../src/data/repositories/media';
import { attachPhoto, type AttachPorts, type ProcessedImage } from '../src/features/media/attachPhoto';

/**
 * Photos on an entry: the store, the table, and the order between them.
 *
 * The rule under test is the one that cannot be checked by looking: a row is written only after the files
 * exist, and backing out of the picker is not an error.
 */
function harness() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  let counter = 0;
  const deps = { now: () => 1_700_000_000_000 + counter, newId: () => `m${++counter}` };
  const media = createMediaRepo(db, deps);

  // One entry to hang photos on: the foreign key is real, so this is not optional.
  const days = db.prepare('INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)');
  days.run('d1', '2026-12-26', deps.now());
  db.prepare('INSERT INTO entries (id, day_id, type, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    'e1',
    'd1',
    'quick',
    'recorded',
    deps.now(),
    deps.now(),
  );

  return { db, media, deps };
}

const processed: ProcessedImage = { uri: 'file:///cache/shadow.jpg', width: 1200, height: 1600, bytes: 240_000 };

function ports(media: ReturnType<typeof createMediaRepo>, overrides: Partial<AttachPorts> = {}): AttachPorts {
  return {
    pickImage: async () => processed,
    storeImage: async () => ({ relPath: 'media/e1/m1.jpg', thumbRelPath: 'media/e1/m1-thumb.jpg' }),
    media,
    now: () => 1_700_000_000_000,
    ...overrides,
  };
}

describe('the media repository', () => {
  it('stores photos in the order they were added, with relative paths', () => {
    const { media } = harness();
    media.add('e1', {
      kind: 'image',
      relPath: 'media/e1/a.jpg',
      thumbRelPath: 'media/e1/a-thumb.jpg',
      width: 100,
      height: 200,
      bytes: 10,
      exifStripped: true,
    });
    media.add('e1', {
      kind: 'image',
      relPath: 'media/e1/b.jpg',
      thumbRelPath: 'media/e1/b-thumb.jpg',
      width: 100,
      height: 200,
      bytes: 10,
      exifStripped: true,
    });

    const rows = media.listByEntry('e1');
    expect(rows.map((row) => row.sortIndex)).toEqual([0, 1]);
    expect(rows[1]!.relPath).toBe('media/e1/b.jpg');
    expect(media.countByEntry('e1')).toBe(2);
  });

  it('refuses an absolute path, which would stop working when the sandbox moves', () => {
    const { media } = harness();
    expect(() =>
      media.add('e1', {
        kind: 'image',
        relPath: '/data/user/0/x/a.jpg',
        thumbRelPath: 'media/e1/a-thumb.jpg',
        width: 1,
        height: 1,
        bytes: 1,
        exifStripped: true,
      }),
    ).toThrow(/relative/);
  });
});

describe('attaching a photo', () => {
  it('stores the files, then writes the row', async () => {
    const { media } = harness();
    const order: string[] = [];
    const result = await attachPhoto(
      'e1',
      'library',
      ports(media, {
        storeImage: async () => {
          order.push('stored');
          return { relPath: 'media/e1/m1.jpg', thumbRelPath: 'media/e1/m1-thumb.jpg' };
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      order.push('recorded');
      expect(result.record.exifStripped).toBe(true);
      expect(result.record.relPath).toBe('media/e1/m1.jpg');
    }
    // Files first: a row pointing at nothing is the failure this ordering exists to prevent.
    expect(order).toEqual(['stored', 'recorded']);
    expect(media.countByEntry('e1')).toBe(1);
  });

  it('writes nothing when the person backs out of the picker', async () => {
    const deps = (() => {
      const db = new DatabaseSync(':memory:');
      db.exec('PRAGMA foreign_keys = ON');
      applyMigrations(db);
      return { media: { add: jest.fn(), listByEntry: () => [], countByEntry: () => 0, remove: () => {} } };
    })();

    const result = await attachPhoto('e1', 'camera', {
      pickImage: async () => null,
      storeImage: async () => ({ relPath: 'a', thumbRelPath: 'b' }),
      media: deps.media as never,
      now: () => 0,
    });

    expect(result).toEqual({ ok: false, reason: 'cancelled' });
    expect(deps.media.add).not.toHaveBeenCalled();
  });

  it('writes nothing when the store fails, and says so', async () => {
    const { media } = harness();
    const result = await attachPhoto(
      'e1',
      'library',
      ports(media, {
        storeImage: async () => {
          throw new Error('no space left');
        },
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === 'failed') expect(result.message).toMatch(/no space/);
    expect(media.countByEntry('e1')).toBe(0);
  });
});
