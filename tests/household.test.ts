import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { createECDH, randomBytes } from "node:crypto";
import type PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, localToday, mondayOf } from "../shared/dates";
import { id, scriptErrors, startServer, status } from "./helpers";

const PUSH_PORT = 8125;
const PUSH_URL = `http://127.0.0.1:${PUSH_PORT}/`;
const HOME = "unserewohnung00";
const today = localToday();

let wg: Awaited<ReturnType<typeof startServer>>;
let alex: PocketBase, kim: PocketBase, robin: PocketBase, admin: PocketBase;
let pushService: Server;
const pushed: { url: string; headers: IncomingHttpHeaders; size: number }[] =
  [];

const notices = async (pb: PocketBase, kind: string) =>
  (await pb.collection("notices").getFullList({ sort: "created" })).filter(
    (n) => n.kind === kind,
  );
/** Runs a cron job now and gives it time to finish. */
const cron = async (name: string) => {
  await admin.crons.run(name);
  await new Promise((r) => setTimeout(r, 700));
};

beforeAll(async () => {
  pushService = createServer((req, res) => {
    let size = 0;
    req.on("data", (chunk) => (size += chunk.length));
    req.on("end", () => {
      pushed.push({ url: req.url!, headers: req.headers, size });
      res.writeHead(req.url === "/gone" ? 410 : 201).end();
    });
  }).listen(PUSH_PORT, "127.0.0.1");
  wg = await startServer(8124, {
    WG_PUSH_TEST_URL: PUSH_URL,
    WG_BUS_STOPS: "1240",
  });
  alex = await wg.moveIn("Alex");
  kim = await wg.moveIn("Kim");
  robin = await wg.moveIn("Robin");
  admin = await wg.admin();
});
afterAll(async () => {
  pushService?.close();
  await wg?.stop();
});

// 1x1 PNG
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

describe("profile", () => {
  it("accepts a picture and refuses other files", async () => {
    const upload = (content: Buffer, name: string) =>
      alex.collection("users").update(id(alex), {
        avatar: new File([new Uint8Array(content)], name),
      });
    expect((await upload(png, "ich.png")).avatar).toMatch(/\.png$/);
    expect(
      await status(upload(Buffer.from("<svg onload='x'/>"), "ich.png")),
    ).toBe(400);
  });
});

describe("rights", () => {
  it("shows household data to nobody outside", async () => {
    const stranger = wg.client();
    for (const name of [
      "household",
      "contacts",
      "facts",
      "rent_items",
      "waste_dates",
      "payments",
      "payment_marks",
      "purchases",
      "balances",
      "proposals",
      "votes",
      "feeds",
      "notices",
      "notice_settings",
      "push_devices",
      "supplies",
      "events",
      "damages",
      "landlord_news",
      "documents",
      "meters",
      "readings",
      "bookings",
      "meals",
      "loans",
      "moves",
      "move_items",
      "dishes",
      "routines",
      "regular_costs",
      "polls",
      "poll_votes",
      "pins",
      "guest_links",
      "calendar_links",
      "contracts",
      "places",
      "rule_hints",
      "mail_checks",
      "mail_items",
      "chore_steps",
      "gatherings",
      "gathering_dates",
      "gathering_answers",
      "gathering_notes",
      "agenda_items",
      "agenda_comments",
      "landlords",
      "stashes",
      "password_resets",
      "purchase_items",
      "servings",
      "chore_swaps",
      "keys",
      "candidates",
      "candidate_votes",
    ])
      expect((await stranger.collection(name).getList()).totalItems, name).toBe(
        0,
      );
    expect(await status(alex.collection("server_keys").getList())).toBe(403);
    expect(await status(stranger.send("/api/wg/departures", {}))).toBe(401);
    expect(await status(stranger.send("/api/wg/push-key", {}))).toBe(401);
  });
});

describe("bus stops", () => {
  it("start with the configured ones and only accept stop numbers", async () => {
    const household = alex.collection("household");
    expect((await household.getOne(HOME)).bus_stops).toBe("1240");
    const change = (bus_stops: string) => household.update(HOME, { bus_stops });
    expect(await status(change("1240&x=1"))).toBe(400);
    expect(await status(change("1240,1008"))).toBe(200);
    expect(await status(change(""))).toBe(200);
  });
});

describe("notifications", () => {
  it("reminds of bins once and respects each person's switches", async () => {
    await kim.collection("notice_settings").create({
      user: id(kim),
      off: ["waste_bio"],
      remind_hour: 0,
    });
    await alex
      .collection("notice_settings")
      .create({ user: id(alex), remind_hour: 0 });
    await robin
      .collection("notice_settings")
      .create({ user: id(robin), paused: true, remind_hour: 0 });
    const date = addDays(today, 1);
    const batch = alex.createBatch();
    for (const kind of ["bio", "paper"])
      batch.collection("waste_dates").create({ kind, date });
    await batch.send();

    await cron("erinnerungen");
    await cron("erinnerungen");
    expect(await notices(alex, "waste_bio")).toHaveLength(1);
    expect(await notices(alex, "waste_paper")).toHaveLength(1);
    expect(await notices(kim, "waste_bio")).toHaveLength(0);
    expect(await notices(kim, "waste_paper")).toHaveLength(1);
    expect(await notices(robin, "waste_paper")).toHaveLength(0);
  });

  it("only lets people mark their own notices as read", async () => {
    const [notice] = await notices(alex, "waste_bio");
    const change = { read: true, title: "gefälscht" };
    expect(
      await status(kim.collection("notices").update(notice!.id, change)),
    ).toBe(404);
    expect(
      await alex.collection("notices").update(notice!.id, change),
    ).toMatchObject({ read: true, title: "Biomüll rausstellen" });
  });

  it("does not remind of a payment that is ticked off", async () => {
    const rent = await alex.collection("payments").create({
      title: "Miete",
      amount: 45000,
      first_due: today,
      every: 1,
      remind_days: 2,
    });
    const mark = { payment: rent.id, due: today };
    expect(
      await status(
        kim.collection("payment_marks").create({ ...mark, user: id(alex) }),
      ),
    ).toBe(400);
    await kim.collection("payment_marks").create({ ...mark, user: id(kim) });
    await cron("erinnerungen");
    expect((await notices(alex, "payment")).map((n) => n.title)).toEqual([
      "Miete bezahlen",
    ]);
    expect(await notices(kim, "payment")).toHaveLength(0);
  });

  it("sends encrypted push messages, waits during quiet hours and forgets old devices", async () => {
    const ecdh = createECDH("prime256v1");
    const device = (path: string) => ({
      user: id(alex),
      endpoint: PUSH_URL + path,
      p256dh: ecdh.generateKeys().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    });
    const devices = alex.collection("push_devices");
    expect(
      await status(
        devices.create({ ...device("x"), endpoint: "https://example.com/x" }),
      ),
    ).toBe(400);
    await devices.create(device("phone"));
    await devices.create(device("gone"));

    const [settings] = await alex.collection("notice_settings").getFullList();
    const hour = new Date().getHours();
    const quiet = (from: number, until: number) =>
      alex
        .collection("notice_settings")
        .update(settings!.id, { quiet_from: from, quiet_until: until });
    await quiet(hour, (hour + 2) % 24);
    await kim
      .collection("tasks")
      .create({ title: "Altglas", assignee: id(alex) });
    expect(await notices(alex, "task_new")).toHaveLength(1);
    await cron("erinnerungen");
    expect(pushed).toHaveLength(0);

    await quiet(0, 0);
    await cron("erinnerungen");
    expect(pushed.map((p) => p.url).sort()).toEqual(["/gone", "/phone"]);
    expect(pushed[0]!.headers["content-encoding"]).toBe("aes128gcm");
    expect(pushed[0]!.headers.authorization).toMatch(/^vapid t=/);
    expect(pushed[0]!.size).toBeGreaterThan(100);
    expect(await devices.getFullList()).toHaveLength(1);
    expect(await alex.send("/api/wg/push-test", { method: "POST" })).toEqual({
      sent: 1,
    });
  });
});

