import { addDays, type Day, mondayOf, weeksBetween } from "./dates";

export { localToday, mondayOf } from "./dates";

export type Absence = { user: string; from: Day; until: Day | "" };
export type Run = {
  id: string;
  chore: string;
  week: Day;
  assignee: string;
  done: boolean;
  manual: boolean;
};

export type PlanInput = {
  today: Day;
  /** Number of weeks to plan, including the current one. */
  weeks: number;
  /** IDs of the active rooms in a stable order. */
  chores: string[];
  /** IDs of all roommates in a stable order. */
  people: string[];
  absences: Absence[];
  runs: Run[];
  /** Also redistribute the open chores of the current week. */
  resetCurrentWeek: boolean;
};

export type PlanChanges = {
  create: { chore: string; week: Day; assignee: string }[];
  update: { id: string; assignee: string }[];
  remove: string[];
};

/** Whoever is present for at least this many days of a week gets assigned. */
export const MIN_DAYS_PRESENT = 4;

export function isAvailable(
  user: string,
  week: Day,
  absences: Absence[],
): boolean {
  let days = 0;
  for (let i = 0; i < 7; i++) {
    const day = addDays(week, i);
    const away = absences.some(
      (a) =>
        a.user === user && a.from <= day && (a.until === "" || day <= a.until),
    );
    if (!away) days++;
  }
  return days >= MIN_DAYS_PRESENT;
}

type Assigned = { chore: string; week: Day; assignee: string };

/** The more recently the person had this room, the higher. Never: 0. */
function repeatCost(
  person: string,
  chore: string,
  week: Day,
  history: Assigned[],
): number {
  let last = Infinity;
  for (const h of history) {
    if (h.assignee === person && h.chore === chore)
      last = Math.min(last, weeksBetween(h.week, week));
  }
  return 1 / (last * last);
}

/**
 * The cleaning wheel for one week. Instead of just counting on, it picks the position whose
 * assignments are the longest ago. With an unchanged line-up the wheel therefore turns
 * evenly, and it stays fair when somebody joins or leaves.
 */
function turnWheel(
  week: Day,
  chores: string[],
  people: string[],
  history: Assigned[],
): Assigned[] {
  let best: Assigned[] = [];
  let bestCost = Infinity;
  for (let offset = 0; offset < people.length; offset++) {
    const plan = chores.map((chore, i) => ({
      chore,
      week,
      assignee: people[(i + offset) % people.length]!,
    }));
    const cost = plan.reduce(
      (sum, a) => sum + repeatCost(a.assignee, a.chore, week, history),
      0,
    );
    if (cost < bestCost - 1e-9) {
      best = plan;
      bestCost = cost;
    }
  }
  return best;
}

/** Fills single gaps when other chores of the week are already fixed. */
function fillGaps(
  week: Day,
  open: string[],
  fixed: Assigned[],
  people: string[],
  history: Assigned[],
): Assigned[] {
  const filled: Assigned[] = [];
  for (const chore of open) {
    const load = (p: string) =>
      [...fixed, ...filled].filter((a) => a.assignee === p).length;
    const [next] = [...people].sort(
      (a, b) =>
        load(a) - load(b) ||
        repeatCost(a, chore, week, history) -
          repeatCost(b, chore, week, history) ||
        people.indexOf(a) - people.indexOf(b),
    );
    if (next) filled.push({ chore, week, assignee: next });
  }
  return filled;
}

export function buildPlan(input: PlanInput): PlanChanges {
  const { chores, people, absences, runs } = input;
  const changes: PlanChanges = { create: [], update: [], remove: [] };
  const current = mondayOf(input.today);
  const history: Assigned[] = runs.filter(
    (r) => r.week < current && r.assignee !== "",
  );

  for (let i = 0; i < input.weeks; i++) {
    const week = addDays(current, i * 7);
    const existing = runs.filter((r) => r.week === week);
    const available = people.filter((p) => isAvailable(p, week, absences));

    const keep = existing.filter((r) => {
      if (r.done) return true;
      if (!chores.includes(r.chore) || !available.includes(r.assignee))
        return false;
      return r.manual || (i === 0 && !input.resetCurrentWeek);
    });
    const open = chores.filter((c) => !keep.some((r) => r.chore === c));
    const planned =
      keep.length === 0
        ? turnWheel(week, open, available, history)
        : fillGaps(week, open, keep, available, history);

    for (const chore of open) {
      const assignee = planned.find((a) => a.chore === chore)?.assignee ?? "";
      const run = existing.find((r) => r.chore === chore);
      if (!run) changes.create.push({ chore, week, assignee });
      else if (run.assignee !== assignee)
        changes.update.push({ id: run.id, assignee });
    }
    for (const run of existing) {
      if (!run.done && !chores.includes(run.chore)) changes.remove.push(run.id);
    }
    history.push(...keep.filter((r) => r.assignee !== ""), ...planned);
  }
  return changes;
}
