/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).create(e);
}, "gatherings");
onRecordUpdateRequest((e) => {
  // Mistakes can still be corrected in the admin interface
  if (e.hasSuperuserAuth()) return e.next();
  require(`${__hooks}/lib/gatherings.js`).update(e);
}, "gatherings");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).createDate(e);
}, "gathering_dates");
onRecordDeleteRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).deleteDate(e);
}, "gathering_dates");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).checkAnswer(e);
}, "gathering_answers");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("date", before.get("date"));
  e.record.set("user", before.get("user"));
  require(`${__hooks}/lib/gatherings.js`).checkAnswer(e);
}, "gathering_answers");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).createNote(e);
}, "gathering_notes");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("gathering", before.get("gathering"));
  e.record.set("user", before.get("user"));
  e.next();
}, "gathering_notes");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).createItem(e);
}, "agenda_items");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  for (const field of ["gathering", "position", "created_by"])
    e.record.set(field, before.get(field));
  e.next();
}, "agenda_items");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/gatherings.js`).createComment(e);
}, "agenda_comments");
onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("item", before.get("item"));
  e.record.set("user", before.get("user"));
  e.next();
}, "agenda_comments");

routerAdd(
  "POST",
  "/api/wg/gatherings/{id}/report",
  (e) => {
    require(`${__hooks}/lib/gatherings.js`).report(
      e,
      e.request.pathValue("id"),
    );
    return e.json(200, {});
  },
  $apis.requireAuth("users"),
);

cronAdd("treffen", "5 * * * *", () => {
  const gatherings = require(`${__hooks}/lib/gatherings.js`);
  gatherings.continueSeries($app);
  gatherings.forgetReports($app);
});
