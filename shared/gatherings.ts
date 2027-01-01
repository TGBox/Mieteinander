import { addDays, type Day } from "./dates";
import { addMonths } from "./payments";

export const GATHERINGS = {
  cleaning: "Großputz",
  meeting: "WG-Treffen",
  activity: "Aktivität",
} as const;
export type GatheringKind = keyof typeof GATHERINGS;

/** The next one of a series is announced this many days ahead, so everyone can vote. */
export const ANNOUNCE_DAYS = 21;

/** "19:00" becomes "um 19:00 Uhr", while "abends" stays as it is. */
export const sayTime = (time: string): string =>
  /^\d{1,2}:\d{2}$/.test(time) ? `um ${time} Uhr` : time;

/** "9:00" becomes "09:00". Empty if it is not exact enough for a calendar. */
export const clockOf = (time: string): string =>
  /^([01]?\d|2[0-3]):[0-5]\d$/.test(time) ? time.padStart(5, "0") : "";

const weekdayOf = (day: Day) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** Months later on the same weekday, skipping dates that have already passed. */
export function nextInSeries(day: Day, months: number, today: Day): Day {
  for (let count = 1; ; count++) {
    const next = addMonths(day, months * count);
    const ahead = (weekdayOf(day) - weekdayOf(next) + 7) % 7;
    const same = addDays(next, ahead > 3 ? ahead - 7 : ahead);
    if (same >= today) return same;
  }
}
