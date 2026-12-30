/** Amounts are whole cents everywhere. */
export function formatEuro(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  const euros = String(Math.floor(abs / 100)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ".",
  );
  const rest = abs % 100;
  return `${cents < 0 ? "-" : ""}${euros},${rest < 10 ? "0" : ""}${rest} €`;
}

/** Reads "12", "12,5", "1.234,50" and "12.50". Returns null for anything else. */
export function parseEuro(text: string): number | null {
  const clean = text.replace(/[\s€]/g, "");
  const match =
    /^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(clean) ??
    /^(-?)(\d+)\.(\d{1,2})$/.exec(clean);
  if (!match) return null;
  const euros = Number(match[2]!.replace(/\./g, ""));
  const cents = Number((match[3] ?? "").padEnd(2, "0"));
  return (match[1] ? -1 : 1) * (euros * 100 + cents);
}

export type RentItem = {
  amount: number;
  /** Empty means everyone */
  people: string[];
  /** Cents by person. Without it everyone in "people" pays the same. */
  shares?: Record<string, number> | null;
};

export const hasShares = (item: Pick<RentItem, "shares">): boolean =>
  Object.keys(item.shares ?? {}).length > 0;

/** What one person pays. Leftover cents go to the first ones, so nothing gets lost. */
export function shareOf(
  person: string,
  items: RentItem[],
  everyone: string[],
): number {
  return items.reduce((sum, item) => {
    if (hasShares(item)) return sum + (item.shares![person] ?? 0);
    const people = item.people.length > 0 ? item.people : everyone;
    const index = people.indexOf(person);
    if (index < 0) return sum;
    const extra = index < item.amount % people.length ? 1 : 0;
    return sum + Math.floor(item.amount / people.length) + extra;
  }, 0);
}
