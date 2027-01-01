const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);
const wg = require(`${__hooks}/lib/wg.js`);

const LINK = "post";
const WHAT = { letter: "Brief", parcel: "Paket" };

/** "Paket (Schuhe)" */
function describe(item) {
  const title = item.get("title");
  return WHAT[item.get("kind")] + (title ? ` (${title})` : "");
}

/** "am 3.1.2027 zwischen 10:00 und 12:00 Uhr" */
function period(item) {
  const from = item.get("time_from");
  const until = item.get("time_until");
  const time =
    from && until
      ? ` zwischen ${from} und ${until} Uhr`
      : from
        ? ` ab ${from} Uhr`
        : until
          ? ` bis ${until} Uhr`
          : "";
  return `am ${wg.german(item.get("day"))}${time}`;
}

function checkPeriod(item) {
  if (item.get("state") === "expected" && !item.get("day"))
    throw new BadRequestError("Wann soll das Paket kommen?");
  const until = item.get("time_until");
  if (until && until <= item.get("time_from"))
    throw new BadRequestError("Das Ende liegt vor dem Anfang.");
}

function arrived(e) {
  e.record.set("arrived_by", e.auth ? e.auth.id : "");
  e.record.set("arrived_on", shared.localToday());
}

function tellRecipient(e) {
  const user = e.record.get("user");
  wg.log(
    e,
    `${WHAT[e.record.get("kind")]} für ${wg.nameOf(e.app, user)} ist da.`,
  );
  if (e.auth && e.auth.id === user) return;
  notices.notify(e.app, {
    user,
    kind: "mail_here",
    key: `mail:${e.record.id}`,
    title: `Für dich ist da: ${describe(e.record)}`,
    body: e.record.get("note").slice(0, 200),
    link: LINK,
  });
}

function create(e) {
  const me = e.auth ? e.auth.id : "";
  const item = e.record;
  const expected = item.get("state") === "expected";
  item.set("created_by", me);
  item.set("home", []);
  if (expected) {
    // Everyone announces their own parcels
    item.set("user", me);
    item.set("kind", "parcel");
    item.set("arrived_by", "");
    item.set("arrived_on", "");
  } else {
    item.set("state", "waiting");
    arrived(e);
  }
  checkPeriod(item);
  e.next();
  if (!expected) return tellRecipient(e);
  notices.tellOthers(e, {
    kind: "mail_expected",
    key: `expected:${item.id}`,
    title: `${wg.nameOf(e.app, me)} erwartet ein Paket`,
    body: `Es soll ${period(item)} kommen. Bist du da?`,
    link: LINK,
  });
}

function update(e) {
  const me = e.auth ? e.auth.id : "";
  const item = e.record;
  const before = item.original();
  const keep = (names) => {
    for (const name of names) item.set(name, before.get(name));
  };
  keep(["user", "kind", "created_by", "arrived_by", "arrived_on"]);
  const mine = [before.get("user"), before.get("created_by")].includes(me);
  if (!mine) {
    keep(["title", "day", "time_from", "time_until"]);
    const photos = item.getStringSlice("photos");
    if (before.getStringSlice("photos").some((p) => !photos.includes(p)))
      throw new ForbiddenError(
        "Fotos löschen kann nur, für wen die Post ist oder wer sie eingetragen hat.",
      );
  }

  const from = before.get("state");
  const to = item.get("state");
  const arrives = from === "expected" && to === "waiting";
  // Whoever reports the arrival can say where to find it
  if (!mine && !arrives) keep(["note"]);
  if (from !== to) {
    const undo =
      from === "waiting" && to === "expected" && before.get("day") !== "";
    const allowed =
      arrives ||
      (undo && (mine || before.get("arrived_by") === me)) ||
      (mine && from !== "expected" && to !== "expected");
    if (!allowed)
      throw new BadRequestError(
        "Abholen kann die Post nur, für wen sie ist oder wer sie eingetragen hat.",
      );
    if (arrives) arrived(e);
    if (undo) {
      item.set("arrived_by", "");
      item.set("arrived_on", "");
    }
  }

  // Everyone only speaks for themselves
  const known = before.getStringSlice("home");
  const home = item.getStringSlice("home").includes(me);
  const others = known.filter((id) => id !== me);
  item.set("home", home ? [...others, me] : others);
  checkPeriod(item);
  e.next();

  if (arrives) tellRecipient(e);
  if (home && !known.includes(me) && item.get("user") !== me)
    notices.notify(e.app, {
      user: item.get("user"),
      kind: "mail_expected",
      key: `home:${item.id}:${me}`,
      title: `${wg.nameOf(e.app, me)} ist für dein Paket zuhause`,
      body: `${describe(item)} ${period(item)}`,
      link: LINK,
    });
}

module.exports = { create, update };