describe("shared account", () => {
  const purchase = (state: string) => ({
    title: "Putzmittel",
    amount: 1250,
    bought_on: today,
    status: state,
  });

  it("needs a manager before money can be requested", async () => {
    expect(
      await status(alex.collection("purchases").create(purchase("requested"))),
    ).toBe(400);
    const household = (pb: PocketBase, manager: string) =>
      pb.collection("household").update(HOME, { bank_manager: manager });
    await household(alex, id(kim));
    expect(await status(household(alex, id(alex)))).toBe(403);
  });

  it("lets only the manager pay and freezes what was paid", async () => {
    const purchases = (pb: PocketBase) => pb.collection("purchases");
    const bought = await purchases(alex).create({
      ...purchase("requested"),
      buyer: id(robin),
    });
    expect(bought.buyer).toBe(id(alex));
    expect(await notices(kim, "money_request")).toHaveLength(1);

    const pay = (pb: PocketBase, more = {}) =>
      purchases(pb).update(bought.id, { status: "paid", ...more });
    expect(await status(pay(alex))).toBe(403);
    expect(await status(pay(robin))).toBe(403);
    expect(await status(purchases(kim).update(bought.id, { amount: 1 }))).toBe(
      403,
    );
    expect(await pay(kim, { amount: 999 })).toMatchObject({
      status: "paid",
      amount: 1250,
      decided_by: id(kim),
    });
    expect(await notices(alex, "money_answer")).toHaveLength(1);
    expect(
      await purchases(alex).update(bought.id, { amount: 5000 }),
    ).toMatchObject({ amount: 1250, decided_by: id(kim) });
    expect(await status(purchases(alex).delete(bought.id))).toBe(404);
  });

  it("lets a purchase be logged first and requested later", async () => {
    const bought = await robin
      .collection("purchases")
      .create(purchase("logged"));
    expect(await notices(kim, "money_request")).toHaveLength(1);
    expect(
      await status(
        kim.collection("purchases").update(bought.id, { status: "paid" }),
      ),
    ).toBe(400);
    await robin
      .collection("purchases")
      .update(bought.id, { status: "requested" });
    expect(await notices(kim, "money_request")).toHaveLength(2);
  });

  it("only takes the balance from the manager", async () => {
    const balance = { amount: 34050, by: id(alex), source: "bank" };
    expect(await status(alex.collection("balances").create(balance))).toBe(403);
    await kim.collection("balances").create(balance);
    const [latest] = await alex.collection("balances").getFullList();
    expect(latest).toMatchObject({
      amount: 34050,
      by: id(kim),
      source: "manual",
    });
  });

  it("keeps the receipt and never turns a purchase into a regular cost", async () => {
    const bought = await alex.collection("purchases").create({
      ...purchase("requested"),
      photos: [new File([new Uint8Array(png)], "beleg.png")],
    });
    const paid = await kim
      .collection("purchases")
      .update(bought.id, { status: "paid", "photos-": bought.photos[0] });
    expect(paid.photos).toEqual(bought.photos);
    const logged = await alex
      .collection("purchases")
      .create(purchase("logged"));
    expect(
      await status(
        alex.collection("purchases").update(logged.id, { status: "auto" }),
      ),
    ).toBe(400);
  });
});

describe("proposals", () => {
  it("accepts with a majority and then closes the vote", async () => {
    const proposal = await alex
      .collection("proposals")
      .create({ title: "Staubsauger", amount: 12900, status: "accepted" });
    expect(proposal.status).toBe("open");
    expect(await notices(kim, "proposal_new")).toHaveLength(1);
    const vote = (pb: PocketBase, user: string, yes: boolean) =>
      pb.collection("votes").create({ proposal: proposal.id, user, yes });
    expect(await status(vote(kim, id(robin), true))).toBe(400);
    await vote(kim, id(kim), true);
    expect(
      await alex.collection("proposals").getOne(proposal.id),
    ).toMatchObject({ status: "accepted" });
    expect(await notices(alex, "proposal_result")).toHaveLength(1);
    expect(await status(vote(robin, id(robin), false))).toBe(400);
  });

  it("declines when a majority is out of reach", async () => {
    const proposal = await alex
      .collection("proposals")
      .create({ title: "Whirlpool" });
    for (const pb of [kim, robin])
      await pb
        .collection("votes")
        .create({ proposal: proposal.id, user: id(pb), yes: false });
    expect(
      (await alex.collection("proposals").getOne(proposal.id)).status,
    ).toBe("declined");
  });
});

describe("administration", () => {
  it("lets only those who look after the app change the majority", async () => {
    const home = (pb: PocketBase, values: object) =>
      pb.collection("household").update(HOME, values);
    // Alex has the oldest account
    expect(await status(home(kim, { majority: "all" }))).toBe(403);
    expect(await status(home(kim, { admins: [id(kim)] }))).toBe(403);
    expect(await status(home(kim, { wifi_name: "Netz" }))).toBe(200);
    await home(alex, { majority: "all", admins: [id(alex), id(kim)] });
    expect(await status(home(alex, { admins: [] }))).toBe(400);

    const proposal = await alex
      .collection("proposals")
      .create({ title: "Sofa" });
    const state = async () =>
      (await alex.collection("proposals").getOne(proposal.id)).status;
    await kim
      .collection("votes")
      .create({ proposal: proposal.id, user: id(kim), yes: true });
    expect(await state()).toBe("open");
    await home(kim, { majority: "half" });
    await cron("abstimmungen");
    expect(await state()).toBe("accepted");
  });
});

