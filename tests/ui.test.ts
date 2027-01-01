/**
 * Two people use the real app in a real browser. Needs "npm run build" and Google Chrome
 * or the browser named in BROWSER_CHANNEL, for example "msedge".
 */
import {
  type Browser,
  chromium,
  type Locator,
  type Page,
} from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, localToday } from "../shared/dates";
import { PAGES } from "../web/src/areas";
import { CODE, startServer } from "./helpers";

const WAIT_MS = 7000;
const PASSWORD = "langes-passwort";
const today = localToday();
const tomorrow = addDays(today, 1);
const png = {
  name: "bild.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  ),
};

let wg: Awaited<ReturnType<typeof startServer>>;
let browser: Browser;
let alex: Page, kim: Page;
const faults: string[] = [];

/** A device of its own, with nobody signed in */
async function device(name: string, width = 1280): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(WAIT_MS);
  page.on("pageerror", (e) => faults.push(`${name}: ${e.message}`));
  page.on("console", (m) => {
    // Refused requests are part of some tests
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource"))
      faults.push(`${name}: ${m.text()}`);
  });
  await page.goto(wg.url);
  return page;
}
const open = (page: Page, id: string) =>
  page.evaluate((hash) => void (window.location.hash = hash), id);
const card = (page: Page, title: string) =>
  page.locator("section.card").filter({
    has: page.getByRole("heading", { name: title, exact: true, level: 2 }),
  });
const press = (where: Locator | Page, name: string | RegExp) =>
  where.getByRole("button", { name, exact: typeof name === "string" }).click();
const fill = (where: Locator | Page, label: string | RegExp, value: string) =>
  where.getByLabel(label).first().fill(value);
const see = (where: Locator | Page, text: string | RegExp) =>
  where.getByText(text).first().waitFor();
const pick = (where: Locator | Page, label: string | RegExp, option: string) =>
  where.getByLabel(label).first().selectOption({ label: option });
/** The checkbox itself is hidden behind a drawn one, so this clicks its label */
const tick = (where: Locator | Page, label: string | RegExp) =>
  where.getByLabel(label).first().locator("xpath=..").click();
const loaded = (image: Locator) =>
  expect
    .poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth), {
      timeout: WAIT_MS,
    })
    .toBeGreaterThan(0);

async function signUp(page: Page, name: string, code = CODE) {
  await fill(page, "Dein Name", name);
  await fill(page, "E-Mail", `${name.toLowerCase()}@example.com`);
  await fill(page, "Passwort", PASSWORD);
  await fill(page, "Einladungscode", code);
  await press(page, "Konto erstellen");
}

beforeAll(async () => {
  wg = await startServer(8128);
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  alex = await device("Alex");
  kim = await device("Kim", 400); // a phone
});
afterAll(async () => {
  await browser?.close();
  await wg?.stop();
});

