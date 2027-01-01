import { useState } from "react";
import { localToday } from "../../shared/dates";
import {
  type CityEvent,
  EVENT_KINDS,
  type EventKind,
} from "../../shared/events";
import { Cards } from "./Cards";
import { feedOf, pb } from "./api";
import { type Field, RecordForm } from "./forms";
import { Card, longDay, when } from "./ui";
import type { Run, Wg } from "./useWg";

const PARTY: Field[] = [
  {
    name: "title",
    label: "Was steigt?",
    required: true,
    max: 100,
    placeholder: "z. B. WG-Party, Geburtstag von Kim",
  },
  { name: "from", label: "Am", type: "date", required: true },
  { name: "time", label: "Uhrzeit (optional)", type: "time" },
  {
    name: "note",
    label: "Notiz (optional)",
    max: 300,
    placeholder: "z. B. Wo? Was mitbringen?",
  },
];
const MAX_TITLE = 100;
const MAX_NOTE = 300;

function OwnParties({ wg, run }: { wg: Wg; run: Run }) {
  const [adding, setAdding] = useState(false);
  const parties = wg.events.filter(
    (e) => e.kind === "party" && e.until >= localToday(),
  );
  return (
    <Card title="Von uns angekündigt">
      {parties.length === 0 && (
        <p className="muted">Gerade ist keine Feier geplant.</p>
      )}
      {parties.map((e) => (
        <div className="row" key={e.id}>
          <div className="grow">
            <b>{e.title}</b>
            <small>
              {[
                longDay(e.from),
                e.time && `${e.time} Uhr`,
                wg.users.find((u) => u.id === e.created_by)?.name,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            {e.note && <small>{e.note}</small>}
          </div>
        </div>
      ))}
      {adding ? (
        <RecordForm
          fields={PARTY}
          initial={{ from: localToday() }}
          submit="Ankündigen"
          onCancel={() => setAdding(false)}
          onSave={async (values) => {
            const saved = await run(() =>
              pb
                .collection("events")
                .create({ ...values, kind: "party", until: values.from }),
            );
            if (saved) setAdding(false);
            return saved;
          }}
        />
      ) : (
        <button className="primary" onClick={() => setAdding(true)}>
          Feier ankündigen
        </button>
      )}
      <p className="muted">
        Alle bekommen eine Mitteilung, und die Feier steht im{" "}
        <a href="#kalender">Kalender</a>. Dort lässt sie sich auch löschen.
      </p>
    </Card>
  );
}

function CityRow({ event, wg, run }: { event: CityEvent; wg: Wg; run: Run }) {
  const title = event.title.slice(0, MAX_TITLE);
  const known = wg.events.some(
    (e) => e.title === title && e.from === event.day,
  );
  const suggested = wg.gatherings.some(
    (g) => g.kind === "activity" && g.title === title,
  );
  return (
    <div className="row top">
      <small className="clock">{event.time || "ganztags"}</small>
      <div className="grow">
        <b>{event.title}</b>
        {event.place && <small>{event.place}</small>}
        {event.info && <small>{event.info}</small>}
        <span className="links">
          {event.url && (
            <a href={event.url} target="_blank" rel="noreferrer">
              Mehr dazu
            </a>
          )}
          {suggested ? (
            <a href="#aktivitaeten">Der WG vorgeschlagen</a>
          ) : (
            <button
              className="link"
              aria-label={`${event.title} der WG vorschlagen`}
              onClick={() =>
                run(() =>
                  pb.collection("gatherings").create({
                    kind: "activity",
                    title,
                    day: event.day,
                    time: event.time,
                    place: event.place.slice(0, 100),
                    note: event.url,
                  }),
                )
              }
            >
              Der WG vorschlagen
            </button>
          )}
          {known ? (
            <small>Steht im WG-Kalender</small>
          ) : (
            <button
              className="link"
              aria-label={`${event.title} in den WG-Kalender`}
              onClick={() =>
                run(() =>
                  pb.collection("events").create({
                    kind: "other",
                    title,
                    from: event.day,
                    until: event.day,
                    time: event.time,
                    note: event.place.slice(0, MAX_NOTE),
                  }),
                )
              }
            >
              In den WG-Kalender
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

function City({ wg, run }: { wg: Wg; run: Run }) {
  const [kind, setKind] = useState<EventKind | "">("party");
  const feed = feedOf(wg.feeds, "events");
  const today = localToday();
  const coming = (feed?.data ?? []).filter((e) => e.day >= today);
  const shown = coming.filter((e) => !kind || e.kind === kind);
  const days = [...new Set(shown.map((e) => e.day))];
  return (
    <Card title="In Ulm und Neu-Ulm">
      {!feed && (
        <p className="muted">
          Der Server holt den Veranstaltungskalender gerade ab. Das dauert etwa
          eine Minute.
        </p>
      )}
      {feed && (
        <div
          className="choices"
          role="group"
          aria-label="Was interessiert dich?"
        >
          {[...EVENT_KINDS, { kind: "" as const, label: "Alles" }].map((k) => (
            <button
              key={k.kind}
              aria-pressed={k.kind === kind}
              onClick={() => setKind(k.kind)}
            >
              {k.label}
            </button>
          ))}
        </div>
      )}
      {feed && shown.length === 0 && (
        <p className="muted">In den nächsten Tagen ist hier nichts gemeldet.</p>
      )}
      <div className="entries">
        {days.map((day) => (
          <section className="person" key={day}>
            <h3>{day === today ? "Heute" : longDay(day)}</h3>
            {shown
              .filter((e) => e.day === day)
              .map((e) => (
                <CityRow key={e.id} event={e} wg={wg} run={run} />
              ))}
          </section>
        ))}
      </div>
      <p className="muted">
        Die Stadt meldet immer etwa zehn Tage im Voraus.{" "}
        {feed && `Stand ${when(feed.fetched)}. `}Was später kommt, steht im{" "}
        <a
          href="https://veranstaltungen.ulm.de/leoonline/portals/ulm/veranstaltungen/"
          target="_blank"
          rel="noreferrer"
        >
          Veranstaltungskalender der Stadt Ulm
        </a>
        .
      </p>
    </Card>
  );
}

export function Events({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <Cards>
      <OwnParties wg={wg} run={run} />
      <City wg={wg} run={run} />
    </Cards>
  );
}
