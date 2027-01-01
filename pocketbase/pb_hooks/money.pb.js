/// <reference path="../pb_data/types.d.ts" />

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const money = require(`${__hooks}/lib/money.js`);
  const requested = e.record.get("status") === "requested";
  if (requested && !money.managerOf(e.app))
    throw new BadRequestError("Legt zuerst fest, wer das WG-Konto verwaltet.");
  e.record.set("status", requested ? "requested" : "logged");
  e.record.set("buyer", e.auth ? e.auth.id : "");
  e.record.set("decided_by", "");
  e.record.set("decided_at", "");
  e.next();
  const name = wg.nameOf(e.app, e.record.get("buyer"));
  wg.log(
    e,
    `${name} hat ${e.record.get("title")} für ${money.amountOf(e.record)} gekauft.`,
  );
  if (requested) money.announceRequest(e.app, e.record, name);
}, "purchases");

// Buyers edit their purchase until it is paid, only the account manager decides.
onRecordUpdateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const money = require(`${__hooks}/lib/money.js`);
  const notices = require(`${__hooks}/lib/notices.js`);
  const before = e.record.original();
  const from = before.get("status");
  const to = e.record.get("status");
  const me = e.auth ? e.auth.id : "";
  const manager = money.managerOf(e.app);
  const isBuyer = before.get("buyer") === me;
  const isManager = manager === me;
  const decides = to !== from && (to === "paid" || to === "declined");
  const reopens = from === "paid" && to !== from;

  if (to === "auto" && from !== "auto")
    throw new BadRequestError("Das trägt nur die App selbst ein.");
  if (!isBuyer && !isManager)
    throw new ForbiddenError("Das kann nur, wer den Kauf eingetragen hat.");
  if ((decides || reopens) && !isManager)
    throw new ForbiddenError("Das kann nur, wer das WG-Konto verwaltet.");
  if (decides && from !== "requested")
    throw new BadRequestError("Für diesen Kauf ist kein Geld angefragt.");
  if (to === "requested" && !manager)
    throw new BadRequestError("Legt zuerst fest, wer das WG-Konto verwaltet.");
  if (!isBuyer && !decides && !(reopens && to === "requested"))
    throw new ForbiddenError("Das kann nur, wer den Kauf eingetragen hat.");

  e.record.set("buyer", before.get("buyer"));
  // What was requested is what gets paid
  if (!isBuyer || from === "paid" || decides)
    for (const field of [
      "title",
      "amount",
      "bought_on",
      "note",
      "category",
      "photos",
    ])
      e.record.set(field, before.get(field));
  if (decides) {
    e.record.set("decided_by", me);
    e.record.set("decided_at", new DateTime());
  } else {
    const keep = to === from;
    e.record.set("decided_by", keep ? before.get("decided_by") : "");
    e.record.set("decided_at", keep ? before.get("decided_at") : "");
  }
  e.next();

  const title = e.record.get("title");
  const amount = money.amountOf(e.record);
  if (decides) {
    const paid = to === "paid";
    wg.log(
      e,
      paid
        ? `${amount} für ${title} sind an ${wg.nameOf(e.app, before.get("buyer"))} zurückgezahlt.`
        : `Die Anfrage für ${title} über ${amount} ist abgelehnt.`,
    );
    if (!isBuyer)
      notices.notify(e.app, {
        user: before.get("buyer"),
        kind: "money_answer",
        key: `answer:${e.record.id}:${Date.now()}`,
        title: paid
          ? `${amount} sind unterwegs zu dir`
          : `Anfrage über ${amount} abgelehnt`,
        body: title,
        link: "kasse",
      });
  } else if (to !== from) {
    if (reopens) wg.log(e, `Die Rückzahlung für ${title} ist wieder offen.`);
    else if (to === "requested")
      money.announceRequest(
        e.app,
        e.record,
        wg.nameOf(e.app, before.get("buyer")),
      );
  }
}, "purchases");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const money = require(`${__hooks}/lib/money.js`);
  if (!e.auth || money.managerOf(e.app) !== e.auth.id)
    throw new ForbiddenError("Das kann nur, wer das WG-Konto verwaltet.");
  e.record.set("by", e.auth.id);
  e.record.set("source", "manual");
  e.next();
  wg.log(e, `Das WG-Konto steht bei ${money.amountOf(e.record)}.`);
}, "balances");

onRecordUpdateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const before = e.record.original().get("bank_manager");
  const after = e.record.get("bank_manager");
  if (before !== after && before && (!e.auth || before !== e.auth.id))
    throw new ForbiddenError(
      `Das Konto kann nur ${wg.nameOf(e.app, before)} weitergeben.`,
    );
  const settings = require(`${__hooks}/lib/voting.js`).checkSettings(e);
  // The parts are what people enter, the whole address is what everything else shows
  const shared = require(`${__hooks}/lib/shared.js`);
  const parts = {};
  let moved = false;
  for (const field of shared.ADDRESS_FIELDS) {
    parts[field] = e.record.get(field);
    if (parts[field] !== e.record.original().get(field)) moved = true;
  }
  if (moved) e.record.set("address", shared.formatAddress(parts));
  e.next();
  if (before !== after)
    wg.log(
      e,
      after
        ? `${wg.nameOf(e.app, after)} verwaltet jetzt das WG-Konto.`
        : "Niemand verwaltet mehr das WG-Konto.",
    );
  for (const line of settings) wg.log(e, line);
  if (before === after && settings.length === 0)
    wg.log(e, "Die Angaben zur Wohnung sind geändert.");
}, "household");

onRecordCreateRequest((e) => {
  const wg = require(`${__hooks}/lib/wg.js`);
  const money = require(`${__hooks}/lib/money.js`);
  const notices = require(`${__hooks}/lib/notices.js`);
  const me = e.auth ? e.auth.id : "";
  e.record.set("created_by", me);
  e.record.set("status", "open");
  e.record.set("decided_at", "");
  e.next();
  if (me) {
    const vote = new Record(e.app.findCollectionByNameOrId("votes"));
    vote.load({ proposal: e.record.id, user: me, yes: true });
    e.app.save(vote);
  }
  const name = wg.nameOf(e.app, me);
  const title = e.record.get("title");
  const amount = e.record.getInt("amount")
    ? ` für ${money.amountOf(e.record)}`
    : "";
  wg.log(e, `${name} schlägt vor: ${title}${amount}`);
  for (const user of notices.present(e.app))
    if (user !== me)
      notices.notify(e.app, {
        user,
        kind: "proposal_new",
        key: `proposal:${e.record.id}`,
        title: `${name} schlägt vor: ${title}`,
        body: `Bist du dafür?${amount ? ` Kosten: ${money.amountOf(e.record)}` : ""}`,
        link: "kasse",
      });
}, "proposals");

onRecordUpdateRequest((e) => {
  const before = e.record.original();
  e.record.set("user", before.get("user"));
  e.record.set("proposal", before.get("proposal"));
  e.next();
}, "votes");

onRecordAfterCreateSuccess((e) => {
  e.next();
  require(`${__hooks}/lib/money.js`).decide(
    e.app,
    e.app.findRecordById("proposals", e.record.get("proposal")),
  );
}, "votes");

onRecordAfterUpdateSuccess((e) => {
  e.next();
  require(`${__hooks}/lib/money.js`).decide(
    e.app,
    e.app.findRecordById("proposals", e.record.get("proposal")),
  );
}, "votes");

// Someone leaving or coming back can also settle a vote
cronAdd("abstimmungen", "* * * * *", () => {
  const notices = require(`${__hooks}/lib/notices.js`);
  const money = require(`${__hooks}/lib/money.js`);
  for (const proposal of notices.all($app, "proposals", 'status = "open"'))
    money.decide($app, proposal);
});
