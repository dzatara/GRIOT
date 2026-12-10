/**
 * Notification scheduling and deep links — the parts that are logic.
 *
 * Two rules shape this file:
 *
 * 1. **The app does not nag.** A notification is a request for someone's attention; two a day is the
 *    product's promise and the ceiling here. Anything outside waking hours is dropped rather than queued.
 * 2. **A deep link is untrusted input.** A URL can arrive from another app, a web page or a stale
 *    notification. It is parsed against a closed set, and anything unrecognised opens nothing.
 */

export type CheckInKind = 'morning' | 'evening';

export interface ScheduleSettings {
  enabled: boolean;
  /** 'HH:MM', 24-hour, local time. */
  morning: string;
  evening: string;
  /** Nothing is scheduled inside these hours, in minutes from midnight. */
  quietFromMin: number;
  quietToMin: number;
  /** How many days ahead to fill. A week is enough for the OS to hold; more is state we cannot verify. */
  days?: number;
}

export interface PlannedNotification {
  /** Stable id, so re-planning replaces instead of duplicating. */
  id: string;
  kind: CheckInKind;
  /** Epoch ms in local time. */
  at: number;
}

const DAY_MS = 86_400_000;
export const QUIET_DEFAULT = { from: 21 * 60 + 30, to: 7 * 60 };

/** 'HH:MM' → minutes, or null. Accepts '7:05' and '07:05'; rejects anything else. */
export function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function inQuietHours(minuteOfDay: number, from: number, to: number): boolean {
  // A quiet window can wrap midnight, which is the normal case for "21:30 to 07:00".
  return from <= to
    ? minutesWithin(minuteOfDay, from, to)
    : minutesAtOrAfter(minuteOfDay, from) || minutesBelow(minuteOfDay, to);
}

const minutesWithin = (value: number, from: number, to: number) => value >= from && value < to;
const minutesAtOrAfter = (value: number, from: number) => value >= from;
const minutesBelow = (value: number, to: number) => value < to;

/**
 * The next few days of check-in reminders.
 *
 * Deterministic: same settings and same `now` produce the same list, so re-running it (on boot, after a
 * settings change) replaces the schedule rather than piling one on top of another — that is what the
 * stable ids are for.
 */
export function planNotifications(now: number, settings: ScheduleSettings): PlannedNotification[] {
  if (!settings.enabled) return [];

  const morningMin = parseClock(settings.morning);
  const eveningMin = parseClock(settings.evening);
  if (morningMin === null || eveningMin === null) return [];

  const days = Math.max(1, Math.min(settings.days ?? 7, 14));
  const planned: PlannedNotification[] = [];

  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  for (let offset = 0; offset < days; offset += 1) {
    for (const [kind, minute] of [['morning', morningMin], ['evening', eveningMin]] as const) {
      if (inQuietHours(minute, settings.quietFromMin, settings.quietToMin)) continue;

      const at = startOfDay.getTime() + offset * DAY_MS;
      const when = new Date(at);
      when.setMinutes(minute);
      const stamp = when.getTime();

      // Today's reminder at a time that has already passed is not a reminder.
      if (stamp <= now) continue;

      planned.push({ id: `${kind}-${new Date(stamp).toISOString().slice(0, 10)}`, kind, at: stamp });
    }
  }

  return planned;
}

export interface DeepLink {
  screen: 'checkin';
  kind: CheckInKind;
}

export type DeepLinkResult = { ok: true; link: DeepLink } | { ok: false; reason: 'scheme' | 'host' | 'kind' };

/**
 * `griot://checkin?type=morning|evening`. Everything else is refused: another scheme, another host, or a
 * type that is not one of the two check-ins. A link that opens "something" is how a journal ends up
 * showing the wrong sheet.
 */
export function parseDeepLink(url: string): DeepLinkResult {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: 'scheme' };
  }

  if (parsed.protocol !== 'griot:') return { ok: false, reason: 'scheme' };
  if (parsed.host !== 'checkin' && parsed.pathname.replace(/^\//, '') !== 'checkin') {
    return { ok: false, reason: 'host' };
  }

  const kind = parsed.searchParams.get('type');
  if (kind !== 'morning' && kind !== 'evening') return { ok: false, reason: 'kind' };

  return { ok: true, link: { screen: 'checkin', kind } };
}
