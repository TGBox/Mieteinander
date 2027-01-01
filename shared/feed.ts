import { addDays, type Day } from "./dates";

export type FeedEntry = {
  uid: string;
  from: Day;
  until: Day;
  /** HH:MM in local time. Without it the entry takes the whole day. */
  time?: string;
  title: string;
  note?: string;
  yearly?: boolean;
};

const LINE_BYTES = 70;

const escape = (text: string) =>
  text.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
const compact = (day: Day) => day.replace(/-/g, "");
const bytes = (char: string) => {
  const code = char.codePointAt(0)!;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/** Lines may have 75 bytes at most and continue with a space. */
function fold(line: string): string {
  let result = "";
  let size = 0;
  for (const char of Array.from(line)) {
    if (size + bytes(char) > LINE_BYTES) {
      result += "\r\n ";
      size = 1;
    }
    result += char;
    size += bytes(char);
  }
  return result;
}

/** A calendar in the iCalendar format, which phones can subscribe to. */
export function toCalendar(entries: FeedEntry[], now: Date): string {
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mieteinander//WG//DE",
    "X-WR-CALNAME:Unsere WG",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const e of entries) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}@mieteinander`, `DTSTAMP:${stamp}`);
    if (e.time && e.from === e.until)
      lines.push(`DTSTART:${compact(e.from)}T${e.time.replace(":", "")}00`);
    else
      lines.push(
        `DTSTART;VALUE=DATE:${compact(e.from)}`,
        // The end is the first day that no longer belongs to it
        `DTEND;VALUE=DATE:${compact(addDays(e.until, 1))}`,
      );
    if (e.yearly)
      lines.push(
        // 29 February moves to the 28th in other years, as in the app itself
        e.from.endsWith("-02-29")
          ? "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1"
          : "RRULE:FREQ=YEARLY",
      );
    lines.push(`SUMMARY:${escape(e.title)}`);
    if (e.note) lines.push(`DESCRIPTION:${escape(e.note)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}
