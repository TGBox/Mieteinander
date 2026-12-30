const shared = require(`${__hooks}/lib/shared.js`);
const { all, userIds } = require(`${__hooks}/lib/notices.js`);

const sharesOf = (item) => JSON.parse(item.getString("shares") || "null") || {};

/** Own shares have to add up to the amount. */
function checkItem(app, item) {
  const shares = sharesOf(item);
  const people = Object.keys(shares);
  if (people.length === 0) return item.set("shares", {});
  const known = userIds(app);
  const amounts = people.map((id) => shares[id]);
  if (
    people.some((id) => !known.includes(id)) ||
    amounts.some((cents) => !Number.isInteger(cents) || cents < 0)
  )
    throw new BadRequestError("Diese Aufteilung ist ungültig.");
  if (amounts.reduce((sum, cents) => sum + cents, 0) !== item.getInt("amount"))
    throw new BadRequestError("Die Anteile ergeben nicht den ganzen Betrag.");
  item.set("people", []);
}

/** Payments the way shared/payments.ts needs them. The rent gets its amounts here. */
function payments(app) {
  const items = all(app, "rent_items").map((r) => ({
    amount: r.getInt("amount"),
    people: r.getStringSlice("people"),
    shares: sharesOf(r),
  }));
  const everyone = userIds(app);
  return all(app, "payments").map((p) =>
    shared.withRent(
      {
        id: p.id,
        title: p.get("title"),
        amount: p.getInt("amount"),
        first_due: p.get("first_due"),
        every: p.getInt("every"),
        remind_days: p.getInt("remind_days"),
        people: p.getStringSlice("people"),
        rent: p.getBool("rent"),
      },
      items,
      everyone,
    ),
  );
}

/** Remembers the amount, because the rent can change later. */
function stampMark(app, mark) {
  const payment = payments(app).find((p) => p.id === mark.get("payment"));
  mark.set("amount", payment ? shared.amountFor(payment, mark.get("user")) : 0);
}

/** There is only one rent, due every month. */
function checkPayment(app, payment) {
  if (!payment.getBool("rent")) return;
  if (
    all(app, "payments", "rent = true && id != {:id}", "", { id: payment.id })
      .length
  )
    throw new BadRequestError("Die Miete ist schon eingerichtet.");
  payment.set("title", "Miete");
  payment.set("every", 1);
  payment.set("amount", 0);
  payment.set("people", []);
}

module.exports = { checkItem, payments, stampMark, checkPayment };
