const shared = require(`${__hooks}/lib/shared.js`);

const DEFAULT_HOUR = 18;
const KEEP_DAYS = 60;
const HOUSEHOLD = "unserewohnung00";

const all = (app, name, filter, sort, params) =>
  app.findRecordsByFilter(
    name,
    filter || 'id != ""',
    sort || "",
    0,
    0,
    params || {},
  );

function settingsOf(app, userId) {
  try {
    return app.findFirstRecordByData("notice_settings", "user", userId);
  } catch (_) {
    return null;
  }
}

/** Adds a notice unless the person switched this kind off or already has it. "always" ignores the switches. */
function notify(app, { always, ...notice }) {
  if (!notice.user) return;
  const settings = settingsOf(app, notice.user);
  if (
    !always &&
    settings &&
    (settings.getBool("paused") ||
      settings.getStringSlice("off").includes(notice.kind))
  )
    return;
  const known = all(app, "notices", "user = {:user} && key = {:key}", "", {
    user: notice.user,
    key: notice.key,
  });
  if (known.length > 0) return;
  const record = new Record(app.findCollectionByNameOrId("notices"));
  record.load(notice);
  app.save(record);
}

function userIds(app) {
  return all(app, "users", "", "created,id").map((u) => u.id);
}

/** The same notice for everyone except whoever caused it */
function tellOthers(e, notice) {
  for (const user of userIds(e.app))
    if (!e.auth || user !== e.auth.id) notify(e.app, { user, ...notice });
}

/** Everyone who is not away today */
function present(app) {
  const today = shared.localToday();
  const away = all(
    app,
    "absences",
    'from <= {:today} && (until = "" || until >= {:today})',
    "",
    { today },
  ).map((a) => a.get("user"));
  return userIds(app).filter((id) => !away.includes(id));
}

function remind(app) {
  const now = new Date();
  const today = shared.localToday(now);
  const tomorrow = { day: shared.addDays(today, 1) };
  const reminders = shared.dueReminders({
    today,
    hour: now.getHours(),
    people: userIds(app).map((id) => {
      const settings = settingsOf(app, id);
      return {
        id,
        hour: settings ? settings.getInt("remind_hour") : DEFAULT_HOUR,
      };
    }),
    waste: all(app, "waste_dates", "date >= {:today} && date <= {:next}", "", {
      today,
      next: shared.addDays(today, 1),
    }).map((w) => ({ kind: w.get("kind"), date: w.get("date") })),
    payments: require(`${__hooks}/lib/rent.js`).payments(app),
    marks: all(app, "payment_marks", "due >= {:since}", "", {
      since: shared.addDays(today, -40),
    }).map((m) => ({
      payment: m.get("payment"),
      user: m.get("user"),
      due: m.get("due"),
    })),
    tasks: all(app, "tasks", 'done = false && due_on != ""').map((t) => ({
      id: t.id,
      title: t.get("title"),
      assignee: t.get("assignee"),
      due_on: t.get("due_on"),
    })),
    routines: all(app, "routines", "next_on <= {:today}", "", { today }).map(
      (r) => ({
        id: r.id,
        title: r.get("title"),
        assignee: r.get("assignee"),
        next_on: r.get("next_on"),
      }),
    ),
    events: [
      ...all(app, "events", "from = {:day}", "", tomorrow).map((r) => ({
        id: r.id,
        title: r.get("title"),
        time: r.get("time"),
        link: "kalender",
      })),
      ...all(app, "landlord_news", "day = {:day}", "", tomorrow).map((r) => ({
        id: r.id,
        title: r.get("title"),
        time: "",
        link: "wohnung",
      })),
      ...all(app, "gatherings", "day = {:day}", "", tomorrow).map((r) => ({
        id: r.id,
        title: r.get("title"),
        time: r.get("time"),
        link: r.get("kind") === "activity" ? "aktivitaeten" : "treffen",
      })),
      ...all(app, "candidates", "day = {:day}", "", tomorrow).map((r) => ({
        id: r.id,
        title: `Besichtigung mit ${r.get("name")}`,
        time: r.get("time"),
        link: "mitbewohnersuche",
      })),
    ],
    deadlines: [
      ...all(app, "documents", "deadline >= {:today}", "", { today }).map(
        (d) => ({
          id: d.id,
          title: d.get("title"),
          day: d.get("deadline"),
          remind_days: d.getInt("remind_days"),
          people: [],
          link: "dokumente",
        }),
      ),
      ...all(app, "contracts", "cancel_by >= {:today}", "", { today }).map(
        (c) => ({
          id: c.id,
          title: `${c.get("title")} kündigen`,
          day: c.get("cancel_by"),
          remind_days: c.getInt("remind_days"),
          people: c.getStringSlice("holders"),
          link: "vertraege",
        }),
      ),
    ],
    loans: all(
      app,
      "loans",
      'returned = false && back_on != "" && back_on <= {:today}',
      "",
      { today },
    ).map((l) => ({
      id: l.id,
      title: l.get("title"),
      user: l.get("borrower") || l.get("owner"),
      back_on: l.get("back_on"),
    })),
    laundry: all(
      app,
      "bookings",
      'what = "washer" && dry_hours > 0 && cleared = false',
    )
      .map((b) => ({
        id: b.id,
        user: b.get("user"),
        days: Math.floor(
          (now.getTime() / 1000 -
            b.getDateTime("end").unix() -
            b.getInt("dry_hours") * 3600) /
            86400,
        ),
      }))
      .filter((b) => b.days >= 0),
    chores: all(app, "chore_runs", "done = false && week = {:week}", "", {
      week: shared.mondayOf(today),
    }).map((r) => ({
      id: r.id,
      title: app.findRecordById("chores", r.get("chore")).get("title"),
      assignee: r.get("assignee"),
    })),
    reports: all(
      app,
      "gatherings",
      'kind = "cleaning" && reported_on = "" && day <= {:today} && day >= {:since}',
      "",
      { today, since: shared.addDays(today, -14) },
    ).map((g) => ({
      id: g.id,
      title: g.get("title"),
      day: g.get("day"),
      people: all(
        app,
        "gathering_answers",
        'date = {:date} && answer = "yes"',
        "",
        { date: g.get("chosen") },
      ).map((a) => a.get("user")),
    })),
  });
  for (const reminder of reminders) notify(app, reminder);
}

