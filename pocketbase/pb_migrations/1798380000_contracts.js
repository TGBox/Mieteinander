/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const text = (name, max, required) => ({
      name,
      type: "text",
      max,
      required: !!required,
    });
    const day = (name) => ({
      name,
      type: "text",
      pattern: "^(\\d{4}-\\d{2}-\\d{2})?$",
    });
    const whole = (name, min, max) => ({
      name,
      type: "number",
      onlyInt: true,
      min,
      max,
    });

    // "address" stays and is put together from these parts, see pb_hooks/money.pb.js
    const household = app.findCollectionByNameOrId("household");
    for (const [name, max] of [
      ["street", 80],
      ["house_number", 10],
      ["address_extra", 80],
      ["city", 60],
    ])
      household.fields.add(new TextField({ name, max }));
    household.fields.add(
      new TextField({ name: "zip", max: 5, pattern: "^(\\d{5})?$" }),
    );
    app.save(household);

    app.save(
      new Collection({
        type: "base",
        name: "contracts",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: SIGNED_IN,
        updateRule: SIGNED_IN,
        deleteRule: SIGNED_IN,
        fields: [
          text("title", 100, true),
          text("provider", 100),
          // Who signed it. "outside" is for people without an account.
          {
            name: "holders",
            type: "relation",
            collectionId: app.findCollectionByNameOrId("users").id,
            maxSelect: 20,
            cascadeDelete: false,
          },
          text("outside", 100),
          text("number", 80),
          whole("amount", 0),
          // Months between two payments. 0 means it was paid once.
          whole("every", 0, 12),
          day("starts_on"),
          day("ends_on"),
          day("cancel_by"),
          whole("remind_days", 0, 365),
          {
            name: "document",
            type: "relation",
            collectionId: app.findCollectionByNameOrId("documents").id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          text("note", 500),
          { name: "created", type: "autodate", onCreate: true },
        ],
      }),
    );
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("contracts"));
    const household = app.findCollectionByNameOrId("household");
    for (const name of [
      "street",
      "house_number",
      "address_extra",
      "city",
      "zip",
    ])
      household.fields.removeByName(name);
    app.save(household);
  },
);
