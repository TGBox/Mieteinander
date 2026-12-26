const shared = require(`${__hooks}/lib/shared.js`);

/** Only answers that exist, and only one if the poll says so. */
function check(app, vote) {
  const poll = app.findRecordById("polls", vote.get("poll"));
  const count = shared.linesOf(poll.get("options")).length;
  const choices = shared.choicesOf(vote.get("choices"));
  if (choices.some((c) => c >= count))
    throw new BadRequestError("Diese Antwort gibt es nicht.");
  if (choices.length > 1 && !poll.getBool("multiple"))
    throw new BadRequestError("Hier ist nur eine Antwort möglich.");
  vote.set("choices", choices.join(","));
}

module.exports = { check };
