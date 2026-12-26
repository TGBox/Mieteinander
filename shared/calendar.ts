import { addDays, type Day, mondayOf } from "./dates";
import { addMonths } from "./payments";

export const firstOfMonth = (day: Day): Day => `${day.slice(0, 7)}-01`;

/** All days of the calendar page, from Monday to Sunday, including days of other months. */
export function monthPage(first: Day): Day[] {
  const end = addDays(mondayOf(addDays(addMonths(first, 1), -1)), 6);
  const days: Day[] = [];
  for (let day = mondayOf(first); day <= end; day = addDays(day, 1))
    days.push(day);
  return days;
}

/** The birthday in the year of the given day. 29 February moves to the 28th in other years. */
export function birthdayIn(birthday: Day, day: Day): Day {
  const years = Number(day.slice(0, 4)) - Number(birthday.slice(0, 4));
  return addMonths(birthday, years * 12);
}
