/// <reference path="../pb_data/types.d.ts" />

// --- Regular tasks and costs ---------------------------------------------------

routerAdd(
  "POST",
  "/api/wg/routines/{id}/done",
  (e) => {
    require(`${__hooks}/lib/routines.js`).finish(e, e.request.pathValue("id"));
    return e.json(200, {});
  },
  $apis.requireAuth("users"),
);

onRecordCreateRequest((e) => {
  const shared = require(`${__hooks}/lib/shared.js`);
  // Never fills in the past
  e.record.set("booked_until", shared.addDays(shared.localToday(), -1));
  e.next();
}, "regular_costs");
onRecordUpdateRequest((e) => {
  e.record.set("booked_until", e.record.original().get("booked_until"));
  e.next();
}, "regular_costs");
cronAdd("fixkosten", "* * * * *", () => {
  require(`${__hooks}/lib/routines.js`).bookCosts($app);
});

// --- Polls and pinboard ----------------------------------------------------------

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const options = require(`${__hooks}/lib/shared.js`).linesOf(
    e.record.get("options"),
  );
  if (options.length < 2 || options.length > 12)
    throw new BadRequestError("Bitte 2 bis 12 Antworten eintragen.");
  const me = e.auth ? e.auth.id : "";
  e.record.set("options", options.join("\n"));
  e.record.set("closed", false);
  e.record.set("created_by", me);
  e.next();
  const title = e.record.get("title");
  wg.log(e, `Neue Umfrage: ${title}`);
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "poll_new",
    key: `poll:${e.record.id}`,
    title: `Umfrage: ${title}`,
    body: `Von ${wg.nameOf(e.app, me)}. Was meinst du?`,
    link: "pinnwand",
  });
}, "polls");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  for (const field of ["title", "options", "multiple", "created_by"])
    e.record.set(field, before.get(field));
  e.next();
}, "polls");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/polls.js`).check(e.app, e.record);
  e.next();
}, "poll_votes");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("poll", before.get("poll"));
  e.record.set("user", before.get("user"));
  require(`${__hooks}/lib/polls.js`).check(e.app, e.record);
  e.next();
}, "poll_votes");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const me = e.auth ? e.auth.id : "";
  e.record.set("created_by", me);
  e.next();
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "pin_new",
    key: `pin:${e.record.id}`,
    title: `${wg.nameOf(e.app, me)} an der Pinnwand`,
    body: e.record.get("text").slice(0, 150),
    link: "pinnwand",
  });
}, "pins");
onRecordUpdateRequest((e) => {
  e.record.set("created_by", e.record.original().get("created_by"));
  e.next();
}, "pins");

// --- Links that work without an account --------------------------------------------

onRecordCreateRequest((e) => {
  e.record.set("token", $security.randomString(40));
  e.record.set("created_by", e.auth ? e.auth.id : "");
  e.next();
}, "guest_links");
onRecordCreateRequest((e) => {
  e.record.set("token", $security.randomString(40));
  e.next();
}, "calendar_links");

// The token is in the body, so that it does not end up in the server log
routerAdd("POST", "/api/wg/guest", (e) =>
  e.json(
    200,
    require(`${__hooks}/lib/links.js`).guestView(
      e.app,
      String(e.requestInfo().body["token"] || ""),
    ),
  ),
);

// Calendar apps need the token in the address, so a successful visit is not logged
routerAdd(
  "GET",
  "/api/wg/calendar/{file}",
  (e) => {
    const token = e.request.pathValue("file").replace(/\.ics$/, "");
    const text = require(`${__hooks}/lib/links.js`).calendar(e.app, token);
    e.response.header().set("Content-Type", "text/calendar; charset=utf-8");
    e.response.header().set("Cache-Control", "private, no-store");
    return e.string(200, text);
  },
  $apis.skipSuccessActivityLog(),
);
