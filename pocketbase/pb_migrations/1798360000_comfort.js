/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const AUTHOR = "created_by = @request.auth.id";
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
    const whole = (name, min, max) => ({
      name,
      type: "number",
      onlyInt: true,
      min,
      max,
    });
    const bool = (name) => ({ name, type: "bool" });
    const category = {
      name: "category",
      type: "select",
      maxSelect: 1,
      values: ["food", "household", "fixed", "home", "leisure", "other"],
    };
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

    // Blocks of the start page in their order, separated by commas. Empty means the usual ones.
    users.fields.add(new TextField({ name: "start", max: 200 }));
    app.save(users);
    const household = app.findCollectionByNameOrId("household");
    household.fields.add(new TextField({ name: "rules", max: 3000 }));
    app.save(household);

    // One ingredient per line
    const meals = app.findCollectionByNameOrId("meals");
    meals.fields.add(new TextField({ name: "ingredients", max: 1000 }));
    app.save(meals);
    collection("dishes", [
      text("title", 100, true),
      text("ingredients", 1000),
      text("note", 300),
      created,
    ]);

    // The next date is always counted from the day it was really done
    collection("routines", [
      text("title", 100, true),
      whole("days", 1, 1100),
      day("next_on", true),
      user("assignee"),
      bool("rotate"),
      day("last_on"),
      created,
    ]);

    const purchases = app.findCollectionByNameOrId("purchases");
    purchases.fields.add(new SelectField(category));
    const status = purchases.fields.getByName("status");
    status.values = [...status.values, "auto"];
    purchases.deleteRule =
      '(buyer = @request.auth.id && status != "paid") || status = "auto"';
    app.save(purchases);
    collection("regular_costs", [
      text("title", 100, true),
      {
        name: "amount",
        type: "number",
        onlyInt: true,
        min: 1,
        required: true,
      },
      category,
      day("first_due", true),
      whole("every", 1, 12),
      text("note", 200),
      // Everything up to this day is already in "purchases"
      day("booked_until"),
      created,
    ]);

    const polls = collection(
      "polls",
      [
        text("title", 150, true),
        text("options", 1500, true), // one per line, never changed afterwards
        bool("multiple"),
        bool("closed"),
        user("created_by"),
        created,
      ],
      { updateRule: AUTHOR, deleteRule: AUTHOR },
    );
    collection(
      "poll_votes",
      [
        {
          name: "poll",
          type: "relation",
          collectionId: polls.id,
          maxSelect: 1,
          cascadeDelete: true,
          required: true,
        },
        { ...user("user", true), cascadeDelete: true },
        // Positions in "options", separated by commas
        {
          name: "choices",
          type: "text",
          max: 60,
          pattern: "^(\\d{1,2}(,\\d{1,2})*)?$",
        },
        created,
      ],
      {
        createRule: `${SIGNED_IN} && ${MINE} && poll.closed = false`,
        updateRule: `${MINE} && poll.closed = false`,
        deleteRule: null,
        indexes: [
          "CREATE UNIQUE INDEX idx_poll_votes ON poll_votes (poll, user)",
        ],
      },
    );
    collection(
      "pins",
      [text("text", 1000, true), day("until"), user("created_by"), created],
      { updateRule: AUTHOR, deleteRule: AUTHOR },
    );

    // Whoever has such a link gets in without an account
    collection(
      "guest_links",
      [
        text("title", 80, true),
        text("token", 60),
        day("until"),
        user("created_by"),
        created,
      ],
      {
        updateRule: null,
        indexes: ["CREATE UNIQUE INDEX idx_guest_token ON guest_links (token)"],
      },
    );
    collection(
      "calendar_links",
      [{ ...user("user", true), cascadeDelete: true }, text("token", 60)],
      {
        listRule: MINE,
        viewRule: MINE,
        createRule: `${SIGNED_IN} && ${MINE}`,
        updateRule: null,
        deleteRule: MINE,
        indexes: [
          "CREATE UNIQUE INDEX idx_calendar_token ON calendar_links (token)",
          "CREATE UNIQUE INDEX idx_calendar_user ON calendar_links (user)",
        ],
      },
    );

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, "poll_new", "pin_new"];
    off.maxSelect = off.values.length;
    app.save(settings);
  },
  (app) => {
    for (const name of [
      "calendar_links",
      "guest_links",
      "pins",
      "poll_votes",
      "polls",
      "regular_costs",
      "routines",
      "dishes",
    ])
      app.delete(app.findCollectionByNameOrId(name));
    for (const [name, field] of [
      ["users", "start"],
      ["household", "rules"],
      ["meals", "ingredients"],
      ["purchases", "category"],
    ]) {
      const c = app.findCollectionByNameOrId(name);
      c.fields.removeByName(field);
      if (name === "purchases") {
        const status = c.fields.getByName("status");
        status.values = status.values.slice(0, -1);
        c.deleteRule = 'buyer = @request.auth.id && status != "paid"';
      }
      app.save(c);
    }
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.slice(0, -2);
    off.maxSelect = off.values.length;
    app.save(settings);
  },
);
