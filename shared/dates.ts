/** Days are stored and compared as YYYY-MM-DD everywhere. */
export type Day = string;

const DAY_MS = 86_400_000;
const toMs = (day: Day) => Date.parse(`${day}T00:00:00Z`);

export function addDays(day: Day, count: number): Day {
  return new Date(toMs(day) + count * DAY_MS).toISOString().slice(0, 10);
}

export function mondayOf(day: Day): Day {
  const weekday = (new Date(toMs(day)).getUTCDay() + 6) % 7;
  return addDays(day, -weekday);
}

export function weeksBetween(from: Day, to: Day): number {
  return Math.round((toMs(to) - toMs(from)) / (7 * DAY_MS));
}

/** Today's date in the time zone of the device. */
export function localToday(now: Date = new Date()): Day {
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
