/// <reference path="../pb_data/types.d.ts" />

// Colors as #rrggbb. "tint" replaces the named color of a person, the other two color the app
// for the person who chose them. Empty means the usual color.

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    for (const name of ["tint", "accent", "highlight"])
      users.fields.add(
        new TextField({ name, max: 7, pattern: "^(#[0-9a-f]{6})?$" }),
      );
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    for (const name of ["tint", "accent", "highlight"])
      users.fields.removeByName(name);
    app.save(users);
  },
);
