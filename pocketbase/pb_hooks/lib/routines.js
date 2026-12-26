const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);

/** Plans the next time and keeps the finished one as a task, so there is a history. */
function finish(e, id) {
  const today = shared.localToday();
  let title = "";
  e.app.runInTransaction((app) => {
    const routine = app.findRecordById("routines", id);
    if (routine.get("last_on") === today)
      throw new BadRequestError("Das ist heute schon erledigt.");
    title = routine.get("title");
    const task = new Record(app.findCollectionByNameOrId("tasks"));
    task.load({
      title,
      assignee: e.auth.id,
      due_on: routine.get("next_on"),
      done: true,
      done_by: e.auth.id,
      created_by: e.auth.id,
    });
    task.set("done_at", new DateTime());
    app.save(task);
    if (routine.getBool("rotate")) {
      const people = notices.userIds(app);
      const present = notices.present(app);
      const from = people.indexOf(e.auth.id);
      const next = people
        .map((_, i) => people[(from + 1 + i) % people.length])
        .find((person) => present.includes(person));
      routine.set("assignee", next || e.auth.id);
    }
    routine.set("last_on", today);
    routine.set("next_on", shared.addDays(today, routine.getInt("days")));
    app.save(routine);
  });
  require(`${__hooks}/lib/wg.js`).log(e, `${title} ist erledigt.`);
}

/** Enters regular costs on their day, also if the server was off for a while. */
function bookCosts(app) {
  const today = shared.localToday();
  const open = notices.all(
    app,
    "regular_costs",
    "booked_until < {:today}",
    "",
    {
      today,
    },
  );
  for (const cost of open)
    app.runInTransaction((tx) => {
      const days = shared.dueDays(
        { first_due: cost.get("first_due"), every: cost.getInt("every") },
        shared.addDays(cost.get("booked_until"), 1),
        today,
      );
      for (const day of days) {
        const purchase = new Record(tx.findCollectionByNameOrId("purchases"));
        purchase.load({
          title: cost.get("title"),
          amount: cost.getInt("amount"),
          category: cost.get("category"),
          note: cost.get("note"),
          bought_on: day,
          status: "auto",
        });
        tx.save(purchase);
      }
      cost.set("booked_until", today);
      tx.save(cost);
    });
}

module.exports = { finish, bookCosts };
