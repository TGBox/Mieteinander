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

export type RentItem = { amount: number; people: string[] };

/** What one person pays. An item without people is split between everyone. */
export function shareOf(
  person: string,
  items: RentItem[],
  everyone: string[],
): number {
  return items.reduce((sum, item) => {
    const people = item.people.length > 0 ? item.people : everyone;
    return people.includes(person) ? sum + item.amount / people.length : sum;
  }, 0);
}
