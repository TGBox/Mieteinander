/// <reference path="../pb_data/types.d.ts" />
// PocketBase runs every handler in isolation, hence the require() in each of them.

// The limit for new accounts does not count inside a batch, so strangers could guess
// the invite code there as often as they like.
routerUse((e) => {
  if (e.request.url.path === "/api/batch" && !e.auth)
    throw new UnauthorizedError("Bitte melde dich an.");
  return e.next();
});

// Accounts require the invite code
onRecordCreateRequest((e) => {
  const expected = $os.getenv("WG_INVITE_CODE");
  const given = String(e.requestInfo().body["inviteCode"] || "").trim();
  if (!e.hasSuperuserAuth()) {
    if (expected.length < 8)
      throw new ForbiddenError(
        "Auf dem Server ist kein Einladungscode mit mindestens 8 Zeichen gesetzt.",
      );
    if (!$security.equal(given, expected))
      throw new ForbiddenError("Der Einladungscode stimmt nicht.");
  }
  e.next();
}, "users");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  wg.checkAbsence(e.record);
  e.next();
  wg.log(
    e,
    `${wg.nameOf(e.app, e.record.get("user"))} ist ${wg.period(e.record)} weg.`,
  );
}, "absences");

onRecordUpdateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  e.record.set("user", e.record.original().get("user"));
  wg.checkAbsence(e.record);
  e.next();
  wg.log(
    e,
    `${wg.nameOf(e.app, e.record.get("user"))} ist ${wg.period(e.record)} weg.`,
  );
}, "absences");

onRecordDeleteRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const name = wg.nameOf(e.app, e.record.get("user"));
  e.next();
  wg.log(e, `Die Abwesenheit von ${name} wurde gelöscht.`);
}, "absences");

onRecordUpdateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const before = e.record.original();
  e.record.set("chore", before.get("chore"));
  e.record.set("week", before.get("week"));
  const swapped = e.record.get("assignee") !== before.get("assignee");
  e.record.set("manual", swapped ? true : before.get("manual"));
  if (swapped && !e.hasSuperuserAuth()) {
    // Anybody else has to be asked first, see lib/swaps.js
    if (!e.auth || e.record.get("assignee") !== e.auth.id)
      throw new ForbiddenError("Andere musst du erst fragen.");
    if (before.getBool("done"))
      throw new BadRequestError("Das ist schon geputzt.");
    require(`${__hooks}/lib/swaps.js`).checkPresence(
      e.app,
      e.auth.id,
      e.record,
    );
  }
  const done = wg.stampDone(e);
  require(`${__hooks}/lib/steps.js`).check(e.app, e.record, done === true);
  e.next();
  const title = e.app
    .findRecordById("chores", e.record.get("chore"))
    .get("title");
  if (swapped) {
    wg.log(
      e,
      `${title} übernimmt jetzt ${wg.nameOf(e.app, e.record.get("assignee"))}.`,
    );
    require(`${__hooks}/lib/notices.js`).notify(e.app, {
      user: before.get("assignee"),
      kind: "swap",
      key: `taken:${e.record.id}:${Date.now()}`,
      title: `${wg.nameOf(e.app, e.record.get("assignee"))} übernimmt deinen Putzdienst`,
      body: title,
      link: "aufgaben",
    });
  }
  if (done !== null)
    wg.log(e, done ? `${title} ist geputzt.` : `${title} ist wieder offen.`);
}, "chore_runs");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  e.record.set("created_by", e.auth ? e.auth.id : "");
  e.record.set("done", false);
  e.record.set("done_at", "");
  e.record.set("done_by", "");
  e.next();
  wg.log(
    e,
    `Neue Aufgabe für ${wg.nameOf(e.app, e.record.get("assignee"))}: ${e.record.get("title")}`,
  );
  if (!e.auth || e.auth.id !== e.record.get("assignee"))
    require(`${__hooks}/lib/notices.js`).notify(e.app, {
      user: e.record.get("assignee"),
      kind: "task_new",
      key: `new:${e.record.id}`,
      title: `Neue Aufgabe: ${e.record.get("title")}`,
      body: `Von ${wg.nameOf(e.app, e.record.get("created_by"))}`,
      link: "aufgaben",
    });
}, "tasks");

onRecordUpdateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  e.record.set("created_by", e.record.original().get("created_by"));
  const done = wg.stampDone(e);
  e.next();
  if (done !== null)
    wg.log(
      e,
      `${e.record.get("title")} ist ${done ? "erledigt" : "wieder offen"}.`,
    );
}, "tasks");

// Replan whenever people, rooms or absences change
onRecordAfterCreateSuccess(
  (e) => {
    e.next();
    require(`${__hooks}/lib/wg.js`).replan(e.app, true);
  },
  "users",
  "chores",
);

onRecordAfterUpdateSuccess(
  (e) => {
    e.next();
    require(`${__hooks}/lib/wg.js`).replan(e.app, false);
  },
  "chores",
  "absences",
);

onRecordAfterCreateSuccess((e) => {
  e.next();
  require(`${__hooks}/lib/wg.js`).replan(e.app, false);
}, "absences");

onRecordAfterDeleteSuccess(
  (e) => {
    e.next();
    require(`${__hooks}/lib/wg.js`).replan(e.app, false);
  },
  "absences",
  "users",
);

// Check every minute whether a new week has started, so the plan is right soon after a restart.
cronAdd("putzplan", "* * * * *", () => {
  require(`${__hooks}/lib/wg.js`).replan($app, false);
});
