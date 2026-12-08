# Decision D4 — media attachments are MVP

Owner decision, 8 December: entries carry photos in the MVP, not in V1.1.
Consequence for every layer that touches the schema, storage, backup and export.

## What ships in the MVP

- One `entry_media` table, many rows per entry. Photos only at launch; the `kind`
  column exists so video does not need a migration later.
- Capture from camera or library, plus the existing voice path. Photo capture never
  replaces the text or voice path — every entry stays creatable without a camera.
- One thumbnail per photo, rendered in the entries grid and the day view.
- Photos are excluded from anything the AI sees. Only text is ever sent to the
  organiser; media is never uploaded, which keeps the privacy copy honest.

## Schema (T06)

```sql
CREATE TABLE entry_media (
  id             TEXT PRIMARY KEY,
  entry_id       TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('image','video')),
  rel_path       TEXT NOT NULL,          -- relative to the media root, never absolute
  thumb_rel_path TEXT NOT NULL,
  width          INTEGER NOT NULL,
  height         INTEGER NOT NULL,
  bytes          INTEGER NOT NULL,
  captured_at    INTEGER NOT NULL,
  sort_index     INTEGER NOT NULL DEFAULT 0,
  exif_stripped  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_entry_media_entry ON entry_media(entry_id, sort_index);
```

Rules that come with it:

1. **EXIF is stripped before the file is written**, not after. GPS coordinates must never
   reach the database or disk in the first place — stripping later leaves them in any
   crash dump or pre-strip temp file. `expo-image-manipulator` re-encodes without metadata.
2. **Thumbnails are 512px on the longest edge, JPEG q70.** The grid never decodes a
   full-resolution photo; a 4 MB image decoded per card is how the archive becomes slow.
3. **Paths are relative** to the app's media root so a restored backup works on a device
   with a different container path.
4. **Deleting an entry cascades** to its media rows, and the orphan sweep at startup
   deletes files with no surviving row.

## Backup and export (T21, T22)

- The local archive now includes images: a year of daily photos runs to hundreds of MB. Backup
  shows the size before it starts and refuses silently-large uploads without a confirm.
- Export to a folder writes `entry.md` plus an `attachments/` directory, with relative links.
  PDF export embeds downscaled images (max 1600px) so a year does not produce a 400MB PDF.
- Photos stay in the encrypted container. They are never written to a world-readable cache
  directory, which rules out the default expo image cache path.

## What this does not include

Mood boards, image annotation, receipt OCR and photo-based search belong to the Creative and
Business Ledger modules. The `kind` column and the table shape are all they need later.
