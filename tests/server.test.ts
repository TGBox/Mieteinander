import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import PocketBase, { ClientResponseError, type RecordModel } from "pocketbase";
import { EventSource } from "eventsource";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, localToday, mondayOf } from "../shared/dates";

// Starts a real PocketBase with an empty database. POCKETBASE_BIN points to the binary.
const bin = process.env.POCKETBASE_BIN;
if (!bin)
  throw new Error("Bitte POCKETBASE_BIN auf das PocketBase-Programm setzen.");

// Node has no built-in EventSource, but the PocketBase client needs it for realtime updates.
Object.assign(globalThis, { EventSource });

const PORT = 8123;
const URL = `http://127.0.0.1:${PORT}`;
const CODE = "nur-fuer-die-wg";
const data = mkdtempSync(join(tmpdir(), "wg-"));
let server: ChildProcess;
let output = "";

const client = () => {
  const pb = new PocketBase(URL);
  pb.autoCancellation(false);
  return pb;
};
const colors = ["petrol", "apricot", "indigo", "mint", "plum"];
const account = (
  name: string,
  inviteCode = CODE,
  password = "langes-passwort",
) => ({
  name,
  email: `${name.toLowerCase()}@example.com`,
  password,
  passwordConfirm: password,
  color: colors[0],
  inviteCode,
});
async function moveIn(name: string) {
  const pb = client();
  await pb.collection("users").create(account(name));
  await pb
    .collection("users")
    .authWithPassword(`${name.toLowerCase()}@example.com`, "langes-passwort");
  return pb;
}
const id = (pb: PocketBase) => pb.authStore.record!.id;
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: ClientResponseError) => e.status,
  );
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
  const dir = join(import.meta.dirname, "../pocketbase");
  server = spawn(
    bin,
    [
      "serve",
      `--http=127.0.0.1:${PORT}`,
      `--dir=${data}`,
      `--hooksDir=${dir}/pb_hooks`,
      `--migrationsDir=${dir}/pb_migrations`,
      "--automigrate=false",
      "--hooksWatch=false",
    ],
    { env: { ...process.env, WG_INVITE_CODE: CODE } },
  );
  server.stdout?.on("data", (d) => (output += d));
  server.stderr?.on("data", (d) => (output += d));
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(`${URL}/api/health`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`PocketBase startet nicht:\n${output}`);
});
afterAll(() => {
  server?.kill();
  rmSync(data, { recursive: true, force: true });
});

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
