import { describe, expect, it } from 'vitest';
import { addDays, daysAfter, shopNow, showTime, suggestTimes } from './time';

describe('time', () => {
  it('shows the hour of the shop, whatever this computer is set to', () => {
    expect(showTime('2027-07-04T09:00:00')).toMatch(/^0?9:00/);
    const moment = new Date('2027-01-04T23:30:00Z');
    expect(shopNow('Europe/London', moment)).toBe('2027-01-04T23:30:00');
    expect(shopNow('Australia/Sydney', moment)).toBe('2027-01-05T10:30:00');
  });

  it('counts days across months and clock changes', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2027-03-28', -1)).toBe('2027-03-27');
    expect(daysAfter('2027-03-27', '2027-03-29T12:00:00')).toBe(2.5);
  });

  it('suggests times that make sense', () => {
    const now = '2027-01-04T14:20:00';
    expect(suggestTimes(now)).toEqual({ startsAt: '2027-01-04T15:00', endsAt: '2027-01-05T17:00' });
    expect(suggestTimes(now, '2027-01-08', '2027-01-10')).toEqual({ startsAt: '2027-01-08T09:00', endsAt: '2027-01-10T17:00' });
    expect(suggestTimes(now, '2027-01-08', '2027-01-08')).toEqual({ startsAt: '2027-01-08T09:00', endsAt: '2027-01-08T17:00' });
    // Late in the day there is no time left today.
    expect(suggestTimes('2027-01-04T18:10:00', '2027-01-04', '2027-01-04').endsAt).toBe('2027-01-05T17:00');
    expect(suggestTimes('2027-01-04T23:50:00').startsAt).toBe('2027-01-04T23:00');
  });
});
