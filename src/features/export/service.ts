import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';

import { dumpAll } from '../../data/repositories/backup';
import type { SqliteLike } from '../../data/migrate';
import { buildJson, buildMarkdown, buildPrintHtml } from './formats';
import { encodeBackup } from './backupFile';

/**
 * Writing the exports to files.
 *
 * This is the only file in the feature that touches the device: everything above it is pure, so the
 * content of every export is tested without a phone. The PDF is rendered by `expo-print`, which is the
 * platform's own engine — the same one Safari uses — so the layout is the browser's problem and not a
 * hand-rolled PDF writer's.
 */

export type ExportFormat = 'markdown' | 'json' | 'pdf' | 'backup';

export interface ExportResult {
  uri: string;
  bytes: number;
  format: ExportFormat;
}

const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function exportDirectory(): Directory {
  const directory = new Directory(Paths.document, 'exports');
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return directory;
}

export async function exportJournal(args: {
  db: SqliteLike;
  format: ExportFormat;
  now: number;
  title?: string;
}): Promise<ExportResult> {
  const payload = dumpAll(args.db, args.now);
  const directory = exportDirectory();
  const base = `griot-${stamp(args.now)}`;

  if (args.format === 'pdf') {
    // expo-print writes the PDF itself and returns its uri; we do not hand it a path.
    const html = buildPrintHtml(payload, args.title ?? 'GRIOT journal');
    const printed = await Print.printToFileAsync({ html, base64: false });
    return { uri: printed.uri, bytes: printed.numberOfPages ?? 0, format: 'pdf' };
  }

  const contents =
    args.format === 'backup' ? encodeBackup(payload) : args.format === 'json' ? buildJson(payload) : buildMarkdown(payload);

  const extension = args.format === 'markdown' ? 'md' : 'json';
  const file = new File(directory, `${base}-${args.format}.${extension}`);
  if (file.exists) file.delete();
  file.write(contents);

  return { uri: file.uri, bytes: contents.length, format: args.format };
}