// --- Push --------------------------------------------------------------------

// The server only ever contacts the push services of the browsers.
const PUSH_HOST =
  /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)\//;

function isPushService(endpoint) {
  const testHost = $os.getenv("WG_PUSH_TEST_URL"); // only set by tests/
  return (
    PUSH_HOST.test(endpoint) || (!!testHost && endpoint.startsWith(testHost))
  );
}

function pushKeys(app) {
  try {
    return app.findFirstRecordByData("server_keys", "name", "push");
  } catch (_) {
    const keys = $push.keys();
    const record = new Record(app.findCollectionByNameOrId("server_keys"));
    record.set("name", "push");
    record.set("public", keys.publicKey);
    record.set("private", keys.privateKey);
    app.save(record);
    return record;
  }
}

/** Sends one message to all devices of a person and returns how many accepted it. */
function push(app, userId, message) {
  const devices = all(app, "push_devices", "user = {:user}", "", {
    user: userId,
  });
  if (devices.length === 0) return 0;
  const keys = pushKeys(app);
  let sent = 0;
  for (const device of devices) {
    try {
      const status = $push.send(
        {
          endpoint: device.get("endpoint"),
          p256dh: device.get("p256dh"),
          auth: device.get("auth"),
          publicKey: keys.get("public"),
          privateKey: keys.get("private"),
          contact: $os.getenv("WG_CONTACT") || "wg@example.com",
        },
        JSON.stringify(message),
      );
      if (status >= 200 && status < 300) sent++;
      // The browser has withdrawn this subscription
      else if (status === 404 || status === 410) app.delete(device);
      else app.logger().warn("push rejected", "status", status);
    } catch (e) {
      app.logger().warn("push failed", "error", String(e));
    }
  }
  return sent;
}

function isQuiet(settings, hour) {
  if (!settings) return false;
  const from = settings.getInt("quiet_from");
  const until = settings.getInt("quiet_until");
  if (from === until) return false;
  return from < until
    ? hour >= from && hour < until
    : hour >= from || hour < until;
}

/** Notices wait here during quiet hours and are sent afterwards. */
function deliver(app) {
  const hour = new Date().getHours();
  for (const notice of all(app, "notices", "pushed = false", "created")) {
    const user = notice.get("user");
    if (isQuiet(settingsOf(app, user), hour)) continue;
    // Marked first, so that a slow push service never leads to duplicates
    notice.set("pushed", true);
    app.save(notice);
    if (notice.getBool("read")) continue;
    push(app, user, {
      title: notice.get("title"),
      body: notice.get("body"),
      link: notice.get("link"),
      tag: notice.get("key"),
    });
  }
}

function cleanUp(app) {
  const limit = new DateTime().addDate(0, 0, -KEEP_DAYS).string();
  for (const notice of all(app, "notices", "created < {:limit}", "", { limit }))
    app.delete(notice);
}

module.exports = {
  HOUSEHOLD,
  all,
  notify,
  tellOthers,
  present,
  userIds,
  remind,
  deliver,
  cleanUp,
  isPushService,
  pushKeys,
  push,
};
