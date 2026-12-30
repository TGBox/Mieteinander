const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);
const wg = require(`${__hooks}/lib/wg.js`);

const PER_DAY = 5;

/**
 * Tells one person that a house rule was not kept. An anonymous hint must never
 * lead back to its sender: nothing about them is saved, logged or sent anywhere.
 */
function send(e) {
  const body = e.requestInfo().body;
  const user = String(body["user"] || "");
  const rule = String(body["rule"] || "").trim();
  const note = String(body["note"] || "").trim();
  const anonymous = body["anonymous"] === true;

  if (user === e.auth.id || !notices.userIds(e.app).includes(user))
    throw new BadRequestError("Bitte wähle eine andere Person aus der WG.");
  const household = e.app.findRecordById("household", notices.HOUSEHOLD);
  if (!shared.linesOf(household.get("rules")).includes(rule))
    throw new BadRequestError("Diese Regel steht nicht in euren Hausregeln.");
  if (note.length > 500)
    throw new BadRequestError("Die Nachricht ist zu lang.");

  // Only a number in memory, gone after a restart
  const counter = `ruleHints:${shared.localToday()}:${e.auth.id}`;
  const sent = e.app.store().get(counter) || 0;
  if (sent >= PER_DAY)
    throw new BadRequestError(
      `Mehr als ${PER_DAY} Hinweise am Tag gehen nicht. Redet am besten miteinander.`,
    );

  e.app.runInTransaction((tx) => {
    const hint = new Record(tx.findCollectionByNameOrId("rule_hints"));
    hint.load({
      user,
      rule,
      note,
      anonymous,
      sender: anonymous ? "" : e.auth.id,
    });
    tx.save(hint);
    const from = anonymous ? "Anonym" : `Von ${wg.nameOf(tx, e.auth.id)}`;
    notices.notify(tx, {
      user,
      kind: "rule_hint",
      key: `hint:${hint.id}`,
      title: "Hinweis zu einer Hausregel",
      body: `${from}: ${rule}`.slice(0, 300),
      link: "pinnwand",
    });
  });
  e.app.store().set(counter, sent + 1);
}

module.exports = { send };
