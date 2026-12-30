/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const MINE = '@request.auth.id != "" && user = @request.auth.id';
    const users = app.findCollectionByNameOrId("users").id;
    app.save(
      new Collection({
        type: "base",
        name: "rule_hints",
        // Only the person it is meant for. They are sent through /api/wg/rule-hints.
        listRule: MINE,
        viewRule: MINE,
        createRule: null,
        updateRule: null,
        deleteRule: MINE,
        fields: [
          {
            name: "user",
            type: "relation",
            collectionId: users,
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          { name: "rule", type: "text", max: 3000, required: true },
          { name: "note", type: "text", max: 500 },
          // Stays empty for anonymous hints, so not even the database knows
          {
            name: "sender",
            type: "relation",
            collectionId: users,
            maxSelect: 1,
            cascadeDelete: false,
          },
          // Tells an anonymous hint from one whose sender has moved out
          { name: "anonymous", type: "bool" },
          { name: "created", type: "autodate", onCreate: true },
        ],
      }),
    );

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, "rule_hint"];
    off.maxSelect = off.values.length;
    app.save(settings);
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("rule_hints"));
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.filter((kind) => kind !== "rule_hint");
    off.maxSelect = off.values.length;
    app.save(settings);
  },
);
