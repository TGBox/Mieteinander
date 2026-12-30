import { addDays, type Day, mondayOf } from "./dates";
import { sayTime } from "./gatherings";
import { formatEuro } from "./money";
import { type Kind, wasteLabel } from "./notices";
import {
  amountFor,
  concerns,
  dueDays,
  GRACE_DAYS,
  type Mark,
  type Payment,
} from "./payments";

export type Notice = {
  user: string;
  kind: Kind;
  /** The server sends the same key to the same person only once. */
  key: string;
  title: string;
  body: string;
  link: string;
};

export type ReminderInput = {
  today: Day;
  hour: number;
  people: { id: string; hour: number }[];
  waste: { kind: string; date: Day }[];
  payments: Payment[];
  marks: Mark[];
  tasks: { id: string; title: string; assignee: string; due_on: Day | "" }[];
  /** Regular tasks that are due. Without an assignee they concern everyone. */
  routines: { id: string; title: string; assignee: string; next_on: Day }[];
  /** Everything that starts tomorrow */
  events: { id: string; title: string; time: string; link: string }[];
  /** Documents and contracts with a deadline that has not passed. Without people it concerns everyone. */
  deadlines: {
    id: string;
    title: string;
    day: Day;
    remind_days: number;
    people: string[];
    link: string;
  }[];
  /** Things that should be back by now. The borrower is reminded, or the owner if it left the household. */
  loans: { id: string; title: string; user: string; back_on: Day }[];
  /** Laundry that should be dry, with full days since then */
  laundry: { id: string; user: string; days: number }[];
  /** Open chores of the current week */
  chores: { id: string; title: string; assignee: string }[];
  /** Big cleanings without a summary, and who took part */
  reports: { id: string; title: string; day: Day; people: string[] }[];
};

/** Until this hour a collection of the same day is still worth a reminder. */
const COLLECTION_HOUR = 9;
const LATE_AFTER_DAYS = 3;
const LAUNDRY_DAYS = 3;
/** Days after a big cleaning on which its summary is asked for */
const REPORT_DAYS = [0, 2, 5];

const german = (day: Day) => {
  const [, m, d] = day.split("-");
  return `${Number(d)}.${Number(m)}.`;
};

const capital = (text: string) =>
  text.slice(0, 1).toUpperCase() + text.slice(1);

/** All reminders that apply right now. Already sent ones are included, see `key`. */
export function dueReminders(input: ReminderInput): Notice[] {
  const { today, hour } = input;
  const tomorrow = addDays(today, 1);
  const weekend = today >= addDays(mondayOf(today), 5);
  const notices: Notice[] = [];

  for (const person of input.people) {
    const add = (notice: Omit<Notice, "user">) =>
      notices.push({ user: person.id, ...notice });
    const evening = hour >= person.hour;

    for (const { kind, date } of input.waste) {
      const isTomorrow = date === tomorrow && evening;
      // Catches up in the morning if the server was off the evening before.
      const isToday = date === today && hour < COLLECTION_HOUR;
      if (!isTomorrow && !isToday) continue;
      const label = wasteLabel(kind);
      add({
        kind: `waste_${kind}` as Kind,
        key: `waste:${kind}:${date}`,
        title: `${label} rausstellen`,
        body: `${label} wird ${isToday ? "heute" : "morgen"} abgeholt.`,
        link: "infos",
      });
    }
    for (const { id, user, days } of input.laundry)
      if (user === person.id && days <= LAUNDRY_DAYS)
        add({
          kind: "laundry",
          key: `laundry:${id}:${days}`,
          title: "Wäsche abhängen",
          body: "Deine Wäsche müsste trocken sein. Mach die Leine für die anderen frei.",
          link: "reservieren",
        });
    if (!evening) continue;

    for (const {
      id,
      title,
      day,
      remind_days,
      people,
      link,
    } of input.deadlines) {
      if (people.length > 0 && !people.includes(person.id)) continue;
      if (day < today || today < addDays(day, -remind_days)) continue;
      // A second time right before it is too late
      const last = day <= tomorrow;
      add({
        kind: "deadline",
        key: `deadline:${id}:${day}:${last ? "last" : "before"}`,
        title: `Frist: ${title}`,
        body:
          day === today
            ? "Die Frist endet heute."
            : `Die Frist endet am ${german(day)}`,
        link,
      });
    }

    for (const { id, title, user, back_on } of input.loans)
      if (user === person.id)
        add({
          kind: "loan_due",
          key: `loan:${id}:${back_on}`,
          title: `${title} soll zurück`,
          body: `Vereinbart war der ${german(back_on)}`,
          link: "verleih",
        });

    for (const payment of input.payments) {
      if (!concerns(payment, person.id)) continue;
      const days = dueDays(
        payment,
        addDays(today, -GRACE_DAYS),
        addDays(today, payment.remind_days),
      );
      for (const due of days) {
        const paid = input.marks.some(
          (m) =>
            m.payment === payment.id && m.user === person.id && m.due === due,
        );
        if (paid) continue;
        const stage =
          due > today
            ? "before"
            : due > addDays(today, -LATE_AFTER_DAYS)
              ? "due"
              : "late";
        const own = amountFor(payment, person.id);
        const amount = own ? `${formatEuro(own)}, ` : "";
        add({
          kind: "payment",
          key: `payment:${payment.id}:${due}:${stage}`,
          title:
            stage === "late"
              ? `${payment.title} ist noch offen`
              : `${payment.title} bezahlen`,
          body: `${amount}fällig ${due === today ? "heute" : `am ${german(due)}`}`,
          link: "miete",
        });
      }
    }

    for (const event of input.events)
      add({
        kind: "event_soon",
        key: `soon:${event.id}:${tomorrow}`,
        title: `Morgen: ${event.title}`,
        body: capital(sayTime(event.time)),
        link: event.link,
      });

    for (const task of input.tasks)
      if (task.assignee === person.id && task.due_on === tomorrow)
        add({
          kind: "task_due",
          key: `task:${task.id}:${task.due_on}`,
          title: task.title,
          body: "Diese Aufgabe ist morgen fällig.",
          link: "aufgaben",
        });

    for (const { id, title, assignee, next_on } of input.routines)
      if (next_on <= today && (assignee === "" || assignee === person.id)) {
        const late = next_on <= addDays(today, -LATE_AFTER_DAYS);
        add({
          kind: "task_due",
          key: `routine:${id}:${next_on}:${late ? "late" : "due"}`,
          title: late ? `${title} ist noch offen` : `${title} ist wieder dran`,
          body: assignee ? "" : "Wer hat Zeit?",
          link: "aufgaben",
        });
      }

    for (const { id, title, day, people } of input.reports) {
      const asked = REPORT_DAYS.filter((days) => addDays(day, days) <= today);
      if (asked.length === 0 || !people.includes(person.id)) continue;
      add({
        kind: "cleaning_report",
        key: `report:${id}:${asked.at(-1)}`,
        title: `Zusammenfassung fehlt: ${title}`,
        body: "Schreibt kurz auf, was ihr geschafft habt, am besten mit Bildern.",
        link: "treffen",
      });
    }

    if (weekend)
      for (const chore of input.chores)
        if (chore.assignee === person.id)
          add({
            kind: "chore",
            key: `chore:${chore.id}`,
            title: `${chore.title} putzen`,
            body: "Dein Putzdienst ist noch bis Sonntagabend offen.",
            link: "heute",
          });
  }
  return notices;
}
