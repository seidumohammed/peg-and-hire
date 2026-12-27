/**
 * The server sends and reads the time on the shop's own clock, such as
 * "2027-01-04T09:00:00", without a zone. These functions never convert it, so
 * a computer set to another time zone shows the same hours as the shop.
 */

const DAY = 86_400_000;
const at = (local: string) => new Date(`${local.length === 10 ? `${local}T00:00` : local}Z`);
const format = (options: Intl.DateTimeFormatOptions) => {
  const tool = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...options });
  return (local: string) => tool.format(at(local));
};

export const showWeekday = format({ weekday: 'short' });
export const showDayNumber = format({ day: 'numeric' });
export const showMonth = format({ month: 'short' });
export const showDay = format({ weekday: 'short', day: 'numeric', month: 'short' });
export const showLongDay = format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const showTime = format({ hour: 'numeric', minute: '2-digit' });
export const showMoment = format({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const showFullMoment = format({
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

export const dayOf = (local: string) => local.slice(0, 10);
export const toInput = (local: string) => local.slice(0, 16);
export const addDays = (day: string, days: number) => new Date(at(day).getTime() + days * DAY).toISOString().slice(0, 10);

/** How many days after the start of `day`, such as 1.5 for noon the next day. */
export const daysAfter = (day: string, local: string) => (at(local).getTime() - at(day).getTime()) / DAY;

/** The time now on the clock of the shop, for a form. */
export function shopNow(timeZone: string, now = new Date()): string {
  // Swedish dates are written the way the server writes them.
  return now.toLocaleString('sv-SE', { timeZone }).replace(' ', 'T');
}

/** From the next full hour today, or 9 in the morning on another day, until 17:00 on the last day. */
export function suggestTimes(now: string, first?: string, last?: string): { startsAt: string; endsAt: string } {
  const today = dayOf(now);
  const nextHour = `${String(Math.min(Number(now.slice(11, 13)) + 1, 23)).padStart(2, '0')}:00`;
  const startDay = first && first > today ? first : today;
  const startsAt = `${startDay}T${startDay === today && nextHour > '09:00' ? nextHour : '09:00'}`;
  let endDay = last && last > startDay ? last : first ? startDay : addDays(startDay, 1);
  if (`${endDay}T17:00` <= startsAt) endDay = addDays(endDay, 1);
  return { startsAt, endsAt: `${endDay}T17:00` };
}