describe("swapping duties", () => {
  const week = addDays(mondayOf(today), 14);
  const duties = async () =>
    alex.collection("chore_runs").getFullList({
      filter: `week = "${week}"`,
      sort: "id",
    });
  const owner = async (run: string) =>
    (await alex.collection("chore_runs").getOne(run)).assignee;
  const answer = (pb: PocketBase, swap: string, yes: boolean) =>
    pb.send(`/api/wg/swaps/${swap}/answer`, { method: "POST", body: { yes } });

  it("needs a yes and then changes both duties", async () => {
    const all = await duties();
    const mine = all.find((r) => r.assignee === id(alex))!;
    const theirs = all.find((r) => r.assignee === id(kim))!;
    const ask = (pb: PocketBase, run: string, to: string, back = "") =>
      pb.collection("chore_swaps").create({ run, to, back });
    const give = { assignee: id(kim) };
    expect(
      await status(alex.collection("chore_runs").update(mine.id, give)),
    ).toBe(403);
    expect(await status(ask(alex, theirs.id, id(robin)))).toBe(400);
    expect(await status(ask(alex, mine.id, id(alex)))).toBe(400);
    expect(await status(ask(alex, mine.id, id(robin), theirs.id))).toBe(400);

    const first = await ask(alex, mine.id, id(kim), theirs.id);
    expect(first.from).toBe(id(alex));
    expect(await status(ask(alex, mine.id, id(kim)))).toBe(400);
    expect(await notices(kim, "swap")).toHaveLength(1);
    expect(await status(answer(alex, first.id, true))).toBe(403);
    await answer(kim, first.id, false);
    expect(await owner(mine.id)).toBe(id(alex));
    expect(await status(answer(kim, first.id, true))).toBe(404);

    const other = await ask(alex, mine.id, id(robin));
    expect(await status(kim.collection("chore_swaps").getOne(other.id))).toBe(
      404,
    );
    const second = await ask(alex, mine.id, id(kim), theirs.id);
    await answer(kim, second.id, true);
    expect(await owner(mine.id)).toBe(id(kim));
    expect(await owner(theirs.id)).toBe(id(alex));
    expect(await notices(alex, "swap")).toHaveLength(2);
    // The request to Robin is pointless now
    expect(await robin.collection("chore_swaps").getFullList()).toHaveLength(0);

    // Taking a duty from somebody needs no consent, but they get to know
    await alex.collection("chore_runs").update(mine.id, { assignee: id(alex) });
    expect(await owner(mine.id)).toBe(id(alex));
    expect((await notices(kim, "swap")).at(-1)!.title).toBe(
      "Alex übernimmt deinen Putzdienst",
    );
  });

  it("does not ask people who are away", async () => {
    const mine = (await duties()).find((r) => r.assignee === id(alex))!;
    const away = await kim
      .collection("absences")
      .create({ user: id(kim), from: week, until: addDays(week, 6) });
    expect(
      await status(
        alex
          .collection("chore_swaps")
          .create({ run: mine.id, to: id(kim), back: "" }),
      ),
    ).toBe(400);
    await kim.collection("absences").delete(away.id);
  });
});

describe("everyday life", () => {
  it("tells the others what ran out and turns a shopping trip into a purchase", async () => {
    const supplies = alex.collection("supplies");
    const milk = await supplies.create({ title: "Milch", keep: true });
    const cake = await supplies.create({ title: "Torte", needed: true });
    expect(await notices(kim, "supply_empty")).toHaveLength(1);
    const empty = await supplies.update(milk.id, {
      needed: true,
      marked_by: id(kim),
    });
    expect(empty.marked_by).toBe(id(alex));
    expect(await notices(kim, "supply_empty")).toHaveLength(2);
    expect(await notices(alex, "supply_empty")).toHaveLength(0);

    const trip = (amount: number) => {
      const batch = robin.createBatch();
      batch.collection("purchases").create({
        title: "Einkauf: Milch, Torte",
        amount,
        bought_on: today,
        status: "requested",
      });
      batch.collection("supplies").update(milk.id, { needed: false });
      batch.collection("supplies").delete(cake.id);
      return batch.send();
    };
    // Nothing changes unless everything works
    expect(await status(trip(0))).toBe(400);
    expect((await supplies.getOne(milk.id)).needed).toBe(true);
    await trip(1580);
    expect(await supplies.getFullList()).toMatchObject([
      { title: "Milch", needed: false, marked_by: "" },
    ]);
  });

  it("reminds everyone of events and lets only the author change them", async () => {
    const tomorrow = addDays(today, 1);
    const events = alex.collection("events");
    const party = { title: "Spieleabend", kind: "party", from: tomorrow };
    expect(await status(events.create({ ...party, until: today }))).toBe(400);
    const event = await events.create({
      ...party,
      until: tomorrow,
      time: "19:30",
      created_by: id(kim),
    });
    expect(event.created_by).toBe(id(alex));
    expect(
      await status(kim.collection("events").update(event.id, { title: "x" })),
    ).toBe(404);
    expect(await notices(kim, "event_new")).toHaveLength(1);
    await kim
      .collection("landlord_news")
      .create({ title: "Zählerablesung", day: tomorrow });
    expect(await notices(alex, "landlord_new")).toHaveLength(1);
    await cron("erinnerungen");
    expect(
      (await notices(alex, "event_soon")).map((n) => n.title).sort(),
    ).toEqual(["Morgen: Spieleabend", "Morgen: Zählerablesung"]);
  });

  it("records when the landlord was told about a damage", async () => {
    const damages = alex.collection("damages");
    const damage = await damages.create({ title: "Heizung", status: "done" });
    expect(damage).toMatchObject({ status: "open", reported_on: "" });
    expect(
      await damages.update(damage.id, { status: "reported" }),
    ).toMatchObject({ reported_on: today });
    expect(await notices(kim, "damage")).toHaveLength(2);
  });

  it("accepts the new switches", async () => {
    const [settings] = await kim.collection("notice_settings").getFullList();
    const off = ["supply_empty", "event_new", "event_soon", "damage"];
    await kim.collection("notice_settings").update(settings!.id, { off });
    await alex.collection("supplies").create({ title: "Salz", needed: true });
    expect(await notices(kim, "supply_empty")).toHaveLength(2);
  });
});

