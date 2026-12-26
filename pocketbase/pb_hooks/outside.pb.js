/// <reference path="../pb_data/types.d.ts" />

routerAdd(
  "GET",
  "/api/wg/departures",
  (e) => e.json(200, require(`${__hooks}/lib/outside.js`).departures(e.app)),
  $apis.requireAuth("users"),
);

routerAdd(
  "GET",
  "/api/wg/stops",
  (e) => e.json(200, require(`${__hooks}/lib/outside.js`).stopNames(e.app)),
  $apis.requireAuth("users"),
);

cronAdd("wetter", "* * * * *", () => {
  require(`${__hooks}/lib/outside.js`).updateWeather($app);
});
