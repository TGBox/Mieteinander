import { useCallback, useEffect, useRef, useState } from "react";
import { addDays, localToday, mondayOf } from "../../shared/dates";
import {
  type Absence,
  type Activity,
  type Chore,
  type ChoreRun,
  messageOf,
  pb,
  type Task,
  type User,
} from "./api";

export type Wg = {
  users: User[];
  chores: Chore[];
  runs: ChoreRun[];
  absences: Absence[];
  tasks: Task[];
  activity: Activity[];
};

const COLLECTIONS = [
  "users",
  "chores",
  "chore_runs",
  "absences",
  "tasks",
  "activity",
];

async function loadAll(): Promise<Wg> {
  const since = addDays(mondayOf(localToday()), -28);
  const [users, chores, runs, absences, tasks, activity] = await Promise.all([
    pb.collection("users").getFullList<User>({ sort: "created,id" }),
    pb.collection("chores").getFullList<Chore>({ sort: "created,id" }),
    pb.collection("chore_runs").getFullList<ChoreRun>({
      filter: pb.filter("week >= {:since}", { since }),
    }),
    pb.collection("absences").getFullList<Absence>({ sort: "from" }),
    pb.collection("tasks").getFullList<Task>({
      filter: pb.filter("done = false || done_at >= {:since}", { since }),
      sort: "done,created",
    }),
    pb
      .collection("activity")
      .getList<Activity>(1, 8, { sort: "-created" })
      .then((page) => page.items),
  ]);
  return { users, chores, runs, absences, tasks, activity };
}

/** Loads the household state and keeps it current when another device changes something. */
export function useWg() {
  const [wg, setWg] = useState<Wg | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await loadAll();
      if (ticket === latest.current) {
        setWg(next);
        setError("");
      }
    } catch (e) {
      if (ticket === latest.current) setError(messageOf(e));
    }
  }, []);

  useEffect(() => {
    let timer = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(reload, 80);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") soon();
    };
    // PB_CONNECT also fires on every reconnect, so missed changes are reloaded.
    const subscriptions = [
      "PB_CONNECT",
      ...COLLECTIONS.map((c) => `${c}/*`),
    ].map((topic) => pb.realtime.subscribe(topic, soon));
    subscriptions.forEach((s) => s.catch(() => undefined));
    document.addEventListener("visibilitychange", onVisible);
    soon();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      subscriptions.forEach(
        (s) => void s.then((stop) => stop()).catch(() => undefined),
      );
    };
  }, [reload]);

  /** Runs a change and shows an error if it fails. */
  const run = useCallback(
    async (change: () => Promise<unknown>): Promise<boolean> => {
      try {
        await change();
        await reload();
        return true;
      } catch (e) {
        setError(messageOf(e));
        return false;
      }
    },
    [reload],
  );

  return { wg, error, clearError: () => setError(""), run };
}

export type Run = ReturnType<typeof useWg>["run"];
