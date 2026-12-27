import { addDays, type Day } from "./dates";
import type { WasteKind } from "./notices";

const WORDS: [WasteKind, RegExp][] = [
  ["yellow", /gelb|wertstoff|leichtverpackung|verpackung|lvp/i],
  ["paper", /papier|pappe|blaue tonne/i],
  ["bio", /bio|braune tonne/i],
  ["tree", /(christ|weihnachts|tannen)b(aum|äum)/i],
  [
    "rest",
    /rest(müll|muell|abfall|tonne|stoff)|hausmüll|hausmuell|graue tonne|schwarze tonne/i,
  ],
];

export const kindsOf = (summary: string): WasteKind[] =>
  WORDS.filter(([, words]) => words.test(summary)).map(([kind]) => kind);

const toDay = (value: string): Day =>
  `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;

/** Repeated events: municipal calendars only use simple weekly rules, if any. */
function repeat(start: Day, rule: string | undefined): Day[] | null {
  if (!rule) return [start];
  const part = (name: string) =>
    new RegExp(`(?:^|;)${name}=([^;]+)`).exec(rule)?.[1];
  if (part("FREQ") !== "WEEKLY" || (part("BYDAY") ?? "").includes(","))
    return null;
  const step = 7 * Number(part("INTERVAL") ?? 1);
  const count = Number(part("COUNT") ?? 60);
  const until = part("UNTIL");
  const end = until ? toDay(until) : addDays(start, 370);
  const days: Day[] = [];
  for (let i = 0; i < count && step > 0; i++) {
    const day = addDays(start, i * step);
    if (day > end) break;
    days.push(day);
  }
  return days;
}

export type WasteImport = {
  dates: { kind: WasteKind; date: Day }[];
  /** Titles of events that could not be used */
  skipped: string[];
};

/** Reads the collection calendar that municipalities offer as an .ics file. */
export function readWasteCalendar(text: string): WasteImport {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const found = new Map<string, { kind: WasteKind; date: Day }>();
  const skipped = new Set<string>();
  let event: Record<string, string> | null = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") event = {};
    else if (line === "END:VEVENT" && event) {
      const summary = (event.SUMMARY ?? "").replace(/\\([,;\\])/g, "$1");
      const kinds = kindsOf(summary);
      const start = /^\d{8}/.test(event.DTSTART ?? "")
        ? toDay(event.DTSTART!)
        : null;
      const days = start && repeat(start, event.RRULE);
      if (!days || kinds.length === 0) skipped.add(summary || "Ohne Titel");
      else
        for (const date of days)
          for (const kind of kinds) found.set(`${date}${kind}`, { kind, date });
      event = null;
    } else if (event) {
      const match = /^([A-Z-]+)(?:;[^:]*)?:(.*)$/.exec(line);
      if (match) event[match[1]!] ??= match[2]!.trim();
    }
  }
  return {
    dates: [...found.values()].sort((a, b) => a.date.localeCompare(b.date)),
    skipped: [...skipped],
  };
}
