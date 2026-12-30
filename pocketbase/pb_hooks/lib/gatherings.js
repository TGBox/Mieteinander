const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);
const wg = require(`${__hooks}/lib/wg.js`);

const LINK = "treffen";
const linkOf = (plan) =>
  plan.get("kind") === "activity" ? "aktivitaeten" : LINK;
const MAX_ITEMS = 40;

/** "am 3.1.2027 um 19:00 Uhr" */
function period(record) {
  const time = record.get("time");
  return `am ${wg.german(record.get("day"))}${time ? ` ${shared.sayTime(time)}` : ""}`;
}

const byId = (app, collection, id) => app.findRecordById(collection, id);

function save(app, collection, values) {
  const record = new Record(app.findCollectionByNameOrId(collection));
  record.load(values);
  app.save(record);
  return record;
}

const answersOf = (app, date, answer) =>
  date
    ? notices
        .all(
          app,
          "gathering_answers",
          "date = {:date} && answer = {:answer}",
          "",
          {
            date,
            answer,
          },
        )
        .map((a) => a.get("user"))
    : [];

/** Those who said yes to the day it finally took place */
const participants = (app, gathering) =>
  answersOf(app, gathering.get("chosen"), "yes");

/** The day somebody sets while planning is the first one to vote on. */
function setFirstDate(app, gathering, author) {
  const date = save(app, "gathering_dates", {
    gathering: gathering.id,
    day: gathering.get("day"),
    time: gathering.get("time"),
    user: author,
  });
  if (author)
    save(app, "gathering_answers", {
      date: date.id,
      user: author,
      answer: "yes",
    });
  gathering.set("chosen", date.id);
  app.save(gathering);
}

function create(e) {
  const me = e.auth ? e.auth.id : "";
  const plan = e.record;
  const cleaning = plan.get("kind") === "cleaning";
  const agenda = shared.linesOf(String(e.requestInfo().body["agenda"] || ""));
  if (cleaning && !plan.get("day"))
    throw new BadRequestError("Wann soll der Großputz sein?");
  if (plan.get("day") && plan.get("day") < shared.localToday())
    throw new BadRequestError("Der Tag ist schon vorbei.");
  if (agenda.length > MAX_ITEMS || agenda.some((line) => line.length > 200))
    throw new BadRequestError(
      `Bitte höchstens ${MAX_ITEMS} Punkte mit je 200 Zeichen eintragen.`,
    );
  plan.set("created_by", me);
  plan.set("chosen", "");
  plan.set("continued", false);
  plan.set("reported_on", "");
  if (!cleaning) {
    plan.set("every", 0);
    plan.set("keep_days", 0);
  }
  e.next();

  if (plan.get("day")) setFirstDate(e.app, plan, me);
  agenda.forEach((title, position) =>
    save(e.app, "agenda_items", {
      gathering: plan.id,
      title,
      position,
      created_by: me,
    }),
  );
  const title = plan.get("title");
  wg.log(e, `${shared.GATHERINGS[plan.get("kind")]} geplant: ${title}`);
  notices.tellOthers(e, {
    kind: "gathering_new",
    key: `gathering:${plan.id}`,
    title: `${shared.GATHERINGS[plan.get("kind")]}: ${title}`,
    body: plan.get("day")
      ? `${wg.nameOf(e.app, me)} plant es ${period(plan)}. Bist du dabei?`
      : `${wg.nameOf(e.app, me)} fragt, wann es euch passt.`,
    link: linkOf(plan),
  });
}

