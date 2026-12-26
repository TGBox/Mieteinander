const planner = require(`${__hooks}/lib/shared.js`);

const WEEKS_AHEAD = 4;

function nameOf(app, userId) {
  if (!userId) return "niemand";
  try {
    return app.findRecordById("users", userId).get("name");
  } catch (_) {
    return "Unbekannt";
  }
}

function german(day) {
  const [y, m, d] = day.split("-");
  return `${Number(d)}.${Number(m)}.${y}`;
}

function period(absence) {
  const until = absence.get("until");
  return `ab ${german(absence.get("from"))} ${until ? `bis ${german(until)}` : "bis auf Weiteres"}`;
}

function checkAbsence(absence) {
  const until = absence.get("until");
  if (until && until < absence.get("from"))
    throw new BadRequestError("Das Ende liegt vor dem Anfang.");
}

/** Who and when always come from the server. Returns the new "done" value, or null if unchanged. */
function stampDone(e) {
  const before = e.record.original();
  const done = e.record.getBool("done");
  if (done === before.getBool("done")) {
    e.record.set("done_at", before.get("done_at"));
    e.record.set("done_by", before.get("done_by"));
    return null;
  }
  e.record.set("done_at", done ? new DateTime() : "");
  e.record.set("done_by", done && e.auth ? e.auth.id : "");
  return done;
}

function log(e, text) {
  const entry = new Record(e.app.findCollectionByNameOrId("activity"));
  entry.set(
    "actor",
    e.auth && e.auth.collection().name === "users" ? e.auth.id : "",
  );
  entry.set("text", text);
  e.app.save(entry);
}

function replan(app, resetCurrentWeek) {
  app.runInTransaction((tx) => {
    const all = (name, filter, sort) =>
      tx.findRecordsByFilter(name, filter, sort, 0, 0);
    const today = planner.localToday();
    const changes = planner.buildPlan({
      today,
      weeks: WEEKS_AHEAD,
      resetCurrentWeek,
      chores: all("chores", "active = true", "created,id").map((r) => r.id),
      people: all("users", 'id != ""', "created,id").map((r) => r.id),
      absences: all("absences", 'id != ""', "from").map((r) => ({
        user: r.get("user"),
        from: r.get("from"),
        until: r.get("until"),
      })),
      runs: all("chore_runs", 'id != ""', "week").map((r) => ({
        id: r.id,
        chore: r.get("chore"),
        week: r.get("week"),
        assignee: r.get("assignee"),
        done: r.getBool("done"),
        manual: r.getBool("manual"),
      })),
    });

    const collection = tx.findCollectionByNameOrId("chore_runs");
    for (const id of changes.remove)
      tx.delete(tx.findRecordById("chore_runs", id));
    for (const u of changes.update) {
      const run = tx.findRecordById("chore_runs", u.id);
      run.set("assignee", u.assignee);
      run.set("manual", false);
      tx.save(run);
    }
    for (const c of changes.create) {
      const run = new Record(collection);
      run.set("chore", c.chore);
      run.set("week", c.week);
      run.set("assignee", c.assignee);
      tx.save(run);
    }
  });
}

module.exports = {
  nameOf,
  german,
  period,
  checkAbsence,
  stampDone,
  log,
  replan,
};
