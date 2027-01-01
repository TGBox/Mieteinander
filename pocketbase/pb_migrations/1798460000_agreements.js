/// <reference path="../pb_data/types.d.ts" />

// Who looks after the app, how votes are counted, asking before a duty changes hands,
// keys, and the search for somebody who moves in.
migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const users = app.findCollectionByNameOrId("users");
    const person = (name, options) => ({
      name,
      type: "relation",
      collectionId: users.id,
      maxSelect: 1,
      cascadeDelete: false,
      ...options,
    });
    const text = (name, max, required = false) => ({
      name,
      type: "text",
      max,
      required,
    });
    const day = (name) => ({
      name,
      type: "text",
      pattern: "^(\\d{4}-\\d{2}-\\d{2})?$",
    });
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
        fields: [...fields, created],
        ...options,
      });
      app.save(c);
      return c;
    };

    // The hooks let only these people change both fields. Empty means the oldest account.
    const household = app.findCollectionByNameOrId("household");
    household.fields.add(
      new RelationField({
        name: "admins",
        collectionId: users.id,
        maxSelect: 50,
        cascadeDelete: false,
      }),
    );
    household.fields.add(
      new SelectField({
        name: "majority",
        maxSelect: 1,
        values: ["half", "two_thirds", "all"],
      }),
    );
    app.save(household);

    const run = (name, required) => ({
      name,
      type: "relation",
      collectionId: app.findCollectionByNameOrId("chore_runs").id,
      required,
      maxSelect: 1,
      cascadeDelete: true,
    });
    collection(
      "chore_swaps",
      [
        run("run", true),
        // What "from" takes over in return, if anything
        run("back", false),
        person("from", { cascadeDelete: true }),
        person("to", { required: true, cascadeDelete: true }),
      ],
      {
        listRule: "from = @request.auth.id || to = @request.auth.id",
        viewRule: "from = @request.auth.id || to = @request.auth.id",
        updateRule: null,
        deleteRule: "from = @request.auth.id",
        indexes: [
          "CREATE UNIQUE INDEX idx_chore_swaps_run_to ON chore_swaps (run, `to`)",
        ],
      },
    );

    collection("keys", [
      text("title", 100, true),
      person("holders", { maxSelect: 50 }),
      // Somebody without an account
      text("outside", 200),
      text("spare", 200),
      text("note", 500),
    ]);

    const candidates = collection("candidates", [
      text("name", 80, true),
      text("contact", 200),
      text("note", 1000),
      day("day"),
      text("time", 40),
      // Set by the hooks
      {
        name: "status",
        type: "select",
        maxSelect: 1,
        values: ["open", "accepted", "declined"],
      },
      person("created_by"),
    ]);
    const OWN = `${SIGNED_IN} && user = @request.auth.id`;
    collection(
      "candidate_votes",
      [
        {
          name: "candidate",
          type: "relation",
          collectionId: candidates.id,
          required: true,
          maxSelect: 1,
          cascadeDelete: true,
        },
        person("user", { required: true, cascadeDelete: true }),
        { name: "yes", type: "bool" },
      ],
      {
        createRule: OWN,
        updateRule: OWN,
        deleteRule: null,
        indexes: [
          "CREATE UNIQUE INDEX idx_candidate_votes_user ON candidate_votes (candidate, user)",
        ],
      },
    );

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, "swap", "candidate"];
    off.maxSelect = off.values.length;
    app.save(settings);
  },
  (app) => {
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.filter((k) => k !== "swap" && k !== "candidate");
    off.maxSelect = off.values.length;
    app.save(settings);
    for (const name of ["candidate_votes", "candidates", "keys", "chore_swaps"])
      app.delete(app.findCollectionByNameOrId(name));
    const household = app.findCollectionByNameOrId("household");
    for (const name of ["admins", "majority"])
      household.fields.removeByName(name);
    app.save(household);
  },
);