function update(e) {
  const plan = e.record;
  const before = plan.original();
  for (const field of [
    "kind",
    "created_by",
    "continued",
    "reported_on",
    "day",
    "time",
  ])
    plan.set(field, before.get(field));
  if (plan.get("kind") !== "cleaning") plan.set("every", 0);
  const moved = plan.get("chosen") !== before.get("chosen");
  if (moved) {
    const [date] = notices.all(
      e.app,
      "gathering_dates",
      "id = {:id} && gathering = {:gathering}",
      "",
      { id: plan.get("chosen"), gathering: plan.id },
    );
    if (!date) throw new BadRequestError("Diesen Termin gibt es nicht.");
    if (plan.get("reported_on"))
      throw new BadRequestError("Die Zusammenfassung ist schon verschickt.");
    plan.set("day", date.get("day"));
    plan.set("time", date.get("time"));
  }
  e.next();
  if (moved)
    notices.tellOthers(e, {
      kind: "gathering_date",
      key: `moved:${plan.id}:${Date.now()}`,
      title: `Termin steht: ${plan.get("title")}`,
      body: `Es findet ${period(plan)} statt.`,
      link: linkOf(plan),
    });
}

function createDate(e) {
  const me = e.auth ? e.auth.id : "";
  const plan = byId(e.app, "gatherings", e.record.get("gathering"));
  if (plan.get("reported_on"))
    throw new BadRequestError("Die Zusammenfassung ist schon verschickt.");
  if (e.record.get("day") < shared.localToday())
    throw new BadRequestError("Der Tag ist schon vorbei.");
  const same = notices
    .all(e.app, "gathering_dates", "gathering = {:id}", "", { id: plan.id })
    .some(
      (d) =>
        d.get("day") === e.record.get("day") &&
        d.get("time") === e.record.get("time"),
    );
  if (same) throw new BadRequestError("Dieser Termin steht schon zur Wahl.");
  e.record.set("user", me);
  e.next();
  if (me)
    save(e.app, "gathering_answers", {
      date: e.record.id,
      user: me,
      answer: "yes",
    });
  notices.tellOthers(e, {
    kind: "gathering_date",
    // Several proposals in a row are one message
    key: `dates:${plan.id}:${me}:${shared.localToday()}`,
    title: `Terminvorschlag: ${plan.get("title")}`,
    body: `${wg.nameOf(e.app, me)} schlägt vor: ${period(e.record)}. Passt dir das?`,
    link: linkOf(plan),
  });
}

function deleteDate(e) {
  const plan = byId(e.app, "gatherings", e.record.get("gathering"));
  if (plan.get("chosen") === e.record.id)
    throw new BadRequestError("Dieser Termin ist gerade der geplante.");
  e.next();
}

function checkAnswer(e) {
  const date = byId(e.app, "gathering_dates", e.record.get("date"));
  if (byId(e.app, "gatherings", date.get("gathering")).get("reported_on"))
    throw new BadRequestError("Die Zusammenfassung ist schon verschickt.");
  e.next();
}

/** Throws unless this person took part in a cleaning that has begun. */
function checkParticipant(app, plan, user) {
  if (plan.get("kind") !== "cleaning" || plan.get("day") > shared.localToday())
    throw new BadRequestError("Das geht erst, wenn der Großputz begonnen hat.");
  if (!participants(app, plan).includes(user))
    throw new BadRequestError(
      "Die Zusammenfassung schreiben alle, die dabei waren.",
    );
}

function createNote(e) {
  const me = e.auth ? e.auth.id : "";
  checkParticipant(
    e.app,
    byId(e.app, "gatherings", e.record.get("gathering")),
    me,
  );
  e.record.set("user", me);
  if (!e.record.get("text") && e.record.getUnsavedFiles("photos").length === 0)
    throw new BadRequestError("Bitte einen Text oder ein Bild hinzufügen.");
  e.next();
}

