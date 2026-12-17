import { Share } from 'react-native';

import type { EntryRecord, ItemRecord } from '../../data/records';

/**
 * One entry, as text a person can send.
 *
 * The detail screen offers "Export", and an export that does nothing is the same lie as a dead button. The
 * journal's own backup service (docs, `features/export`) writes the whole archive; this is the smaller,
 * more useful thing from one entry: its words and what was derived from them, handed to the share sheet.
 *
 * Text rather than a file: a tester or a friend can paste it into a message, and nothing leaves the phone
 * unless they choose a destination.
 */
export function entryToText(entry: EntryRecord, items: readonly ItemRecord[], title: string): string {
  const lines: string[] = [];
  const when = new Date(entry.createdAt);
  const stamp = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(
    when.getDate(),
  ).padStart(2, '0')} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;

  lines.push(`${title} — ${stamp}`);
  lines.push('');
  lines.push((entry.transcript ?? entry.rawText ?? '').trim());

  if (items.length > 0) {
    lines.push('');
    for (const item of items) {
      const time =
        item.startMin === null
          ? ''
          : `${String(Math.floor(item.startMin / 60)).padStart(2, '0')}:${String(item.startMin % 60).padStart(2, '0')} `;
      lines.push(`· ${time}${item.title} [${item.kind}, ${item.status}]`);
    }
  }

  return lines.join('\n').trim();
}

export async function shareEntry(text: string): Promise<void> {
  try {
    await Share.share({ message: text });
  } catch {
    // A dismissed share sheet throws on Android; choosing not to send is not a failure.
  }
}
