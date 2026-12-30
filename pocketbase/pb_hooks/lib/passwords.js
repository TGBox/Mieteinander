const notices = require(`${__hooks}/lib/notices.js`);
const wg = require(`${__hooks}/lib/wg.js`);

const CODE_MINUTES = 30;
const REQUEST_HOURS = 24;
const MAX_TRIES = 5;
// Without characters that look alike when somebody writes the code down
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const minutesFromNow = (count) =>
  new DateTime(new Date(Date.now() + count * 60000).toISOString());
const hash = (id, code) => $security.sha256(`${id}:${code}`);

function forgetOld(app) {
  const limit = minutesFromNow(-REQUEST_HOURS * 60).string();
  for (const old of notices.all(
    app,
    "password_resets",
    "created < {:limit}",
    "",
    { limit },
  ))
    app.delete(old);
}

function findRequest(app, email) {
  forgetOld(app);
  try {
    const user = app.findAuthRecordByEmail("users", email);
    const [request] = notices.all(
      app,
      "password_resets",
      "user = {:user}",
      "",
      { user: user.id },
    );
    return { user, request };
  } catch (_) {
    return { user: null, request: undefined };
  }
}

/** Everyone hears about it, also the owner, so nobody can take over an account unnoticed. */
function tellEveryone(app, key, title, body) {
  for (const user of notices.userIds(app))
    notices.notify(app, {
      user,
      kind: "password",
      key,
      title,
      body,
      link: "wg",
      always: true,
    });
}

/** The answer never tells whether there is such an account. */
function forgot(e) {
  const { user, request } = findRequest(
    e.app,
    String(e.requestInfo().body["email"] || "").trim(),
  );
  if (!user || request) return;
  const record = new Record(e.app.findCollectionByNameOrId("password_resets"));
  record.set("user", user.id);
  e.app.save(record);
  const name = user.get("name");
  tellEveryone(
    e.app,
    `forgot:${record.id}`,
    `${name} hat das Passwort vergessen`,
    `Bitte gib ${name} persönlich einen Code. War es jemand anderes, lehn es ab.`,
  );
}

/** Somebody else from the household hands over the code in person. */
function createCode(e) {
  const id = String(e.requestInfo().body["id"] || "");
  forgetOld(e.app);
  const request = e.app.findRecordById("password_resets", id);
  const user = request.get("user");
  if (user === e.auth.id)
    throw new BadRequestError("Den Code muss dir jemand anderes geben.");
  const code = $security.randomStringWithAlphabet(8, ALPHABET);
  request.set("code", hash(request.id, code));
  request.set("expires", minutesFromNow(CODE_MINUTES));
  request.set("tries", 0);
  request.set("helper", e.auth.id);
  e.app.save(request);
  const helper = wg.nameOf(e.app, e.auth.id);
  const name = wg.nameOf(e.app, user);
  wg.log(e, `${helper} hat einen Passwort-Code für ${name} erstellt.`);
  tellEveryone(
    e.app,
    `code:${request.id}:${Date.now()}`,
    `Passwort-Code für ${name}`,
    `${helper} hat ihn erstellt. Er gilt ${CODE_MINUTES} Minuten.`,
  );
  return { code, minutes: CODE_MINUTES };
}

function reset(e) {
  const body = e.requestInfo().body;
  const code = String(body["code"] || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const password = String(body["password"] || "");
  const wrong = () => {
    throw new BadRequestError(
      "E-Mail oder Code stimmt nicht, oder der Code ist abgelaufen.",
    );
  };
  if (password.length < 10)
    throw new BadRequestError("Das Passwort braucht mindestens 10 Zeichen.");
  const { user, request } = findRequest(
    e.app,
    String(body["email"] || "").trim(),
  );
  if (!user || !request || !request.get("code")) wrong();
  if (
    request.getInt("tries") >= MAX_TRIES ||
    request.getDateTime("expires").unix() * 1000 < Date.now()
  )
    wrong();
  if (!$security.equal(request.get("code"), hash(request.id, code))) {
    request.set("tries", request.getInt("tries") + 1);
    e.app.save(request);
    wrong();
  }
  const helper = wg.nameOf(e.app, request.get("helper"));
  const name = user.get("name");
  e.app.runInTransaction((app) => {
    // This also signs out all devices
    user.setPassword(password);
    app.save(user);
    app.delete(app.findRecordById("password_resets", request.id));
    const entry = new Record(app.findCollectionByNameOrId("activity"));
    entry.set(
      "text",
      `${name} hat mit Hilfe von ${helper} ein neues Passwort.`,
    );
    app.save(entry);
    tellEveryone(
      app,
      `reset:${request.id}`,
      `${name} hat ein neues Passwort`,
      `Mit einem Code von ${helper}. Alle Geräte wurden abgemeldet.`,
    );
  });
}

module.exports = { forgot, createCode, reset, forgetOld };
