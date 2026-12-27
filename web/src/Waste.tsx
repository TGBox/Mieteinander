import { type ChangeEvent, type FormEvent, useState } from "react";
import { addDays, type Day, localToday } from "../../shared/dates";
import { readWasteCalendar } from "../../shared/ics";
import { WASTE, type WasteKind, wasteLabel } from "../../shared/notices";
import { feedOf, Hint, pb } from "./api";
import { Card, DeleteButton, fullDay, weekday, when } from "./ui";
import type { Run, Wg } from "./useWg";

type Entry = { kind: WasteKind; date: Day };
const BATCH = 200;

async function inBatches<T>(
  items: T[],
  add: (batch: ReturnType<typeof pb.createBatch>, item: T) => void,
) {
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = pb.createBatch();
    items.slice(i, i + BATCH).forEach((item) => add(batch, item));
    await batch.send();
  }
}

/** Says where the dates come from, or what is missing so that they come by themselves */
function Source({ wg }: { wg: Wg }) {
  const feed = feedOf(wg.feeds, "waste");
  if (!feed)
    return (
      <p className="muted">
        {wg.household[0]?.address
          ? "Der Server holt die Termine für eure Anschrift gerade ab. Das dauert etwa eine Minute."
          : "Tragt eure Anschrift ein, dann holt sich der Server die Termine selbst. Das geht für Adressen in Ulm."}
      </p>
    );
  const { state, until } = feed.data;
  return (
    <p className="muted">
      {state === "ok" && (
        <>
          Automatisch von den{" "}
          <a
            href="https://www.ebu-ulm.de/abfall/abfuhrkalender.php"
            target="_blank"
            rel="noreferrer"
          >
            Entsorgungsbetrieben Ulm
          </a>
          , zuletzt geprüft {when(feed.fetched)}. Bekannt bis{" "}
          {until && fullDay(until)}.
        </>
      )}
      {state === "street" &&
        "Eure Straße steht nicht im Kalender der Entsorgungsbetriebe Ulm. Prüft bitte die Schreibweise der Anschrift."}
      {state === "number" &&
        "In eurer Straße gelten je nach Hausnummer andere Termine, und eure Nummer passt zu keinem Abschnitt. Prüft bitte die Hausnummer."}
      {state === "elsewhere" &&
        "Automatisch geht es nur für Adressen in Ulm. Die meisten Entsorger bieten auf ihrer Website einen Abfuhrkalender als .ics-Datei an."}
    </p>
  );
}

export function Waste({ wg, run }: { wg: Wg; run: Run }) {
  const [message, setMessage] = useState("");
  const today = localToday();
  // Sorted by date, so the next collection comes first
  const kinds = [...new Set(wg.waste.map((w) => w.kind))];

  async function save(entries: Entry[]) {
    const known = new Set(wg.waste.map((w) => w.date + w.kind));
    const fresh = entries.filter(
      (e) => e.date >= today && !known.has(e.date + e.kind),
    );
    await inBatches(fresh, (batch, e) =>
      batch.collection("waste_dates").create(e),
    );
    return fresh.length;
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setMessage("");
    await run(async () => {
      const { dates, skipped } = readWasteCalendar(await file.text());
      if (dates.length === 0)
        throw new Hint("In dieser Datei stehen keine Abfuhrtermine.");
      const count = await save(dates);
      setMessage(
        `${count} neue Termine übernommen.${skipped.length > 0 ? ` Nicht übernommen: ${skipped.join(", ")}.` : ""}`,
      );
    });
    input.value = "";
  }

  async function addSeries(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const kind = values.get("kind") as WasteKind;
    const first = String(values.get("first"));
    const weeks = Number(values.get("weeks"));
    const entries: Entry[] = [];
    for (
      let date = first;
      date <= addDays(first, weeks ? 364 : 0);
      date = addDays(date, weeks * 7 || 1)
    )
      entries.push({ kind, date });
    setMessage("");
    const saved = await run(async () => {
      setMessage(`${await save(entries)} neue Termine eingetragen.`);
    });
    if (saved) form.reset();
  }

  return (
    <Card title="Müllabfuhr">
      <Source wg={wg} />
      {kinds.map((kind) => {
        const dates = wg.waste.filter((w) => w.kind === kind);
        // Fetched dates would only come back
        const own = dates.filter((w) => !w.source);
        return (
          <div className="row" key={kind}>
            <span className={`bin ${kind}`} aria-hidden="true" />
            <div className="grow">
              <b>{wasteLabel(kind)}</b>
              <small>
                {dates
                  .slice(0, 3)
                  .map((d) => weekday(d.date))
                  .join(" · ")}
              </small>
            </div>
            {own.length > 0 && (
              <DeleteButton
                what={`Eingetragene Termine für ${wasteLabel(kind)}`}
                onDelete={() =>
                  run(() =>
                    inBatches(own, (batch, d) =>
                      batch.collection("waste_dates").delete(d.id),
                    ),
                  )
                }
              />
            )}
          </div>
        );
      })}
      <label className="secondary file">
        Abfuhrkalender (.ics) einlesen
        <input type="file" accept=".ics,text/calendar" onChange={importFile} />
      </label>
      <p role="status" className="muted">
        {message}
      </p>
      <details>
        <summary>Termine von Hand eintragen</summary>
        <form onSubmit={addSeries}>
          <div className="pair">
            <label>
              Tonne
              <select name="kind">
                {WASTE.map(({ kind, label }) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nächste Abholung
              <input name="first" type="date" required min={today} />
            </label>
          </div>
          <label>
            Wiederholung
            <select name="weeks" defaultValue="2">
              <option value="0">Nur dieser Termin</option>
              <option value="1">Jede Woche</option>
              <option value="2">Alle 2 Wochen</option>
              <option value="3">Alle 3 Wochen</option>
              <option value="4">Alle 4 Wochen</option>
            </select>
          </label>
          <p className="muted">
            Wiederholte Termine gelten ein Jahr lang. Feiertage verschieben sie
            manchmal, der Kalender des Entsorgers ist genauer.
          </p>
          <button className="primary">Eintragen</button>
        </form>
      </details>
    </Card>
  );
}
