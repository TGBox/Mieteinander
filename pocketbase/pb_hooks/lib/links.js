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

/** The collections behind the calendar, by the names shared/agenda.ts uses */
const DATED = {
  users: "users",
  chores: "chores",
  runs: "chore_runs",
  absences: "absences",
  tasks: "tasks",
  routines: "routines",
  events: "events",
  gatherings: "gatherings",
  mail: "mail_items",
  waste: "waste_dates",
  landlordNews: "landlord_news",
  documents: "documents",
  contracts: "contracts",
  moves: "moves",
  candidates: "candidates",
  meals: "meals",
};

/** What concerns this person or everyone, for the calendar on the phone */
function calendar(app, token) {
  const me = byToken(app, "calendar_links", token).get("user");
  const today = shared.localToday();
  const dated = {};
  for (const key of Object.keys(DATED))
    dated[key] = all(app, DATED[key]).map((r) =>
      JSON.parse(JSON.stringify(r.publicExport())),
    );
  return shared.toCalendar(
    shared.toFeed(
      shared.agendaOf(dated, me),
      shared.addDays(today, -PAST_DAYS),
      today,
    ),
    new Date(),
  );
}

module.exports = { guestView, calendar };
