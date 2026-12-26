const shared = require(`${__hooks}/lib/shared.js`);
const { HOUSEHOLD } = require(`${__hooks}/lib/notices.js`);

const TRANSIT = "https://api.transitous.org/api";
const WEATHER = "https://api.open-meteo.com/v1/forecast";
const DEFAULT_RADIUS = 600;
const BOARD_SECONDS = 45;
const WEATHER_MINUTES = 60;
const RETRY_MINUTES = 10;

function get(url, params) {
  const query = Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  // Transitous asks for a way to reach whoever runs the app. WG_CONTACT is optional.
  const contact = $os.getenv("WG_CONTACT");
  const res = $http.send({
    url: `${url}?${query}`,
    headers: {
      "User-Agent": `Mieteinander/0.3.0${contact ? ` (${contact})` : ""}`,
    },
    timeout: 15,
  });
  if (res.statusCode !== 200) throw new Error(`${url}: ${res.statusCode}`);
  return res.json;
}

function home(app) {
  const record = app.findRecordById("household", HOUSEHOLD);
  const lat = record.getFloat("lat");
  const lon = record.getFloat("lon");
  if (!lat && !lon) return null;
  return { lat, lon, radius: record.getInt("bus_radius") || DEFAULT_RADIUS };
}

/** Finds an address. Returns up to five matches. */
function locate(text) {
  return get(`${TRANSIT}/v1/geocode`, { text, language: "de" })
    .filter((m) => m.type !== "STOP")
    .slice(0, 5)
    .map((m) => {
      const areas = m.areas || [];
      const town = areas.find((a) => a.default) || areas[areas.length - 1];
      return {
        label: [m.name, [m.zip, town && town.name].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(", "),
        lat: m.lat,
        lon: m.lon,
      };
    });
}

/** Shared by all devices, so the timetable service only gets one request per interval. */
function departures(app) {
  const place = home(app);
  if (!place) return { stops: [], fetched: "", stale: false };
  const key = `board:${place.lat}:${place.lon}:${place.radius}`;
  const cached = app.store().get(key);
  const last = cached ? JSON.parse(cached) : null;
  if (last && Date.now() - Date.parse(last.fetched) < BOARD_SECONDS * 1000)
    return last;
  try {
    const answer = get(`${TRANSIT}/v5/stoptimes`, {
      center: `${place.lat},${place.lon}`,
      radius: place.radius,
      exactRadius: true,
      n: 100,
      mode: "BUS",
      language: "de",
    });
    const board = {
      stops: shared.toBoard(answer, place),
      fetched: new Date().toISOString(),
      stale: false,
    };
    app.store().set(key, JSON.stringify(board));
    return board;
  } catch (e) {
    app.logger().warn("departures failed", "error", String(e));
    if (last) return { ...last, stale: true };
    throw new ApiError(502, "Der Fahrplandienst antwortet gerade nicht.");
  }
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

module.exports = { locate, departures, updateWeather };
