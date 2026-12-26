/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const OWN = "user = @request.auth.id";
    const DAY = "^\\d{4}-\\d{2}-\\d{2}$";
    const KINDS = [
      "waste_rest",
      "waste_bio",
      "waste_paper",
      "waste_yellow",
      "chore",
      "task_due",
      "task_new",
      "payment",
      "money_request",
      "money_answer",
      "proposal_new",
      "proposal_result",
    ];

    const users = app.findCollectionByNameOrId("users");
    const user = (name, options) => ({
      name,
      type: "relation",
      collectionId: users.id,
      maxSelect: 1,
      required: false,
      cascadeDelete: false,
      ...options,
    });
    const text = (name, max, required) => ({
      name,
      type: "text",
      max,
      required: !!required,
    });
    const cents = (name, options) => ({
      name,
      type: "number",
      onlyInt: true,
      ...options,
    });
    const created = { name: "created", type: "autodate", onCreate: true };
    /** Readable by everyone in the household. Other rights are named one by one. */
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

    // --- Profile --------------------------------------------------------------
    users.fields.removeByName("avatar");
    users.fields.add(
      new FileField({
        name: "avatar",
        maxSelect: 1,
        maxSize: 2 * 1024 * 1024,
        mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        thumbs: ["100x100"],
      }),
    );
    for (const [name, max] of [
      ["phone", 40],
      ["emergency_name", 80],
      ["emergency_phone", 40],
      ["about", 500],
    ])
      users.fields.add(new TextField({ name, max }));
    users.fields.add(new TextField({ name: "birthday", pattern: DAY }));
    app.save(users);

    // --- Notifications ----------------------------------------------------------
    const private_ = { listRule: OWN, viewRule: OWN, deleteRule: OWN };
    collection(
      "notice_settings",
      [
        user("user", { required: true, cascadeDelete: true }),
        { name: "paused", type: "bool" },
        {
          name: "off",
          type: "select",
          maxSelect: KINDS.length,
          values: KINDS,
        },
        cents("remind_hour", { min: 0, max: 23 }),
        // Equal hours mean no quiet time
        cents("quiet_from", { min: 0, max: 23 }),
        cents("quiet_until", { min: 0, max: 23 }),
      ],
      {
        ...private_,
        createRule: OWN,
        updateRule: `${OWN} && @request.body.user:isset = false`,
        indexes: [
          "CREATE UNIQUE INDEX idx_notice_settings_user ON notice_settings (user)",
        ],
      },
    );
    collection(
      "notices",
      [
        user("user", { required: true, cascadeDelete: true }),
        text("kind", 30, true),
        text("key", 120, true),
        text("title", 160, true),
        text("body", 300),
        text("link", 40),
        { name: "read", type: "bool" },
        { name: "pushed", type: "bool", hidden: true },
        created,
      ],
      {
        ...private_,
        createRule: null,
        updateRule: OWN, // pb_hooks only lets "read" through
        indexes: [
          "CREATE UNIQUE INDEX idx_notices_key ON notices (user, key)",
          "CREATE INDEX idx_notices_pushed ON notices (pushed)",
        ],
      },
    );
    collection(
      "push_devices",
      [
        user("user", { required: true, cascadeDelete: true }),
        text("endpoint", 1000, true),
        text("p256dh", 200, true),
        text("auth", 100, true),
        text("label", 80),
        created,
      ],
      {
        ...private_,
        createRule: OWN,
        updateRule: null,
        indexes: [
          "CREATE UNIQUE INDEX idx_push_devices_endpoint ON push_devices (endpoint)",
        ],
      },
    );
    // Only the server itself can read this one
    collection(
      "server_keys",
      [text("name", 40, true), text("public", 200), text("private", 200)],
      {
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        indexes: [
          "CREATE UNIQUE INDEX idx_server_keys_name ON server_keys (name)",
        ],
      },
    );

    // --- Household facts --------------------------------------------------------
    const household = collection(
      "household",
      [
        text("address", 200),
        { name: "lat", type: "number", min: -90, max: 90 },
        { name: "lon", type: "number", min: -180, max: 180 },
        {
          name: "bus_stops",
          type: "text",
          max: 60,
          pattern: "^(\\d{4}(,\\d{4}){0,7})?$",
        },
        text("wifi_name", 32),
        text("wifi_password", 63),
        {
          name: "wifi_security",
          type: "select",
          maxSelect: 1,
          values: ["WPA", "WEP", "nopass"],
        },
        user("bank_manager"),
      ],
      { createRule: null, deleteRule: null },
    );
    const home = new Record(household);
    home.set("id", "unserewohnung00");
    // Set in .env, because nearby stops give away roughly where the flat is
    home.set("bus_stops", $os.getenv("WG_BUS_STOPS"));
    // Ulm, used for the weather
    home.set("lat", 48.4);
    home.set("lon", 9.99);
    home.set("wifi_security", "WPA");
    app.save(home);

    const contacts = collection("contacts", [
      text("name", 80, true),
      text("phone", 40, true),
      text("note", 200),
      { name: "emergency", type: "bool" },
      created,
    ]);
    // Valid all over Germany
    for (const [name, phone, note] of [
      ["Feuerwehr und Rettungsdienst", "112", "Bei Lebensgefahr und Feuer"],
      ["Polizei", "110", ""],
      [
        "Ärztlicher Bereitschaftsdienst",
        "116117",
        "Wenn die Praxen geschlossen sind",
      ],
    ]) {
      const contact = new Record(contacts);
      contact.load({ name, phone, note, emergency: true });
      app.save(contact);
    }

    collection("facts", [
      text("label", 80, true),
      text("value", 500, true),
      created,
    ]);
    collection("rent_items", [
      text("title", 80, true),
      cents("amount", { required: true, min: 1 }),
      user("people", { maxSelect: 20 }), // empty = split between everyone
      text("note", 200),
      created,
    ]);
    collection(
      "waste_dates",
      [
        {
          name: "kind",
          type: "select",
          maxSelect: 1,
          required: true,
          values: ["rest", "bio", "paper", "yellow"],
        },
        { name: "date", type: "text", required: true, pattern: DAY },
      ],
      {
        updateRule: null,
        indexes: ["CREATE UNIQUE INDEX idx_waste ON waste_dates (date, kind)"],
      },
    );

    // --- Payment reminders --------------------------------------------------------
    const payments = collection("payments", [
      text("title", 80, true),
      cents("amount", { min: 0 }),
      { name: "first_due", type: "text", required: true, pattern: DAY },
      cents("every", { min: 0, max: 12 }), // months, 0 = once
      cents("remind_days", { min: 0, max: 30 }),
      user("people", { maxSelect: 20 }), // empty = everyone
      text("note", 200),
      created,
    ]);
    collection(
      "payment_marks",
      [
        {
          name: "payment",
          type: "relation",
          collectionId: payments.id,
          maxSelect: 1,
          required: true,
          cascadeDelete: true,
        },
        user("user", { required: true, cascadeDelete: true }),
        { name: "due", type: "text", required: true, pattern: DAY },
        created,
      ],
      {
        createRule: OWN,
        updateRule: null,
        deleteRule: OWN,
        indexes: [
          "CREATE UNIQUE INDEX idx_marks ON payment_marks (payment, user, due)",
        ],
      },
    );

    // --- Shared account -----------------------------------------------------------
    collection(
      "purchases",
      [
        text("title", 120, true),
        cents("amount", { required: true, min: 1 }),
        { name: "bought_on", type: "text", required: true, pattern: DAY },
        user("buyer"),
        {
          name: "status",
          type: "select",
          maxSelect: 1,
          required: true,
          values: ["logged", "requested", "paid", "declined"],
        },
        text("note", 200),
        user("decided_by"),
        { name: "decided_at", type: "date" },
        created,
      ],
      {
        // Who may change what is checked in pb_hooks/money.pb.js
        deleteRule: 'buyer = @request.auth.id && status != "paid"',
      },
    );
    collection(
      "balances",
      [
        cents("amount"),
        text("note", 200),
        user("by"),
        {
          name: "source",
          type: "select",
          maxSelect: 1,
          values: ["manual", "bank"],
        },
        created,
      ],
      {
        updateRule: null,
        deleteRule: null,
        indexes: ["CREATE INDEX idx_balances_created ON balances (created)"],
      },
    );
    const proposals = collection(
      "proposals",
      [
        text("title", 120, true),
        text("reason", 500),
        cents("amount", { min: 0 }),
        user("created_by"),
        {
          name: "status",
          type: "select",
          maxSelect: 1,
          values: ["open", "accepted", "declined"],
        },
        { name: "decided_at", type: "date" },
        created,
      ],
      {
        updateRule: null,
        deleteRule: 'created_by = @request.auth.id && status = "open"',
      },
    );
    collection(
      "votes",
      [
        {
          name: "proposal",
          type: "relation",
          collectionId: proposals.id,
          maxSelect: 1,
          required: true,
          cascadeDelete: true,
        },
        user("user", { required: true, cascadeDelete: true }),
        { name: "yes", type: "bool" },
        created,
      ],
      {
        createRule: `${OWN} && proposal.status = "open"`,
        updateRule: `${OWN} && proposal.status = "open"`,
        deleteRule: null,
        indexes: ["CREATE UNIQUE INDEX idx_votes ON votes (proposal, user)"],
      },
    );

    // --- Data from outside, collected by the server -----------------------------------
    collection(
      "feeds",
      [
        text("name", 40, true),
        text("place", 60),
        { name: "data", type: "json", maxSize: 200000 },
        { name: "fetched", type: "date" },
      ],
      {
        createRule: null,
        updateRule: null,
        deleteRule: null,
        indexes: ["CREATE UNIQUE INDEX idx_feeds_name ON feeds (name)"],
      },
    );

    // The app adds a whole waste calendar in one go
    const settings = app.settings();
    settings.batch.enabled = true;
    settings.batch.maxRequests = 250;
    settings.batch.timeout = 10;
    app.save(settings);
  },
  (app) => {
    for (const name of [
      "feeds",
      "votes",
      "proposals",
      "balances",
      "purchases",
      "payment_marks",
      "payments",
      "waste_dates",
      "rent_items",
      "facts",
      "contacts",
      "household",
      "server_keys",
      "push_devices",
      "notices",
      "notice_settings",
    ])
      app.delete(app.findCollectionByNameOrId(name));
    const users = app.findCollectionByNameOrId("users");
    for (const name of [
      "phone",
      "emergency_name",
      "emergency_phone",
      "about",
      "birthday",
    ])
      users.fields.removeByName(name);
    app.save(users);
    const settings = app.settings();
    settings.batch.enabled = false;
    app.save(settings);
  },
);
