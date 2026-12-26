/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const MINE = "user = @request.auth.id";
    const users = app.findCollectionByNameOrId("users");
    const text = (name, max, required) => ({
      name,
      type: "text",
      max,
      required: !!required,
    });
    const day = (name, required) => ({
      name,
      type: "text",
      pattern: "^\\d{4}-\\d{2}-\\d{2}$",
      required: !!required,
    });
    const user = (name, required) => ({
      name,
      type: "relation",
      collectionId: users.id,
      maxSelect: 1,
      cascadeDelete: false,
      required: !!required,
    });
    const choice = (name, values) => ({
      name,
      type: "select",
      maxSelect: 1,
      required: true,
      values,
    });
    const whole = (name, max) => ({
      name,
      type: "number",
      onlyInt: true,
      min: 0,
      max,
    });
    const bool = (name) => ({ name, type: "bool" });
    const created = { name: "created", type: "autodate", onCreate: true };
    const collection = (name, fields, options) => {
      const c = new Collection({
        type: "base",
        name,
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: SIGNED_IN,
        updateRule: SIGNED_IN,
        deleteRule: SIGNED_IN,
        fields,
        ...options,
      });
      app.save(c);
      return c;
    };

    collection("documents", [
      text("title", 100, true),
      text("note", 500),
      day("deadline"),
      whole("remind_days", 366),
      {
        name: "files",
        type: "file",
        maxSelect: 10,
        maxSize: 10 * 1024 * 1024,
        mimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
        // Contracts can only be opened by people who are signed in
        protected: true,
      },
      user("created_by"),
      created,
    ]);

    const meters = collection("meters", [
      text("title", 80, true),
      text("number", 60), // the number printed on the meter
      text("place", 80),
      choice("unit", ["kWh", "m³", "Einheiten"]),
      created,
    ]);
    collection(
      "readings",
      [
        {
          name: "meter",
          type: "relation",
          collectionId: meters.id,
          maxSelect: 1,
          cascadeDelete: true,
          required: true,
        },
        { name: "value", type: "number", min: 0 },
        day("day", true),
        user("created_by"),
        created,
      ],
      {
        indexes: [
          "CREATE UNIQUE INDEX idx_readings_day ON readings (meter, day)",
        ],
      },
    );

    collection(
      "bookings",
      [
        choice("what", ["washer", "bath"]),
        user("user", true),
        { name: "start", type: "date", required: true },
        { name: "end", type: "date", required: true },
        // When to remind of the clothes line, counted from the end. 0 means never.
        whole("dry_hours", 96),
        bool("cleared"),
        created,
      ],
      {
        createRule: `${SIGNED_IN} && ${MINE}`,
        updateRule: MINE,
        deleteRule: MINE,
      },
    );

    collection("meals", [
      day("day", true),
      text("title", 100, true),
      text("note", 300),
      user("cook"),
      {
        name: "eaters",
        type: "relation",
        collectionId: users.id,
        maxSelect: 50,
        cascadeDelete: false,
      },
      created,
    ]);

    collection("loans", [
      text("title", 100, true),
      // One side can be somebody who does not live here
      user("owner"),
      user("borrower"),
      text("outside", 80),
      day("back_on"),
      bool("returned"),
      created,
    ]);

    const moves = collection("moves", [
      text("name", 80, true),
      choice("kind", ["in", "out"]),
      day("day", true),
      text("note", 500),
      created,
    ]);
    collection("move_items", [
      {
        name: "move",
        type: "relation",
        collectionId: moves.id,
        maxSelect: 1,
        cascadeDelete: true,
        required: true,
      },
      text("title", 150, true),
      whole("position", 100),
      bool("done"),
      user("done_by"),
      created,
    ]);

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, "deadline", "laundry", "meal_new", "loan_due"];
    off.maxSelect = off.values.length;
    app.save(settings);

    // Every change reloads all lists of a device, and there are more lists now
    const limits = app.settings();
    limits.rateLimits.rules = limits.rateLimits.rules.map((rule) =>
      rule.label === "/api/" ? { ...rule, maxRequests: 1000 } : rule,
    );
    app.save(limits);
  },
  (app) => {
    for (const name of [
      "move_items",
      "moves",
      "loans",
      "meals",
      "bookings",
      "readings",
      "meters",
      "documents",
    ])
      app.delete(app.findCollectionByNameOrId(name));
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.slice(0, -4);
    off.maxSelect = off.values.length;
    app.save(settings);
  },
);
