/// <reference path="../pb_data/types.d.ts" />

// --- Rent ------------------------------------------------------------------------

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/rent.js`).checkItem(e.app, e.record);
  e.next();
}, "rent_items");
onRecordUpdateRequest((e) => {
  require(`${__hooks}/lib/rent.js`).checkItem(e.app, e.record);
  e.next();
}, "rent_items");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/rent.js`).checkPayment(e.app, e.record);
  e.next();
}, "payments");
onRecordUpdateRequest((e) => {
  e.record.set("rent", e.record.original().get("rent"));
  require(`${__hooks}/lib/rent.js`).checkPayment(e.app, e.record);
  e.next();
}, "payments");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/rent.js`).stampMark(e.app, e.record);
  e.next();
}, "payment_marks");

// --- Recipes ------------------------------------------------------------------------

onRecordCreateRequest((e) => {
  const me = e.auth ? e.auth.id : "";
  e.record.set("created_by", me);
  e.record.set(
    "fans",
    e.record.getStringSlice("fans").includes(me) ? [me] : [],
  );
  e.next();
}, "dishes");
onRecordUpdateRequest((e) => {
  const me = e.auth ? e.auth.id : "";
  const before = e.record.original();
  e.record.set("created_by", before.get("created_by"));
  // Only the author can hide a recipe
  if (before.get("created_by") !== me)
    e.record.set("private", before.get("private"));
  // Everyone only picks their own favorites
  const others = before.getStringSlice("fans").filter((id) => id !== me);
  const mine = e.record.getStringSlice("fans").includes(me);
  e.record.set("fans", mine ? [...others, me] : others);
  e.next();
}, "dishes");