describe("living together", () => {
  const at = (hours: number) =>
    new Date(Date.now() + hours * 3_600_000).toISOString();
  const book = (pb: PocketBase, start: number, end: number, more = {}) =>
    pb.collection("bookings").create({
      what: "washer",
      user: id(pb),
      start: at(start),
      end: at(end),
      ...more,
    });

  beforeAll(async () => {
    // Paused by an earlier test
    const settings = robin.collection("notice_settings");
    const [own] = await settings.getFullList({
      filter: robin.filter("user = {:user}", { user: id(robin) }),
    });
    await settings.update(own!.id, { paused: false });
  });

  it("never gives the washing machine to two people", async () => {
    const mine = await book(alex, 1, 3);
    expect(await status(book(kim, 2, 4))).toBe(400);
    expect(await status(book(kim, 3, 4))).toBe(200);
    expect(await status(book(kim, 2, 4, { what: "bath" }))).toBe(200);
    expect(await status(book(kim, 9, 8))).toBe(400);
    expect(await status(book(kim, 20, 21, { user: id(alex) }))).toBe(400);
    expect(await status(kim.collection("bookings").delete(mine.id))).toBe(404);
  });

  it("reminds only the owner of the laundry until it is gone", async () => {
    const wash = await book(robin, -30, -28, { dry_hours: 24, cleared: true });
    expect(wash.cleared).toBe(false);
    await cron("erinnerungen");
    expect(await notices(robin, "laundry")).toHaveLength(1);
    expect(await notices(alex, "laundry")).toHaveLength(0);
    await robin.collection("bookings").update(wash.id, { cleared: true });
    await cron("erinnerungen");
    expect(await notices(robin, "laundry")).toHaveLength(1);
  });

  it("opens documents only with a token", async () => {
    const pdf = new File(["%PDF-1.4\n%%EOF"], "vertrag.pdf");
    const documents = alex.collection("documents");
    const lease = await documents.create({
      title: "Mietvertrag",
      deadline: addDays(today, 5),
      remind_days: 30,
      files: [pdf],
    });
    const file = lease.files[0] as string;
    expect((await fetch(alex.files.getURL(lease, file))).status).toBe(404);
    const token = await kim.files.getToken();
    expect((await fetch(kim.files.getURL(lease, file, { token }))).status).toBe(
      200,
    );
    await kim.collection("loans").create({
      title: "Bohrer",
      owner: id(kim),
      borrower: id(robin),
      back_on: today,
    });
    await cron("erinnerungen");
    expect(await notices(alex, "deadline")).toHaveLength(1);
    expect(await notices(robin, "loan_due")).toHaveLength(1);
    expect(await notices(kim, "loan_due")).toHaveLength(0);
  });

  it("keeps one reading per meter and day", async () => {
    const meter = await alex
      .collection("meters")
      .create({ title: "Strom", number: "1EMH0012", unit: "kWh" });
    const read = (value: number) =>
      kim.collection("readings").create({ meter: meter.id, value, day: today });
    expect((await read(1234.5)).value).toBe(1234.5);
    expect(await status(read(1300))).toBe(400);
  });

  it("lets people join a meal", async () => {
    const meal = await alex
      .collection("meals")
      .create({ title: "Lasagne", day: today, cook: id(alex) });
    expect(await notices(kim, "meal_new")).toHaveLength(1);
    await kim.collection("meals").update(meal.id, { "eaters+": id(kim) });
    const now = await robin
      .collection("meals")
      .update(meal.id, { "eaters+": id(robin) });
    expect(now.eaters).toEqual([id(kim), id(robin)]);
    // Everyone only speaks for themselves
    const foreign = await robin
      .collection("meals")
      .update(meal.id, { eaters: [id(alex)] });
    expect(foreign.eaters).toEqual([id(kim)]);
  });

  it("shares cooked food and respects what everyone eats", async () => {
    const servings = (pb: PocketBase) => pb.collection("servings");
    const join = (pb: PocketBase, serving: string) =>
      servings(pb).update(serving, { "eaters+": id(pb) });
    const users = kim.collection("users");
    expect(await status(users.update(id(kim), { diets: ["stones"] }))).toBe(
      400,
    );
    await users.update(id(kim), { diets: ["vegan"], smokes: "no" });
    expect(
      await status(
        servings(alex).create({ title: "X", labels: ["meat", "vegan"] }),
      ),
    ).toBe(400);

    const food = await servings(alex).create({
      title: "Gulasch",
      labels: ["meat"],
      ingredients: "Rind\nZwiebeln",
      portions: 1,
      cook: id(kim),
      eaters: [id(kim)],
      photos: [new File([new Uint8Array(png)], "essen.png")],
    });
    expect(food).toMatchObject({ cook: id(alex), eaters: [], done: false });
    expect((await notices(kim, "food_ready"))[0]!["body"]).toContain(
      "Passt nicht zu deinen Angaben: Vegan",
    );
    expect((await notices(robin, "food_ready"))[0]!["body"]).toContain(
      "Isst du mit?",
    );
    expect(await notices(alex, "food_ready")).toEqual([]);

    // The others only add and remove themselves
    const changed = await servings(robin).update(food.id, {
      title: "Meins",
      portions: 5,
      done: true,
      "photos-": food["photos"][0],
      eaters: [id(robin), id(kim)],
    });
    expect(changed).toMatchObject({
      title: "Gulasch",
      portions: 1,
      done: false,
      photos: food["photos"],
      eaters: [id(robin)],
    });
    // Only people who are signed in can open the pictures
    const photo = food["photos"][0] as string;
    const token = await kim.files.getToken();
    expect((await fetch(alex.files.getURL(food, photo))).status).toBe(404);
    expect((await fetch(alex.files.getURL(food, photo, { token }))).ok).toBe(
      true,
    );
    expect(await status(servings(robin).delete(food.id))).toBe(404);
    expect(await status(join(kim, food.id))).toBe(400);
    await servings(robin).update(food.id, { "eaters-": id(robin) });
    expect((await join(kim, food.id))["eaters"]).toEqual([id(kim)]);
    await servings(alex).update(food.id, { portions: 0, done: true });
    expect(await status(join(robin, food.id))).toBe(400);
  });

  it("starts a move with a checklist and notes who ticked it", async () => {
    const move = await alex
      .collection("moves")
      .create({ name: "Noah", kind: "in", day: today });
    const items = await kim.collection("move_items").getFullList();
    expect(items.length).toBeGreaterThan(5);
    const ticked = await kim
      .collection("move_items")
      .update(items[0]!.id, { done: true, done_by: id(alex) });
    expect(ticked.done_by).toBe(id(kim));
    await alex.collection("moves").delete(move.id);
    expect(await kim.collection("move_items").getFullList()).toEqual([]);
  });
});

