import type { Day } from "./dates";
import { addMonths } from "./payments";

/** The last months including the current one as YYYY-MM, oldest first */
export const lastMonths = (today: Day, count: number): string[] =>
  Array.from({ length: count }, (_, i) =>
    addMonths(`${today.slice(0, 7)}-01`, i + 1 - count).slice(0, 7),
  );

/** Adds up values with the same key, largest first. */
export function sumBy<T>(
  list: T[],
  key: (item: T) => string,
  value: (item: T) => number,
): { key: string; sum: number }[] {
  const sums = new Map<string, number>();
  for (const item of list)
    sums.set(key(item), (sums.get(key(item)) ?? 0) + value(item));
  return [...sums]
    .map(([k, sum]) => ({ key: k, sum }))
    .sort((a, b) => b.sum - a.sum);
}

type Run = { week: Day; assignee: string; done: boolean };

/** Weeks with cleaning duty in a row that were finished. The current week only counts once it is done. */
export function streak(runs: Run[], user: string, currentWeek: Day): number {
  const mine = runs.filter((r) => r.assignee === user && r.week <= currentWeek);
  const weeks = [...new Set(mine.map((r) => r.week))].sort().reverse();
  let count = 0;
  for (const week of weeks) {
    if (mine.every((r) => r.week !== week || r.done)) count++;
    else if (week !== currentWeek) break;
  }
  return count;
}
