import { createServer, type Server } from "node:http";
import type PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, localToday } from "../shared/dates";
import { scriptErrors, startServer, status } from "./helpers";

const PORT = 8127;
const HOME = "unserewohnung00";
const today = localToday();
const compact = (day: string) => day.replace(/-/g, "");

let wg: Awaited<ReturnType<typeof startServer>>;
let alex: PocketBase, admin: PocketBase;
let services: Server;
const asked: string[] = [];
let collections = [{ dt: "", fr: ["RM"] }];

/**
 * Stands in for the waste calendar, the map, the weather and the event feed.
 * The server also runs its jobs by itself at every full minute, so each service
 * needs a real answer, even if no test asks for it.
 */
function answer(url: string): unknown {
  if (url.includes("getPlaces")) return [{ key: "ulm", value: "Ulm" }];
  if (url.includes("getGroupedStreets"))
    return [
      { key: "short", value: "Musterstraße" },
      { key: "long", value: "Lange Straße" },
    ];
  if (url.includes("getStreetAddons/short"))
    return [{ key: "short", value: "" }];
  if (url.includes("getStreetAddons/long"))
    return [
      { key: "low", value: "1-10" },
      { key: "high", value: "11-20" },
    ];
  if (url.includes("getData"))
    return {
      fracts: [
        { snm: "RM", nm: "Restmüll", son: false },
        { snm: "B", nm: "Biotonne", son: false },
      ],
      calendar: collections,
    };
  if (url.includes("open-meteo"))
    return { daily: { time: [today], weather_code: [0] } };
  const at = { lat: 48.5, lon: 9.5 };
  if (url.includes("highway"))
    return {
      elements: [
        { type: "way", id: 1, center: at, tags: { name: "Musterstraße" } },
      ],
    };
  if (url.includes("overpass"))
    return {
      elements: [
        { type: "node", id: 2, ...at, tags: { name: "Brot", shop: "bakery" } },
      ],
    };
  const [year, month, day] = addDays(today, 1).split("-");
  return `<rss><channel><item id="7"><title>Größte Party</title><description><termin><jahr>${year}</jahr><monat>${month}</monat><tag>${day}</tag><uhrzeit>20:00</uhrzeit></termin></description><link>https://example.com/</link><category>Freizeit, Party</category></item></channel></rss>`;
}

const askedOf = (service: string) =>
  asked.filter((url) => url.includes(service));
const cron = async (name: string) => {
  await admin.crons.run(name);
  await new Promise((r) => setTimeout(r, 700));
};
const waste = async () =>
  (await alex.collection("waste_dates").getFullList({ sort: "date,kind" })).map(
    (w) => `${w.date} ${w.kind} ${w.source}`,
  );
const feed = async (name: string) =>
  (await alex.collection("feeds").getFullList()).find((f) => f.name === name);
const moveTo = (values: Record<string, string>) =>
  alex.collection("household").update(HOME, values);

beforeAll(async () => {
  services = createServer((req, res) => {
    const url = decodeURIComponent(req.url!);
    asked.push(url);
    const body = answer(url);
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  }).listen(PORT, "127.0.0.1");
  wg = await startServer(8126, {
    WG_OUTSIDE_TEST_URL: `http://127.0.0.1:${PORT}`,
  });
  alex = await wg.moveIn("Alex");
  admin = await wg.admin();
});
afterAll(async () => {
  services?.close();
  await wg?.stop();
});

describe("collection dates", () => {
  const soon = addDays(today, 3);
  const later = addDays(today, 10);

  it("come by themselves once the address is known", async () => {
    await cron("abfuhr");
    expect(await feed("waste")).toBeUndefined();

    const dates = alex.collection("waste_dates");
    await dates.create({ kind: "rest", date: soon });
    expect(
      await status(dates.create({ kind: "bio", date: soon, source: "ebu" })),
    ).toBe(400);

    collections = [
      { dt: compact(addDays(today, -7)), fr: ["RM"] },
      { dt: compact(soon), fr: ["RM", "B"] },
      { dt: compact(later), fr: ["RM"] },
    ];
    await moveTo({
      street: "Muster Str.",
      house_number: "1",
      zip: "89073",
      city: "Ulm",
    });
    await cron("abfuhr");
    // What somebody entered stays as it is
    expect(await waste()).toEqual([
      `${soon} bio ebu`,
      `${soon} rest `,
      `${later} rest ebu`,
    ]);
    expect((await feed("waste"))!.data).toEqual({ state: "ok", until: later });
    expect(asked.join()).not.toMatch(/muster/i);

    const count = askedOf("awido").length;
    await cron("abfuhr");
    expect(askedOf("awido")).toHaveLength(count);
  });

  it("are replaced after a move and kept if the answer is empty", async () => {
    collections = [];
    await moveTo({ street: "Lange Straße", house_number: "12" });
    await cron("abfuhr");
    expect(await waste()).toHaveLength(3);

    collections = [{ dt: compact(later), fr: ["B"] }];
    await moveTo({ house_number: "13" });
    await cron("abfuhr");
    expect(asked.some((url) => url.includes("getData/high"))).toBe(true);
    expect(await waste()).toEqual([`${soon} rest `, `${later} bio ebu`]);
  });

  it("say what is missing instead of guessing", async () => {
    await moveTo({ house_number: "99" });
    await cron("abfuhr");
    expect((await feed("waste"))!.data.state).toBe("number");
    await moveTo({ street: "Nirgendwo" });
    await cron("abfuhr");
    expect((await feed("waste"))!.data.state).toBe("street");
    await moveTo({ city: "Neu-Ulm" });
    await cron("abfuhr");
    expect((await feed("waste"))!.data.state).toBe("elsewhere");
    expect(await waste()).toEqual([`${soon} rest `]);
  });
});

describe("surroundings", () => {
  it("are found without giving away the street", async () => {
    asked.length = 0;
    await moveTo({ street: "Musterstraße", city: "Ulm" });
    await cron("umgebung");
    expect((await feed("places"))!.data).toMatchObject({
      exact: true,
      places: [{ name: "Brot", kinds: ["bakery"], distance: 0 }],
    });
    expect(askedOf("overpass")).toHaveLength(2);
    expect(asked.join()).not.toMatch(/muster/i);
    expect((await alex.collection("household").getOne(HOME)).lat).toBe(48.5);
  });

  it("take own places, but only with a real web address", async () => {
    const places = alex.collection("places");
    const own = { name: "Lieblingspizza", kind: "delivery" };
    expect(await status(places.create({ ...own, website: "" }))).toBe(200);
    expect(
      await status(places.create({ ...own, website: "javascript:alert(1)" })),
    ).toBe(400);
  });
});

describe("events", () => {
  it("come from the feed of the city", async () => {
    await cron("veranstaltungen");
    expect((await feed("events"))!.data).toMatchObject([
      { title: "Größte Party", day: addDays(today, 1), kind: "party" },
    ]);
  });
});

describe("server log", () => {
  it("contains no script errors", async () => {
    const errors = await scriptErrors(admin, 4);
    // The empty answer above is the only fault
    expect(errors).toEqual([expect.stringContaining("no collection dates")]);
  });
});