describe("comfort", () => {
  const plan = (pb: PocketBase, routine: string) =>
    pb.send(`/api/wg/routines/${routine}/done`, { method: "POST" });

  it("moves a regular task on and passes it to the next person", async () => {
    const routines = alex.collection("routines");
    const filter = await routines.create({
      title: "Filter wechseln",
      days: 91,
      next_on: addDays(today, -2),
      assignee: id(alex),
      rotate: true,
    });
    await plan(alex, filter.id);
    expect(await routines.getOne(filter.id)).toMatchObject({
      next_on: addDays(today, 91),
      assignee: id(kim),
    });
    const [task] = await kim
      .collection("tasks")
      .getFullList({ filter: 'title = "Filter wechseln"' });
    expect(task).toMatchObject({ done: true, done_by: id(alex) });
    expect(await status(plan(kim, filter.id))).toBe(400);
    expect(await status(plan(wg.client(), filter.id))).toBe(401);
  });

  it("enters regular costs once and never for the past", async () => {
    const costs = kim.collection("regular_costs");
    const cost = { amount: 3999, every: 1, category: "fixed" };
    await costs.create({ ...cost, title: "Internet", first_due: today });
    await costs.create({ ...cost, title: "Strom", first_due: "2020-01-01" });
    await cron("fixkosten");
    await cron("fixkosten");
    const booked = await kim
      .collection("purchases")
      .getFullList({ filter: 'status = "auto" && title = "Internet"' });
    expect(booked).toMatchObject([{ amount: 3999, bought_on: today }]);
    const old = await kim.collection("purchases").getFullList({
      filter: `title = "Strom" && bought_on < "${today}"`,
    });
    expect(old).toEqual([]);
    expect(
      await status(
        kim.collection("purchases").update(booked[0]!.id, { amount: 1 }),
      ),
    ).toBe(403);
  });

  it("checks the answers of a poll and closes it", async () => {
    const polls = alex.collection("polls");
    expect(
      await status(polls.create({ title: "?", options: "nur eine" })),
    ).toBe(400);
    const poll = await polls.create({
      title: "Wann WG-Abend?",
      options: "Freitag\n\nSamstag\nFreitag",
    });
    expect(poll.options).toBe("Freitag\nSamstag");
    expect(await notices(kim, "poll_new")).toHaveLength(1);
    const votes = kim.collection("poll_votes");
    const vote = (choices: string, user = id(kim)) =>
      votes.create({ poll: poll.id, user, choices });
    expect(await status(vote("2"))).toBe(400);
    expect(await status(vote("0,1"))).toBe(400);
    expect(await status(vote("0", id(alex)))).toBe(400);
    const mine = await vote("0");
    expect((await votes.update(mine.id, { choices: "1" })).choices).toBe("1");
    expect(
      await status(kim.collection("polls").update(poll.id, { closed: true })),
    ).toBe(404);
    const closed = await polls.update(poll.id, { closed: true, options: "x" });
    expect(closed).toMatchObject({ closed: true, options: "Freitag\nSamstag" });
    expect(await status(votes.update(mine.id, { choices: "0" }))).toBe(404);
  });

  it("shows guests the Wi-Fi and rules, but only with a valid link", async () => {
    await alex.collection("household").update(HOME, {
      wifi_name: "WG",
      wifi_password: "geheim123",
      rules: "Schuhe aus",
    });
    const links = alex.collection("guest_links");
    const link = await links.create({ title: "Besuch", token: "selbst" });
    expect(link.token).toHaveLength(40);
    const view = (token: string) =>
      wg.client().send("/api/wg/guest", { method: "POST", body: { token } });
    const seen = await view(link.token);
    expect(seen).toMatchObject({ rules: "Schuhe aus", wifi_name: "WG" });
    expect(Object.keys(seen).sort()).toEqual([
      "address",
      "rules",
      "stops",
      "wifi_name",
      "wifi_password",
      "wifi_security",
    ]);
    const old = await links.create({ title: "Alt", until: addDays(today, -1) });
    expect(await status(view(old.token))).toBe(404);
    expect(await status(view(""))).toBe(404);
    await links.delete(link.id);
    expect(await status(view(link.token))).toBe(404);
  });

  it("offers a private calendar that ends with its link", async () => {
    const links = kim.collection("calendar_links");
    expect(await status(links.create({ user: id(alex) }))).toBe(400);
    const link = await links.create({ user: id(kim) });
    expect(await alex.collection("calendar_links").getFullList()).toEqual([]);
    await kim
      .collection("tasks")
      .create({ title: "Paket", assignee: id(kim), due_on: today });
    await kim
      .collection("tasks")
      .create({ title: "Fremdes", assignee: id(alex), due_on: today });
    const url = kim.buildURL(`/api/wg/calendar/${link.token}.ics`);
    const answer = await fetch(url);
    expect(answer.headers.get("content-type")).toContain("text/calendar");
    const text = await answer.text();
    for (const part of [
      "Spieleabend",
      "Putzdienst",
      "SUMMARY:Paket",
      "Essen: Lasagne",
    ])
      expect(text).toContain(part);
    expect(text).not.toContain("Fremdes");
    // The address would let everybody in who can read the log
    await new Promise((r) => setTimeout(r, 3500)); // see scriptErrors
    const logged = await admin.logs.getList(1, 1, {
      filter: `data.url ~ "${link.token}"`,
    });
    expect(logged.totalItems).toBe(0);
    await links.delete(link.id);
    expect((await fetch(url)).status).toBe(404);
  });
});

describe("address and contracts", () => {
  it("puts the address together from its parts", async () => {
    const household = kim.collection("household");
    const saved = await household.update(HOME, {
      street: "Musterstraße",
      house_number: "1",
      zip: "01234",
      city: "Musterstadt",
    });
    expect(saved.address).toBe("Musterstraße 1\n01234 Musterstadt");
    // Other changes leave it alone
    const later = await household.update(HOME, { rules: "Leise sein" });
    expect(later.address).toBe(saved.address);
    expect(await status(household.update(HOME, { zip: "123" }))).toBe(400);
    const parts = { street: "", house_number: "", zip: "", city: "" };
    expect((await household.update(HOME, parts)).address).toBe("");
  });

  it("reminds only those who signed a contract", async () => {
    const contracts = kim.collection("contracts");
    const contract = await contracts.create({
      title: "Internet",
      holders: [id(alex)],
      number: "K-123",
      cancel_by: addDays(today, 10),
      remind_days: 30,
    });
    await cron("erinnerungen");
    const about = async (pb: PocketBase) =>
      (await notices(pb, "deadline")).filter((n) =>
        n.title.includes("Internet kündigen"),
      );
    expect(await about(alex)).toMatchObject([{ link: "vertraege" }]);
    expect(await about(robin)).toEqual([]);
    expect((await contracts.getOne(contract.id)).holders).toEqual([id(alex)]);
  });
});

describe("colors", () => {
  it("accepts only colors, so nothing else ends up in the style", async () => {
    const users = kim.collection("users");
    const saved = await users.update(id(kim), {
      tint: "#12ab9f",
      accent: "#8a2459",
      highlight: "",
    });
    expect(saved).toMatchObject({ tint: "#12ab9f", accent: "#8a2459" });
    for (const tint of ["red", "#12ab9", "url(x)"])
      expect(await status(users.update(id(kim), { tint }))).toBe(400);
  });
});

describe("hints about house rules", () => {
  const send = (pb: PocketBase, body: Record<string, unknown>) =>
    pb.send("/api/wg/rule-hints", { method: "POST", body });
  const hintsOf = (pb: PocketBase) =>
    pb.collection("rule_hints").getFullList({ sort: "created" });
  const rule = "Ab 22 Uhr ist Ruhe";

  beforeAll(async () => {
    await kim
      .collection("household")
      .update(HOME, { rules: `${rule}\nSchuhe ausziehen` });
  });

  it("go only to the person they are meant for", async () => {
    await send(kim, { user: id(alex), rule, note: "Gestern war es laut" });
    expect(await hintsOf(alex)).toMatchObject([
      { rule, sender: id(kim), anonymous: false, note: "Gestern war es laut" },
    ]);
    expect(await hintsOf(kim)).toEqual([]);
    expect(await hintsOf(robin)).toEqual([]);
    expect((await notices(alex, "rule_hint"))[0]!.body).toBe(
      `Von Kim: ${rule}`,
    );
    expect(await notices(kim, "rule_hint")).toEqual([]);
  });

  it("leave no trace of an anonymous sender", async () => {
    const activity = async () =>
      (await admin.collection("activity").getList(1, 1)).totalItems;
    const before = await activity();
    // A sender in the request must not get through either
    await send(kim, {
      user: id(alex),
      rule,
      anonymous: true,
      sender: id(kim),
    });
    const everything = [
      ...(await admin
        .collection("rule_hints")
        .getFullList({ filter: "anonymous = true" })),
      ...(await admin
        .collection("notices")
        .getFullList({ filter: 'kind = "rule_hint" && body ~ "Anonym"' })),
    ];
    expect(everything).toHaveLength(2);
    expect(JSON.stringify(everything)).not.toContain(id(kim));
    expect(JSON.stringify(everything)).not.toContain("Kim");
    expect(await activity()).toBe(before);
    await new Promise((r) => setTimeout(r, 3500)); // see scriptErrors
    const logged = async (url: string) =>
      (await admin.logs.getList(1, 1, { filter: `data.url ~ "${url}"` }))
        .totalItems;
    expect(await logged("/api/wg/rule-hints")).toBe(0);
    expect(await logged("rule_hints")).toBeGreaterThan(0); // reading is logged
  });

  it("need a house rule and another person, and are limited", async () => {
    const stranger = wg.client();
    const hint = { user: id(alex), rule };
    expect(await status(send(stranger, hint))).toBe(401);
    expect(await status(send(robin, { ...hint, user: id(robin) }))).toBe(400);
    expect(await status(send(robin, { ...hint, user: "unbekannt" }))).toBe(400);
    expect(await status(send(robin, { ...hint, rule: "Erfunden" }))).toBe(400);
    expect(await status(robin.collection("rule_hints").create(hint))).toBe(403);
    for (let i = 0; i < 5; i++)
      expect(await status(send(robin, { ...hint, user: id(kim) }))).toBe(200);
    expect(await status(send(robin, hint))).toBe(400);
    const mine = (await hintsOf(kim))[0]!;
    expect(await status(alex.collection("rule_hints").delete(mine.id))).toBe(
      404,
    );
    expect(await status(kim.collection("rule_hints").delete(mine.id))).toBe(
      200,
    );
  });
});

