import { describe, expect, it } from "vitest";
import { birthdayIn, monthPage } from "./calendar";
import { parseReading, usage } from "./meters";
import { toCalendar } from "./feed";
import { agendaOf, type Dated, entriesBetween, toFeed } from "./agenda";
import { search } from "./search";
import { lastMonths, streak, sumBy } from "./stats";
import { readWasteCalendar } from "./ics";
import { formatEuro, parseEuro, shareOf } from "./money";
import {
  addMonths,
  dueDays,
  nextDue,
  type Payment,
  withRent,
} from "./payments";
import { clockOf, nextInSeries, sayTime } from "./gatherings";
import { dueReminders, type ReminderInput } from "./reminders";
import { toStop } from "./transit";
import { outcome } from "./votes";
import { hints, toForecast } from "./weather";
import { wifiText } from "./wifi";

const rent: Payment = {
  id: "rent",
  title: "Miete",
  amount: 45000,
  first_due: "2026-01-31",
  every: 1,
  remind_days: 3,
  people: [],
};

describe("money", () => {
  it("reads and writes German amounts", () => {
    expect(
      ["12", "12,5", "1.234,50 €", "12.50", "-3,20"].map(parseEuro),
    ).toEqual([1200, 1250, 123450, 1250, -320]);
    expect(["", "abc", "1,234", "1.2.3"].map(parseEuro)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(formatEuro(123456705)).toBe("1.234.567,05 €");
    expect(formatEuro(-5)).toBe("-0,05 €");
  });

  it("splits rent between everyone or only the people named", () => {
    const items = [
      { amount: 40000, people: [] },
      { amount: 30000, people: ["a"] },
    ];
    expect(shareOf("a", items, ["a", "b"])).toBe(50000);
    expect(shareOf("b", items, ["a", "b"])).toBe(20000);
    const all = ["a", "b", "c"];
    const thirds = all.map((p) =>
      shareOf(p, [{ amount: 100, people: [] }], all),
    );
    expect(thirds).toEqual([34, 33, 33]);
    const own = { amount: 900, people: [], shares: { a: 500, b: 400 } };
    expect(all.map((p) => shareOf(p, [own], all))).toEqual([500, 400, 0]);
  });
});

describe("payments", () => {
  it("stays on the last day of shorter months", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(dueDays(rent, "2026-02-01", "2026-04-30")).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
    expect(dueDays({ ...rent, every: 0 }, "2026-01-01", "2030-01-01")).toEqual([
      "2026-01-31",
    ]);
  });

  it("moves on once a due day is ticked off", () => {
    const mark = { payment: "rent", user: "a", due: "2026-02-28" };
    expect(nextDue(rent, "a", [], "2026-03-05")).toBe("2026-02-28");
    expect(nextDue(rent, "a", [mark], "2026-03-05")).toBe("2026-03-31");
    expect(nextDue(rent, "b", [mark], "2026-03-05")).toBe("2026-02-28");
  });
});

