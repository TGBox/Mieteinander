/// <reference path="../pb_data/types.d.ts" />

// Pictures of letters, receipts and rooms could be opened by everyone who knew their address,
// and an account with tasks, absences or bookings could not be deleted.
migrate(
  (app) => {
    for (const name of [
      "damages",
      "mail_items",
      "gathering_notes",
      "stashes",
      "purchases",
      "servings",
    ]) {
      const c = app.findCollectionByNameOrId(name);
      c.fields.getByName("photos").protected = true;
      app.save(c);
    }
    for (const [name, field] of [
      ["tasks", "assignee"],
      ["absences", "user"],
      ["bookings", "user"],
    ]) {
      const c = app.findCollectionByNameOrId(name);
      c.fields.getByName(field).cascadeDelete = true;
      app.save(c);
    }
    // Long enough that pictures on an open page do not have to be loaded all the time
    const users = app.findCollectionByNameOrId("users");
    users.fileToken.duration = 60 * 60;
    app.save(users);
  },
  (app) => {
    for (const name of [
      "damages",
      "mail_items",
      "gathering_notes",
      "stashes",
      "purchases",
      "servings",
    ]) {
      const c = app.findCollectionByNameOrId(name);
      c.fields.getByName("photos").protected = false;
      app.save(c);
    }
    for (const [name, field] of [
      ["tasks", "assignee"],
      ["absences", "user"],
      ["bookings", "user"],
    ]) {
      const c = app.findCollectionByNameOrId(name);
      c.fields.getByName(field).cascadeDelete = false;
      app.save(c);
    }
    const users = app.findCollectionByNameOrId("users");
    users.fileToken.duration = 180;
    app.save(users);
  },
);