describe("the app in the browser", () => {
  it("lets people in with the code only", async () => {
    await press(alex, "Neues Konto mit Einladungscode");
    await signUp(alex, "Alex", "falscher-code");
    await see(alex, "Der Einladungscode stimmt nicht.");
    await fill(alex, "Einladungscode", CODE);
    await press(alex, "Konto erstellen");
    await see(alex, "Hallo Alex");
    await press(kim, "Neues Konto mit Einladungscode");
    await signUp(kim, "Kim");
    await see(kim, "Hallo Kim");
  });

  it("shows every page on a computer and on a phone", async () => {
    for (const page of [alex, kim])
      for (const { id, label } of PAGES) {
        await open(page, id);
        await expect
          .poll(() => page.locator("main").innerText(), {
            timeout: WAIT_MS,
            message: label,
          })
          .not.toMatch(/^$|Lädt/);
        const tooWide = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(tooWide, `${label} is too wide`).toBe(false);
      }
    expect(faults).toEqual([]);
  });

  it("cleans rooms, swaps duties and hands out tasks", async () => {
    await open(alex, "aufgaben");
    const settings = card(alex, "Unteraufgaben je Raum");
    await pick(settings, "Raum", "Küche");
    await fill(settings, "Neue Unteraufgabe", "Herd putzen");
    await press(settings, "Hinzufügen");
    await see(settings, "Küche (1)");

    const plan = card(alex, "Putzplan der Woche");
    const kitchen = () =>
      plan.getByRole("button", { name: /^Küche (selbst|abgeben)/ });
    await kitchen().waitFor();
    // Whoever starts with it: Alex has it first and then asks Kim
    if (/selbst/.test((await kitchen().getAttribute("aria-label"))!))
      await kitchen().click();
    await press(plan, "Küche abgeben oder tauschen");
    await pick(plan, "Wen möchtest du fragen?", "Kim");
    await press(plan, "Anfragen");
    await see(plan, "Kim ist gefragt");
    await open(kim, "heute");
    await see(card(kim, "Steht an"), "Alex möchte einen Putzdienst abgeben");
    await open(kim, "aufgaben");
    await press(card(kim, "Anfragen an dich"), "Ja, übernehme ich");
    await plan
      .getByRole("button", { name: "Küche selbst übernehmen" })
      .waitFor();
    await open(kim, "heute");
    const duty = kim.locator(".hero", { hasText: "Küche" });
    await see(duty, "noch 1 Punkt offen");
    expect(
      await duty.getByRole("button", { name: "Ist geputzt" }).isDisabled(),
    ).toBe(true);
    await tick(duty, "Herd putzen erledigt");
    await press(duty, "Ist geputzt");
    await see(plan, "Geputzt von Kim");

    const tasks = card(alex, "Weitere Aufgaben");
    await fill(tasks, "Neue Aufgabe", "Altglas wegbringen");
    await pick(tasks, "Wer macht es?", "Kim");
    await press(tasks, "Aufgabe verteilen");
    await tick(card(kim, "Deine Aufgaben"), "Altglas wegbringen erledigt");
    await see(tasks, "Erledigt von Kim");

    const regular = card(alex, "Regelmäßige Aufgaben");
    await press(regular, "Regelmäßige Aufgabe hinzufügen");
    await fill(regular, "Was muss immer wieder", "Filter wechseln");
    await press(regular, "Speichern");
    await tick(regular, "Filter wechseln ist erledigt");
    await see(regular, /Wieder am .*, Kim/);
  });

  it("keeps rent and balance", async () => {
    await open(alex, "miete");
    const account = card(alex, "WG-Konto");
    await pick(account, "Verwaltet von", "Kim");
    await open(kim, "miete");
    const mine = card(kim, "WG-Konto");
    await fill(mine, "Neuer Kontostand", "1.340,50");
    await press(mine, "Kontostand eintragen");
    await see(account, "1.340,50 €");

    const items = card(alex, "Woraus sich die Miete ergibt");
    await press(items, "Posten hinzufügen");
    await fill(items, "Wofür?", "Kaltmiete");
    await fill(items, "Betrag im Monat", "900,01");
    await press(items, "Speichern");
    const rent = card(alex, "Miete");
    await see(rent, "450,01 €");
    await see(rent, "450,00 €");
    await fill(rent, "Zum ersten Mal fällig", today);
    await press(rent, "Speichern");
    await tick(rent, /Miete von Alex/);
    await see(card(kim, "Miete"), "450,01 € von 900,01 € bezahlt");

    const more = card(alex, "Weitere Zahlungen");
    await press(more, "Zahlung hinzufügen");
    await fill(more, "Wofür?", "Rundfunkbeitrag");
    await fill(more, "Zuerst fällig am", today);
    await press(more, "Speichern");
    await tick(more, /Rundfunkbeitrag, fällig/);
    await see(more, "Bezahlt für");
  });

  it("goes shopping and gets the money back", async () => {
    await open(alex, "einkauf");
    await open(kim, "einkauf");
    const list = card(alex, "Einkaufsliste");
    for (const [what, whose] of [
      ["Klopapier", "Für die ganze WG"],
      ["Kaugummi", "Nur für mich"],
    ] as const) {
      await fill(list, "Was fehlt?", what);
      await pick(list, "Für wen?", whose);
      await press(list, "Auf die Liste");
      await see(list, what);
    }
    await see(card(kim, "Einkaufsliste"), "Klopapier");
    expect(await card(kim, "Einkaufsliste").getByText("Kaugummi").count()).toBe(
      0,
    );

    await tick(list, "Klopapier ist im Korb");
    await fill(list, "Was hat es für die WG gekostet?", "4,95");
    await press(list, "In die Kasse eintragen");
    await see(card(kim, "Einkaufsliste"), "Alles da.");

    await open(kim, "kasse");
    const bought = card(kim, "Käufe").locator(".entry", {
      hasText: "Klopapier",
    });
    await see(bought, "Angefragt");
    await press(bought, "Ist überwiesen");
    await open(alex, "kasse");
    await see(
      card(alex, "Käufe").locator(".entry", { hasText: "Klopapier" }),
      "Zurückgezahlt",
    );
  });

  it("keeps what others add while the own change is still loading", async () => {
    await open(alex, "einkauf");
    await open(kim, "einkauf");
    const list = card(alex, "Einkaufsliste");
    // One slow list holds up the whole round, in which the shopping list is already outdated
    const slow = "**/api/collections/stashes/records*";
    await alex.route(slow, async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    const round = alex.waitForResponse(slow);
    await fill(list, "Was fehlt?", "Reis");
    await press(list, "Auf die Liste");
    await alex.waitForTimeout(600);
    // Typing goes on while the first entry is being saved
    await fill(list, "Was fehlt?", "Mehl");
    await fill(card(kim, "Einkaufsliste"), "Was fehlt?", "Salz");
    await press(card(kim, "Einkaufsliste"), "Auf die Liste");
    await see(list, "Salz");
    await round;
    await alex.waitForTimeout(500);
    expect(await list.getByText("Salz").count()).toBe(1);
    expect(await list.getByLabel("Was fehlt?").inputValue()).toBe("Mehl");
    await alex.unroute(slow);
  });

  it("splits a receipt and votes about a purchase", async () => {
    await open(alex, "kasse");
    await open(kim, "kasse");
    const purchases = card(alex, "Käufe");
    await press(purchases, "Kassenzettel einzeln eintragen");
    await fill(purchases, "Posten", "Nudeln");
    await fill(purchases, "Betrag", "1,99");
    await press(purchases, "Weiterer Posten");
    const second = purchases.locator("fieldset").nth(1);
    await fill(second, "Posten", "Schokolade");
    await fill(second, "Betrag", "2,49");
    await press(second, "Für mich");
    await purchases.getByLabel(/Foto vom Kassenzettel/).setInputFiles(png);
    await press(purchases, "Eintragen");
    await see(card(alex, "Nur für dich gekauft"), "Schokolade, 2,49 €");
    const seen = card(kim, "Käufe").locator(".entry", { hasText: "Nudeln" });
    await see(seen, "1,99 €");
    await seen.getByText("Kassenzettel").click();
    await loaded(seen.getByRole("img", { name: /Foto 1/ }));
    expect(await kim.getByText("Schokolade").count()).toBe(0);

    const ideas = card(alex, "Einkaufsvorschläge");
    await press(ideas, "Einkauf vorschlagen");
    await fill(ideas, "Was sollten wir kaufen?", "Staubsauger");
    await press(ideas, "Vorschlagen");
    await see(ideas, "Dafür: Alex");
    await press(
      card(kim, "Einkaufsvorschläge").locator(".entry", {
        hasText: "Staubsauger",
      }),
      "Dafür",
    );
    await see(ideas, "Angenommen");

    const costs = card(alex, "Regelmäßige Ausgaben");
    await press(costs, "Regelmäßige Ausgabe hinzufügen");
    await fill(costs, "Wofür?", "Internet");
    await fill(costs, "Betrag", "39,99");
    await press(costs, "Speichern");
    await see(costs, "Jeden Monat");
    await open(alex, "statistik");
    await see(card(alex, "Wohin das Geld geht"), "Lebensmittel");
  });

  it("plans meals and shares food", async () => {
    await open(alex, "rezepte");
    const recipes = card(alex, "Rezepte");
    await press(recipes, "Rezept hinzufügen");
    await fill(recipes, "Gericht", "Lasagne");
    await fill(recipes, /Zutaten/, "Nudelplatten\nTomaten");
    await press(recipes, "Speichern");
    await press(recipes, "Lasagne einplanen");
    const planned = card(alex, "Lasagne einplanen");
    await fill(planned, "Wann?", today);
    await press(planned, "Einplanen");
    const meals = card(alex, "Wer kocht wann?");
    await press(meals, "Fehlendes einkaufen");
    await press(meals, "Auf die Einkaufsliste");
    await see(meals, "2 davon auf der Einkaufsliste");
    await open(kim, "kochen");
    await press(card(kim, "Wer kocht wann?"), "Ich esse mit");
    await see(meals, "Dabei: Kim");
    await open(alex, "heute");
    await see(card(alex, "Steht an"), "Du kochst");

    await open(kim, "konto");
    await tick(card(kim, "Essen und Gewohnheiten"), "Vegan");
    await press(card(kim, "Essen und Gewohnheiten"), "Speichern");
    await see(kim, "Gespeichert");
    await open(alex, "mitessen");
    const ready = card(alex, "Essen ist fertig");
    await press(ready, "Ich habe gekocht");
    await fill(ready, "Was hast du gekocht?", "Gulasch");
    await tick(ready, "Mit Fleisch");
    await ready.getByLabel(/Bilder/).setInputFiles(png);
    await press(ready, "Den anderen sagen");
    await open(kim, "mitessen");
    const food = card(kim, "Gulasch");
    await see(food, "Passt nicht zu deinen Angaben: Vegan.");
    await loaded(food.getByRole("img", { name: /Foto 1/ }));
    await press(food, "Ich esse mit");
    await see(card(alex, "Gulasch"), "Mitessen: Kim");
  });

  it("passes on mail and parcels", async () => {
    await open(alex, "post");
    await open(kim, "post");
    await press(card(alex, "Heute"), "Habe ich geleert");
    await see(card(kim, "Heute"), /Von Alex/);
    const ready = card(alex, "Liegt bereit");
    await press(ready, "Brief oder Paket eintragen");
    await pick(ready, "Für wen?", "Kim");
    await fill(ready, /Von wem oder was/, "Krankenkasse");
    await ready.getByLabel(/Fotos/).setInputFiles(png);
    await press(ready, "Eintragen");
    const mine = card(kim, "Liegt bereit");
    await see(mine, "Brief: Krankenkasse");
    const photo = mine.getByRole("img", { name: /Foto 1/ });
    await loaded(photo);
    await press(mine, "Abgeholt");
    await see(card(kim, "Zuletzt abgeholt"), "Brief: Krankenkasse");

    await press(card(kim, "Erwartete Pakete"), "Ich erwarte ein Paket");
    await fill(card(kim, "Erwartete Pakete"), /Was kommt/, "Schuhe");
    await press(card(kim, "Erwartete Pakete"), "Ankündigen");
    const expected = card(alex, "Erwartete Pakete");
    await press(expected, "Ich bin zuhause");
    await see(card(kim, "Erwartete Pakete"), "Zuhause: Alex");
    await press(expected, "Ist angekommen");
    await press(expected.locator("form"), "Ist angekommen");
    await see(mine, "Paket: Schuhe");
  });

  it("fills the calendar and adapts the plan to absences", async () => {
    await open(alex, "kalender");
    await open(kim, "kalender");
    await press(alex, "Eintrag hinzufügen");
    await fill(alex, "Titel", "Mama kommt vorbei");
    await press(alex, "Eintragen");
    await see(kim, "Mama kommt vorbei");
    await press(alex, "Kalender-Abo einrichten");
    const address = await alex.getByLabel(/Oder diese Adresse/).inputValue();
    const feed = async () => (await fetch(address)).text();
    expect(await feed()).toContain("Mama kommt vorbei");

    // No end means the same here as in "Unsere WG"
    await press(alex, "Eintrag hinzufügen");
    await alex.getByLabel("Was?").selectOption("away");
    await alex.getByLabel("Bis (leer: bis auf Weiteres)").waitFor();
    await press(alex, "Eintragen");
    await see(alex, "Alex ist weg");
    await see(kim, /ab .* · bis auf Weiteres/);
    expect(await feed()).toContain("SUMMARY:Alex ist weg");
    await open(alex, "wg");
    const away = card(alex, "Mitbewohner").locator(".person", {
      hasText: "Alex",
    });
    await see(away, /Weg ab .* bis auf Weiteres/);
    await press(away, "Wieder da");
    await see(away, "Ist da");

    await open(alex, "wg");
    const people = card(alex, "Mitbewohner");
    const person = people.locator(".person", { hasText: "Alex" });
    await press(person, "Ist weg");
    await press(person, "Speichern");
    await see(person, /Weg ab .* bis auf Weiteres/);
    await press(person, "Wieder da");
    await see(person, "Ist da");

    const moves = card(alex, "Ein- und Auszug");
    await press(moves, "Ein- oder Auszug planen");
    await fill(moves, "Wer?", "Noah");
    await press(moves, "Speichern");
    await see(moves, "Noah zieht ein");
    await see(moves, /0 von \d+ erledigt/);
  });

  it("meets, cleans together and plans activities", async () => {
    await open(alex, "treffen");
    await open(kim, "treffen");
    await press(alex, "Großputz ankündigen");
    await fill(alex, "Titel", "Frühjahrsputz");
    await fill(alex, "Wann?", today);
    await press(alex, "Großputz ankündigen");
    await press(card(kim, "Frühjahrsputz"), "Bin dabei");
    const cleaning = card(alex, "Frühjahrsputz");
    await see(cleaning, "Dabei: Alex, Kim");
    await fill(cleaning, /Stichpunkt/, "Keller entrümpelt");
    await press(cleaning, "Hinzufügen");
    await press(cleaning, "Fertig, an die anderen schicken");
    await see(cleaning, "Verschickt am");

    await press(alex, "WG-Treffen einberufen");
    await fill(alex, "Titel", "WG-Rat");
    await fill(alex, /Punkte, einer pro Zeile/, "Putzplan");
    await press(alex, "WG einladen");
    const meeting = card(kim, "WG-Rat");
    await press(meeting, "Anmerken");
    await fill(meeting, /Anmerkung zu/, "Passt so");
    await press(meeting, "Speichern");
    await see(card(alex, "WG-Rat"), "Passt so");
    await press(meeting, "Termin vorschlagen");
    await fill(meeting, "Tag", tomorrow);
    await press(meeting, "Vorschlagen");
    await press(card(alex, "WG-Rat"), "Diesen Termin festlegen");
    await see(meeting, "Geplant");

    await open(alex, "aktivitaeten");
    await press(alex, "Aktivität vorschlagen");
    await fill(alex, "Titel", "Film schauen");
    await fill(alex, /Dein Terminvorschlag/, tomorrow);
    await press(alex, "Vorschlagen");
    await open(kim, "aktivitaeten");
    await press(card(kim, "Film schauen"), "Bin verhindert");
    await see(card(alex, "Film schauen"), "Verhindert: Kim");
  });

  it("pins messages and counts votes", async () => {
    await open(alex, "pinnwand");
    await open(kim, "pinnwand");
    await press(alex, "Nachricht anpinnen");
    await fill(alex, "Nachricht an alle", "Schlüssel gefunden");
    await press(alex, "Anpinnen");
    await see(kim, "Schlüssel gefunden");
    const poll = card(alex, "Neue Umfrage");
    await fill(poll, "Frage", "Wann ist WG-Abend?");
    await fill(poll, /Antworten/, "Freitag\nSamstag");
    await press(poll, "Umfrage starten");
    await card(kim, "Wann ist WG-Abend?").getByText("Samstag").click();
    await see(card(alex, "Wann ist WG-Abend?"), "Es fehlen noch: Alex");
    await press(card(alex, "Wann ist WG-Abend?"), "Beenden");
    await see(card(kim, "Wann ist WG-Abend?"), ", beendet");
  });

  it("reserves the washing machine and lends things", async () => {
    await open(alex, "reservieren");
    await open(kim, "reservieren");
    const washer = card(alex, "Waschmaschine");
    await fill(washer, "Tag", tomorrow);
    await fill(washer, "Ab", "10:00");
    await press(washer, "Reservieren");
    await see(card(kim, "Waschmaschine"), /10:00 bis 12:00/);
    await fill(card(kim, "Waschmaschine"), "Tag", tomorrow);
    await fill(card(kim, "Waschmaschine"), "Ab", "11:00");
    await press(card(kim, "Waschmaschine"), "Reservieren");
    await see(kim, "In dieser Zeit hat schon Alex reserviert.");
    // The message stays until it is closed, even if everything is loaded again
    const again = kim.waitForResponse("**/api/collections/stashes/records*");
    await kim.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await again;
    await kim.waitForTimeout(300);
    await see(kim, "In dieser Zeit hat schon Alex reserviert.");
    await press(kim, "Schließen");

    await open(alex, "verleih");
    const loans = card(alex, "Verliehen");
    await press(loans, "Verleih eintragen");
    await fill(loans, "Was wurde verliehen?", "Bohrmaschine");
    await pick(loans, "Wem gehört es?", "Alex");
    await pick(loans, "Wer hat es gerade?", "Kim");
    await press(loans, "Speichern");
    await see(loans, "Kim hat es von Alex");
    await press(loans, "Ist zurück");
    await see(loans, "Doch noch verliehen");
  });

  it("keeps keys, searches for a roommate and changes the majority", async () => {
    await open(alex, "schluessel");
    const keys = card(alex, "Schlüssel");
    await press(keys, "Schlüssel eintragen");
    await fill(keys, "Welcher Schlüssel?", "Keller");
    await tick(keys, "Kim");
    await fill(keys, "Wo liegt Ersatz?", "Küchenschublade");
    await press(keys, "Speichern");
    await see(keys, "Ersatz: Küchenschublade");

    await open(alex, "wg");
    const settings = card(alex, "Verwaltung");
    await pick(settings, "Wie viele Anwesende", "Alle");
    await press(settings, "Speichern");
    await open(kim, "wg");
    await see(card(kim, "Verwaltung"), /alle Anwesenden dafür sind/);
    await see(card(kim, "Verwaltung"), "Umstellen kann das Alex.");

    await open(alex, "mitbewohnersuche");
    await open(kim, "mitbewohnersuche");
    const search = card(alex, "Wer zieht ein?");
    await press(search, "Interessenten eintragen");
    await fill(search, "Name", "Toni");
    await fill(search, "Besichtigung am", tomorrow);
    await press(search, "Speichern");
    await press(card(kim, "Wer zieht ein?"), "Dafür");
    await see(search, "Dafür: Kim · Dagegen: niemand");
    await press(search, "Dafür");
    await see(card(kim, "Wer zieht ein?"), "Ihr seid dafür");
    await open(kim, "kalender");
    await see(kim, "Besichtigung mit Toni");
  });

  it("stores everything about the flat", async () => {
    await open(alex, "infos");
    const numbers = card(alex, "Wichtige Nummern");
    await press(numbers, "Nummer hinzufügen");
    await fill(numbers, "Name", "Hausmeister");
    await fill(numbers, "Nummer", "0731 123");
    await press(numbers, "Speichern");
    await see(numbers, "0731 123");
    const address = card(alex, "Unsere Anschrift");
    await press(address, "Anschrift eintragen");
    await fill(address, "Straße", "Musterstraße");
    await fill(address, "Nr.", "1");
    await fill(address, "PLZ", "01234");
    await fill(address, "Ort", "Musterstadt");
    await press(address, "Speichern");
    await see(address, /Musterstraße 1/);
    const wifi = card(alex, "WLAN");
    await press(wifi, "WLAN eintragen");
    await fill(wifi, "Name des WLANs", "WG-Netz");
    await fill(wifi, "Passwort", "geheim123");
    await press(wifi, "Speichern");
    await wifi.getByRole("img", { name: /QR-Code/ }).waitFor();

    const guests = card(alex, "Gästezugang");
    await press(guests, "Zugang anlegen");
    await fill(guests, "Für wen?", "Besuch");
    await press(guests, "Zugang anlegen");
    const link = await guests
      .getByRole("link", { name: "Hier zeigen" })
      .getAttribute("href");
    const visitor = await device("Besuch");
    await open(visitor, link!.slice(1));
    await see(visitor, "geheim123");
    await visitor.context().close();

    await open(alex, "orte");
    const places = card(alex, "Wo ist was?");
    await press(places, "Ort festlegen");
    await fill(places, "Was?", "Gelbe Säcke");
    await fill(places, "Wo liegt es?", "Unter der Spüle");
    await press(places, "Speichern");
    await places.locator('input[type="file"]').setInputFiles(png);
    await loaded(places.getByRole("img", { name: /Foto 1/ }));

    await open(alex, "wohnung");
    const damages = card(alex, "Schäden");
    await press(damages, "Schaden melden");
    await fill(damages, "Was ist kaputt?", "Heizung bleibt kalt");
    await press(damages, "Speichern");
    await pick(damages, /Stand von/, "Vermieter ist informiert");
    await see(damages, "Vermieter informiert am");
  });

  it("keeps documents, meters and contracts", async () => {
    await open(alex, "dokumente");
    const documents = card(alex, "Dokumente und Fristen");
    await press(documents, "Dokument hinzufügen");
    await fill(documents, "Was ist es?", "Mietvertrag");
    await press(documents, "Speichern");
    await documents.locator('input[type="file"]').setInputFiles({
      name: "vertrag.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF"),
    });
    const download = alex.waitForEvent("download");
    await press(documents, /^vertrag.*pdf$/);
    expect((await download).suggestedFilename()).toMatch(/^vertrag/);

    const meters = card(alex, "Zählerstände");
    await press(meters, "Zähler hinzufügen");
    await fill(meters, "Welcher Zähler?", "Strom");
    await press(meters, "Speichern");
    await meters.getByText("Stand eintragen").click();
    const reading = meters.locator("details form");
    for (const [day, value, shown] of [
      [addDays(today, -10), "1.200,5", "1.200,5 kWh"],
      [today, "1250,5", "50 kWh seit"],
    ] as const) {
      await fill(reading, "Stand", value);
      await fill(reading, "Abgelesen am", day);
      await press(reading, "Speichern");
      await see(meters, shown);
    }

    await open(alex, "vertraege");
    const contracts = card(alex, "Verträge der WG");
    await press(contracts, "Vertrag hinzufügen");
    await fill(contracts, "Welcher Vertrag?", "Strom");
    await tick(contracts, "Kim");
    await press(contracts, "Speichern");
    await see(contracts, "Abgeschlossen von Kim");
  });

  it("writes down rules, hints at them and finds everything", async () => {
    await open(alex, "regeln");
    await press(card(alex, "Unsere Regeln"), "Regel hinzufügen");
    await fill(card(alex, "Unsere Regeln"), "Regel", "Ab 22 Uhr ist Ruhe");
    await press(card(alex, "Unsere Regeln"), "Speichern");
    const hint = card(alex, "Auf eine Regel hinweisen");
    await press(hint, "Hinweis schreiben");
    await pick(hint, "An wen?", "Kim");
    await tick(hint, "Anonym senden");
    await press(hint, "Hinweis senden");
    await open(kim, "regeln");
    await see(card(kim, "Hinweise an dich"), "Anonym");
    await open(kim, "mitteilungen");
    await see(kim, "Hinweis zu einer Hausregel");
    await press(kim, "Alle als gelesen markieren");
    await kim.getByLabel("Mitteilungen, 0 ungelesen").waitFor();

    await open(alex, "suche");
    await fill(alex, "Suchbegriff", "saecke");
    await see(alex, "1 Treffer");
  });

  it("changes the profile and the password", async () => {
    await open(alex, "konto");
    const profile = card(alex, "Profil");
    await profile.locator('input[type="file"]').setInputFiles(png);
    await loaded(profile.locator("img.avatar"));
    await press(card(alex, "Farben der App"), "Dunkel");
    expect(await alex.locator("html").getAttribute("data-theme")).toBe("dark");
    const change = card(alex, "Passwort ändern");
    await fill(change, "Bisheriges Passwort", "falsch-falsch");
    await fill(change, /Neues Passwort/, "noch-ein-passwort");
    await press(change, "Passwort ändern");
    await see(change, "Das bisherige Passwort stimmt nicht.");
    await fill(change, "Bisheriges Passwort", PASSWORD);
    await fill(change, /Neues Passwort/, "noch-ein-passwort");
    await press(change, "Passwort ändern");
    await see(change, "Deine anderen Geräte sind jetzt abgemeldet.");
  });

  it("helps somebody who forgot the password", async () => {
    await open(kim, "konto");
    await press(kim, "Abmelden");
    await press(kim, "Passwort vergessen?");
    await fill(kim, "E-Mail", "kim@example.com");
    await press(kim, "Code anfordern");
    await open(alex, "wg");
    const help = card(alex, "Passwort vergessen");
    await press(help, "Code anzeigen");
    await fill(kim, "Code", await help.locator("strong").innerText());
    await fill(kim, /Neues Passwort/, "ganz-neues-passwort");
    await press(kim, "Neues Passwort speichern");
    await kim.getByRole("link", { name: "Dein Konto" }).first().waitFor();
  });

  it("never shows a script error", () => {
    expect(faults).toEqual([]);
  });
});
