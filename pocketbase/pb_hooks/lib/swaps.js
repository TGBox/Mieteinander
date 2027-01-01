const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);
const wg = require(`${__hooks}/lib/wg.js`);

const LINK = "aufgaben";
const runOf = (app, id) => app.findRecordById("chore_runs", id);

/** "Küche, Woche ab 4.1.2027" */
const say = (app, run) =>
  `${app.findRecordById("chores", run.get("chore")).get("title")}, Woche ab ${wg.german(run.get("week"))}`;

/** The plan would give the duty to somebody else right away. */
function checkPresence(app, user, run) {
  const absences = notices
    .all(app, "absences", "user = {:user}", "", { user })
    .map((a) => ({ user, from: a.get("from"), until: a.get("until") }));
  if (!shared.isAvailable(user, run.get("week"), absences))
    throw new BadRequestError(
      `${wg.nameOf(app, user)} ist in der Woche ab ${wg.german(run.get("week"))} nicht da.`,
    );
}

/** Whether this duty still belongs to the person and can be handed over */
const belongs = (run, user) =>
  run.get("assignee") === user &&
  !run.getBool("done") &&
  run.get("week") >= shared.mondayOf(shared.localToday());

function fits(app, swap) {
  const back = swap.get("back");
  return (
    belongs(runOf(app, swap.get("run")), swap.get("from")) &&
    (!back || belongs(runOf(app, back), swap.get("to")))
  );
}

function checkPeople(app, swap) {
  checkPresence(app, swap.get("to"), runOf(app, swap.get("run")));
  if (swap.get("back"))
    checkPresence(app, swap.get("from"), runOf(app, swap.get("back")));
}

function create(e) {
  const swap = e.record;
  const me = e.auth ? e.auth.id : "";
  swap.set("from", me);
  if (swap.get("to") === me)
    throw new BadRequestError("Bitte frag jemand anderen.");
  if (!fits(e.app, swap))
    throw new BadRequestError("Dieser Putzdienst lässt sich nicht tauschen.");
  checkPeople(e.app, swap);
  const open = notices.all(
    e.app,
    "chore_swaps",
    "run = {:run} && to = {:to}",
    "",
    { run: swap.get("run"), to: swap.get("to") },
  );
  if (open.length > 0)
    throw new BadRequestError("Diese Person hast du schon gefragt.");
  e.next();
  const back = swap.get("back");
  notices.notify(e.app, {
    user: swap.get("to"),
    kind: "swap",
    key: `swap:${swap.id}`,
    title: `${wg.nameOf(e.app, me)} fragt: Übernimmst du den Putzdienst?`,
    body: [
      say(e.app, runOf(e.app, swap.get("run"))),
      back && `Du gibst dafür ab: ${say(e.app, runOf(e.app, back))}`,
    ]
      .filter(Boolean)
      .join("\n"),
    link: LINK,
  });
}

/** Nothing changes hands before the person who was asked says yes. */
function answer(e, id, yes) {
  const lines = [];
  e.app.runInTransaction((app) => {
    let swap;
    try {
      swap = app.findRecordById("chore_swaps", id);
    } catch (_) {
      throw new NotFoundError("Diese Anfrage gibt es nicht mehr.");
    }
    const from = swap.get("from");
    const to = swap.get("to");
    if (to !== e.auth.id)
      throw new ForbiddenError("Darauf antwortet nur, wer gefragt wurde.");
    const run = runOf(app, swap.get("run"));
    const name = wg.nameOf(app, to);
    if (yes) {
      if (!fits(app, swap))
        throw new BadRequestError("Diese Anfrage gilt nicht mehr.");
      checkPeople(app, swap);
      const handOver = (duty, user) => {
        duty.set("assignee", user);
        duty.set("manual", true);
        app.save(duty);
        lines.push(
          `${say(app, duty)}: übernimmt jetzt ${wg.nameOf(app, user)}.`,
        );
      };
      handOver(run, to);
      if (swap.get("back")) handOver(runOf(app, swap.get("back")), from);
    }
    app.delete(swap);
    notices.notify(app, {
      user: from,
      kind: "swap",
      key: `swapped:${id}`,
      title: yes
        ? `${name} übernimmt deinen Putzdienst`
        : `${name} kann deinen Putzdienst nicht übernehmen`,
      body: lines.join("\n") || say(app, run),
      link: LINK,
    });
  });
  for (const line of lines) wg.log(e, line);
}

/** Requests disappear once the duty is done or belongs to somebody else. */
function tidy(app) {
  for (const swap of notices.all(app, "chore_swaps"))
    if (!fits(app, swap)) app.delete(swap);
}

module.exports = { checkPresence, create, answer, tidy };
