/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const KINDS = [
      "mail_here",
      "mail_expected",
      "gathering_new",
      "gathering_date",
      "gathering_agenda",
      "cleaning_report",
    ];
    const SIGNED_IN = '@request.auth.id != ""';
    const MINE = "user = @request.auth.id";
    const AUTHOR = "created_by = @request.auth.id";
    const users = app.findCollectionByNameOrId("users").id;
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
    const clock = (name) => ({
      name,
      type: "text",
      pattern: "^([01]\\d|2[0-3]):[0-5]\\d$",
    });
    const whole = (name, max) => ({
      name,
      type: "number",
      onlyInt: true,
      min: 0,
      max,
    });
    const bool = (name) => ({ name, type: "bool" });
    const choice = (name, values) => ({
      name,
      type: "select",
      maxSelect: 1,
      required: true,
      values,
    });
    const user = (name, options) => ({
      name,
      type: "relation",
      collectionId: users,
      maxSelect: 1,
      cascadeDelete: false,
      ...options,
    });
    const owner = user("user", { required: true, cascadeDelete: true });
    const parent = (name, collection) => ({
      name,
      type: "relation",
      collectionId: collection.id,
      maxSelect: 1,
      cascadeDelete: true,
      required: true,
    });
    const photos = (count) => ({
      name: "photos",
      type: "file",
      maxSelect: count,
      maxSize: 5 * 1024 * 1024,
      mimeTypes: ["image/jpeg", "image/png", "image/webp"],
      thumbs: ["160x160"],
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
        fields,
        ...options,
      });
      app.save(c);
      return c;
    };

    // --- Letterbox and parcels --------------------------------------------------
    collection("mail_checks", [day("day", true), owner, created], {
      updateRule: null,
      deleteRule: MINE,
      indexes: ["CREATE UNIQUE INDEX idx_mail_checks ON mail_checks (day)"],
    });
    collection(
      "mail_items",
      [
        owner, // who it is for
        choice("kind", ["letter", "parcel"]),
        choice("state", ["expected", "waiting", "collected"]),
        text("title", 100),
        text("note", 500),
        // When the delivery is expected
        day("day"),
        clock("time_from"),
        clock("time_until"),
        // Who said they will be there to take it
        user("home", { maxSelect: 50 }),
        photos(4),
        user("created_by"),
        user("arrived_by"),
        day("arrived_on"),
        created,
      ],
      { deleteRule: `${MINE} || ${AUTHOR}` },
    );

    // --- What belongs to cleaning a room ------------------------------------------
    const steps = collection("chore_steps", [
      parent("chore", app.findCollectionByNameOrId("chores")),
      text("title", 100, true),
      created,
    ]);
    const runs = app.findCollectionByNameOrId("chore_runs");
    runs.fields.add(
      new RelationField({
        name: "steps",
        collectionId: steps.id,
        maxSelect: 100,
        cascadeDelete: false,
      }),
    );
    app.save(runs);

    // --- Big cleanings and meetings -------------------------------------------------
    const gatherings = collection(
      "gatherings",
      [
        choice("kind", ["cleaning", "meeting"]),
        text("title", 100, true),
        text("note", 1000),
        // One of "gathering_dates". Day and time are copied from there by the server.
        text("chosen", 15),
        day("day"),
        text("time", 40), // exact or rough, such as "19:00" or "abends"
        // Months until the next one, 0 for a single one
        whole("every", 24),
        // True as soon as the next one of the series exists
        bool("continued"),
        // Days until the summary is deleted, 0 for never
        whole("keep_days", 3660),
        // When the summary was sent to those who were not there
        day("reported_on"),
        user("created_by"),
        created,
      ],
      {
        // Without an organizer, because they moved out, everyone can step in
        updateRule: `${SIGNED_IN} && (${AUTHOR} || created_by = "")`,
        deleteRule: `${SIGNED_IN} && (${AUTHOR} || created_by = "")`,
      },
    );
    const dates = collection(
      "gathering_dates",
      [
        parent("gathering", gatherings),
        day("day", true),
        text("time", 40),
        user("user"),
        created,
      ],
      {
        updateRule: null,
        deleteRule: `${SIGNED_IN} && (${MINE} || gathering.${AUTHOR})`,
        indexes: [
          "CREATE UNIQUE INDEX idx_gathering_dates ON gathering_dates (gathering, day, time)",
        ],
      },
    );
    collection(
      "gathering_answers",
      [
        parent("date", dates),
        owner,
        choice("answer", ["yes", "other", "no"]),
        created,
      ],
      {
        createRule: `${SIGNED_IN} && ${MINE}`,
        updateRule: MINE,
        deleteRule: null,
        indexes: [
          "CREATE UNIQUE INDEX idx_gathering_answers ON gathering_answers (date, user)",
        ],
      },
    );
    // The summary of a cleaning, put together by those who took part
    collection(
      "gathering_notes",
      [
        parent("gathering", gatherings),
        user("user"),
        text("text", 3000),
        photos(6),
        created,
      ],
      { updateRule: MINE, deleteRule: MINE },
    );
    const items = collection(
      "agenda_items",
      [
        parent("gathering", gatherings),
        text("title", 200, true),
        whole("position", 1000),
        user("created_by"),
        created,
      ],
      {
        updateRule: AUTHOR,
        deleteRule: `${SIGNED_IN} && (${AUTHOR} || gathering.${AUTHOR})`,
      },
    );
    collection(
      "agenda_comments",
      [parent("item", items), user("user"), text("text", 1000, true), created],
      { updateRule: MINE, deleteRule: MINE },
    );

    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = [...off.values, ...KINDS];
    off.maxSelect = off.values.length;
    app.save(settings);
  },
  (app) => {
    const runs = app.findCollectionByNameOrId("chore_runs");
    runs.fields.removeByName("steps");
    app.save(runs);
    for (const name of [
      "agenda_comments",
      "agenda_items",
      "gathering_notes",
      "gathering_answers",
      "gathering_dates",
      "gatherings",
      "chore_steps",
      "mail_items",
      "mail_checks",
    ])
      app.delete(app.findCollectionByNameOrId(name));
    const settings = app.findCollectionByNameOrId("notice_settings");
    const off = settings.fields.getByName("off");
    off.values = off.values.slice(0, -6);
    off.maxSelect = off.values.length;
    app.save(settings);
  },
);