describe("reminders", () => {
  const input = (changes: Partial<ReminderInput>): ReminderInput => ({
    today: "2026-03-04", // Wednesday
    hour: 18,
    people: [{ id: "a", hour: 18 }],
    waste: [],
    payments: [],
    marks: [],
    tasks: [],
    events: [],
    routines: [],
    deadlines: [],
    loans: [],
    laundry: [],
    reports: [],
    chores: [],
    ...changes,
  });
  const keys = (changes: Partial<ReminderInput>) =>
    dueReminders(input(changes)).map((n) => n.key);

  it("announces bins the evening before and catches up in the morning", () => {
    const waste = [{ kind: "bio", date: "2026-03-05" }];
    expect(keys({ waste, hour: 17 })).toEqual([]);
    expect(keys({ waste })).toEqual(["waste:bio:2026-03-05"]);
    const morning = { waste, today: "2026-03-05", hour: 6 };
    expect(keys(morning)).toEqual(["waste:bio:2026-03-05"]);
    expect(dueReminders(input(morning))[0]!.body).toContain("heute");
    expect(keys({ ...morning, hour: 9 })).toEqual([]);
  });

  it("reminds of payments before, on and after the due day until paid", () => {
    const at = (today: string, marks: ReminderInput["marks"] = []) =>
      keys({ today, payments: [rent], marks });
    expect(at("2026-03-27")).toEqual(["payment:rent:2026-02-28:late"]);
    expect(at("2026-03-28")).toContain("payment:rent:2026-03-31:before");
    expect(at("2026-03-31")).toContain("payment:rent:2026-03-31:due");
    const due = ["2026-02-28", "2026-03-31"];
    const marks = due.map((d) => ({ payment: "rent", user: "a", due: d }));
    expect(at("2026-04-05", marks)).toEqual([]);
  });

  it("announces events the evening before", () => {
    const events = [
      { id: "e", title: "Fest", time: "19:00", link: "kalender" },
    ];
    expect(keys({ events, hour: 17 })).toEqual([]);
    expect(keys({ events })).toEqual(["soon:e:2026-03-05"]);
  });

  it("reminds of a deadline early and once more right before", () => {
    const at = (day: string, people: string[] = []) =>
      keys({
        deadlines: [
          {
            id: "d",
            title: "Vertrag",
            day,
            remind_days: 30,
            people,
            link: "vertraege",
          },
        ],
      });
    expect(at("2026-04-03", ["b"])).toEqual([]);
    expect(at("2026-04-03", ["a", "b"])).toHaveLength(1);
    expect(at("2026-04-04")).toEqual([]);
    expect(at("2026-04-03")).toEqual(["deadline:d:2026-04-03:before"]);
    expect(at("2026-03-05")).toEqual(["deadline:d:2026-03-05:last"]);
    expect(at("2026-03-03")).toEqual([]);
  });

  it("reminds of regular tasks when due and once more when late", () => {
    const next = (next_on: string, assignee = "a") =>
      keys({ routines: [{ id: "r", title: "Filter", assignee, next_on }] });
    expect(next("2026-03-05")).toEqual([]);
    expect(next("2026-03-04")).toEqual(["routine:r:2026-03-04:due"]);
    expect(next("2026-03-01")).toEqual(["routine:r:2026-03-01:late"]);
    expect(next("2026-03-04", "b")).toEqual([]);
  });

  it("asks everyone for their own part of the rent", () => {
    const payment = withRent(
      { ...rent, amount: 0, rent: true },
      [{ amount: 90000, people: [], shares: { a: 50000, b: 40000 } }],
      ["a", "b", "c"],
    );
    const sent = dueReminders(
      input({
        today: "2026-01-31",
        people: ["a", "b", "c"].map((id) => ({ id, hour: 18 })),
        payments: [payment],
      }),
    );
    expect(sent.map((n) => [n.user, n.body])).toEqual([
      ["a", "500,00 €, fällig heute"],
      ["b", "400,00 €, fällig heute"],
    ]);
  });

  it("asks those who cleaned for a summary, but not every day", () => {
    const after = (day: string, people = ["a"]) =>
      keys({ reports: [{ id: "g", title: "Putz", day, people }] });
    expect(after("2026-03-04")).toEqual(["report:g:0"]);
    expect(after("2026-03-01")).toEqual(["report:g:2"]);
    expect(after("2026-03-04", ["b"])).toEqual([]);
  });

  it("reminds of laundry at any hour, but not forever", () => {
    const after = (days: number) =>
      keys({ hour: 10, laundry: [{ id: "l", user: "a", days }] });
    expect(after(0)).toEqual(["laundry:l:0"]);
    expect(after(3)).toEqual(["laundry:l:3"]);
    expect(after(4)).toEqual([]);
  });

  it("only reminds the person in charge", () => {
    const tasks = [
      { id: "1", title: "Glas", assignee: "a", due_on: "2026-03-05" },
      { id: "2", title: "Post", assignee: "b", due_on: "2026-03-05" },
    ];
    const chores = [{ id: "c", title: "Bad", assignee: "a" }];
    expect(keys({ tasks, chores })).toEqual(["task:1:2026-03-05"]);
    expect(keys({ chores, today: "2026-03-07" })).toEqual(["chore:c"]);
  });
});

