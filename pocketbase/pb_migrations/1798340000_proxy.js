/// <reference path="../pb_data/types.d.ts" />

// Behind the HTTPS proxy all phones share one address. Without this, they would also share
// the limit for sign-in attempts. The port itself is only open on the server.
migrate(
  (app) => {
    const settings = app.settings();
    settings.trustedProxy.headers = ["X-Forwarded-For"];
    app.save(settings);
  },
  (app) => {
    const settings = app.settings();
    settings.trustedProxy.headers = [];
    app.save(settings);
  },
);
