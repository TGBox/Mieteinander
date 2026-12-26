const MAX_SECONDS = 12 * 3600;

/** Two people can never have the same thing at the same time. */
function check(app, booking) {
  const start = booking.getDateTime("start");
  const end = booking.getDateTime("end");
  const length = end.unix() - start.unix();
  if (length <= 0 || length > MAX_SECONDS)
    throw new BadRequestError("Bitte zwischen 1 Minute und 12 Stunden wählen.");
  const taken = app.findRecordsByFilter(
    "bookings",
    "what = {:what} && start < {:end} && end > {:start} && id != {:id}",
    "",
    1,
    0,
    {
      what: booking.get("what"),
      start: start.string(),
      end: end.string(),
      id: booking.id,
    },
  );
  if (taken.length > 0) {
    const name = require(`${__hooks}/lib/wg.js`).nameOf(
      app,
      taken[0].get("user"),
    );
    throw new BadRequestError(`In dieser Zeit hat schon ${name} reserviert.`);
  }
}

module.exports = { check };
