/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const AUTHOR = "created_by = @request.auth.id";
    const DAY = "^\\d{4}-\\d{2}-\\d{2}$";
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
      pattern: DAY,
      required: !!required,
    });
    const user = (name) => ({
      name,
      type: "relation",
      collectionId: users.id,
      maxSelect: 1,
      cascadeDelete: false,
    });
    const created = { name: "created", type: "autodate", onCreate: true };
    const collection = (name, fields, options) =>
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
          ...options,
        }),
      );

    // Shopping list. Supplies that are always needed stay after they are bought.
    collection("supplies", [
      text("title", 80, true),
      text("note", 120),
      { name: "keep", type: "bool" },
      { name: "needed", type: "bool" },
      user("marked_by"),
      created,
    ]);

    collection(
      "events",
      [
        text("title", 100, true),
        {
          name: "kind",
          type: "select",
          maxSelect: 1,
          required: true,
          values: ["visit", "party", "quiet", "other"],
        },
        day("from", true),
        day("until", true),
        { name: "time", type: "text", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" },
        text("note", 300),
        user("created_by"),
        created,
      ],
      { updateRule: AUTHOR, deleteRule: AUTHOR },
    );

    collection("damages", [
      text("title", 100, true),
      text("description", 1000),
      {
        name: "status",
        type: "select",
        maxSelect: 1,
        required: true,
        values: ["open", "reported", "repair", "done"],
      },
      day("reported_on"),
      {
        name: "photos",
        type: "file",
        maxSelect: 6,
        maxSize: 5 * 1024 * 1024,
        mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        thumbs: ["160x160"],
      },
      user("created_by"),
      created,
    ]);

    collection("landlord_news", [
      text("title", 100, true),
      text("text", 1000),
      day("day"), // e.g. when the meters are read
      user("created_by"),
      created,
    ]);

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [
      ...off.values,
      "supply_empty",
      "event_new",
      "event_soon",
      "damage",
      "landlord_new",
    ];
    off.maxSelect = off.values.length;
    app.save(settings);
  },
  (app) => {
    for (const name of ["landlord_news", "damages", "events", "supplies"])
      app.delete(app.findCollectionByNameOrId(name));
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.slice(0, 12);
    off.maxSelect = 12;
    app.save(settings);
  },
);
