/// <reference path="../pb_data/types.d.ts" />

// Who created something always comes from the server
onRecordCreateRequest(
  (e) => {
    e.record.set("created_by", e.auth ? e.auth.id : "");
    e.next();
  },
  "documents",
  "readings",
);
onRecordUpdateRequest(
  (e) => {
    e.record.set("created_by", e.record.original().get("created_by"));
    e.next();
  },
  "documents",
  "readings",
);

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/booking.js`).check(e.app, e.record);
  e.record.set("cleared", false);
  e.next();
}, "bookings");
onRecordUpdateRequest((e) => {
  e.record.set("user", e.record.original().get("user"));
  require(`${__hooks}/lib/booking.js`).check(e.app, e.record);
  e.next();
}, "bookings");

// Everyone only says for themselves whether they eat with the others
onRecordUpdateRequest((e) => {
  const me = e.auth ? e.auth.id : "";
  const others = e.record
    .original()
    .getStringSlice("eaters")
    .filter((id) => id !== me);
  const joins = e.record.getStringSlice("eaters").includes(me);
  e.record.set("eaters", joins ? [...others, me] : others);
  e.next();
}, "meals");
onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const me = e.auth ? e.auth.id : "";
  e.record.set(
    "eaters",
    e.record.getStringSlice("eaters").includes(me) ? [me] : [],
  );
  e.next();
  const title = e.record.get("title");
  const day = wg.german(e.record.get("day"));
  wg.log(e, `Kochplan: ${title} am ${day}`);
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "meal_new",
    key: `meal:${e.record.id}`,
    title: `Am ${day} gibt es ${title}`,
    body: `${wg.nameOf(e.app, e.record.get("cook"))} kocht. Trag ein, ob du mitisst.`,
    link: "kochen",
  });
}, "meals");

onRecordCreateRequest((e) => {
  e.next();
  const items = e.app.findCollectionByNameOrId("move_items");
  const titles = require(`${__hooks}/lib/shared.js`).moveChecklist(
    e.record.get("kind"),
  );
  titles.forEach((title, position) => {
    const item = new Record(items);
    item.set("position", position);
    item.set("move", e.record.id);
    item.set("title", title);
    e.app.save(item);
  });
}, "moves");

onRecordCreateRequest((e) => {
  e.record.set("done", false);
  e.record.set("position", 100); // after the usual points
  e.record.set("done_by", "");
  e.next();
}, "move_items");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  const done = e.record.getBool("done");
  if (done === before.getBool("done"))
    e.record.set("done_by", before.get("done_by"));
  else e.record.set("done_by", done && e.auth ? e.auth.id : "");
  e.next();
}, "move_items");
