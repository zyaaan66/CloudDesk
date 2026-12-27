import { describe, expect, it } from 'vitest';
import {
  addBusinessMinutes,
  businessMinutesBetween,
  CalendarConfig,
  isValidTimeZone,
  zonedToUtc,
} from './business-time.js';

// Mon-Fri 08:00-17:00 in Jakarta (UTC+7, no DST) = 01:00-10:00 UTC.
const jakarta = (
  exceptions: CalendarConfig['exceptions'] = new Map(),
): CalendarConfig => ({
  timezone: 'Asia/Jakarta',
  days: new Map(
    [1, 2, 3, 4, 5, 6, 7].map((d) => [
      d,
      d <= 5
        ? { isWorkingDay: true, start: '08:00', end: '17:00' }
        : { isWorkingDay: false, start: null, end: null },
    ]),
  ),
  exceptions,
});

const utc = (s: string) => new Date(s);

describe('zonedToUtc', () => {
  it('converts Jakarta wall time to UTC', () => {
    expect(zonedToUtc(2026, 12, 14, 8 * 60, 'Asia/Jakarta').toISOString()).toBe(
      '2026-12-14T01:00:00.000Z',
    );
  });

  it('handles daylight saving time (New York)', () => {
    expect(
      zonedToUtc(2026, 1, 15, 9 * 60, 'America/New_York').toISOString(),
    ).toBe('2026-01-15T14:00:00.000Z');
    expect(
      zonedToUtc(2026, 7, 15, 9 * 60, 'America/New_York').toISOString(),
    ).toBe('2026-07-15T13:00:00.000Z');
  });
});

describe('addBusinessMinutes', () => {
  const cal = jakarta();

  it('stays within the same working day', () => {
    // Mon 2026-12-14 09:00 Jakarta = 02:00Z, +120 min = 11:00 Jakarta
    expect(
      addBusinessMinutes(cal, utc('2026-12-14T02:00:00Z'), 120).toISOString(),
    ).toBe('2026-12-14T04:00:00.000Z');
  });

  it('rolls over to the next working day', () => {
    // Mon 16:00 Jakarta (09:00Z) + 120 min: 60 min today, 60 min Tue from 08:00
    expect(
      addBusinessMinutes(cal, utc('2026-12-14T09:00:00Z'), 120).toISOString(),
    ).toBe('2026-12-15T02:00:00.000Z');
  });

  it('skips the weekend', () => {
    // Fri 2026-12-18 16:30 Jakarta (09:30Z) + 60 min -> Mon 08:30 Jakarta
    expect(
      addBusinessMinutes(cal, utc('2026-12-18T09:30:00Z'), 60).toISOString(),
    ).toBe('2026-12-21T01:30:00.000Z');
  });

  it('starts counting at opening time when created outside hours', () => {
    // Sat 2026-12-19 12:00 Jakarta + 30 min -> Mon 08:30 Jakarta
    expect(
      addBusinessMinutes(cal, utc('2026-12-19T05:00:00Z'), 30).toISOString(),
    ).toBe('2026-12-21T01:30:00.000Z');
  });

  it('skips holidays and honours special working days', () => {
    const exceptions: CalendarConfig['exceptions'] = new Map([
      ['2026-12-15', { isWorkingDay: false, start: null, end: null }], // Tue holiday
      ['2026-12-19', { isWorkingDay: true, start: '09:00', end: '12:00' }], // Sat open
    ]);
    const c = jakarta(exceptions);
    // Mon 16:30 Jakarta + 60 min: 30 min Monday, then Tue closed -> Wed 08:30
    expect(
      addBusinessMinutes(c, utc('2026-12-14T09:30:00Z'), 60).toISOString(),
    ).toBe('2026-12-16T01:30:00.000Z');
    // Fri 16:30 + 60: 30 min Fri, Sat opens 09:00 -> 09:30 Sat
    expect(
      addBusinessMinutes(c, utc('2026-12-18T09:30:00Z'), 60).toISOString(),
    ).toBe('2026-12-19T02:30:00.000Z');
  });

  it('returns the start for zero minutes and throws for a calendar without working time', () => {
    expect(
      addBusinessMinutes(cal, utc('2026-12-14T02:00:00Z'), 0).toISOString(),
    ).toBe('2026-12-14T02:00:00.000Z');
    const closed: CalendarConfig = {
      timezone: 'UTC',
      days: new Map(),
      exceptions: new Map(),
    };
    expect(() => addBusinessMinutes(closed, new Date(), 10)).toThrow();
  });
});

describe('businessMinutesBetween', () => {
  const cal = jakarta();

  it('counts only working time', () => {
    // Fri 16:00 Jakarta -> Mon 09:00 Jakarta = 60 + 60 working minutes
    expect(
      businessMinutesBetween(
        cal,
        utc('2026-12-18T09:00:00Z'),
        utc('2026-12-21T02:00:00Z'),
      ),
    ).toBe(120);
  });

  it('is zero outside working hours and for reversed ranges', () => {
    expect(
      businessMinutesBetween(
        cal,
        utc('2026-12-19T01:00:00Z'),
        utc('2026-12-20T20:00:00Z'),
      ),
    ).toBe(0);
    expect(
      businessMinutesBetween(
        cal,
        utc('2026-12-15T01:00:00Z'),
        utc('2026-12-14T01:00:00Z'),
      ),
    ).toBe(0);
  });

  it('is the inverse of addBusinessMinutes', () => {
    const start = utc('2026-12-16T03:17:00Z');
    const end = addBusinessMinutes(cal, start, 1234);
    expect(businessMinutesBetween(cal, start, end)).toBe(1234);
  });
});

describe('isValidTimeZone', () => {
  it('validates IANA names', () => {
    expect(isValidTimeZone('Asia/Jakarta')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});
