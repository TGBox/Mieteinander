const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);

const home = (app) => app.findRecordById("household", notices.HOUSEHOLD);

/** Every vote in the app ends by the same rule. */
function result(app, votes) {
  return shared.outcome(
    notices.present(app),
    votes.map((v) => ({ user: v.get("user"), yes: v.getBool("yes") })),
    home(app).get("majority"),
  );
}

/** "2 dafür, 1 dagegen" */
const count = (votes) =>
  `${votes.filter((v) => v.getBool("yes")).length} dafür, ${votes.filter((v) => !v.getBool("yes")).length} dagegen`;

/** Until somebody is chosen, the oldest account looks after the app. */
function adminsOf(app, household) {
  const chosen = household.getStringSlice("admins");
  return chosen.length > 0 ? chosen : notices.userIds(app).slice(0, 1);
}

/** Throws if somebody else changes what only these people may. Returns what to write down. */
function checkSettings(e) {
  const before = e.record.original();
  const admins = e.record.getStringSlice("admins");
  const old = before.getStringSlice("admins");
  const moved = [...admins].sort().join() !== [...old].sort().join();
  const rule = shared.majorityOf(e.record.get("majority"));
  const changed = rule.rule !== shared.majorityOf(before.get("majority")).rule;
  if (!moved && !changed) return [];
  if (
    !e.hasSuperuserAuth() &&
    !(e.auth && adminsOf(e.app, before).includes(e.auth.id))
  )
    throw new ForbiddenError("Das kann nur, wer die App verwaltet.");
  if (moved && admins.length === 0)
    throw new BadRequestError("Mindestens eine Person muss die App verwalten.");
  const wg = require(`${__hooks}/lib/wg.js`);
  const lines = [];
  if (moved)
    lines.push(
      `Die App verwaltet jetzt: ${admins.map((id) => wg.nameOf(e.app, id)).join(", ")}.`,
    );
  if (changed)
    lines.push(`Angenommen ist ein Vorschlag jetzt, wenn ${rule.when}.`);
  return lines;
}

/** Keeps the result of a candidate up to date. People can still change their minds. */
function rate(app, candidate) {
  const votes = notices.all(app, "candidate_votes", "candidate = {:id}", "", {
    id: candidate.id,
  });
  const next = result(app, votes);
  if (next === candidate.get("status")) return;
  candidate.set("status", next);
  app.save(candidate);
  if (next === "open") return;
  for (const user of notices.userIds(app))
    notices.notify(app, {
      user,
      kind: "candidate",
      key: `candidate:${candidate.id}:${next}`,
      title: `${candidate.get("name")}: ${next === "accepted" ? "Ihr seid dafür" : "Ihr seid dagegen"}`,
      body: count(votes),
      link: "mitbewohnersuche",
    });
}

module.exports = { result, count, checkSettings, rate };
