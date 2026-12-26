const shared = require(`${__hooks}/lib/shared.js`);
const { HOUSEHOLD } = require(`${__hooks}/lib/notices.js`);

const TRANSIT = "https://api.swu.de/mobility/v1/stop";
const WEATHER = "https://api.open-meteo.com/v1/forecast";
const BOARD_SECONDS = 20;
const STOPS_HOURS = 24;
const DEPARTURES_PER_STOP = 8;
const WEATHER_MINUTES = 60;
const RETRY_MINUTES = 10;

function get(url, params) {
  const query = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  const res = $http.send({
    url: `${url}?${query}`,
    headers: { "User-Agent": "Mieteinander" },
    timeout: 10,
  });
  if (res.statusCode !== 200) throw new Error(`${url}: ${res.statusCode}`);
  return res.json;
}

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

/** Keeps the last forecast, so it stays readable when the service is down. */
function updateWeather(app) {
  const where = home(app);
  if (!where) return;
  // About one kilometre is precise enough and does not give away the address
  const lat = where.lat.toFixed(2);
  const lon = where.lon.toFixed(2);
  const place = `${lat},${lon}`;
  let feed;
  try {
    feed = app.findFirstRecordByData("feeds", "name", "weather");
  } catch (_) {
    feed = new Record(app.findCollectionByNameOrId("feeds"));
    feed.set("name", "weather");
  }
  const age = (Date.now() - Date.parse(feed.getString("fetched"))) / 60000;
  if (feed.get("place") === place && age < WEATHER_MINUTES) return;
  const tried = app.store().get("weather:tried");
  if (
    tried &&
    tried.place === place &&
    Date.now() - tried.at < RETRY_MINUTES * 60000
  )
    return;
  app.store().set("weather:tried", { place, at: Date.now() });
  try {
    const answer = get(WEATHER, {
      latitude: lat,
      longitude: lon,
      timezone: "Europe/Berlin",
      forecast_days: 7,
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max",
    });
    feed.set("place", place);
    feed.set("data", shared.toForecast(answer));
    feed.set("fetched", new DateTime());
    app.save(feed);
  } catch (e) {
    app.logger().warn("weather failed", "error", String(e));
  }
}

module.exports = { departures, stopNames, updateWeather };
