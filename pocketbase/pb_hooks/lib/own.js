/** Things belong to the household or to whoever enters them, never to somebody else. */
function checkOwner(e) {
  const owner = e.record.get("owner");
  if (owner && (!e.auth || owner !== e.auth.id))
    throw new BadRequestError("Das kannst du nur für dich selbst eintragen.");
}

/** Lines for the household belong to a purchase of the same person. */
function checkItem(e) {
  const me = e.auth ? e.auth.id : "";
  e.record.set("user", me);
  const id = e.record.get("purchase");
  if (!id) return;
  const purchase = e.app.findRecordById("purchases", id);
  if (purchase.get("buyer") !== me || purchase.get("status") === "paid")
    throw new BadRequestError("Das geht nur bei deinem eigenen, offenen Kauf.");
  e.record.set("bought_on", purchase.get("bought_on"));
}

module.exports = { checkOwner, checkItem };
