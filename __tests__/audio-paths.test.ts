import { toFilesystemPath } from '../src/audio/paths';

/**
 * The recogniser opens a file; the app stores URIs. One conversion, tested once.
 *
 * Measured on the Pixel: handing the bridge a `file://` URI produced
 * "Platform transcription failed: No such file: s-mxi1oq89/recording-....m4a" - a path that was neither
 * absolute nor decoded, for a recording that existed.
 */
describe('toFilesystemPath', () => {
  it('strips the file scheme', () => {
    expect(toFilesystemPath('file:///data/user/0/app/files/Audio/a.m4a')).toBe(
      '/data/user/0/app/files/Audio/a.m4a',
    );
  });

  it('decodes percent-encoded names', () => {
    expect(toFilesystemPath('file:///data/user/0/app/files/my%20note.m4a')).toBe(
      '/data/user/0/app/files/my note.m4a',
    );
  });

  it('leaves a plain path alone', () => {
    expect(toFilesystemPath('/data/user/0/app/files/a.m4a')).toBe('/data/user/0/app/files/a.m4a');
    expect(toFilesystemPath('s-abc/recording-1.m4a')).toBe('s-abc/recording-1.m4a');
  });

  it('does not throw on a malformed escape', () => {
    expect(toFilesystemPath('file:///data/100%zz.m4a')).toBe('/data/100%zz.m4a');
  });
});
