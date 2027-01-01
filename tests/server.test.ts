import type PocketBase from "pocketbase";
import type { RecordModel } from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, localToday, mondayOf } from "../shared/dates";
import { account, CODE, id, startServer, status } from "./helpers";

let wg: Awaited<ReturnType<typeof startServer>>;
const client = () => wg.client();
const moveIn = (name: string) => wg.moveIn(name);
const week = mondayOf(localToday());
const runs = (pb: PocketBase, w: string) =>
  pb
    .collection("chore_runs")
    .getFullList({ filter: pb.filter("week = {:w}", { w }) });
const assignees = (list: RecordModel[]) =>
  list.map((r) => r.assignee as string).sort();

let alex: PocketBase,
  kim: PocketBase,
  robin: PocketBase,
  sam: PocketBase,
  guest: PocketBase;

beforeAll(async () => {
  wg = await startServer(8123);
});
afterAll(() => wg?.stop());

describe("accounts", () => {
  it("rejects sign-ups with a wrong code or a short password", async () => {
    const pb = client();
    expect(
      await status(pb.collection("users").create(account("Fremd", "falsch"))),
    ).toBe(403);
    expect(
      await status(pb.collection("users").create(account("Fremd", ""))),
    ).toBe(403);
    expect(
      await status(
        pb.collection("users").create(account("Fremd", CODE, "kurz")),
      ),
    ).toBe(400);
  });

  it("does not let strangers guess the code in batches", async () => {
    const batch = client().createBatch();
    batch.collection("users").create(account("Fremd", "falsch"));
    expect(await status(batch.send())).toBe(401);
  });

  it("creates four accounts and spreads the current week over all four", async () => {
    alex = await moveIn("Alex");
    kim = await moveIn("Kim");
    robin = await moveIn("Robin");
    sam = await moveIn("Sam");
    expect(assignees(await runs(alex, week))).toEqual(
      [alex, kim, robin, sam].map(id).sort(),
    );
  });

  it("shows nothing to strangers", async () => {
    const pb = client();
    for (const c of [
      "users",
      "chores",
      "chore_runs",
      "absences",
      "tasks",
      "activity",
    ]) {
      expect((await pb.collection(c).getList()).totalItems, c).toBe(0);
    }
    expect(
      await status(
        pb.collection("tasks").create({ title: "x", assignee: id(alex) }),
      ),
    ).toBe(400);
  });

  it("lets nobody change or delete other accounts", async () => {
    expect(
      await status(
        kim.collection("users").update(id(alex), { name: "Gekapert" }),
      ),
    ).toBe(404);
    expect(await status(kim.collection("users").delete(id(alex)))).toBe(403);
    expect(await status(kim.collection("users").delete(id(kim)))).toBe(403);
  });
});

