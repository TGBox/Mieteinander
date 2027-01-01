/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const { foodLabel, foodWarning, shownLabels } = require(
    `${__hooks}/lib/shared.js`,
  );
  require(`${__hooks}/lib/food.js`).checkLabels(e.record);
  const cook = e.auth ? e.auth.id : "";
  e.record.set("cook", cook);
  e.record.set("eaters", []);
  e.record.set("done", false);
  e.next();

  const notices = require(`${__hooks}/lib/notices.js`);
  const name = require(`${__hooks}/lib/wg.js`).nameOf(e.app, cook);
  const labels = e.record.getStringSlice("labels");
  for (const user of notices.present(e.app)) {
    if (user === cook) continue;
    const diets = e.app.findRecordById("users", user).getStringSlice("diets");
    notices.notify(e.app, {
      user,
      kind: "food_ready",
      key: `food:${e.record.id}`,
      title: `${name} hat gekocht: ${e.record.get("title")}`,
      body: [
        shownLabels(labels).map(foodLabel).join(", "),
        e.record.get("note"),
        foodWarning(diets, labels) || "Isst du mit?",
      ]
        .filter(Boolean)
        .join("\n"),
      link: "mitessen",
    });
  }
}, "servings");

onRecordUpdateRequest((e) => {
  require(`${__hooks}/lib/food.js`).checkUpdate(e);
  e.next();
}, "servings");
