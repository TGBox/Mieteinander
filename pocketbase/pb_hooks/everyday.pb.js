/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  require(`${__hooks}/lib/own.js`).checkOwner(e);
  const needed = e.record.getBool("needed");
  e.record.set("marked_by", needed && e.auth ? e.auth.id : "");
  e.next();
  // Ingredients of a meal come in bulk and do not need a notice each
  // What is only for one person does not concern the others
  const quiet = e.requestInfo().body["quiet"] || e.record.get("owner");
  if (needed && !quiet) {
    const title = e.record.get("title");
    wg.log(e, `${title} steht auf der Einkaufsliste.`);
    require(`${__hooks}/lib/notices.js`).tellOthers(e, {
      kind: "supply_empty",
      key: `supply:${e.record.id}:${Date.now()}`,
      title: `Bitte mitbringen: ${title}`,
      body: `Von ${wg.nameOf(e.app, e.auth ? e.auth.id : "")} eingetragen`,
      link: "einkauf",
    });
  }
}, "supplies");

onRecordUpdateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  require(`${__hooks}/lib/own.js`).checkOwner(e);
  const before = e.record.original();
  const needed = e.record.getBool("needed");
  const emptied = needed && !before.getBool("needed");
  const me = e.auth ? e.auth.id : "";
  e.record.set(
    "marked_by",
    emptied ? me : needed ? before.get("marked_by") : "",
  );
  e.next();
  const quiet = e.requestInfo().body["quiet"] || e.record.get("owner");
  if (emptied && !quiet) {
    const title = e.record.get("title");
    wg.log(e, `${title} ist leer.`);
    require(`${__hooks}/lib/notices.js`).tellOthers(e, {
      kind: "supply_empty",
      key: `supply:${e.record.id}:${Date.now()}`,
      title: `${title} ist leer`,
      body: "Bitte beim nächsten Einkauf mitbringen.",
      link: "einkauf",
    });
  }
}, "supplies");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  wg.checkAbsence(e.record); // same rule: the end is not before the start
  const me = e.auth ? e.auth.id : "";
  e.record.set("created_by", me);
  e.next();
  const title = e.record.get("title");
  const when = wg.german(e.record.get("from"));
  wg.log(e, `Neu im Kalender: ${title} am ${when}`);
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "event_new",
    key: `event:${e.record.id}`,
    title: `Neu im Kalender: ${title}`,
    body: `${wg.nameOf(e.app, me)}, ${when}${e.record.get("time") ? ` um ${e.record.get("time")} Uhr` : ""}`,
    link: "kalender",
  });
}, "events");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/lib/wg.js`).checkAbsence(e.record);
  e.record.set("created_by", e.record.original().get("created_by"));
  e.next();
}, "events");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const me = e.auth ? e.auth.id : "";
  e.record.set("created_by", me);
  e.record.set("status", "open");
  e.record.set("reported_on", "");
  e.next();
  const title = e.record.get("title");
  wg.log(e, `Neuer Schaden: ${title}`);
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "damage",
    key: `damage:${e.record.id}:open`,
    title: `Neuer Schaden: ${title}`,
    body: `Von ${wg.nameOf(e.app, me)} gemeldet`,
    link: "wohnung",
  });
}, "damages");

onRecordUpdateRequest((e) => {
  const before = e.record.original();
  const status = e.record.get("status");
  e.record.set("created_by", before.get("created_by"));
  if (status === "open") e.record.set("reported_on", "");
  else if (!e.record.get("reported_on"))
    e.record.set(
      "reported_on",
      require(`${__hooks}/lib/shared.js`).localToday(),
    );
  e.next();
  if (status === before.get("status")) return;
  const text = `${e.record.get("title")}: ${
    {
      open: "doch noch nicht gemeldet",
      reported: "Vermieter ist informiert",
      repair: "Reparatur ist geplant",
      done: "ist behoben",
    }[status]
  }`;
  require(`${__hooks}/lib/wg.js`).log(e, text);
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "damage",
    key: `damage:${e.record.id}:${status}:${Date.now()}`,
    title: text,
    body: "",
    link: "wohnung",
  });
}, "damages");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  e.record.set("created_by", e.auth ? e.auth.id : "");
  e.next();
  const title = e.record.get("title");
  const day = e.record.get("day");
  wg.log(e, `Vom Vermieter: ${title}`);
  require(`${__hooks}/lib/notices.js`).tellOthers(e, {
    kind: "landlord_new",
    key: `landlord:${e.record.id}`,
    title: `Vom Vermieter: ${title}`,
    body: day ? `Termin am ${wg.german(day)}` : "",
    link: "wohnung",
  });
}, "landlord_news");

onRecordUpdateRequest((e) => {
  e.record.set("created_by", e.record.original().get("created_by"));
  e.next();
}, "landlord_news");
