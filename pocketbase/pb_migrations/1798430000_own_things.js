/// <reference path="../pb_data/types.d.ts" />

// Things and expenses can belong to one person instead of the whole household.
migrate(
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    const users = app.findCollectionByNameOrId("users").id;

    const supplies = app.findCollectionByNameOrId("supplies");
    supplies.fields.add(
      new RelationField({
        // Empty means the whole household, which is what all older ones are
        name: "owner",
        collectionId: users,
        maxSelect: 1,
        cascadeDelete: true,
      }),
    );
    const own = `${SIGNED_IN} && (owner = "" || owner = @request.auth.id)`;
    supplies.updateRule = own;
    supplies.deleteRule = own;
    app.save(supplies);

    const purchases = app.findCollectionByNameOrId("purchases");
    purchases.fields.add(
      new FileField({
        name: "photos",
        maxSelect: 3,
        maxSize: 5 * 1024 * 1024,
        mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        thumbs: ["160x160"],
      }),
    );
    app.save(purchases);

    // Lines of a receipt. With a purchase they are part of the shared money,
    // without one they are private and only visible to whoever bought them.
    app.save(
      new Collection({
        type: "base",
        name: "purchase_items",
        listRule: `${SIGNED_IN} && (purchase != "" || user = @request.auth.id)`,
        viewRule: `${SIGNED_IN} && (purchase != "" || user = @request.auth.id)`,
        createRule: SIGNED_IN,
        updateRule: null,
        // The others are deleted together with their purchase
        deleteRule: `${SIGNED_IN} && purchase = "" && user = @request.auth.id`,
        fields: [
          {
            name: "purchase",
            type: "relation",
            collectionId: purchases.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: "user",
            type: "relation",
            collectionId: users,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: "title", type: "text", required: true, max: 120 },
          {
            name: "amount",
            type: "number",
            onlyInt: true,
            min: 1,
            required: true,
          },
          {
            name: "bought_on",
            type: "text",
            required: true,
            pattern: "^\\d{4}-\\d{2}-\\d{2}$",
          },
          { name: "created", type: "autodate", onCreate: true },
        ],
        indexes: [
          "CREATE INDEX idx_purchase_items ON purchase_items (purchase)",
          "CREATE INDEX idx_purchase_items_day ON purchase_items (bought_on)",
        ],
      }),
    );
  },
  (app) => {
    const SIGNED_IN = '@request.auth.id != ""';
    app.delete(app.findCollectionByNameOrId("purchase_items"));
    const purchases = app.findCollectionByNameOrId("purchases");
    purchases.fields.removeByName("photos");
    app.save(purchases);
    const supplies = app.findCollectionByNameOrId("supplies");
    supplies.fields.removeByName("owner");
    supplies.updateRule = SIGNED_IN;
    supplies.deleteRule = SIGNED_IN;
    app.save(supplies);
  },
);
