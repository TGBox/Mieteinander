import type { Day } from "./dates";

export const EVENT_KINDS = [
  { kind: "party", label: "Partys & Feste" },
  { kind: "music", label: "Musik" },
  { kind: "stage", label: "Bühne" },
  { kind: "market", label: "Märkte" },
  { kind: "art", label: "Ausstellungen" },
  { kind: "other", label: "Sonstiges" },
] as const;
export type EventKind = (typeof EVENT_KINDS)[number]["kind"];

export type CityEvent = {
  id: string;
  day: Day;
  time: string;
  title: string;
  info: string;
  place: string;
  kind: EventKind;
  url: string;
};

const WORDS: [EventKind, RegExp][] = [
  ["party", /party|club|disco|feste/i],
  ["music", /musik|konzert/i],
  ["stage", /bühne|theater|kabarett|comedy/i],
  ["market", /märkte|messen/i],
  ["art", /ausstellung/i],
];
const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  amp: "&",
};
const MAX_INFO = 200;

/** The text of the first such element, without markup */
function text(xml: string, tag: string): string {
  const found = new RegExp(`<${tag}(?: [^>]*)?>([\\s\\S]*?)</${tag}>`).exec(
    xml,
  );
  return (found?.[1] ?? "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(+code))
    .replace(/&([a-z]+);/g, (all, name: string) => ENTITIES[name] ?? all)
    .replace(/\s+/g, " ")
    .trim();
}

/** The feed writes the first days of January with the year before. */
function dayOf(xml: string, today: Day): Day {
  const [year, month, day] = ["jahr", "monat", "tag"].map((t) => text(xml, t));
  const written = `${year}-${month}-${day}`;
  const isJanuary = today.slice(5, 7) === "12" && month === "01";
  return isJanuary && year === today.slice(0, 4)
    ? `${Number(year) + 1}-${month}-${day}`
    : written;
}

/** Reads the event feed of the city of Ulm. Only what is still to come, in order. */
export function toEvents(xml: string, today: Day): CityEvent[] {
  return xml
    .split("<item ")
    .slice(1)
    .map((item) => {
      const place = /<staette>[\s\S]*?<\/staette>/.exec(item)?.[0] ?? "";
      const url = text(item, "link");
      const info = text(item, "beschreibung");
      const category = text(item, "category");
      const time = text(item, "uhrzeit");
      return {
        id: `${/^id="(\w+)"/.exec(item)?.[1] ?? url}-${dayOf(item, today)}`,
        day: dayOf(item, today),
        time: /^\d\d:\d\d$/.test(time) && time !== "00:00" ? time : "",
        title: text(item, "title"),
        info: info.length > MAX_INFO ? `${info.slice(0, MAX_INFO)} …` : info,
        place: [text(place, "bezeichnung"), text(place, "ort")]
          .filter(Boolean)
          .join(", "),
        kind: WORDS.find(([, words]) => words.test(category))?.[0] ?? "other",
        url: /^https:\/\//.test(url) ? url : "",
      };
    })
    .filter((e) => /^\d{4}-\d\d-\d\d$/.test(e.day) && e.day >= today && e.title)
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
}