describe("letterbox and parcels", () => {
  it("shows once a day that the letterbox was emptied", async () => {
    const checks = (pb: PocketBase) => pb.collection("mail_checks");
    const check = await checks(alex).create({
      day: "2020-01-01",
      user: id(kim),
    });
    expect(check).toMatchObject({ day: today, user: id(alex) });
    expect(await status(checks(kim).create({}))).toBe(400);
    expect(await status(checks(kim).delete(check.id))).toBe(404);
    expect(await status(checks(alex).delete(check.id))).toBe(200);
    expect(await status(checks(kim).create({}))).toBe(200);
  });

  it("follows a parcel from the announcement to the person it is for", async () => {
    const items = (pb: PocketBase) => pb.collection("mail_items");
    expect(
      await status(items(kim).create({ kind: "parcel", state: "expected" })),
    ).toBe(400); // when?
    const parcel = await items(kim).create({
      kind: "parcel",
      state: "expected",
      title: "Schuhe",
      day: addDays(today, 1),
      time_from: "10:00",
      time_until: "12:00",
      user: id(alex),
      home: [id(alex)],
    });
    expect(parcel).toMatchObject({ user: id(kim), home: [] });
    expect((await notices(alex, "mail_expected"))[0]!.body).toContain(
      "zwischen 10:00 und 12:00 Uhr",
    );

    // Everyone only speaks for themselves
    const home = await items(alex).update(parcel.id, {
      home: [id(alex), id(robin)],
      title: "Geändert",
    });
    expect(home).toMatchObject({ home: [id(alex)], title: "Schuhe" });
    expect((await notices(kim, "mail_expected"))[0]!.title).toContain("Alex");
    const move = (pb: PocketBase, state: string) =>
      items(pb).update(parcel.id, { state });
    expect(await status(move(alex, "collected"))).toBe(400);
    expect(await move(robin, "waiting")).toMatchObject({
      arrived_by: id(robin),
      arrived_on: today,
    });
    expect((await notices(kim, "mail_here"))[0]!.title).toContain("Schuhe");
    expect(await status(move(alex, "collected"))).toBe(400);
    expect(await status(move(kim, "collected"))).toBe(200);
  });

  it("tells someone about a letter with a picture", async () => {
    const letter = await alex.collection("mail_items").create({
      kind: "letter",
      state: "waiting",
      user: id(robin),
      note: "Sieht nach Finanzamt aus",
      photos: [new File([new Uint8Array(png)], "brief.png")],
    });
    expect(letter["photos"]).toHaveLength(1);
    expect((await notices(robin, "mail_here"))[0]!.body).toContain("Finanzamt");
    expect(await notices(kim, "mail_here")).toHaveLength(1); // the parcel
    const removePhoto = (pb: PocketBase) =>
      status(
        pb
          .collection("mail_items")
          .update(letter.id, { "photos-": letter["photos"][0] }),
      );
    expect(await removePhoto(kim)).toBe(403);
    expect(await removePhoto(robin)).toBe(200);
    const remove = (pb: PocketBase) =>
      status(pb.collection("mail_items").delete(letter.id));
    expect(await remove(kim)).toBe(404);
    expect(await remove(robin)).toBe(200);
  });
});

describe("steps of a room", () => {
  it("have to be ticked before the room counts as cleaned", async () => {
    const runs = alex.collection("chore_runs");
    const steps = alex.collection("chore_steps");
    const [run, other] = await runs.getFullList({
      filter: `week = "${mondayOf(today)}" && done = false`,
    });
    const step = (chore: string, title: string) =>
      steps.create({ chore, title });
    const floor = await step(run!["chore"], "Boden wischen");
    const bin = await step(run!["chore"], "Müll rausbringen");
    const foreign = await step(other!["chore"], "Spiegel putzen");

    const ticked = await runs.update(run!.id, {
      "steps+": [floor.id, foreign.id],
    });
    expect(ticked["steps"]).toEqual([floor.id]);
    const finish = () => runs.update(run!.id, { done: true });
    await expect(finish()).rejects.toMatchObject({
      response: { message: "Noch offen: Müll rausbringen." },
    });
    await runs.update(run!.id, { "steps+": bin.id });
    expect((await finish())["done"]).toBe(true);
    // The next week starts with everything open
    const next = await runs.getFirstListItem(
      `chore = "${run!["chore"]}" && week = "${addDays(mondayOf(today), 7)}"`,
    );
    expect(next["steps"]).toEqual([]);
    await steps.delete(bin.id);
    expect((await runs.getOne(run!.id))["steps"]).toEqual([floor.id]);
  });
});

