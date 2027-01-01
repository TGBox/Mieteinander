import { birthdayIn } from "./calendar";
import { addDays, type Day } from "./dates";
import type { FeedEntry } from "./feed";
import { clockOf, GATHERINGS, type GatheringKind, sayTime } from "./gatherings";
import { wasteLabel } from "./notices";

type Rec<T> = T & { id: string };
type Titled = { title: string };

/** Everything in the household that has a date, as the app and the server both store it */
export type Dated = {
  users: Rec<{ name: string; birthday: Day | "" }>[];
  chores: Rec<Titled>[];
  runs: Rec<{ chore: string; week: Day; assignee: string }>[];
  absences: Rec<{ user: string; from: Day; until: Day | "" }>[];
  tasks: Rec<Titled & { assignee: string; due_on: Day | ""; done: boolean }>[];
  routines: Rec<Titled & { assignee: string; next_on: Day }>[];
  events: Rec<
    Titled & {
      kind: keyof typeof EVENTS;
      from: Day;
      until: Day;
      time: string;
      note: string;
      created_by: string;
    }
  >[];
  gatherings: Rec<
    Titled & { kind: GatheringKind; day: Day | ""; time: string; note: string }
  >[];
  mail: Rec<{
    user: string;
    state: string;
    day: Day | "";
    time_from: string;
    time_until: string;
  }>[];
  waste: Rec<{ kind: string; date: Day }>[];
  landlordNews: Rec<Titled & { day: Day | "" }>[];
  documents: Rec<Titled & { deadline: Day | "" }>[];
  contracts: Rec<Titled & { holders: string[]; cancel_by: Day | "" }>[];
  moves: Rec<{ name: string; kind: string; day: Day }>[];
  candidates: Rec<{ name: string; day: Day | ""; time: string }>[];
  meals: Rec<Titled & { day: Day; cook: string; eaters: string[] }>[];
};

export const EVENTS = {
  visit: "Besuch",
  party: "Feier",
  quiet: "Ruhezeit",
  other: "Termin",
} as const;

export type AgendaEntry = {
  id: string;
  kind: keyof Dated;
  from: Day;
  /** Empty means until further notice */
  until: Day | "";
  /** HH:MM, only if it is exact */
  time?: string;
  title: string;
  info: string;
  yearly?: boolean;
};

const joined = (parts: (string | false)[]) => parts.filter(Boolean).join(" · ");

export function deliveryTime(mail: {
  time_from: string;
  time_until: string;
}): string {
  const { time_from, time_until } = mail;
  if (time_from && time_until) return `${time_from} bis ${time_until} Uhr`;
  if (time_from) return `ab ${time_from} Uhr`;
  return time_until ? `bis ${time_until} Uhr` : "";
}

/**
 * What concerns this person or everyone. The calendar in the app and the one on
 * the phone both come from here, so that they always show the same.
 */
export function agendaOf(wg: Dated, me: string): AgendaEntry[] {
  const name = (id: string) =>
    wg.users.find((u) => u.id === id)?.name ?? "Unbekannt";
  const mine = (person: string) => !person || person === me;
  const entries: AgendaEntry[] = [];
  const on = (
    kind: keyof Dated,
    id: string,
    day: Day | "",
    title: string,
    info = "",
    time = "",
  ) => {
    if (day)
      entries.push({ id, kind, from: day, until: day, time, title, info });
  };

  for (const e of wg.events)
    entries.push({
      id: e.id,
      kind: "events",
      from: e.from,
      until: e.until,
      time: e.time,
      title: e.title,
      info: joined([
        EVENTS[e.kind],
        e.time && `${e.time} Uhr`,
        name(e.created_by),
        e.note,
      ]),
    });
  for (const a of wg.absences)
    entries.push({
      id: a.id,
      kind: "absences",
      from: a.from,
      until: a.until,
      title: `${name(a.user)} ist weg`,
      info: a.until ? "" : "bis auf Weiteres",
    });
  for (const r of wg.runs)
    if (r.assignee === me)
      entries.push({
        id: r.id,
        kind: "runs",
        from: r.week,
        until: addDays(r.week, 6),
        title: `Putzdienst: ${wg.chores.find((c) => c.id === r.chore)?.title ?? "Unbekannt"}`,
        info: "",
      });
  for (const g of wg.gatherings)
    on(
      "gatherings",
      g.id,
      g.day,
      g.title,
      joined([GATHERINGS[g.kind], sayTime(g.time), g.note]),
      clockOf(g.time),
    );
  for (const m of wg.mail)
    if (m.state === "expected")
      on("mail", m.id, m.day, `Paket für ${name(m.user)}`, deliveryTime(m));
  for (const w of wg.waste)
    on("waste", w.id, w.date, `${wasteLabel(w.kind)} wird abgeholt`);
  for (const t of wg.tasks)
    if (!t.done && t.assignee === me)
      on("tasks", t.id, t.due_on, t.title, "Aufgabe");
  for (const r of wg.routines)
    if (mine(r.assignee))
      on("routines", r.id, r.next_on, r.title, "Regelmäßige Aufgabe");
  for (const n of wg.landlordNews)
    on("landlordNews", n.id, n.day, n.title, "vom Vermieter");
  for (const d of wg.documents)
    on("documents", d.id, d.deadline, `Frist: ${d.title}`);
  for (const c of wg.contracts)
    if (c.holders.length === 0 || c.holders.includes(me))
      on("contracts", c.id, c.cancel_by, `${c.title} kündigen`, "Frist");
  for (const m of wg.moves)
    on(
      "moves",
      m.id,
      m.day,
      `${m.name} zieht ${m.kind === "in" ? "ein" : "aus"}`,
    );
  // Contact details stay in the app, because phones may pass their calendar on
  for (const c of wg.candidates)
    on(
      "candidates",
      c.id,
      c.day,
      `Besichtigung mit ${c.name}`,
      sayTime(c.time),
      clockOf(c.time),
    );
  for (const m of wg.meals)
    if (m.cook === me || m.eaters.includes(me))
      on("meals", m.id, m.day, `Essen: ${m.title}`, `${name(m.cook)} kocht`);
  for (const u of wg.users)
    if (u.birthday)
      entries.push({
        id: u.id,
        kind: "users",
        from: u.birthday,
        until: u.birthday,
        title: `${u.name} hat Geburtstag`,
        info: "",
        yearly: true,
      });
  return entries;
}

/** The entries of a calendar page, with birthdays on the day of that year */
export function entriesBetween(
  entries: AgendaEntry[],
  first: Day,
  last: Day,
): AgendaEntry[] {
  return entries
    .flatMap((e) =>
      e.yearly
        ? // A page can show days of two years
          [...new Set([first, last].map((d) => birthdayIn(e.from, d)))].map(
            (day) => ({ ...e, from: day, until: day }),
          )
        : [e],
    )
    .filter((e) => e.from <= last && (e.until === "" || e.until >= first))
    .sort((a, b) => a.from.localeCompare(b.from));
}

/** Phones need an end. It moves on whenever they fetch the calendar again. */
const OPEN_DAYS = 365;

export const toFeed = (
  entries: AgendaEntry[],
  since: Day,
  today: Day,
): FeedEntry[] =>
  entries
    .filter((e) => e.yearly || e.until === "" || e.until >= since)
    .map(({ id, from, until, time, title, info, yearly }) => ({
      uid: id,
      from,
      until: until || addDays(from > today ? from : today, OPEN_DAYS),
      time,
      title,
      note: info,
      yearly,
    }));
