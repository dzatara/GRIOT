import { planNotifications, parseDeepLink, parseClock, QUIET_DEFAULT } from '../src/features/notifications/policy';

/**
 * T25, the half that is logic: the schedule and the link parser.
 *
 * The device half (a notification actually arriving on Android and opening the translucent sheet) needs a
 * build; nothing here pretends otherwise.
 */

const base = {
  enabled: true,
  morning: '08:00',
  evening: '20:00',
  quietFromMin: QUIET_DEFAULT.from,
  quietToMin: QUIET_DEFAULT.to,
  days: 3,
};

const at = (iso: string) => new Date(iso).getTime();

describe('clock parsing refuses what it cannot read', () => {
  it('accepts HH:MM and H:MM', () => {
    expect(parseClock('08:00')).toBe(480);
    expect(parseClock('7:05')).toBe(425);
  });

  it('refuses nonsense instead of guessing', () => {
    for (const bad of ['24:00', '10:70', '8', 'morning', '']) {
      expect(parseClock(bad)).toBeNull();
    }
  });
});

describe('the schedule is two a day, never more', () => {
  it('plans morning and evening for the next days', () => {
    const planned = planNotifications(at('2026-12-09T06:00:00'), base);
    expect(planned).toHaveLength(6); // 3 days × 2
    expect(planned.filter((row) => row.kind === 'morning')).toHaveLength(3);
    expect(new Date(planned[0]!.at).getHours()).toBe(8);
  });

  it('skips today when the time has already passed', () => {
    const planned = planNotifications(at('2026-12-09T09:30:00'), base);
    // Morning today is gone; evening today plus two full days remain.
    expect(planned.filter((row) => row.kind === 'morning')).toHaveLength(2);
    expect(planned.filter((row) => row.kind === 'evening')).toHaveLength(3);
  });

  it('is stable, so re-planning replaces rather than duplicates', () => {
    const first = planNotifications(at('2026-12-09T06:00:00'), base);
    const second = planNotifications(at('2026-12-09T06:00:00'), base);
    expect(second).toEqual(first);
    expect(new Set(first.map((row) => row.id)).size).toBe(first.length);
  });

  it('plans nothing when reminders are off or the times are unreadable', () => {
    expect(planNotifications(at('2026-12-09T06:00:00'), { ...base, enabled: false })).toEqual([]);
    expect(planNotifications(at('2026-12-09T06:00:00'), { ...base, morning: 'soon' })).toEqual([]);
  });

  it('drops a reminder that lands inside quiet hours', () => {
    // 21:30 → 07:00 quiet: an 06:00 morning and a 22:00 evening both fall inside it.
    const planned = planNotifications(at('2026-12-08T12:00:00'), {
      ...base,
      morning: '06:00',
      evening: '22:00',
      days: 2,
    });
    expect(planned).toEqual([]);
  });
});

describe('a deep link is untrusted input', () => {
  it('opens the check-in it names', () => {
    expect(parseDeepLink('griot://checkin?type=morning')).toEqual({
      ok: true,
      link: { screen: 'checkin', kind: 'morning' },
    });
  });

  it('accepts both kinds and rejects a third', () => {
    const morning = parseDeepLink('griot://checkin?type=morning');
    const evening = parseDeepLink('griot://checkin?type=evening');
    const other = parseDeepLink('griot://checkin?type=lunch');

    expect(morning.ok).toBe(true);
    expect(evening.ok).toBe(true);
    expect(other).toEqual({ ok: false, reason: 'kind' });
  });

  it('rejects another scheme or host', () => {
    expect(parseDeepLink('https://evil.test/checkin?type=morning')).toEqual({ ok: false, reason: 'scheme' });
    expect(parseDeepLink('griot://settings?type=morning')).toEqual({ ok: false, reason: 'host' });
    expect(parseDeepLink('not a url')).toEqual({ ok: false, reason: 'scheme' });
  });
});