describe("big cleanings and meetings", () => {
  const plans = (pb: PocketBase) => pb.collection("gatherings");
  const answer = async (
    pb: PocketBase,
    date: string,
    value: "yes" | "other" | "no",
  ) =>
    pb
      .collection("gathering_answers")
      .create({ date, user: id(pb), answer: value });
  const send = (pb: PocketBase, plan: string) =>
    status(pb.send(`/api/wg/gatherings/${plan}/report`, { method: "POST" }));

  it("vote about the day, write a summary and send it to the others", async () => {
    const cleaning = { kind: "cleaning", title: "Frühjahrsputz" };
    expect(await status(plans(alex).create(cleaning))).toBe(400);
    const { id: plan } = await plans(alex).create({
      ...cleaning,
      day: addDays(today, 7),
      time: "vormittags",
      every: 3,
      keep_days: 30,
    });
    const first = (await plans(alex).getOne(plan))["chosen"];
    expect(await notices(kim, "gathering_new")).toHaveLength(1);
    await answer(kim, first, "other");
    await answer(robin, first, "no");
    const dates = kim.collection("gathering_dates");
    const proposal = { gathering: plan, day: today, time: "14:00" };
    const better = await dates.create(proposal);
    expect(await status(dates.create(proposal))).toBe(400);
    expect((await notices(alex, "gathering_date"))[0]!.body).toContain(
      "um 14:00 Uhr",
    );

    // Too early and only for those who take part
    const note = (pb: PocketBase, text: string) =>
      pb.collection("gathering_notes").create({ gathering: plan, text });
    expect(await status(note(alex, "Zu früh"))).toBe(400);
    expect(await status(plans(kim).update(plan, { chosen: better.id }))).toBe(
      404,
    );
    const moved = await plans(alex).update(plan, {
      chosen: better.id,
      day: "2020-01-01",
    });
    expect(moved).toMatchObject({ day: today, time: "14:00" });
    await answer(alex, better.id, "yes");
    await answer(robin, better.id, "no");
    expect(await status(note(robin, "Nicht dabei"))).toBe(400);
    expect(await send(kim, plan)).toBe(400); // still empty
    await cron("erinnerungen");

    await note(kim, "Keller entrümpelt");
    await alex.collection("gathering_notes").create({
      gathering: plan,
      photos: [new File([new Uint8Array(png)], "keller.png")],
    });
    expect(await status(note(alex, ""))).toBe(400);
    expect(await send(robin, plan)).toBe(400);
    expect(await send(kim, plan)).toBe(200);
    expect(await send(kim, plan)).toBe(400);
    const summary = (await notices(robin, "cleaning_report")).at(-1)!;
    expect(summary["body"]).toBe("Keller entrümpelt");
    expect(
      (await notices(alex, "cleaning_report")).filter((n) =>
        n["title"].startsWith("Zusammenfassung:"),
      ),
    ).toEqual([]);

    // Later the series goes on and the summary disappears
    const notes = () =>
      robin
        .collection("gathering_notes")
        .getFullList({ filter: `gathering = "${plan}"` });
    await admin
      .collection("gatherings")
      .update(plan, { reported_on: addDays(today, -30) });
    await cron("treffen");
    expect(await notes()).toHaveLength(2);
    await admin.collection("gatherings").update(plan, {
      day: addDays(today, -80),
      reported_on: addDays(today, -31),
    });
    await cron("treffen");
    await cron("treffen");
    expect(await notes()).toEqual([]);
    const series = await plans(kim).getFullList({
      filter: 'title = "Frühjahrsputz" && continued = false',
    });
    expect(series).toHaveLength(1);
    expect(series[0]!["day"] > today).toBe(true);
    expect(series[0]!["chosen"]).not.toBe("");
    expect(await notices(kim, "gathering_new")).toHaveLength(2);
  });

  it("collect points and notes for a meeting without a day yet", async () => {
    const { id: plan } = await plans(kim).create({
      kind: "meeting",
      title: "WG-Rat",
      every: 3,
      agenda: "Putzplan\n\nNebenkosten\nPutzplan",
    });
    expect(await plans(kim).getOne(plan)).toMatchObject({
      every: 0,
      chosen: "",
    });
    const items = await alex.collection("agenda_items").getFullList({
      filter: `gathering = "${plan}"`,
      sort: "position",
    });
    expect(items.map((i) => i["title"])).toEqual(["Putzplan", "Nebenkosten"]);
    await alex
      .collection("agenda_items")
      .create({ gathering: plan, title: "Neues Sofa" });
    const comment = await robin.collection("agenda_comments").create({
      item: items[1]!.id,
      user: id(alex),
      text: "Bitte Abrechnung mitbringen",
    });
    expect(comment["user"]).toBe(id(robin));
    expect(await notices(kim, "gathering_agenda")).toHaveLength(2);
    const change = (pb: PocketBase) =>
      status(
        pb.collection("agenda_comments").update(comment.id, { text: "Nein" }),
      );
    expect(await change(alex)).toBe(404);
    const date = await alex
      .collection("gathering_dates")
      .create({ gathering: plan, day: addDays(today, 3), time: "abends" });
    const set = await plans(kim).update(plan, { chosen: date.id });
    expect(set["day"]).toBe(addDays(today, 3));
    expect(
      await status(alex.collection("gathering_dates").delete(date.id)),
    ).toBe(400);
    expect(await status(plans(alex).delete(plan))).toBe(404);
    expect(await status(plans(kim).delete(plan))).toBe(200);
  });
});

describe("rent", () => {
  it("knows what everyone pays and who has paid", async () => {
    const items = alex.collection("rent_items");
    const split = (shares: Record<string, number>) =>
      items.create({ title: "Kaltmiete", amount: 90000, shares });
    expect(await status(split({ [id(alex)]: 50000 }))).toBe(400);
    expect(await status(split({ fremd: 90000 }))).toBe(400);
    await split({ [id(alex)]: 50000, [id(kim)]: 40000 });
    await items.create({ title: "Internet", amount: 3000 });

    const plan = { rent: true, first_due: today, title: "egal", every: 6 };
    const rent = await alex.collection("payments").create(plan);
    expect(rent).toMatchObject({ title: "Miete", every: 1 });
    expect(await status(kim.collection("payments").create(plan))).toBe(400);

    const mark = (pb: PocketBase, user: PocketBase) =>
      pb
        .collection("payment_marks")
        .create({ payment: rent.id, user: id(user), due: today, amount: 1 });
    expect((await mark(kim, kim))["amount"]).toBe(41000);
    // Only whoever manages the account can do it for others
    const manager = (await alex.collection("household").getOne(HOME))[
      "bank_manager"
    ];
    const people = [alex, kim, robin];
    const boss = people.find((p) => id(p) === manager)!;
    const other = people.find((p) => id(p) !== manager && p !== kim)!;
    const third = people.find((p) => p !== boss && p !== other)!;
    expect(await status(mark(other, boss))).toBe(400);
    const done = await mark(boss, other);
    expect(done["amount"]).toBe(id(other) === id(alex) ? 51000 : 1000);
    const remove = (pb: PocketBase) =>
      status(pb.collection("payment_marks").delete(done.id));
    expect(await remove(third)).toBe(404);
    expect(await remove(boss)).toBe(200);
  });
});

describe("own things", () => {
  it("show the owner of supplies, but only the owner changes them", async () => {
    const supplies = (pb: PocketBase) => pb.collection("supplies");
    const before = (await notices(kim, "supply_empty")).length;
    const values = { title: "Haferdrink", keep: true, needed: true };
    expect(
      await status(supplies(alex).create({ ...values, owner: id(kim) })),
    ).toBe(400);
    const mine = await supplies(alex).create({ ...values, owner: id(alex) });
    expect(await notices(kim, "supply_empty")).toHaveLength(before);
    expect((await supplies(kim).getOne(mine.id))["owner"]).toBe(id(alex));
    expect(await status(supplies(kim).update(mine.id, { needed: false }))).toBe(
      404,
    );
    expect(await status(supplies(kim).delete(mine.id))).toBe(404);
    await supplies(alex).update(mine.id, { owner: "", needed: false });
    expect(await status(supplies(kim).update(mine.id, { note: "auf" }))).toBe(
      200,
    );
  });

  it("split a receipt and keep the private lines private", async () => {
    const purchase = "kassenzettel001";
    const batch = kim.createBatch();
    batch.collection("purchases").create({
      id: purchase,
      title: "Einkauf: Nudeln",
      amount: 199,
      bought_on: today,
      status: "logged",
    });
    const line = { bought_on: today };
    batch
      .collection("purchase_items")
      .create({ ...line, purchase, title: "Nudeln", amount: 199 });
    batch
      .collection("purchase_items")
      .create({ ...line, title: "Schokolade", amount: 249, user: id(alex) });
    await batch.send();
    const titles = async (pb: PocketBase) =>
      (await pb.collection("purchase_items").getFullList())
        .map((i) => i["title"])
        .sort();
    expect(await titles(kim)).toEqual(["Nudeln", "Schokolade"]);
    expect(await titles(alex)).toEqual(["Nudeln"]);
    expect(
      await status(
        alex
          .collection("purchase_items")
          .create({ ...line, purchase, title: "Untergeschoben", amount: 1 }),
      ),
    ).toBe(400);
    const activity = await alex.collection("activity").getFullList();
    expect(JSON.stringify(activity)).not.toContain("Schokolade");
    await kim.collection("purchases").delete(purchase);
    expect(await titles(kim)).toEqual(["Schokolade"]);
  });
});

