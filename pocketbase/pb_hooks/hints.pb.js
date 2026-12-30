/// <reference path="../pb_data/types.d.ts" />

// A route of its own, because the server log would otherwise keep the time and
// the network address of every sent hint.
routerAdd(
  "POST",
  "/api/wg/rule-hints",
  (e) => {
    require(`${__hooks}/lib/hints.js`).send(e);
    return e.json(200, {});
  },
  $apis.requireAuth("users"),
  $apis.skipSuccessActivityLog(),
);
