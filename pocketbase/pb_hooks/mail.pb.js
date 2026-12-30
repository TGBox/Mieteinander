/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const today = require(`${__hooks}/lib/shared.js`).localToday();
  const notices = require(`${__hooks}/lib/notices.js`);
  if (notices.all(e.app, "mail_checks", "day = {:today}", "", { today }).length)
    throw new BadRequestError("Der Briefkasten ist heute schon geleert.");
  e.record.set("day", today);
  e.record.set("user", e.auth ? e.auth.id : "");
  e.next();
  require(`${__hooks}/lib/wg.js`).log(e, "Der Briefkasten ist geleert.");
}, "mail_checks");

onRecordCreateRequest((e) => {
  require(`${__hooks}/lib/mail.js`).create(e);
}, "mail_items");
onRecordUpdateRequest((e) => {
  require(`${__hooks}/lib/mail.js`).update(e);
}, "mail_items");
