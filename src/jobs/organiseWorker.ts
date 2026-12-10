import type { ItemKind } from '../contracts/common';
import { createBasicEngine } from '../ai/organise/basicEngine';
import type { OrganiseSetup } from '../ai/organise/registry';
import type { AIEngine, OrganiseResult } from '../ai/organise/types';
import type { AiLogRepo } from '../data/repositories/aiLog';
import type { EntriesRepo } from '../data/repositories/entries';
import type { ItemsRepo, NewItem } from '../data/repositories/items';
import type { JobsRepo } from '../data/repositories/jobs';

/**
 * The organiser worker: turns queued jobs into items, and survives being offline.
 *
 * T18's acceptance is "offline entry organises after reconnect". That is a specific behaviour and it
 * is implemented deliberately: **while offline the queue is not touched at all** — no attempt is
 * consumed, no backoff clock starts. Burning retries against a radio that is switched off would leave
 * a user who recorded on a plane with a permanently failed entry the moment they land.
 *
 * The failure rule from the spec is here too: max 3 attempts with 1, 5 and 30 minute backoff. Only
 * when those are exhausted does the transcript become a single note, so a retry that eventually
 * succeeds cannot leave a duplicate note sitting next to the real items.
 */

export const BACKOFF_MS = [60_000, 300_000, 1_800_000] as const;
export const MAX_ATTEMPTS = BACKOFF_MS.length;

export interface OrganiseWorkerOptions {
  jobs: JobsRepo;
  entries: EntriesRepo;
  items: ItemsRepo;
  aiLog: AiLogRepo;
  chain: OrganiseSetup['chain'];
  /** Used directly when the daily cloud allowance is spent. */
  basic?: AIEngine;
  /** The radio, not the internet: what matters is whether a request could leave the device. */
  isOnline: () => boolean;
  now: () => number;
  locale?: 'en' | 'fr';
  timezone?: string;
  /** Cloud calls allowed per UTC day. The proxy enforces its own cap; this one avoids the request. */
  cloudCapPerDay?: number;
  /**
   * T23's rule, enforced where it can actually hold: given what the entry *looks like* to the local
   * engine, may a remote engine see it? Returning false means the cloud is never called — not called
   * and then discarded, never called at all.
   */
  mayUseRemote?: (localKinds: ItemKind[]) => boolean;
  limit?: number;
}

export interface RunReport {
  offline: boolean;
  processed: number;
  organised: number;
  rescheduled: number;
  abandoned: number;
}

const startOfUtcDay = (ms: number) => Math.floor(ms / 86_400_000) * 86_400_000;

/** Organise items carry more than the items table has columns for; the rest travels as JSON. */
function toNewItem(item: OrganiseResult['items'][number]): NewItem {
  const extra = {
    amount: item.amount,
    currency: item.currency,
    tags: item.tags,
    source_span: item.source_span,
  };
  return {
    kind: item.kind,
    title: item.title,
    startMin: item.start,
    durationMin: item.duration_min,
    confidence: item.confidence,
    data: JSON.stringify(extra),
  };
}

export async function runOrganiseJobs(options: OrganiseWorkerOptions): Promise<RunReport> {
  const report: RunReport = { offline: false, processed: 0, organised: 0, rescheduled: 0, abandoned: 0 };

  // Nothing is attempted, counted or delayed while there is no connection.
  if (!options.isOnline()) return { ...report, offline: true };

  const now = options.now();
  const basic = options.basic ?? createBasicEngine();
  const cap = options.cloudCapPerDay ?? 2;
  const allowanceSpent = options.aiLog.countSince(startOfUtcDay(now)) >= cap;

  for (const job of options.jobs.due(now, options.limit ?? 5)) {
    const entry = options.entries.byId(job.entryId);

    if (!entry || !entry.transcript || entry.transcript.trim().length === 0) {
      // Nothing to organise. Keep the job out of the retry loop rather than failing three times.
      options.jobs.fail(job.id, { error: 'no transcript', now });
      report.abandoned += 1;
      continue;
    }

    options.jobs.markRunning(job.id, now);
    report.processed += 1;

    const input = {
      text: entry.transcript,
      kind: entry.type === 'evening' ? ('evening' as const) : entry.type === 'morning' ? ('morning' as const) : ('note' as const),
      locale: options.locale ?? ('en' as const),
      timezone: options.timezone ?? 'Africa/Accra',
      todayISO: new Date(now).toISOString().slice(0, 10),
    };

    // What the rules engine sees decides whether a remote engine may see the text at all. Excluded
    // kinds are checked here, before the request, because a transcript that has been sent cannot be
    // unsent.
    const preview = await basic.organise(input);
    const localKinds = [...new Set(preview.items.map((item) => item.kind))];
    const permitted = options.mayUseRemote ? options.mayUseRemote(localKinds) : true;

    const useCloud = !allowanceSpent && permitted;
    let result: OrganiseResult;

    if (useCloud) {
      const outcome = await options.chain.organise(input);
      result = outcome.result;

      // Every remote *attempt* is logged, not just the winner. A cloud call that failed still left the
      // device, and the activity screen is the record of what left — logging only successes would
      // under-report exactly the case a privacy-conscious user cares about.
      for (const attempt of outcome.attempts) {
        if (attempt.engine === 'basic') continue;
        options.aiLog.record({ entryId: entry.id, provider: attempt.engine, charsSent: input.text.length, at: now });
      }
    } else {
      result = preview;
    }

    if (!result.degraded && result.items.length > 0) {
      options.items.insertMany(entry.id, entry.dayId, result.items.map(toNewItem));
      options.entries.setStatus(entry.id, 'organised');
      options.jobs.complete(job.id, now);
      report.organised += 1;
      continue;
    }

    const attempts = job.attempts + 1;

    if (attempts >= MAX_ATTEMPTS) {
      // Out of retries: the transcript survives as one note, so the entry is never empty.
      options.items.insertMany(entry.id, entry.dayId, [
        {
          kind: 'note',
          title: entry.transcript.slice(0, 200),
          confidence: 1,
          data: JSON.stringify({ fallback: true, reason: 'organise-failed' }),
        },
      ]);
      options.entries.setStatus(entry.id, 'organised');
      options.jobs.fail(job.id, { error: 'gave up after 3 attempts', now, attempts });
      report.abandoned += 1;
      continue;
    }

    options.jobs.reschedule(job.id, {
      attempts,
      nextAttemptAt: now + BACKOFF_MS[attempts - 1]!,
      error: result.degraded ? 'engine degraded' : 'no items extracted',
      now,
    });
    report.rescheduled += 1;
  }

  return report;
}
