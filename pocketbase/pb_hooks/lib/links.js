const shared = require(`${__hooks}/lib/shared.js`);
const { all, HOUSEHOLD } = require(`${__hooks}/lib/notices.js`);

const PAST_DAYS = 60;

function byToken(app, collection, token) {
  const found =
    token.length === 40
      ? all(app, collection, "token = {:token}", "", { token })
      : [];
  if (found.length === 0)
    throw new NotFoundError("Dieser Link ist nicht mehr gültig.");
  return found[0];
}

/** Only what visitors need. Nothing about the people who live here. */
function guestView(app, token) {
  const until = byToken(app, "guest_links", token).get("until");
  if (until && until < shared.localToday())
    throw new NotFoundError("Dieser Link ist nicht mehr gültig.");
  const home = app.findRecordById("household", HOUSEHOLD);
  let stops = [];
  try {
    stops = require(`${__hooks}/lib/outside.js`).departures(app).stops;
  } catch (_) {
    // The rest is useful without the bus as well
  }
  return {
    address: home.get("address"),
    rules: home.get("rules"),
    wifi_name: home.get("wifi_name"),
    wifi_password: home.get("wifi_password"),
    wifi_security: home.get("wifi_security"),
    stops,
  };
}

/** What concerns this person or everyone, for the calendar on the phone */
function calendar(app, token) {
  const me = byToken(app, "calendar_links", token).get("user");
  const today = shared.localToday();
  const since = shared.addDays(today, -PAST_DAYS);
  const on = (record, field, title) => ({
    uid: record.id,
    from: record.get(field),
    until: record.get(field),
    title,
  });
  const from = (name, filter) => all(app, name, filter, "", { since, me });
  return shared.toCalendar(
    [
      ...from("events", "until >= {:since}").map((r) => ({
        uid: r.id,
        from: r.get("from"),
        until: r.get("until"),
        time: r.get("time"),
        title: r.get("title"),
        note: r.get("note"),
      })),
      ...from("gatherings", "day >= {:since}").map((r) => ({
        ...on(r, "day", r.get("title")),
        time: shared.isClock(r.get("time")) ? r.get("time") : "",
        note: [r.get("time"), r.get("note")].filter(Boolean).join("\n"),
      })),
      ...from("chore_runs", "assignee = {:me} && week >= {:since}").map(
        (r) => ({
          uid: r.id,
          from: r.get("week"),
          until: shared.addDays(r.get("week"), 6),
          title: `Putzdienst: ${app.findRecordById("chores", r.get("chore")).get("title")}`,
        }),
      ),
      ...from("waste_dates", "date >= {:since}").map((r) =>
        on(r, "date", `${shared.wasteLabel(r.get("kind"))} wird abgeholt`),
      ),
      ...from("tasks", 'assignee = {:me} && done = false && due_on != ""').map(
        (r) => on(r, "due_on", r.get("title")),
      ),
      ...from("routines", 'assignee = {:me} || assignee = ""').map((r) =>
        on(r, "next_on", r.get("title")),
      ),
      ...from("landlord_news", "day >= {:since}").map((r) =>
        on(r, "day", r.get("title")),
      ),
      ...from("documents", "deadline >= {:since}").map((r) =>
        on(r, "deadline", `Frist: ${r.get("title")}`),
      ),
      ...from("contracts", "cancel_by >= {:since}")
        .filter((r) => {
          const holders = r.getStringSlice("holders");
          return holders.length === 0 || holders.includes(me);
        })
        .map((r) => on(r, "cancel_by", `${r.get("title")} kündigen`)),
      ...from("moves", "day >= {:since}").map((r) =>
        on(
          r,
          "day",
          `${r.get("name")} zieht ${r.get("kind") === "in" ? "ein" : "aus"}`,
        ),
      ),
      ...from(
        "meals",
        "day >= {:since} && (cook = {:me} || eaters.id ?= {:me})",
      ).map((r) => on(r, "day", `Essen: ${r.get("title")}`)),
      ...from("users", 'birthday != ""').map((r) => ({
        ...on(r, "birthday", `${r.get("name")} hat Geburtstag`),
        yearly: true,
      })),
    ],
    new Date(),
  );
}

module.exports = { guestView, calendar };
