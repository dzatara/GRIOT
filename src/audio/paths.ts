/**
 * URI to filesystem path.
 *
 * The manifest stores `<sessionId>/<file>` and the file store rebuilds a `file://` URI from it, because
 * that is what playback and sharing want. The native recogniser opens a `java.io.File`, which wants a
 * path - and a URI handed to it fails with "No such file" naming a file that plainly exists. The
 * difference is three characters and an hour of confusion, so it is converted in one named place.
 */
export function toFilesystemPath(uriOrPath: string): string {
  if (!uriOrPath.startsWith('file://')) return uriOrPath;

  const withoutScheme = uriOrPath.slice('file://'.length);
  // Percent-encoded names (a space in a recording's file name, for instance) must be decoded or the
  // path points at a file the OS has never heard of.
  try {
    return decodeURIComponent(withoutScheme);
  } catch {
    return withoutScheme;
  }
}
