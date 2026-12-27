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

    // Dates the server fetched itself. It replaces only these, never what people entered.
    const waste = app.findCollectionByNameOrId("waste_dates");
    waste.fields.getByName("kind").values = [
      "rest",
      "bio",
      "paper",
      "yellow",
      "tree",
    ];
    waste.fields.add(new TextField({ name: "source", max: 20 }));
    waste.createRule = `${SIGNED_IN} && @request.body.source:isset = false`;
    app.save(waste);

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, "waste_tree"];
    off.maxSelect = off.values.length;
    app.save(settings);

    const feeds = app.findCollectionByNameOrId("feeds");
    feeds.fields.getByName("place").max = 200;
    feeds.fields.getByName("data").maxSize = 1000000;
    app.save(feeds);

    // Places people add themselves. The others come from OpenStreetMap, see "feeds".
    app.save(
      new Collection({
        type: "base",
        name: "places",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: SIGNED_IN,
        updateRule: SIGNED_IN,
        deleteRule: SIGNED_IN,
        fields: [
          text("name", 100, true),
          text("kind", 20, true),
          text("phone", 40),
          { name: "website", type: "url" },
          text("note", 300),
          { name: "created", type: "autodate", onCreate: true },
        ],
      }),
    );
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("places"));
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.slice(0, -1);
    off.maxSelect = off.values.length;
    app.save(settings);
    const waste = app.findCollectionByNameOrId("waste_dates");
    waste.fields.getByName("kind").values = ["rest", "bio", "paper", "yellow"];
    waste.fields.removeByName("source");
    waste.createRule = '@request.auth.id != ""';
    app.save(waste);
  },
);
