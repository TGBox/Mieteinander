import { describe, expect, it } from "vitest";
import { isUlm, partOfStreet, streetKey, toWasteDates } from "./collection";
import { toEvents } from "./events";
import { germanHours, homeOf, placesQuery, toPlaces } from "./places";

describe("collection dates", () => {
  it("finds the street however it is written", () => {
    for (const name of ["Muster Straße", "musterstrasse", "Muster-Str."])
      expect(streetKey(name)).toBe(streetKey("Musterstraße"));
    expect(streetKey("Musterweg")).not.toBe(streetKey("Musterstraße"));
    expect([isUlm("Ulm"), isUlm("Ulm (Donau)"), isUlm("Neu-Ulm")]).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("picks the part of a long street, but never guesses", () => {
    const parts = [
      "3+4",
      "22-100, gerade Hsnr.",
      "23-31, ungerade Hsnr.",
      "33-107, ungerade Hsnr.",
    ].map((value) => ({ key: value, value }));
    expect(partOfStreet(parts, "4")).toBe("3+4");
    expect(partOfStreet(parts, "24 a")).toBe("22-100, gerade Hsnr.");
    expect(partOfStreet(parts, "25")).toBe("23-31, ungerade Hsnr.");
    expect(partOfStreet(parts, "12")).toBeNull();
    expect(partOfStreet(parts, "")).toBeNull();
    expect(partOfStreet([{ key: "all", value: "" }], "12")).toBe("all");
  });

  it("keeps only the bins of the household", () => {
    const fract = (snm: string, nm: string, son = false) => ({ snm, nm, son });
    expect(
      toWasteDates({
        fracts: [
          fract("RM", "Restmüll"),
          fract("P", "Blaue Tonne"),
          fract("C", "Christbaumabfuhr"),
          fract("AP", "Altpapiersammlung der Vereine", true),
        ],
        calendar: [
          { dt: "20270115", fr: ["C", "AP"] },
          { dt: "20270109", fr: ["RM", "P"] },
          { dt: "20270106", fr: null },
        ],
      }),
    ).toEqual([
      { kind: "rest", date: "2027-01-09" },
      { kind: "paper", date: "2027-01-09" },
      { kind: "tree", date: "2027-01-15" },
    ]);
  });
});

describe("events", () => {
  const item = (id: number, year: string, month: string, day: string) => `
    <item id="${id}"><title>Rock &amp; Pop</title><description>
    <termin><jahr>${year}</jahr><monat>${month}</monat><tag>${day}</tag>
    <uhrzeit>21:00</uhrzeit></termin>
    <staette><bezeichnung>Halle </bezeichnung><ort>Ulm</ort></staette>
    <veranstalter><bezeichnung>Verein</bezeichnung><ort>Langenau</ort></veranstalter>
    </description><link>https://example.com/${id}</link>
    <category>Freizeit, Party, Club & Disco</category></item>`;

  it("reads the feed, drops the past and repairs the turn of the year", () => {
    const xml =
      item(1, "2026", "01", "02") +
      item(2, "2026", "12", "03") +
      item(3, "2026", "12", "31") +
      item(4, "2027", "01", "05");
    const events = toEvents(xml, "2026-12-27");
    expect(events.map((e) => e.day)).toEqual([
      "2026-12-31",
      "2027-01-02",
      "2027-01-05",
    ]);
    expect(events[0]).toMatchObject({
      title: "Rock & Pop",
      time: "21:00",
      place: "Halle, Ulm",
      kind: "party",
      url: "https://example.com/3",
    });
  });
});

describe("places", () => {
  const home = { lat: 48.4012, lon: 9.9934 };
  const node = (id: number, lat: number, tags: Record<string, string>) => ({
    type: "node",
    id,
    lat,
    lon: home.lon,
    tags,
  });

  it("asks only for the rough area", () => {
    const query = placesQuery(home);
    expect(query).toContain("48.40,9.99");
    expect(query).not.toContain("48.4012");
  });

  it("finds the street or falls back to the postal code", () => {
    const elements = [
      node(1, 48.4, { name: "Musterstraße" }),
      node(2, 48.6, { name: "Musterstraße" }),
      node(3, 48.8, { name: "Anderswo" }),
    ];
    const near = homeOf({ elements }, "Musterstr.");
    expect(near).toMatchObject({ exact: true });
    expect(near!.lat).toBeCloseTo(48.5);
    expect(homeOf({ elements }, "Unbekannt")).toMatchObject({ exact: false });
    expect(homeOf({ elements: [] }, "Musterstraße")).toBeNull();
  });

  it("sorts by distance and lets no odd links through", () => {
    const places = toPlaces(
      {
        elements: [
          node(1, 48.41, {
            name: "Pizza Pronto",
            amenity: "restaurant",
            delivery: "yes",
            phone: "+49 731 1;+49 731 2",
            website: "javascript:alert(1)",
          }),
          node(2, 48.402, {
            name: "Bäcker",
            shop: "bakery",
            website: "www.example.com",
            opening_hours: "Mo-Fr 06:30-18:00;Su,PH off",
          }),
          node(3, 48.44, { name: "Fern", amenity: "cafe", delivery: "yes" }),
          node(4, 48.44, { name: "Zu weit", shop: "bakery" }),
          node(5, 48.4, { shop: "bakery" }),
        ],
      },
      home,
    );
    expect(places.map((p) => [p.name, p.kinds])).toEqual([
      ["Bäcker", ["bakery"]],
      ["Pizza Pronto", ["delivery", "food"]],
      ["Fern", ["delivery"]],
    ]);
    expect(places[0]).toMatchObject({
      distance: 89,
      website: "https://www.example.com",
      hours: "Mo-Fr 06:30-18:00; So, Feiertag zu",
    });
    expect(places[1]).toMatchObject({ phone: "+49 731 1", website: "" });
    expect(germanHours("24/7")).toBe("Immer offen");
  });
});
