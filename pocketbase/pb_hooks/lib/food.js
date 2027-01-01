const shared = require(`${__hooks}/lib/shared.js`);

// Only the cook changes these
const COOKS = [
  "title",
  "dish",
  "ingredients",
  "labels",
  "note",
  "portions",
  "done",
  "photos",
];

function checkLabels(serving) {
  if (shared.contradicts(serving.getStringSlice("labels")))
    throw new BadRequestError(
      "Essen mit Fleisch kann nicht vegan oder vegetarisch sein.",
    );
}

function checkUpdate(e) {
  if (e.hasSuperuserAuth()) return;
  const me = e.auth ? e.auth.id : "";
  const before = e.record.original();
  e.record.set("cook", before.get("cook"));
  if (before.get("cook") !== me)
    for (const name of COOKS) e.record.set(name, before.get(name));
  checkLabels(e.record);

  // Everyone only adds or removes themselves
  const already = before.getStringSlice("eaters");
  const others = already.filter((id) => id !== me);
  const joins =
    e.record.getStringSlice("eaters").includes(me) && before.get("cook") !== me;
  e.record.set("eaters", joins ? [...others, me] : others);
  if (!joins || already.includes(me)) return;
  const portions = before.getInt("portions");
  if (before.getBool("done") || (portions > 0 && others.length >= portions))
    throw new BadRequestError("Davon ist leider nichts mehr übrig.");
}

module.exports = { checkLabels, checkUpdate };
