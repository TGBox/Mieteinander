/// <reference path="../pb_data/types.d.ts" />

routerAdd(
  "GET",
  "/api/wg/departures",
  (e) => e.json(200, require(`${__hooks}/lib/outside.js`).departures(e.app)),
  $apis.requireAuth("users"),
);

// POST keeps the address out of the request log
routerAdd(
  "POST",
  "/api/wg/locate",
  (e) => {
    const text = String(e.requestInfo().body["text"] || "").trim();
    if (text.length < 3 || text.length > 200)
      throw new BadRequestError("Gib Straße, Hausnummer und Ort ein.");
    try {
      return e.json(200, require(`${__hooks}/lib/outside.js`).locate(text));
    } catch (_) {
      throw new ApiError(502, "Die Adresssuche antwortet gerade nicht.");
    }
  },
  $apis.requireAuth("users"),
);

cronAdd("wetter", "* * * * *", () => {
  require(`${__hooks}/lib/outside.js`).updateWeather($app);
});
