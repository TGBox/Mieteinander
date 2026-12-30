const notices = require(`${__hooks}/lib/notices.js`);

/** A room only counts as cleaned when everything that belongs to it is ticked. */
function check(app, run, finished) {
  const steps = notices.all(app, "chore_steps", "chore = {:chore}", "created", {
    chore: run.get("chore"),
  });
  const ticked = run.getStringSlice("steps");
  run.set(
    "steps",
    steps.map((s) => s.id).filter((id) => ticked.includes(id)),
  );
  const missing = steps.filter((s) => !ticked.includes(s.id));
  if (finished && missing.length > 0)
    throw new BadRequestError(
      `Noch offen: ${missing.map((s) => s.get("title")).join(", ")}`,
    );
}

module.exports = { check };
