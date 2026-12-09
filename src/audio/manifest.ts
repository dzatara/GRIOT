import type { RecorderManifest, RecorderSegment } from './types';

/**
 * Manifests are the index of what survived. They are written *after* a segment closes, so a crash
 * at any moment leaves every completed chunk indexed and nothing indexed that is not on disk.
 *
 * Parsing is deliberately unforgiving: an unreadable manifest must not be silently treated as
 * "no recordings", because that is how audio gets deleted with no error to show for it.
 */

export function emptyManifest(sessionId: string, createdAt: number): RecorderManifest {
  return { version: 1, sessionId, createdAt, closed: false, segments: [] };
}

export function withSegment(manifest: RecorderManifest, segment: RecorderSegment): RecorderManifest {
  return { ...manifest, segments: [...manifest.segments, segment] };
}

export function closedManifest(manifest: RecorderManifest): RecorderManifest {
  return { ...manifest, closed: true };
}

export function serialize(manifest: RecorderManifest): string {
  return JSON.stringify(manifest, null, 2);
}

export type ParseResult =
  | { ok: true; manifest: RecorderManifest }
  | { ok: false; reason: 'malformed' | 'unsupported-version' | 'invalid-segment' };

function isSegment(value: unknown): value is RecorderSegment {
  if (!value || typeof value !== 'object') return false;
  const segment = value as Partial<RecorderSegment>;
  return (
    typeof segment.index === 'number' &&
    Number.isInteger(segment.index) &&
    segment.index >= 0 &&
    typeof segment.file === 'string' &&
    segment.file.length > 0 &&
    // Absolute paths are refused: a restored backup must never point into another container.
    !segment.file.startsWith('/') &&
    !/^[a-zA-Z]+:/.test(segment.file) &&
    typeof segment.startedAt === 'number' &&
    typeof segment.durationMs === 'number' &&
    segment.durationMs >= 0 &&
    typeof segment.bytes === 'number' &&
    segment.bytes >= 0
  );
}

export function parse(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'malformed' };
  }

  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'malformed' };
  const candidate = raw as Partial<RecorderManifest>;

  if (candidate.version !== 1) return { ok: false, reason: 'unsupported-version' };
  if (typeof candidate.sessionId !== 'string' || candidate.sessionId.length === 0) {
    return { ok: false, reason: 'malformed' };
  }
  if (typeof candidate.createdAt !== 'number' || typeof candidate.closed !== 'boolean') {
    return { ok: false, reason: 'malformed' };
  }
  if (!Array.isArray(candidate.segments)) return { ok: false, reason: 'malformed' };
  if (!candidate.segments.every(isSegment)) return { ok: false, reason: 'invalid-segment' };

  return { ok: true, manifest: candidate as RecorderManifest };
}
