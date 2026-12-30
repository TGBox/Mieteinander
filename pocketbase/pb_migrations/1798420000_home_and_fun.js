/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const users = app.findCollectionByNameOrId("users").id;
    const text = (name, max, required) => ({
      name,
      type: "text",
      max,
      required: !!required,
    });
    const created = { name: "created", type: "autodate", onCreate: true };
    const collection = (name, fields) =>
      app.save(
        new Collection({
          type: "base",
          name,
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: SIGNED_IN,
          deleteRule: SIGNED_IN,
          fields,
        }),
      );
    const change = (name, edit) => {
      const c = app.findCollectionByNameOrId(name);
      edit(c);
      app.save(c);
    };

    collection("landlords", [
      text("name", 100, true),
      text("company", 100),
      text("phone", 40),
      text("mobile", 40),
      { name: "email", type: "email" },
      text("street", 80),
      text("house_number", 10),
      text("address_extra", 80),
      text("zip", 10),
      text("city", 60),
      text("note", 500),
      created,
    ]);
    // Where things are kept, and where they go afterwards
    collection("stashes", [
      text("title", 100, true),
      text("place", 200, true),
      text("later", 200),
      text("note", 500),
      {
        name: "photos",
        type: "file",
        maxSelect: 3,
        maxSize: 5 * 1024 * 1024,
        mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        thumbs: ["160x160"],
      },
      created,
    ]);

    // --- Forgotten passwords ------------------------------------------------------
    // Written only by the server. Everyone sees that there is a request, nobody the code.
    const person = (name, options) => ({
      name,
      type: "relation",
      collectionId: users,
      maxSelect: 1,
      ...options,
    });
    app.save(
      new Collection({
        type: "base",
        name: "password_resets",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: null,
        updateRule: null,
        deleteRule: SIGNED_IN,
        fields: [
          person("user", { required: true, cascadeDelete: true }),
          person("helper", { cascadeDelete: false }),
          { name: "code", type: "text", hidden: true },
          { name: "tries", type: "number", hidden: true },
          { name: "expires", type: "date" },
          created,
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_password_resets ON password_resets (user)",
        ],
      }),
    );
    const settings = app.settings();
    settings.rateLimits.rules = [
      ...settings.rateLimits.rules,
      {
        label: "/api/wg/password/",
        audience: "",
        maxRequests: 20,
        duration: 60,
      },
    ];
    app.save(settings);

    // --- Rent -------------------------------------------------------------------
    // Cents by user ID. Empty means equal parts for everyone in "people".
    change("rent_items", (c) =>
      c.fields.add(new JSONField({ name: "shares", maxSize: 5000 })),
    );
    // The one payment whose amounts come from "rent_items"
    change("payments", (c) => {
      c.fields.add(new BoolField({ name: "rent" }));
      c.addIndex("idx_payments_rent", true, "rent", "rent = TRUE");
    });
    change("payment_marks", (c) => {
      // What it was at that time, because the rent changes later
      c.fields.add(new NumberField({ name: "amount", onlyInt: true, min: 0 }));
      // Whoever manages the account sees what has arrived
      const rule = `${SIGNED_IN} && (user = @request.auth.id || @collection.household.bank_manager ?= @request.auth.id)`;
      c.createRule = rule;
      c.deleteRule = rule;
    });

    // --- Regular tasks, recipes, activities ----------------------------------------
    change("routines", (c) =>
      c.fields.add(
        new RelationField({
          name: "chore",
          collectionId: app.findCollectionByNameOrId("chores").id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      ),
    );
    change("dishes", (c) => {
      c.fields.add(new TextField({ name: "steps", max: 5000 }));
      c.fields.add(new BoolField({ name: "private" }));
      c.fields.add(
        new RelationField({
          name: "created_by",
          collectionId: users,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      );
      // Whose favorite it is
      c.fields.add(
        new RelationField({
          name: "fans",
          collectionId: users,
          maxSelect: 50,
          cascadeDelete: false,
        }),
      );
      const rule = `${SIGNED_IN} && (private = false || created_by = @request.auth.id)`;
      c.listRule = rule;
      c.viewRule = rule;
      c.updateRule = rule;
      c.deleteRule = rule;
    });
    change("gatherings", (c) => {
      const kind = c.fields.getByName("kind");
      kind.values = ["cleaning", "meeting", "activity"];
      c.fields.add(new TextField({ name: "place", max: 100 }));
    });
  },
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const change = (name, edit) => {
      const c = app.findCollectionByNameOrId(name);
      edit(c);
      app.save(c);
    };
    for (const plan of app.findRecordsByFilter(
      "gatherings",
      'kind = "activity"',
      "",
      0,
      0,
    ))
      app.delete(plan);
    const settings = app.settings();
    settings.rateLimits.rules = settings.rateLimits.rules.filter(
      (rule) => rule.label !== "/api/wg/password/",
    );
    app.save(settings);
    change("gatherings", (c) => {
      c.fields.getByName("kind").values = ["cleaning", "meeting"];
      c.fields.removeByName("place");
    });
    // Without the field for it a private recipe would become visible to everyone
    for (const dish of app.findRecordsByFilter(
      "dishes",
      "private = true",
      "",
      0,
      0,
    ))
      app.delete(dish);
    change("dishes", (c) => {
      c.listRule = SIGNED_IN;
      c.viewRule = SIGNED_IN;
      c.updateRule = SIGNED_IN;
      c.deleteRule = SIGNED_IN;
      for (const name of ["steps", "private", "created_by", "fans"])
        c.fields.removeByName(name);
    });
    change("routines", (c) => c.fields.removeByName("chore"));
    change("payment_marks", (c) => {
      c.createRule = `${SIGNED_IN} && user = @request.auth.id`;
      c.deleteRule = `${SIGNED_IN} && user = @request.auth.id`;
      c.fields.removeByName("amount");
    });
    change("payments", (c) => {
      c.removeIndex("idx_payments_rent");
      c.fields.removeByName("rent");
    });
    change("rent_items", (c) => c.fields.removeByName("shares"));
    for (const name of ["password_resets", "stashes", "landlords"])
      app.delete(app.findCollectionByNameOrId(name));
  },
);
