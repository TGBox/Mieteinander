import { addDays, type Day } from "./dates";
import { type RentItem, shareOf } from "./money";

export type Payment = {
  id: string;
  title: string;
  amount: number;
  first_due: Day;
  /** Months between two due days. 0 means the payment happens once. */
  every: number;
  remind_days: number;
  /** Empty means everyone. */
  people: string[];
  /** The rent, whose amounts differ from person to person. See withRent(). */
  rent?: boolean;
  amounts?: Record<string, number>;
};
export type Mark = { payment: string; user: string; due: Day };

/** Open payments stay visible for this long after their due day. */
export const GRACE_DAYS = 31;

/** Adds months and stays inside the target month, so 31 January is followed by 28 February. */
export function addMonths(day: Day, count: number): Day {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + count + 1, 0));
  last.setUTCDate(Math.min(d, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

export function dueDays(
  payment: Pick<Payment, "first_due" | "every">,
  from: Day,
  to: Day,
): Day[] {
  const days: Day[] = [];
  for (let i = 0; i < 1200; i++) {
    const day = addMonths(payment.first_due, i * payment.every);
    if (day > to) break;
    if (day >= from) days.push(day);
    if (payment.every < 1) break;
  }
  return days;
}

/** The first due day after today */
export const nextDay = (
  payment: Pick<Payment, "first_due" | "every">,
  today: Day,
): Day =>
  dueDays(payment, addDays(today, 1), addMonths(today, payment.every + 1))[0] ??
  payment.first_due;

export const concerns = (payment: Payment, user: string): boolean =>
  payment.amounts
    ? (payment.amounts[user] ?? 0) > 0
    : payment.people.length === 0 || payment.people.includes(user);

export const amountFor = (payment: Payment, user: string): number =>
  payment.amounts ? (payment.amounts[user] ?? 0) : payment.amount;

/** Fills in what everyone pays if the payment is the rent. */
export const withRent = <T extends Payment>(
  payment: T,
  items: RentItem[],
  everyone: string[],
): T =>
  payment.rent
    ? {
        ...payment,
        amounts: Object.fromEntries(
          everyone.map((id) => [id, shareOf(id, items, everyone)]),
        ),
      }
    : payment;

/** The oldest due day this person has not ticked off yet, or null if nothing is left. */
export function nextDue(
  payment: Payment,
  user: string,
  marks: Mark[],
  today: Day,
): Day | null {
  return (
    dueDays(payment, addDays(today, -GRACE_DAYS), addDays(today, 750)).find(
      (due) =>
        !marks.some(
          (m) => m.payment === payment.id && m.user === user && m.due === due,
        ),
    ) ?? null
  );
}
