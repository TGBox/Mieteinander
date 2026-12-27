const shared = require(`${__hooks}/lib/shared.js`);
const { all, HOUSEHOLD } = require(`${__hooks}/lib/notices.js`);

const TRANSIT = "https://api.swu.de/mobility/v1/stop";
const WEATHER = "https://api.open-meteo.com/v1/forecast";
// The calendar on the website of the Entsorgungsbetriebe Ulm uses this service.
const WASTE = "https://awido.cubefour.de/WebServices/Awido.Service.svc/secure";
const WASTE_CLIENT = "ebu";
const MAP = "https://overpass-api.de/api/interpreter";
const EVENTS =
  "https://veranstaltungen.ulm.de/leoonline/portals/ulm/veranstaltungen/templates/rss_events.groovy";
const BOARD_SECONDS = 20;
const STOPS_HOURS = 24;
const DEPARTURES_PER_STOP = 8;
const WEATHER_MINUTES = 60;
const WASTE_MINUTES = 24 * 60;
const PLACES_MINUTES = 7 * 24 * 60;
const EVENTS_MINUTES = 3 * 60;
const RETRY_MINUTES = 10;

function request(address, params) {
  const testHost = $os.getenv("WG_OUTSIDE_TEST_URL"); // only set by tests/
  const url = testHost ? address.replace("https:/", testHost) : address;
  const query = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  const res = $http.send({
    url: `${url}?${query}`,
    headers: { "User-Agent": "wg-app" },
    timeout: 40,
  });
  if (res.statusCode !== 200) throw new Error(`${url}: ${res.statusCode}`);
  return res;
}
const get = (url, params) => request(url, params).json;

/** All devices share one answer. If the service fails, the last one is returned as stale. */
function cached(app, key, seconds, load) {
  const text = app.store().get(key);
  const last = text ? JSON.parse(text) : null;
  if (last && Date.now() - Date.parse(last.fetched) < seconds * 1000)
    return last;
  try {
    const next = {
      value: load(),
      fetched: new Date().toISOString(),
      stale: false,
    };
    app.store().set(key, JSON.stringify(next));
    return next;
  } catch (e) {
    app.logger().warn("SWU failed", "error", String(e));
    if (last) return { ...last, stale: true };
    throw new ApiError(502, "Die SWU antwortet gerade nicht.");
  }
}

function departures(app) {
  const stops = app.findRecordById("household", HOUSEHOLD).get("bus_stops");
  const board = cached(app, `board:${stops}`, BOARD_SECONDS, () =>
    stops
      .split(",")
      .filter(Boolean)
      .map((number) =>
        shared.toStop(
          get(`${TRANSIT}/passage/Departures`, {
            StopNumber: number,
            Limit: DEPARTURES_PER_STOP,
          }),
        ),
      ),
  );
  return { stops: board.value, fetched: board.fetched, stale: board.stale };
}

/** All stops of the SWU, sorted by name */
function stopNames(app) {
  return cached(app, "stops", STOPS_HOURS * 3600, () =>
    get(`${TRANSIT}/attributes/BaseData`, {}).StopAttributes.StopData.map(
      (s) => ({ number: s.StopNumber, name: s.StopName }),
    ),
  ).value;
}

function home(app) {
  const record = app.findRecordById("household", HOUSEHOLD);
  const lat = record.getFloat("lat");
  const lon = record.getFloat("lon");
  return lat || lon ? { lat, lon } : null;
}

const feedOf = (app, name) =>
  all(app, "feeds", "name = {:name}", "", { name })[0];

/**
 * Keeps the last answer, so it stays readable when the service is down.
 * "load" runs if the answer is too old or belongs to another place.
 */
function refresh(app, name, place, minutes, load) {
  const feed = feedOf(app, name);
  const age = feed
    ? (Date.now() - Date.parse(feed.getString("fetched"))) / 60000
    : Infinity;
  if (feed && feed.get("place") === place && age < minutes) return;
  const tried = app.store().get(`${name}:tried`);
  if (
    tried &&
    tried.place === place &&
    Date.now() - tried.at < RETRY_MINUTES * 60000
  )
    return;
  app.store().set(`${name}:tried`, { place, at: Date.now() });
  try {
    const { data, save } = load();
    app.runInTransaction((tx) => {
      if (save) save(tx);
      const next =
        feedOf(tx, name) || new Record(tx.findCollectionByNameOrId("feeds"));
      next.load({ name, place, data, fetched: new DateTime() });
      tx.save(next);
    });
  } catch (e) {
    app.logger().warn(`${name} failed`, "error", String(e));
  }
}

