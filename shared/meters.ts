import type { Day } from "./dates";

export type Reading = { value: number; day: Day };
export type Usage = { from: Day; until: Day; used: number; perDay: number };

/** Understands 1234, 1234,5 and 1.234,5. Returns null for anything else. */
export function parseReading(text: string): number | null {
  const clean = text.trim().replace(/\s/g, "");
  const plain = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : clean;
  return /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : null;
}

/** Consumption between readings, newest first. A lower value means the meter was replaced. */
export function usage(readings: Reading[]): Usage[] {
  const sorted = [...readings].sort((a, b) => a.day.localeCompare(b.day));
  const result: Usage[] = [];
  sorted.forEach((next, i) => {
    const last = sorted[i - 1];
    if (!last || next.value < last.value) return;
    const days = (Date.parse(next.day) - Date.parse(last.day)) / 86_400_000;
    if (days <= 0) return;
    const used = next.value - last.value;
    result.unshift({
      from: last.day,
      until: next.day,
      used,
      perDay: used / days,
    });
  });
  return result;
}