describe("cleaning plan", () => {
  it("records who really ticked a chore and reports it live", async () => {
    const run = (await runs(alex, week)).find((r) => r.assignee === id(alex))!;
    const seen = new Promise<RecordModel>((resolve) => {
      void sam
        .collection("chore_runs")
        .subscribe(run.id, (e) => resolve(e.record));
    });
    await new Promise((r) => setTimeout(r, 500));
    const updated = await kim
      .collection("chore_runs")
      .update(run.id, { done: true, done_by: id(alex), week: "2020-01-06" });
    expect(updated).toMatchObject({
      done: true,
      done_by: id(kim),
      week,
      assignee: id(alex),
    });
    expect(updated.done_at).not.toBe("");
    expect((await seen).done).toBe(true);
    await sam.collection("chore_runs").unsubscribe();
  });

  it("does not allow creating or deleting chores directly", async () => {
    const [run] = await runs(alex, week);
    expect(
      await status(
        alex
          .collection("chore_runs")
          .create({ chore: run!.chore, week: "2030-01-07" }),
      ),
    ).toBe(403);
    expect(await status(alex.collection("chore_runs").delete(run!.id))).toBe(
      403,
    );
  });

  it("adds a fifth person, skips them while away and brings them back", async () => {
    guest = await moveIn("Gast");
    const g = id(guest);
    const counts = async () =>
      Promise.all(
        [1, 2, 3].map(
          async (w) =>
            assignees(await runs(alex, addDays(week, w * 7))).filter(
              (a) => a === g,
            ).length,
        ),
      );
    expect((await counts()).reduce((a, b) => a + b)).toBeGreaterThan(0);

    const away = await alex
      .collection("absences")
      .create({ user: g, from: addDays(week, 7), until: "" });
    expect(await counts()).toEqual([0, 0, 0]);
    expect(assignees(await runs(alex, addDays(week, 7)))).toEqual(
      [alex, kim, robin, sam].map(id).sort(),
    );

    await alex
      .collection("absences")
      .update(away.id, { until: addDays(week, 13) });
    const back = await counts();
    expect(back[0]).toBe(0);
    expect(back[1]! + back[2]!).toBeGreaterThan(0);
  });

  it("rejects an absence that ends before it starts", async () => {
    expect(
      await status(
        alex
          .collection("absences")
          .create({ user: id(alex), from: "2027-02-02", until: "2027-02-01" }),
      ),
    ).toBe(400);
  });

  it("keeps a swap after replanning", async () => {
    const next = await runs(alex, addDays(week, 21));
    const run = next.find((r) => r.assignee !== id(robin))!;
    await robin
      .collection("chore_runs")
      .update(run.id, { assignee: id(robin) });
    await alex.collection("chores").create({ title: "Keller", active: true });
    const after = await runs(alex, addDays(week, 21));
    expect(after).toHaveLength(5);
    expect(after.find((r) => r.id === run.id)!.assignee).toBe(id(robin));
  });
});

describe("tasks", () => {
  it("sets creator and doer itself, only the creator may delete", async () => {
    const task = await kim.collection("tasks").create({
      title: "Altglas",
      assignee: id(sam),
      created_by: id(alex),
      done: true,
    });
    expect(task).toMatchObject({ created_by: id(kim), done: false });
    expect(
      await sam
        .collection("tasks")
        .update(task.id, { done: true, created_by: id(sam) }),
    ).toMatchObject({ created_by: id(kim), done_by: id(sam) });
    expect(await status(sam.collection("tasks").delete(task.id))).toBe(404);
    expect(await status(kim.collection("tasks").delete(task.id))).toBe(200);
  });

  it("writes an activity log nobody can change", async () => {
    const { items } = await alex
      .collection("activity")
      .getList(1, 50, { sort: "-created" });
    expect(
      items.some(
        (i) => i.text === "Altglas ist erledigt." && i.actor === id(sam),
      ),
    ).toBe(true);
    expect(await status(alex.collection("activity").delete(items[0]!.id))).toBe(
      403,
    );
    expect(
      await status(alex.collection("activity").create({ text: "erfunden" })),
    ).toBe(403);
  });
});

describe("moving out", () => {
  it("removes the account with everything that belongs to it", async () => {
    const gone = id(sam);
    await sam.collection("tasks").create({ title: "Bad", assignee: gone });
    await sam
      .collection("absences")
      .create({ user: gone, from: week, until: week });
    await sam.collection("bookings").create({
      what: "bath",
      user: gone,
      start: new Date().toISOString(),
      end: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const admin = await wg.admin();
    expect(await status(admin.collection("users").delete(gone))).toBe(200);
    expect(await status(sam.collection("users").authRefresh())).toBe(401);
    const next = assignees(await runs(alex, addDays(week, 7)));
    expect(next).not.toContain(gone);
    expect(next).not.toContain("");
  });
});

describe("sign-in limit", () => {
  it("counts every phone separately behind the HTTPS proxy", async () => {
    const attempt = async (phone: string) => {
      const pb = client();
      pb.beforeSend = (url, options) => ({
        url,
        options: {
          ...options,
          headers: { ...options.headers, "X-Forwarded-For": phone },
        },
      });
      return status(
        pb.collection("users").authWithPassword("alex@example.com", "falsch"),
      );
    };
    const first: number[] = [];
    for (let i = 0; i < 11; i++) first.push(await attempt("100.64.0.1"));
    expect(first.at(-1)).toBe(429);
    expect(await attempt("100.64.0.2")).toBe(400);
  });
});
