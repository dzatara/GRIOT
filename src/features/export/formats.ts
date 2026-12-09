import type { BackupPayload } from '../../data/repositories/backup';

/**
 * Export to the three formats the spec names: Markdown, JSON and print-ready HTML (which becomes the
 * PDF through the platform's printer).
 *
 * All three are pure functions of a dump, so they are testable without a device and cannot drift from
 * what the app actually stores: they read the same rows a backup does.
 */

interface Row {
  [key: string]: unknown;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const pad = (value: number) => String(value).padStart(2, '0');

const timeLabel = (minutes: unknown): string => {
  if (typeof minutes !== 'number') return '';
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Groups rows by their day, newest day first, which is how a person reads a journal. */
function daysWithEntries(payload: BackupPayload) {
  const entriesByDay = new Map<string, Row[]>();
  for (const entry of payload.tables.entries) {
    const key = text(entry.day_id);
    const rows = entriesByDay.get(key) ?? [];
    rows.push(entry);
    entriesByDay.set(key, rows);
  }

  const itemsByEntry = new Map<string, Row[]>();
  for (const item of payload.tables.items) {
    const key = text(item.entry_id);
    const rows = itemsByEntry.get(key) ?? [];
    rows.push(item);
    itemsByEntry.set(key, rows);
  }

  return payload.tables.days
    .map((day) => ({
      date: text(day.date),
      entries: (entriesByDay.get(text(day.id)) ?? []).sort(
        (a, b) => Number(a.created_at) - Number(b.created_at),
      ),
      itemsFor: (entryId: string) =>
        (itemsByEntry.get(entryId) ?? []).sort(
          (a, b) => Number(a.start_min ?? 99_999) - Number(b.start_min ?? 99_999),
        ),
    }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function buildMarkdown(payload: BackupPayload): string {
  const lines: string[] = ['# GRIOT journal', ''];

  for (const day of daysWithEntries(payload)) {
    lines.push(`## ${day.date}`, '');

    for (const entry of day.entries) {
      const type = text(entry.type);
      const body = text(entry.transcript) || text(entry.raw_text);
      lines.push(`### ${type}`, '');
      if (body) lines.push(body.trim(), '');

      const items = day.itemsFor(text(entry.id));
      if (items.length > 0) {
        for (const item of items) {
          const time = timeLabel(item.start_min);
          const kind = text(item.kind);
          const title = text(item.title);
          const status = text(item.status);
          const prefix = time ? `${time} ` : '';
          lines.push(`- ${prefix}**${title}** — _${kind}, ${status}_`);
        }
        lines.push('');
      }
    }
  }

  // Language is stated so a reader knows what they are looking at, and the count so a truncated file is
  // obvious without opening an editor.
  lines.push('---', '', `Entries: ${payload.counts.entries} · Items: ${payload.counts.items}`, '');
  return lines.join('\n');
}

export function buildJson(payload: BackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

/** Print-ready HTML; `expo-print` turns this into the PDF. */
export function buildPrintHtml(payload: BackupPayload, title = 'GRIOT journal'): string {
  const sections = daysWithEntries(payload)
    .map((day) => {
      const entries = day.entries
        .map((entry) => {
          const body = text(entry.transcript) || text(entry.raw_text);
          const items = day
            .itemsFor(text(entry.id))
            .map(
              (item) =>
                `<li><span class="t">${escapeHtml(timeLabel(item.start_min))}</span> ${escapeHtml(
                  text(item.title),
                )} <em>${escapeHtml(text(item.kind))}</em></li>`,
            )
            .join('');
          return `<article><h3>${escapeHtml(text(entry.type))}</h3>
            ${body ? `<p>${escapeHtml(body)}</p>` : ''}
            ${items ? `<ul>${items}</ul>` : ''}</article>`;
        })
        .join('');

      return `<section><h2>${escapeHtml(day.date)}</h2>${entries}</section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  @page { margin: 18mm; }
  body { font: 11pt/1.5 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #1c1c1e; }
  h1 { font-size: 20pt; margin: 0 0 12mm; }
  h2 { font-size: 13pt; margin: 8mm 0 3mm; color: #3e63dd; }
  h3 { font-size: 11pt; margin: 4mm 0 1mm; text-transform: uppercase; letter-spacing: .04em; color: #6b6b70; }
  p { margin: 0 0 3mm; white-space: pre-wrap; }
  ul { margin: 0 0 3mm 5mm; padding: 0; }
  li { margin: 0 0 1.2mm; }
  .t { color: #6b6b70; font-variant-numeric: tabular-nums; }
  section { page-break-inside: avoid; }
</style></head>
<body><h1>${escapeHtml(title)}</h1>${sections}</body></html>`;
}
