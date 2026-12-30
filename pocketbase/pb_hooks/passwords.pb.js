/// <reference path="../pb_data/types.d.ts" />

routerAdd("POST", "/api/wg/password/forgot", (e) => {
  require(`${__hooks}/lib/passwords.js`).forgot(e);
  return e.json(200, {});
});

routerAdd(
  "POST",
  "/api/wg/password/code",
  (e) => e.json(200, require(`${__hooks}/lib/passwords.js`).createCode(e)),
  $apis.requireAuth("users"),
);

routerAdd("POST", "/api/wg/password/reset", (e) => {
  require(`${__hooks}/lib/passwords.js`).reset(e);
  return e.json(200, {});
});

cronAdd("passwoerter", "15 * * * *", () => {
  require(`${__hooks}/lib/passwords.js`).forgetOld($app);
});