describe("recipes", () => {
  it("stay private if wanted and have favorites per person", async () => {
    const dishes = (pb: PocketBase) => pb.collection("dishes");
    const secret = await dishes(alex).create({
      title: "Omas Sauce",
      private: true,
      created_by: id(kim),
      fans: [id(alex), id(kim)],
    });
    expect(secret).toMatchObject({ created_by: id(alex), fans: [id(alex)] });
    expect(await status(dishes(kim).getOne(secret.id))).toBe(404);
    expect(await status(dishes(kim).delete(secret.id))).toBe(404);
    await dishes(alex).update(secret.id, { private: false });
    const seen = await dishes(kim).update(secret.id, {
      private: true,
      fans: [id(kim), id(robin)],
    });
    expect(seen["private"]).toBe(false);
    expect([...seen["fans"]].sort()).toEqual([id(alex), id(kim)].sort());
  });
});

describe("forgotten passwords", () => {
  const post = (pb: PocketBase, path: string, body: object) =>
    pb.send(`/api/wg/password/${path}`, { method: "POST", body });
  const email = "robin@example.com";
  const requests = (pb: PocketBase) =>
    pb.collection("password_resets").getFullList();

  it("need a code from someone else, and everyone hears about it", async () => {
    const stranger = wg.client();
    await post(stranger, "forgot", { email: "niemand@example.com" });
    expect(await requests(alex)).toEqual([]);
    await post(stranger, "forgot", { email });
    await post(stranger, "forgot", { email });
    const [request] = await requests(alex);
    expect(request).toMatchObject({ user: id(robin) });

    const reset = (code: string, password = "neues-passwort") =>
      status(post(stranger, "reset", { email, code, password }));
    expect(await reset("")).toBe(400); // there is no code yet
    const create = (pb: PocketBase) =>
      post(pb, "code", { id: request!.id }) as Promise<{ code: string }>;
    expect(await status(create(stranger))).toBe(401);
    expect(await status(create(robin))).toBe(400);
    // Also those who switched notifications off
    const [settings] = await kim.collection("notice_settings").getFullList();
    await kim
      .collection("notice_settings")
      .update(settings!.id, { paused: true });
    const first = await create(alex);
    expect(JSON.stringify(await requests(alex))).not.toContain(first.code);
    expect((await requests(alex))[0]).not.toHaveProperty("code");

    for (let i = 0; i < 5; i++) expect(await reset("FALSCH22")).toBe(400);
    expect(await reset(first.code)).toBe(400); // too many tries
    const { code } = await create(alex);
    expect(await reset(code, "kurz")).toBe(400);
    expect(await reset(`${code.slice(0, 4)} ${code.slice(4)}`)).toBe(200);
    expect(await reset(code)).toBe(400);
    expect(await requests(alex)).toEqual([]);

    const old = await status(robin.collection("users").authRefresh());
    expect(old).toBe(401);
    await robin.collection("users").authWithPassword(email, "neues-passwort");
    for (const pb of [alex, kim, robin])
      expect(await notices(pb, "password")).toHaveLength(4);
    await kim
      .collection("notice_settings")
      .update(settings!.id, { paused: false });
  });
});

describe("flat and leisure", () => {
  it("keeps the landlord, places for things and tasks of a room", async () => {
    const landlord = alex.collection("landlords");
    expect(await status(landlord.create({ name: "X", email: "keine" }))).toBe(
      400,
    );
    await landlord.create({
      name: "Frau Beispiel",
      email: "beispiel@example.com",
      zip: "12345",
      city: "Musterstadt",
    });
    await kim.collection("stashes").create({
      title: "Gelbe Säcke",
      place: "Unter der Spüle",
      later: "Garage",
    });
    const [room] = await kim.collection("chores").getFullList();
    const routine = await kim.collection("routines").create({
      title: "Backofen reinigen",
      days: 30,
      next_on: addDays(today, 20),
      chore: room!.id,
    });
    expect(routine["chore"]).toBe(room!.id);
  });

  it("plans an activity like a meeting", async () => {
    const plan = await kim.collection("gatherings").create({
      kind: "activity",
      title: "Film schauen",
      place: "Wohnzimmer",
      day: addDays(today, 2),
      time: "20:00",
      every: 3,
      agenda: "Popcorn",
    });
    expect(plan["every"]).toBe(0);
    const notice = (await notices(alex, "gathering_new")).find(
      (n) => n["title"] === "Aktivität: Film schauen",
    );
    expect(notice!["link"]).toBe("aktivitaeten");
    expect(
      await robin
        .collection("agenda_items")
        .getFullList({ filter: `gathering = "${plan.id}"` }),
    ).toHaveLength(1);
  });
});

describe("server log", () => {
  it("contains no script errors", async () => {
    const errors = await scriptErrors(admin, 8);
    expect(errors).toEqual([]);
  });
});

describe("candidates", () => {
  it("counts the votes by the same rule and lets people change their mind", async () => {
    const candidate = await alex.collection("candidates").create({
      name: "Toni",
      contact: "0731 000000",
      day: addDays(today, 1),
      status: "accepted",
    });
    expect(candidate).toMatchObject({ status: "open", created_by: id(alex) });
    expect(await notices(kim, "candidate")).toHaveLength(1);
    const vote = (pb: PocketBase, user: string, yes: boolean) =>
      pb
        .collection("candidate_votes")
        .create({ candidate: candidate.id, user, yes });
    const state = async () =>
      (await alex.collection("candidates").getOne(candidate.id)).status;
    expect(await status(vote(kim, id(alex), true))).toBe(400);
    await vote(alex, id(alex), true);
    expect(await state()).toBe("open");
    const mine = await vote(kim, id(kim), true);
    expect(await state()).toBe("accepted");
    await kim.collection("candidate_votes").update(mine.id, { yes: false });
    expect(await state()).toBe("open");
    expect(
      await status(
        alex.collection("candidate_votes").update(mine.id, { yes: true }),
      ),
    ).toBe(404);
    await cron("erinnerungen");
    expect((await notices(alex, "event_soon")).map((n) => n.title)).toContain(
      "Morgen: Besichtigung mit Toni",
    );
    const link = await kim
      .collection("calendar_links")
      .create({ user: id(kim) });
    const feed = await fetch(
      kim.buildURL(`/api/wg/calendar/${link.token}.ics`),
    ).then((answer) => answer.text());
    expect(feed).toContain("SUMMARY:Besichtigung mit Toni");
    expect(feed).not.toContain("0731 000000");
    await kim.collection("calendar_links").delete(link.id);
    await kim.collection("candidates").delete(candidate.id);
  });
});
