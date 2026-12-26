/// <reference path="../pb_data/types.d.ts" />

cronAdd("erinnerungen", "* * * * *", () => {
  const notices = require(`${__hooks}/lib/notices.js`);
  notices.remind($app);
  notices.deliver($app);
});

cronAdd("aufraeumen", "30 3 * * *", () => {
  require(`${__hooks}/lib/notices.js`).cleanUp($app);
});

// People can only mark their notices as read
onRecordUpdateRequest((e) => {
  const read = e.record.getBool("read");
  const before = e.record.original();
  for (const field of [
    "user",
    "kind",
    "key",
    "title",
    "body",
    "link",
    "pushed",
  ])
    e.record.set(field, before.get(field));
  e.record.set("read", read);
  e.next();
}, "notices");

onRecordCreateRequest((e) => {
  const notices = require(`${__hooks}/lib/notices.js`);
  const endpoint = e.record.get("endpoint");
  if (!notices.isPushService(endpoint))
    throw new BadRequestError(
      "Dieser Browser nutzt einen unbekannten Benachrichtigungsdienst.",
    );
  // A shared browser belongs to whoever switched notifications on last
  for (const old of notices.all(
    e.app,
    "push_devices",
    "endpoint = {:endpoint}",
    "",
    { endpoint },
  ))
    e.app.delete(old);
  e.next();
}, "push_devices");

routerAdd(
  "GET",
  "/api/wg/push-key",
  (e) =>
    e.json(200, {
      key: require(`${__hooks}/lib/notices.js`).pushKeys(e.app).get("public"),
    }),
  $apis.requireAuth("users"),
);

routerAdd(
  "POST",
  "/api/wg/push-test",
  (e) =>
    e.json(200, {
      sent: require(`${__hooks}/lib/notices.js`).push(e.app, e.auth.id, {
        title: "Es klappt",
        body: "So sehen Benachrichtigungen von Mieteinander aus.",
        link: "konto",
        tag: "test",
      }),
    }),
  $apis.requireAuth("users"),
);
