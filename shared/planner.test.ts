import { describe, expect, it } from "vitest";
import { addDays, mondayOf } from "./dates";
import {
  type Absence,
  buildPlan,
  isAvailable,
  type PlanInput,
  type Run,
} from "./planner";

const MONDAY = "2026-12-28";
const CHORES = ["kueche", "bad", "wohnzimmer", "flur"];
const FOUR = ["a", "b", "c", "d"];
const FIVE = [...FOUR, "gast"];

const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  today: MONDAY,
  weeks: 8,
  chores: CHORES,
  people: FOUR,
  absences: [],
  runs: [],
  resetCurrentWeek: false,
  ...over,
});

function apply(runs: Run[], plan: ReturnType<typeof buildPlan>): Run[] {
  return [
    ...runs
      .filter((r) => !plan.remove.includes(r.id))
      .map((r) => {
        const change = plan.update.find((u) => u.id === r.id);
        return change ? { ...r, assignee: change.assignee, manual: false } : r;
      }),
    ...plan.create.map((c) => ({
      ...c,
      id: `${c.week}/${c.chore}`,
      done: false,
      manual: false,
    })),
  ];
}
const plan = (over: Partial<PlanInput> = {}) => {
  const full = input(over);
  return apply(full.runs, buildPlan(full));
};
const inWeek = (runs: Run[], n: number) =>
  runs.filter((r) => r.week === addDays(MONDAY, n * 7));
const people = (runs: Run[]) => runs.map((r) => r.assignee).sort();

describe("weeks", () => {
  it("finds the Monday, also across the turn of the year", () => {
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    expect(mondayOf("2026-12-28")).toBe("2026-12-28");
  });
});

describe("presence", () => {
  const away = (from: string, until: string): Absence[] => [
    { user: "a", from, until },
  ];
  it("assigns from four days of presence", () => {
    expect(isAvailable("a", MONDAY, away("2026-12-28", "2026-12-30"))).toBe(
      true,
    );
    expect(isAvailable("a", MONDAY, away("2026-12-28", "2026-12-31"))).toBe(
      false,
    );
  });
  it("treats an empty end as until further notice", () => {
    expect(isAvailable("a", "2028-01-03", away("2026-12-28", ""))).toBe(false);
  });
});

describe("cleaning wheel", () => {
  it("gives each of four people one room, and everyone every room within four weeks", () => {
    const runs = plan();
    for (let w = 0; w < 8; w++) expect(people(inWeek(runs, w))).toEqual(FOUR);
    const firstFour = runs.filter((r) => r.week < addDays(MONDAY, 28));
    expect(new Set(firstFour.map((r) => `${r.assignee}/${r.chore}`)).size).toBe(
      16,
    );
  });

  it("gives a different one of five people the week off each week", () => {
    const runs = plan({ people: FIVE, weeks: 5 });
    const free = [0, 1, 2, 3, 4].map((w) =>
      FIVE.find((p) => !people(inWeek(runs, w)).includes(p)),
    );
    expect([...free].sort()).toEqual([...FIVE].sort());
  });

  it("spreads four rooms over three people, nobody gets more than two", () => {
    const runs = plan({ people: ["a", "b", "c"] });
    for (let w = 0; w < 8; w++) {
      expect(inWeek(runs, w)).toHaveLength(4);
      for (const p of ["a", "b", "c"]) {
        const count = people(inWeek(runs, w)).filter((x) => x === p).length;
        expect(count).toBeGreaterThanOrEqual(1);
        expect(count).toBeLessThanOrEqual(2);
      }
    }
  });

  it("leaves chores unassigned when nobody is there", () => {
    expect(people(inWeek(plan({ people: [] }), 0))).toEqual(["", "", "", ""]);
  });
});

describe("coming and going", () => {
  it("includes the guest only while present, without the same room twice in a row", () => {
    const absences = [
      { user: "gast", from: "2026-12-01", until: "2027-01-10" },
      { user: "gast", from: "2027-02-01", until: "" },
    ];
    const runs = plan({ people: FIVE, absences });
    const guestWeeks = [0, 1, 2, 3, 4, 5, 6, 7].filter((w) =>
      people(inWeek(runs, w)).includes("gast"),
    );
    expect(guestWeeks.every((w) => w >= 2 && w <= 4)).toBe(true);
    expect(guestWeeks.length).toBeGreaterThanOrEqual(2);
    for (let w = 1; w < 8; w++) {
      for (const r of inWeek(runs, w)) {
        expect(
          inWeek(runs, w - 1).find((x) => x.chore === r.chore)?.assignee,
        ).not.toBe(r.assignee);
      }
    }
  });

  it("only reassigns the chores of the person who left in the current week", () => {
    const before = plan();
    const after = plan({
      runs: before,
      absences: [{ user: "a", from: MONDAY, until: "" }],
    });
    const old = inWeek(before, 0);
    for (const r of inWeek(after, 0)) {
      const was = old.find((x) => x.chore === r.chore)!.assignee;
      if (was === "a") expect(r.assignee).not.toBe("a");
      else expect(r.assignee).toBe(was);
    }
    expect(after.some((r) => r.assignee === "a")).toBe(false);
  });

  it("keeps done and swapped chores", () => {
    const before = plan().map((r) =>
      r.week === MONDAY && r.chore === "bad"
        ? { ...r, done: true }
        : r.week === addDays(MONDAY, 7) && r.chore === "flur"
          ? { ...r, assignee: "b", manual: true }
          : r,
    );
    const after = plan({ runs: before, people: FIVE, resetCurrentWeek: true });
    const find = (runs: Run[], w: number, c: string) =>
      inWeek(runs, w).find((r) => r.chore === c)!;
    expect(find(after, 0, "bad").assignee).toBe(
      find(before, 0, "bad").assignee,
    );
    expect(find(after, 1, "flur").assignee).toBe("b");
  });

  it("changes nothing when nothing changed", () => {
    expect(buildPlan(input({ runs: plan() }))).toEqual({
      create: [],
      update: [],
      remove: [],
    });
  });

  it("removes open chores of a dropped room", () => {
    const after = plan({ runs: plan(), chores: CHORES.slice(0, 3) });
    expect(after.some((r) => r.chore === "flur")).toBe(false);
  });
});