function updateWeather(app) {
  const where = home(app);
  if (!where) return;
  // About one kilometre is precise enough and does not give away the address
  const lat = where.lat.toFixed(2);
  const lon = where.lon.toFixed(2);
  refresh(app, "weather", `${lat},${lon}`, WEATHER_MINUTES, () => ({
    data: shared.toForecast(
      get(WEATHER, {
        latitude: lat,
        longitude: lon,
        timezone: "Europe/Berlin",
        forecast_days: 7,
        daily:
          "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max",
      }),
    ),
  }));
}

/** An address from before there were fields is taken apart. */
function addressOf(app) {
  const household = app.findRecordById("household", HOUSEHOLD);
  return household.get("street")
    ? {
        street: household.get("street"),
        house_number: household.get("house_number"),
        zip: household.get("zip"),
        city: household.get("city"),
      }
    : shared.splitAddress(household.get("address"));
}

/** Replaces the fetched dates from today on and leaves everything else alone. */
function saveWaste(tx, dates) {
  const today = shared.localToday();
  const wanted = {};
  for (const { kind, date } of dates)
    if (date >= today) wanted[date + kind] = { kind, date };
  for (const r of all(tx, "waste_dates", "date >= {:today}", "", { today })) {
    const key = r.get("date") + r.get("kind");
    if (wanted[key]) delete wanted[key];
    else if (r.get("source") === WASTE_CLIENT) tx.delete(r);
  }
  const collection = tx.findCollectionByNameOrId("waste_dates");
  for (const entry of Object.values(wanted)) {
    const record = new Record(collection);
    record.load({ ...entry, source: WASTE_CLIENT });
    tx.save(record);
  }
}

function loadWaste({ street, house_number, city }) {
  const none = (state) => ({
    data: { state, until: "" },
    save: (tx) => saveWaste(tx, []),
  });
  if (!shared.isUlm(city)) return none("elsewhere");
  const client = { client: WASTE_CLIENT };
  const [place] = get(`${WASTE}/getPlaces/client=${WASTE_CLIENT}`, {});
  // The whole list is fetched and searched here
  const found = get(`${WASTE}/getGroupedStreets/${place.key}`, client).find(
    (s) => shared.streetKey(s.value) === shared.streetKey(street),
  );
  if (!found) return none("street");
  const part = shared.partOfStreet(
    get(`${WASTE}/getStreetAddons/${found.key}`, client),
    house_number,
  );
  if (!part) return none("number");
  const dates = shared.toWasteDates(
    get(`${WASTE}/getData/${part}`, { fractions: "", ...client }),
  );
  // An empty answer is a fault and must not wipe the known dates
  if (dates.length === 0) throw new Error("no collection dates");
  return {
    data: { state: "ok", until: dates[dates.length - 1].date },
    save: (tx) => saveWaste(tx, dates),
  };
}

function updateWaste(app) {
  const address = addressOf(app);
  if (address.street) {
    const { street, house_number, city } = address;
    refresh(
      app,
      "waste",
      `${street} ${house_number}, ${city}`,
      WASTE_MINUTES,
      () => loadWaste(address),
    );
    return;
  }
  const feed = feedOf(app, "waste");
  if (!feed) return;
  app.runInTransaction((tx) => {
    saveWaste(tx, []);
    tx.delete(feed);
  });
}

function updatePlaces(app) {
  const { street, zip } = addressOf(app);
  if (!street || !zip) return;
  refresh(app, "places", `${street}, ${zip}`, PLACES_MINUTES, () => {
    const where = shared.homeOf(
      get(MAP, { data: shared.streetsQuery(zip) }),
      street,
    );
    if (!where) throw new Error("unknown postal code");
    const places = shared.toPlaces(
      get(MAP, { data: shared.placesQuery(where) }),
      where,
    );
    return {
      data: { exact: where.exact, places },
      // The weather uses it as well
      save: (tx) => {
        const household = tx.findRecordById("household", HOUSEHOLD);
        household.set("lat", where.lat);
        household.set("lon", where.lon);
        tx.save(household);
      },
    };
  });
}

function updateEvents(app) {
  refresh(app, "events", "Ulm", EVENTS_MINUTES, () => {
    const { body } = request(EVENTS, { data_source: "evt_rssfeed_ulm_events" });
    const xml = toString(body);
    if (!xml.includes("<channel>")) throw new Error("no event feed");
    return { data: shared.toEvents(xml, shared.localToday()) };
  });
}

module.exports = {
  departures,
  stopNames,
  updateWeather,
  updateWaste,
  updatePlaces,
  updateEvents,
};
