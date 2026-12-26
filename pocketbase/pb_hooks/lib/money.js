const shared = require(`${__hooks}/lib/shared.js`);
const notices = require(`${__hooks}/lib/notices.js`);

function managerOf(app) {
  return app.findRecordById("household", notices.HOUSEHOLD).get("bank_manager");
}

function amountOf(record) {
  return shared.formatEuro(record.getInt("amount"));
}

/** Tells the person who manages the account about a request. */
function announceRequest(app, purchase, buyerName) {
  const manager = managerOf(app);
  if (manager === purchase.get("buyer")) return;
  notices.notify(app, {
    user: manager,
    kind: "money_request",
    key: `request:${purchase.id}:${Date.now()}`,
    title: `${buyerName} möchte ${amountOf(purchase)} zurück`,
    body: purchase.get("title"),
    link: "kasse",
  });
}

/** Closes a proposal as soon as its result is certain. */
function decide(app, proposal) {
  if (proposal.get("status") !== "open") return;
  const votes = notices
    .all(app, "votes", "proposal = {:id}", "", { id: proposal.id })
    .map((v) => ({ user: v.get("user"), yes: v.getBool("yes") }));
  const result = shared.outcome(notices.present(app), votes);
  if (result === "open") return;
  proposal.set("status", result);
  proposal.set("decided_at", new DateTime());
  app.save(proposal);
  const text = `${proposal.get("title")} ist ${result === "accepted" ? "angenommen" : "abgelehnt"}`;
  const entry = new Record(app.findCollectionByNameOrId("activity"));
  entry.set("text", `Der Vorschlag ${text}.`);
  app.save(entry);
  for (const user of notices.userIds(app))
    notices.notify(app, {
      user,
      kind: "proposal_result",
      key: `result:${proposal.id}`,
      title: text,
      body: `${votes.filter((v) => v.yes).length} dafür, ${votes.filter((v) => !v.yes).length} dagegen`,
      link: "kasse",
    });
}

module.exports = { managerOf, amountOf, announceRequest, decide };
