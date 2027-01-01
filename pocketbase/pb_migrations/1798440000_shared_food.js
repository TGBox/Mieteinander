/// <reference path="../pb_data/types.d.ts" />

// Food that is ready and can be shared, and what everyone eats.
migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const users = app.findCollectionByNameOrId("users");
    const habit = (name) =>
      new SelectField({
        name,
        maxSelect: 1,
        values: ["no", "sometimes", "yes"],
      });
    users.fields.add(habit("smokes"));
    users.fields.add(habit("drinks"));
    const diets = [
      "vegan",
      "vegetarian",
      "pescatarian",
      "lactose",
      "gluten",
      "nuts",
      "pork",
      "halal",
      "kosher",
    ];
    users.fields.add(
      new SelectField({
        name: "diets",
        maxSelect: diets.length,
        values: diets,
      }),
    );
    users.fields.add(new TextField({ name: "diet_note", max: 200 }));
    app.save(users);

    const labels = [
      "vegan",
      "vegetarian",
      "lactose_free",
      "gluten_free",
      "meat",
    ];
    app.save(
      new Collection({
        type: "base",
        name: "servings",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: SIGNED_IN,
        // The hooks only let the others add and remove themselves
        updateRule: SIGNED_IN,
        deleteRule: `${SIGNED_IN} && cook = @request.auth.id`,
        fields: [
          { name: "title", type: "text", required: true, max: 100 },
          {
            name: "cook",
            type: "relation",
            collectionId: users.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          // The ingredients are copied, because the recipe can be private
          {
            name: "dish",
            type: "relation",
            collectionId: app.findCollectionByNameOrId("dishes").id,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: "ingredients", type: "text", max: 1000 },
          {
            name: "labels",
            type: "select",
            maxSelect: labels.length,
            values: labels,
          },
          { name: "note", type: "text", max: 300 },
          // How many others can eat, 0 if nobody counted
          { name: "portions", type: "number", onlyInt: true, min: 0, max: 20 },
          {
            name: "eaters",
            type: "relation",
            collectionId: users.id,
            maxSelect: 50,
            cascadeDelete: false,
          },
          // Nothing left
          { name: "done", type: "bool" },
          {
            name: "photos",
            type: "file",
            maxSelect: 3,
            maxSize: 5 * 1024 * 1024,
            mimeTypes: ["image/jpeg", "image/png", "image/webp"],
            thumbs: ["160x160"],
          },
          { name: "created", type: "autodate", onCreate: true },
        ],
      }),
    );

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, "food_ready"];
    off.maxSelect = off.values.length;
    app.save(settings);
  },
  (app) => {
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.filter((kind) => kind !== "food_ready");
    off.maxSelect = off.values.length;
    app.save(settings);
    app.delete(app.findCollectionByNameOrId("servings"));
    const users = app.findCollectionByNameOrId("users");
    for (const name of ["smokes", "drinks", "diets", "diet_note"])
      users.fields.removeByName(name);
    app.save(users);
  },
);
