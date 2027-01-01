/// <reference path="../pb_data/types.d.ts" />

// --- Swapping duties -----------------------------------------------------------

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/swaps.js`).create(e);
}, "chore_swaps");

routerAdd(
  "POST",
  "/api/wg/swaps/{id}/answer",
  (e) => {
    require(`${__hooks}/lib/swaps.js`).answer(
      e,
      e.request.pathValue("id"),
      e.requestInfo().body["yes"] === true,
    );
    return e.json(200, {});
  },
  $apis.requireAuth("users"),
);

onRecordAfterUpdateSuccess((e) => {
  e.next();
  require(`${__hooks}/lib/swaps.js`).tidy(e.app);
}, "chore_runs");

// --- Candidates for a free room --------------------------------------------------

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const me = e.auth ? e.auth.id : "";
  e.record.set("created_by", me);
  e.record.set("status", "open");
  e.next();
  const day = e.record.get("day");
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "candidate",
    key: `candidate:${e.record.id}`,
    title: `Interesse am Zimmer: ${e.record.get("name")}`,
    body: day
      ? `Besichtigung am ${wg.german(day)}`
      : `Eingetragen von ${wg.nameOf(e.app, me)}`,
    link: "mitbewohnersuche",
  });
}, "candidates");

onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("created_by", before.get("created_by"));
  e.record.set("status", before.get("status"));
  e.next();
}, "candidates");

onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("user", before.get("user"));
  e.record.set("candidate", before.get("candidate"));
  e.next();
}, "candidate_votes");

onRecordAfterCreateSuccess((e) => {
  e.next();
  require(`${__hooks}/lib/voting.js`).rate(
    e.app,
    e.app.findRecordById("candidates", e.record.get("candidate")),
  );
}, "candidate_votes");

onRecordAfterUpdateSuccess((e) => {
  e.next();
  require(`${__hooks}/lib/voting.js`).rate(
    e.app,
    e.app.findRecordById("candidates", e.record.get("candidate")),
  );
}, "candidate_votes");

// A new week, a changed rule or somebody leaving also has an effect
cronAdd("absprachen", "* * * * *", () => {
  const notices = require(`${__hooks}/lib/notices.js`);
  const voting = require(`${__hooks}/lib/voting.js`);
  require(`${__hooks}/lib/swaps.js`).tidy($app);
  for (const candidate of notices.all($app, "candidates"))
    voting.rate($app, candidate);
});