describe("calendar", () => {
  it("shows whole weeks around a month", () => {
    const page = monthPage("2027-01-01");
    expect([page[0], page.at(-1), page.length]).toEqual([
      "2026-12-28",
      "2027-01-31",
      35,
    ]);
    expect(monthPage("2027-02-01")).toHaveLength(28);
  });
  it("finds birthdays, also on 29 February", () => {
    expect(birthdayIn("2000-02-29", "2027-05-01")).toBe("2027-02-28");
    expect(birthdayIn("2000-02-29", "2028-05-01")).toBe("2028-02-29");
  });
});

describe("meters", () => {
  it("reads German numbers", () => {
    expect(["1234", "1234,5", "1.234,5", "1234.5"].map(parseReading)).toEqual([
      1234, 1234.5, 1234.5, 1234.5,
    ]);
    expect(["", "abc", "-3", "1,2,3"].map(parseReading)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
  it("shows the consumption and skips a replaced meter", () => {
    expect(
      usage([
        { day: "2026-02-10", value: 5 },
        { day: "2026-01-01", value: 100 },
        { day: "2026-01-11", value: 150 },
        { day: "2026-02-20", value: 25 },
      ]),
    ).toEqual([
      { from: "2026-02-10", until: "2026-02-20", used: 20, perDay: 2 },
      { from: "2026-01-01", until: "2026-01-11", used: 50, perDay: 5 },
    ]);
  });
});

describe("agenda", () => {
  const empty: Dated = {
    users: [
      { id: "a", name: "Alex", birthday: "2000-01-05" },
      { id: "k", name: "Kim", birthday: "" },
    ],
    chores: [{ id: "c", title: "Bad" }],
    runs: [],
    absences: [],
    tasks: [],
    routines: [],
    events: [],
    gatherings: [],
    mail: [],
    waste: [],
    landlordNews: [],
    documents: [],
    contracts: [],
    moves: [],
    candidates: [],
    meals: [],
  };
  it("keeps an absence without an end open in the app and on the phone", () => {
    const entries = agendaOf(
      {
        ...empty,
        absences: [{ id: "x", user: "k", from: "2026-01-10", until: "" }],
      },
      "a",
    );
    const shown = (first: string, last: string) =>
      entriesBetween(entries, first, last).filter((e) => e.id === "x").length;
    expect(shown("2030-01-01", "2030-01-31")).toBe(1);
    expect(shown("2026-01-01", "2026-01-09")).toBe(0);
    expect(
      toFeed(entries, "2026-10-01", "2026-12-01").find((e) => e.uid === "x"),
    ).toMatchObject({
      title: "Kim ist weg",
      from: "2026-01-10",
      until: "2027-12-01",
      note: "bis auf Weiteres",
    });
  });
  it("shows what concerns everyone or the person", () => {
    const due = { done: false, due_on: "2026-01-10" };
    const run = { chore: "c", week: "2026-01-05" };
    const entries = agendaOf(
      {
        ...empty,
        runs: [
          { id: "r1", assignee: "a", ...run },
          { id: "r2", assignee: "k", ...run },
        ],
        tasks: [
          { id: "t1", title: "Meins", assignee: "a", ...due },
          { id: "t2", title: "Fremdes", assignee: "k", ...due },
        ],
        contracts: [
          { id: "c1", title: "Strom", holders: [], cancel_by: "2026-01-11" },
          { id: "c2", title: "Gas", holders: ["k"], cancel_by: "2026-01-11" },
        ],
        candidates: [
          { id: "v1", name: "Toni", day: "2026-01-12", time: "9:30" },
          { id: "v2", name: "Mika", day: "", time: "" },
        ],
      },
      "a",
    );
    expect(
      entriesBetween(entries, "2026-01-01", "2026-01-31").map((e) => [
        e.from,
        e.title,
      ]),
    ).toEqual([
      ["2026-01-05", "Putzdienst: Bad"],
      ["2026-01-05", "Alex hat Geburtstag"],
      ["2026-01-10", "Meins"],
      ["2026-01-11", "Strom kündigen"],
      ["2026-01-12", "Besichtigung mit Toni"],
    ]);
    expect(entries.find((e) => e.id === "v1")).toMatchObject({
      time: "09:30",
      info: "um 9:30 Uhr",
    });
  });
});

describe("calendar feed", () => {
  const now = new Date("2026-12-26T20:00:00Z");
  const lines = (entry: object) =>
    toCalendar(
      [
        {
          uid: "a",
          from: "2026-12-31",
          until: "2026-12-31",
          title: "Fest",
          ...entry,
        },
      ],
      now,
    ).split("\r\n");
  it("ends whole days on the next day and keeps times local", () => {
    expect(lines({})).toContain("DTEND;VALUE=DATE:20270101");
    expect(lines({ time: "19:30" })).toContain("DTSTART:20261231T193000");
    expect(lines({})).toContain("DTSTAMP:20261226T200000Z");
  });
  it("keeps a birthday on 29 February in every year", () => {
    const yearly = (from: string) => lines({ from, until: from, yearly: true });
    expect(yearly("2000-02-29")).toContain(
      "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1",
    );
    expect(yearly("2000-02-28")).toContain("RRULE:FREQ=YEARLY");
  });
  it("escapes text and folds long lines without losing characters", () => {
    expect(lines({ title: "A, B; C\nD" })).toContain("SUMMARY:A\\, B\\; C\\nD");
    const title = "Müllabfuhr 🚛 ".repeat(12).trim();
    const folded = lines({ title });
    for (const line of folded)
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.join("\r\n").replace(/\r\n /g, "")).toContain(title);
  });
});

describe("search", () => {
  it("ignores umlauts and prefers titles", () => {
    const entries = [
      { title: "Hausverwaltung", text: "Müller, Tonnen" },
      { title: "Müllabfuhr", text: "Dienstag" },
      { title: "Bus", text: "" },
    ];
    expect(search("muell", entries).map((e) => e.title)).toEqual([
      "Müllabfuhr",
      "Hausverwaltung",
    ]);
    expect(search("müller haus", entries)).toHaveLength(1);
    expect(search("  ", entries)).toEqual([]);
  });
});

describe("statistics", () => {
  it("counts months across the turn of the year", () => {
    expect(lastMonths("2027-01-31", 3)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
  });
  it("adds up and sorts", () => {
    const list = [
      ["a", 1],
      ["b", 5],
      ["a", 2],
    ] as const;
    expect(
      sumBy(
        [...list],
        ([k]) => k,
        ([, v]) => v,
      ),
    ).toEqual([
      { key: "b", sum: 5 },
      { key: "a", sum: 3 },
    ]);
  });
  it("does not break a streak while the current week is open", () => {
    const run = (week: string, done: boolean) => ({
      week,
      done,
      assignee: "a",
    });
    const runs = [
      run("2026-12-21", false),
      run("2026-12-14", true),
      run("2026-11-30", true), // had a week off in between
      run("2026-11-23", false),
      run("2026-11-16", true),
    ];
    expect(streak(runs, "a", "2026-12-21")).toBe(2);
    expect(streak(runs, "b", "2026-12-21")).toBe(0);
  });
});

describe("votes", () => {
  it("can need two thirds or everyone instead", () => {
    const people = ["a", "b", "c", "d"];
    const yes = (...ids: string[]) => ids.map((user) => ({ user, yes: true }));
    const no = [{ user: "d", yes: false }];
    const result = (rule: string, votes: { user: string; yes: boolean }[]) =>
      outcome(people, votes, rule);
    expect(result("two_thirds", yes("a", "b"))).toBe("open");
    expect(result("two_thirds", yes("a", "b", "c"))).toBe("accepted");
    expect(result("two_thirds", no)).toBe("open");
    expect(result("two_thirds", [...no, { user: "c", yes: false }])).toBe(
      "declined",
    );
    expect(result("all", yes("a", "b", "c"))).toBe("open");
    expect(result("all", yes(...people))).toBe("accepted");
    expect(result("all", no)).toBe("declined");
  });

  const vote = (user: string, yes: boolean) => ({ user, yes });
  it("needs more than half of the people present", () => {
    const four = ["a", "b", "c", "d"];
    expect(outcome(four, [vote("a", true), vote("b", true)])).toBe("open");
    expect(
      outcome(four, [vote("a", true), vote("b", true), vote("c", true)]),
    ).toBe("accepted");
    expect(outcome(four, [vote("b", false), vote("c", false)])).toBe(
      "declined",
    );
    expect(outcome([], [])).toBe("open");
    expect(outcome(["a"], [vote("a", true), vote("b", false)])).toBe(
      "declined",
    );
  });
});

describe("waste calendar", () => {
  it("reads kinds, folded lines and weekly rules and names the rest", () => {
    const event = (...lines: string[]) =>
      ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");
    const text = [
      "BEGIN:VCALENDAR",
      event(
        "DTSTART;VALUE=DATE:20270105",
        "SUMMARY:Restabfall\\, Bio",
        " tonne",
      ),
      event("DTSTART:20270107T060000", "SUMMARY:Gelber Sack"),
      event(
        "DTSTART;VALUE=DATE:20270104",
        "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=2",
        "SUMMARY:Altpapier",
      ),
      event("DTSTART;VALUE=DATE:20270109", "SUMMARY:Schadstoffmobil"),
      "END:VCALENDAR",
    ].join("\r\n");
    expect(readWasteCalendar(text)).toEqual({
      dates: [
        { kind: "paper", date: "2027-01-04" },
        { kind: "bio", date: "2027-01-05" },
        { kind: "rest", date: "2027-01-05" },
        { kind: "yellow", date: "2027-01-07" },
        { kind: "paper", date: "2027-01-18" },
      ],
      skipped: ["Schadstoffmobil"],
    });
  });
});

describe("wifi", () => {
  it("escapes special characters", () => {
    expect(wifiText("WG;1", 'a"b\\c', "WPA")).toBe(
      'WIFI:T:WPA;S:WG\\;1;P:a\\"b\\\\c;;',
    );
    expect(wifiText("Gast", "egal", "nopass")).toBe("WIFI:T:nopass;S:Gast;;");
  });
});

describe("outside", () => {
  it("only calls a departure live once a vehicle is assigned", () => {
    const planned = "2026-12-26T21:39:00+01:00";
    const actual = "2026-12-26T21:42:00+01:00";
    const departure = {
      RouteName: "2",
      DepartureDirectionText: "Kuhberg",
      PlatformName: "A",
      DepartureTimeScheduled: planned,
    };
    const stop = toStop({
      StopPassage: {
        StopNumber: 1240,
        StopName: "Universität Süd",
        DepartureData: [
          { ...departure, VehicleNumber: 635, DepartureTimeActual: actual },
          { ...departure, VehicleNumber: null, DepartureTimeActual: null },
        ],
      },
    });
    expect(stop.name).toBe("Universität Süd");
    expect(stop.departures.map((d) => [d.live, d.at])).toEqual([
      [true, actual],
      [false, planned],
    ]);
    expect(toStop({ StopPassage: { StopNumber: 9999 } }).departures).toEqual(
      [],
    );
  });

  it("turns the forecast into hints", () => {
    const [good, bad] = toForecast({
      daily: {
        time: ["2026-05-01", "2026-05-02"],
        weather_code: [1, 95],
        temperature_2m_max: [21.4, 15],
        temperature_2m_min: [9, 8],
        precipitation_sum: [0, 12.34],
        precipitation_probability_max: [5, null],
        wind_gusts_10m_max: [20, 80],
      },
    });
    expect(good).toMatchObject({ max: 21, chance: 5 });
    expect(hints(good!)).toContain("Gut zum Fensterputzen");
    expect(bad).toMatchObject({ rain: 12.3, chance: 0 });
    expect(hints(bad!)[0]).toContain("Sturmböen");
  });
});

describe("series of big cleanings", () => {
  it("stays on the weekday and never lies in the past", () => {
    // Saturday
    expect(nextInSeries("2026-03-07", 3, "2026-03-08")).toBe("2026-06-06");
    expect(nextInSeries("2026-03-07", 1, "2026-07-20")).toBe("2026-08-08");
  });

  it("says exact and rough times", () => {
    expect(sayTime("19:00")).toBe("um 19:00 Uhr");
    expect(sayTime("abends")).toBe("abends");
    expect(["19:00", "9:00", "abends", "25:00"].map(clockOf)).toEqual([
      "19:00",
      "09:00",
      "",
      "",
    ]);
  });
});
