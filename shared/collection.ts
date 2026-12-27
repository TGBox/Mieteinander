import type { Day } from "./dates";
import { kindsOf } from "./ics";
import type { WasteKind } from "./notices";
import { plain } from "./search";

/** What the server found out about the collection dates of our address */
export type WasteState = {
  state: "ok" | "elsewhere" | "street" | "number";
  /** The last day the provider has announced */
  until: Day | "";
};
/** The AWIDO service uses this shape for places, streets and house numbers. */
export type Choice = { key: string; value: string };

/** Makes "Musterstraße", "Muster Str." and "musterstrasse" the same */
export const streetKey = (name: string): string =>
  plain(name)
    .replace(/[^a-z0-9]/g, "")
    .replace(/strasse$/, "str");

export const isUlm = (city: string): boolean =>
  /^ulm(?![a-z])/.test(plain(city).trim());

/** Whether a label such as "70-146, gerade Hsnr." or "3+4" covers the number */
function covers(label: string, number: number): boolean {
  const odd = number % 2 === 1;
  if (/ungerade/i.test(label) ? !odd : /gerade/i.test(label) && odd)
    return false;
  return (label.match(/\d+(\s*-\s*\d+)?/g) ?? []).some((part) => {
    const [from, to = from] = part.split("-").map(Number);
    return number >= from! && number <= to!;
  });
}

/** Long streets are split into parts. Returns null rather than guess the wrong one. */
export function partOfStreet(
  parts: Choice[],
  houseNumber: string,
): string | null {
  if (parts.length === 1) return parts[0]!.key;
  const number = parseInt(houseNumber, 10);
  const fitting = parts.filter((p) => covers(p.value, number));
  return fitting.length === 1 ? fitting[0]!.key : null;
}

type Answer = {
  fracts: { snm: string; nm: string; son: boolean }[];
  calendar: { dt: string; fr: string[] | null }[];
};

/** Only the bins of the household. Events and collections by clubs are marked with "son". */
export function toWasteDates(answer: Answer): { kind: WasteKind; date: Day }[] {
  const kinds = new Map(
    answer.fracts.filter((f) => !f.son).map((f) => [f.snm, kindsOf(f.nm)]),
  );
  const found = new Map<string, { kind: WasteKind; date: Day }>();
  for (const { dt, fr } of answer.calendar)
    for (const kind of (fr ?? []).flatMap((name) => kinds.get(name) ?? [])) {
      const date = `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}`;
      found.set(date + kind, { kind, date });
    }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date));
}