/** Sends the finished summary to everyone who was not there. */
function report(e, id) {
  let plan = null;
  e.app.runInTransaction((app) => {
    plan = byId(app, "gatherings", id);
    checkParticipant(app, plan, e.auth.id);
    if (plan.get("reported_on"))
      throw new BadRequestError("Die Zusammenfassung ist schon verschickt.");
    const notes = notices.all(
      app,
      "gathering_notes",
      "gathering = {:id}",
      "created",
      { id },
    );
    if (notes.length === 0)
      throw new BadRequestError("Die Zusammenfassung ist noch leer.");
    plan.set("reported_on", shared.localToday());
    app.save(plan);
    const there = participants(app, plan);
    const text = notes
      .map((n) => n.get("text"))
      .filter(Boolean)
      .join(" · ");
    for (const user of notices.userIds(app))
      if (!there.includes(user))
        notices.notify(app, {
          user,
          kind: "cleaning_report",
          key: `summary:${id}`,
          title: `Zusammenfassung: ${plan.get("title")}`,
          body: (text || "Schau dir die Bilder an.").slice(0, 300),
          link: LINK,
        });
  });
  wg.log(e, `Zusammenfassung verschickt: ${plan.get("title")}`);
}

function createItem(e) {
  const me = e.auth ? e.auth.id : "";
  const plan = byId(e.app, "gatherings", e.record.get("gathering"));
  e.record.set("created_by", me);
  e.record.set("position", 1000); // after the first list
  e.next();
  if (plan.get("created_by") !== me)
    notices.notify(e.app, {
      user: plan.get("created_by"),
      kind: "gathering_agenda",
      key: `item:${e.record.id}`,
      title: `Neuer Punkt: ${plan.get("title")}`,
      body: `${wg.nameOf(e.app, me)}: ${e.record.get("title")}`,
      link: linkOf(plan),
    });
}

function createComment(e) {
  const me = e.auth ? e.auth.id : "";
  const item = byId(e.app, "agenda_items", e.record.get("item"));
  const plan = byId(e.app, "gatherings", item.get("gathering"));
  e.record.set("user", me);
  e.next();
  const concerned = [item.get("created_by"), plan.get("created_by")];
  for (const user of new Set(concerned))
    if (user !== me)
      notices.notify(e.app, {
        user,
        kind: "gathering_agenda",
        key: `comment:${e.record.id}`,
        title: `Anmerkung zu: ${item.get("title")}`.slice(0, 160),
        body: `${wg.nameOf(e.app, me)}: ${e.record.get("text")}`.slice(0, 300),
        link: linkOf(plan),
      });
}

/** Announces the next one of every series a few weeks ahead. */
function continueSeries(app) {
  const today = shared.localToday();
  const last = notices.all(
    app,
    "gatherings",
    'every > 0 && continued = false && day != "" && day < {:today}',
    "",
    { today },
  );
  for (const plan of last) {
    const day = shared.nextInSeries(
      plan.get("day"),
      plan.getInt("every"),
      today,
    );
    if (shared.addDays(day, -shared.ANNOUNCE_DAYS) > today) continue;
    app.runInTransaction((tx) => {
      plan.set("continued", true);
      tx.save(plan);
      const values = { day };
      for (const field of [
        "kind",
        "title",
        "note",
        "time",
        "every",
        "keep_days",
        "created_by",
      ])
        values[field] = plan.get(field);
      const next = save(tx, "gatherings", values);
      setFirstDate(tx, next, "");
      for (const user of notices.userIds(tx))
        notices.notify(tx, {
          user,
          kind: "gathering_new",
          key: `gathering:${next.id}`,
          title: `Großputz: ${next.get("title")}`,
          body: `Der nächste ist ${period(next)}. Bist du dabei?`,
          link: LINK,
        });
    });
  }
}

/** Summaries disappear when the time chosen for them is over. */
function forgetReports(app) {
  const today = shared.localToday();
  for (const plan of notices.all(
    app,
    "gatherings",
    'keep_days > 0 && reported_on != ""',
  )) {
    const end = shared.addDays(
      plan.get("reported_on"),
      plan.getInt("keep_days"),
    );
    if (end >= today) continue;
    for (const note of notices.all(
      app,
      "gathering_notes",
      "gathering = {:id}",
      "",
      { id: plan.id },
    ))
      app.delete(note);
  }
}

module.exports = {
  participants,
  create,
  update,
  createDate,
  deleteDate,
  checkAnswer,
  createNote,
  report,
  createItem,
  createComment,
  continueSeries,
  forgetReports,
};
