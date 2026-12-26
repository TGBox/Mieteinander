/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const DAY = "^\\d{4}-\\d{2}-\\d{2}$";

    // --- Accounts -------------------------------------------------------------
    const users = app.findCollectionByNameOrId("users");
    users.listRule = SIGNED_IN;
    users.viewRule = SIGNED_IN;
    users.createRule = ""; // open, but pb_hooks/main.pb.js requires the invite code
    users.updateRule = "id = @request.auth.id";
    users.deleteRule = null;
    users.oauth2.enabled = false;
    users.passwordAuth.enabled = true;
    users.authToken.duration = 60 * 60 * 24 * 30;
    users.fields.getByName("password").min = 10;
    const name = users.fields.getByName("name");
    name.required = true;
    name.max = 40;
    users.fields.add(
      new SelectField({
        name: "color",
        maxSelect: 1,
        required: true,
        values: ["petrol", "apricot", "indigo", "mint", "brick", "plum"],
      }),
    );
    app.save(users);

    const user = (fieldName, required) => ({
      name: fieldName,
      type: "relation",
      collectionId: users.id,
      maxSelect: 1,
      required,
      cascadeDelete: false,
    });
    const created = { name: "created", type: "autodate", onCreate: true };

    // --- Cleaning plan --------------------------------------------------------
    const chores = new Collection({
      type: "base",
      name: "chores",
      listRule: SIGNED_IN,
      viewRule: SIGNED_IN,
      createRule: SIGNED_IN,
      updateRule: SIGNED_IN,
      deleteRule: null,
      fields: [
        { name: "title", type: "text", required: true, max: 40 },
        { name: "active", type: "bool" },
        created,
      ],
    });
    app.save(chores);

    app.save(
      new Collection({
        type: "base",
        name: "chore_runs",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: null,
        updateRule: SIGNED_IN,
        deleteRule: null,
        fields: [
          {
            name: "chore",
            type: "relation",
            collectionId: chores.id,
            maxSelect: 1,
            required: true,
          },
          { name: "week", type: "text", required: true, pattern: DAY },
          user("assignee", false),
          { name: "manual", type: "bool" },
          { name: "done", type: "bool" },
          { name: "done_at", type: "date" },
          user("done_by", false),
        ],
        indexes: [
          "CREATE UNIQUE INDEX idx_runs_chore_week ON chore_runs (chore, week)",
        ],
      }),
    );

    app.save(
      new Collection({
        type: "base",
        name: "absences",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: SIGNED_IN,
        updateRule: SIGNED_IN,
        deleteRule: SIGNED_IN,
        fields: [
          user("user", true),
          { name: "from", type: "text", required: true, pattern: DAY },
          { name: "until", type: "text", pattern: DAY }, // empty = until further notice
          created,
        ],
      }),
    );

    // --- One-off tasks and activity log -----------------------------------------
    app.save(
      new Collection({
        type: "base",
        name: "tasks",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: SIGNED_IN,
        updateRule: SIGNED_IN,
        deleteRule: "created_by = @request.auth.id",
        fields: [
          { name: "title", type: "text", required: true, max: 120 },
          user("assignee", true),
          { name: "due_on", type: "text", pattern: DAY },
          { name: "done", type: "bool" },
          { name: "done_at", type: "date" },
          user("done_by", false),
          user("created_by", false),
          created,
        ],
      }),
    );

    app.save(
      new Collection({
        type: "base",
        name: "activity",
        listRule: SIGNED_IN,
        viewRule: SIGNED_IN,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          user("actor", false),
          { name: "text", type: "text", required: true, max: 300 },
          created,
        ],
        indexes: ["CREATE INDEX idx_activity_created ON activity (created)"],
      }),
    );

    // Fixed IDs, because rooms created at the same time are sorted by ID
    const rooms = {
      raum00000000001: "Küche",
      raum00000000002: "Bad",
      raum00000000003: "Wohnzimmer",
      raum00000000004: "Flur",
    };
    for (const [id, title] of Object.entries(rooms)) {
      const chore = new Record(chores);
      chore.set("id", id);
      chore.set("title", title);
      chore.set("active", true);
      app.save(chore);
    }

    // --- Protection and backups -------------------------------------------------
    const settings = app.settings();
    settings.meta.appName = "Mieteinander";
    settings.rateLimits.enabled = true;
    settings.rateLimits.rules = [
      { label: "users:create", audience: "", maxRequests: 15, duration: 60 },
      { label: "*:auth", audience: "", maxRequests: 10, duration: 30 },
      { label: "/api/", audience: "", maxRequests: 300, duration: 10 },
    ];
    settings.backups.cron = "0 3 * * *";
    settings.backups.cronMaxKeep = 7;
    app.save(settings);
  },
  (app) => {
    for (const name of [
      "activity",
      "tasks",
      "absences",
      "chore_runs",
      "chores",
    ]) {
      app.delete(app.findCollectionByNameOrId(name));
    }
  },
);
