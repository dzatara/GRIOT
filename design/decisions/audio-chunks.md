# D8 — Audio is recorded in chunks, not one file

**Decided:** T12. **Applies to:** recorder service, entry playback, recovery on launch.

## The problem

The obvious implementation is one recording per check-in: press record, write `entry.m4a`, press
stop. It is also the worst one to lose. A crash, a battery pull or an OS kill at minute 19 of a
20-minute thought leaves a file that most players cannot open and no record that anything was said.

## The decision

A session is a sequence of files ("chunks"), each `chunkMs` long (default 30 s), plus a manifest:

```
session-<id>.json          manifest: version, sessionId, createdAt, closed, segments[]
seg-0000.m4a               one closed chunk
seg-0001.m4a
```

Rules, each of which exists because of a specific failure:

1. **The manifest is written before audio exists**, with `closed: false`. A crash during the first
   chunk therefore leaves a session the recovery path can see, instead of an orphaned file.
2. **The manifest is rewritten after each chunk closes**, never during. The index can lag reality
   by one open chunk; it can never name a file that is not complete.
3. **`closed: true` only on a clean stop.** A manifest found open at launch *is* the crash
   signal — there is no separate flag to get out of sync.
4. **Recovery adopts only what the manifest names.** Loose files are not adopted: a half-written
   chunk is indistinguishable from a corrupt one, and a player must never be pointed at it. The
   cost is at most the last 30 seconds, and it is a known cost rather than a random one.
5. **A manifest that does not parse is an error, not an empty session.** Treating corruption as
   "nothing recorded" is how audio disappears with nobody noticing.
6. **Chunk file names are bare names.** Absolute paths are rejected by the parser, so a restored
   backup cannot point into another device's container. This is the same rule as `entry_media`.
7. **Start latency is measured, not assumed.** `ChunkedRecorder.startLatencyMs` covers permission,
   prepare and start. The 0.5 s acceptance gate in the guide is a device measurement, so it is
   recorded from the device run rather than inferred from tests.

## Consequences

- Playback has to play a *sequence*, not a file. That is T-EntryDetail work, and it is why the
  manifest exists as a first-class object rather than a folder convention.
- Speech-to-text (T13) can start on the first closed chunk while the user is still talking, which
  is the reason 30 s was chosen over 5 minutes.
- The 30 s default is a token, not a magic number, so a device that stops chunks slowly can be
  tuned without a code change.
- Audio remains unencrypted at rest, exactly like the database — F-01 still governs it — and the
  recordings live in the app's own directory, never in shared storage.
