import { type FormEvent, useState } from "react";
import {
  type AgendaEntry,
  agendaOf,
  entriesBetween,
  EVENTS,
} from "../../shared/agenda";
import { firstOfMonth, monthPage } from "../../shared/calendar";
import { type Day, localToday } from "../../shared/dates";
import { addMonths } from "../../shared/payments";
import { Cards } from "./Cards";
import { pb, type User } from "./api";
import { SAVED } from "./Toast";
import { Card, DeleteButton, longDay, monthName, shortDay } from "./ui";
import type { Run, Wg } from "./useWg";

const COLORS: Partial<Record<AgendaEntry["kind"], "event" | "away" | "waste">> =
  {
    events: "event",
    gatherings: "event",
    moves: "event",
    candidates: "event",
    users: "event",
    meals: "event",
    absences: "away",
    waste: "waste",
  };

type Entry = AgendaEntry & {
  key: string;
  color: "event" | "away" | "waste" | "duty";
  onDelete?: () => unknown;
};

function entriesOf(wg: Wg, me: User, run: Run, page: Day[]): Entry[] {
  const own = (e: AgendaEntry) =>
    e.kind === "events"
      ? wg.events.some((x) => x.id === e.id && x.created_by === me.id)
      : e.kind === "absences" &&
        e.from > localToday() &&
        wg.absences.some((x) => x.id === e.id && x.user === me.id);
  return entriesBetween(agendaOf(wg, me.id), page[0]!, page.at(-1)!).map(
    (e) => ({
      ...e,
      key: e.id + e.from,
      color: COLORS[e.kind] ?? "duty",
      onDelete: own(e)
        ? () => run(() => pb.collection(e.kind).delete(e.id))
        : undefined,
    }),
  );
}

function NewEntry({
  day,
  me,
  run,
  onDone,
}: {
  day: Day;
  me: User;
  run: Run;
  onDone: (day: Day) => void;
}) {
  const [kind, setKind] = useState("visit");
  const [from, setFrom] = useState(day);
  const away = kind === "away";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    // An open end means "until further notice" for absences, one day for the rest
    const until = text("until") || (away ? "" : from);
    const saved = await run(
      () =>
        away
          ? pb.collection("absences").create({ user: me.id, from, until })
          : pb.collection("events").create({
              kind,
              from,
              until,
              title: text("title"),
              time: text("time"),
              note: text("note"),
            }),
      SAVED,
    );
    if (saved) onDone(from);
  }

  return (
    <form className="inset" onSubmit={save}>
      <label>
        Was?
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {Object.entries(EVENTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <option value="away">Ich bin weg (Urlaub)</option>
        </select>
      </label>
      {!away && (
        <label>
          Titel
          <input
            name="title"
            required
            maxLength={100}
            placeholder="z. B. Mama kommt vorbei"
          />
        </label>
      )}
      <div className="pair">
        <label>
          {away ? "Weg ab" : "Am"}
          <input
            type="date"
            required
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          {away ? "Bis (leer: bis auf Weiteres)" : "Bis (leer: ein Tag)"}
          <input type="date" name="until" min={from} />
        </label>
        {!away && (
          <label>
            Uhrzeit (optional)
            <input type="time" name="time" />
          </label>
        )}
      </div>
      {away ? (
        <p className="muted">
          Der Putzplan passt sich an. Eingeteilt wirst du nur in Wochen, in
          denen du mindestens vier Tage da bist.
        </p>
      ) : (
        <label>
          Notiz (optional)
          <input name="note" maxLength={300} />
        </label>
      )}
      <div className="buttons">
        <button className="primary">Eintragen</button>
        <button type="button" className="link" onClick={() => onDone(day)}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

export function Calendar({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const today = localToday();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(firstOfMonth(today));
  const [adding, setAdding] = useState(false);
  const page = monthPage(month);
  const entries = entriesOf(wg, me, run, page);
  const on = (day: Day) =>
    entries.filter((e) => e.from <= day && (!e.until || e.until >= day));
  const later = entries.filter((e) => e.from > selected);

  const turn = (count: number) => {
    const next = addMonths(month, count);
    setMonth(next);
    setSelected(next === firstOfMonth(today) ? today : next);
  };
  const row = (e: Entry) => (
    <div className="row" key={e.key}>
      <span className={`mark ${e.color}`} aria-hidden="true" />
      <div className="grow">
        <b>{e.title}</b>
        <small>
          {[
            !e.until
              ? `ab ${shortDay(e.from)}`
              : e.from !== e.until &&
                `${shortDay(e.from)} bis ${shortDay(e.until)}`,
            e.info,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </div>
      {e.onDelete && <DeleteButton what={e.title} onDelete={e.onDelete} />}
    </div>
  );

  return (
    <Cards>
      <Card title={monthName(month)}>
        <div className="week">
          <button className="secondary" onClick={() => turn(-1)}>
            Zurück
          </button>
          <button className="secondary" onClick={() => turn(1)}>
            Weiter
          </button>
        </div>
        <div className="month">
          {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
            <small key={d} aria-hidden="true">
              {d}
            </small>
          ))}
          {page.map((day) => {
            const colors = [...new Set(on(day).map((e) => e.color))];
            return (
              <button
                key={day}
                aria-pressed={day === selected}
                aria-current={day === today ? "date" : undefined}
                aria-label={`${longDay(day)}, ${on(day).length} Einträge`}
                className={firstOfMonth(day) === month ? "" : "other"}
                onClick={() => setSelected(day)}
              >
                {Number(day.slice(8))}
                <span>
                  {colors.map((c) => (
                    <i key={c} className={`mark ${c}`} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </Card>
      <Card title={longDay(selected)}>
        {on(selected).length === 0 && (
          <p className="muted">An diesem Tag steht nichts an.</p>
        )}
        {on(selected).map(row)}
        {adding ? (
          <NewEntry
            key={selected}
            day={selected}
            me={me}
            run={run}
            onDone={(day) => {
              setAdding(false);
              setSelected(day);
              setMonth(firstOfMonth(day));
            }}
          />
        ) : (
          <button className="primary" onClick={() => setAdding(true)}>
            Eintrag hinzufügen
          </button>
        )}
        {later.length > 0 && (
          <>
            <h3>Danach</h3>
            {later.slice(0, 8).map((e) => (
              <button
                className="agenda"
                key={e.key}
                onClick={() => setSelected(e.from)}
              >
                <span className={`mark ${e.color}`} aria-hidden="true" />
                <small>{shortDay(e.from)}</small>
                <span className="grow">{e.title}</span>
              </button>
            ))}
          </>
        )}
      </Card>
      <Subscription wg={wg} me={me} run={run} />
    </Cards>
  );
}

function Subscription({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [copied, setCopied] = useState(false);
  const link = wg.calendarLinks[0];
  const url = link
    ? `${window.location.origin}/api/wg/calendar/${link.token}.ics`
    : "";
  return (
    <Card title="Im Handykalender anzeigen">
      <p className="muted">
        Alles aus diesem Kalender erscheint auch in deinem normalen Kalender und
        bleibt dort aktuell.
      </p>
      {link ? (
        <>
          <a className="button" href={url.replace(/^https?/, "webcal")}>
            Kalender abonnieren
          </a>
          <label>
            Oder diese Adresse in der Kalender-App eintragen
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
          </label>
          <div className="buttons">
            {navigator.clipboard && (
              <button
                className="secondary"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(url)
                    .then(() => setCopied(true))
                }
              >
                {copied ? "Kopiert" : "Adresse kopieren"}
              </button>
            )}
            <DeleteButton
              what="Kalender-Abo"
              label="Abo beenden"
              onDelete={() =>
                run(() => pb.collection("calendar_links").delete(link.id))
              }
            />
          </div>
          <p className="muted">
            Wer diese Adresse kennt, sieht deinen WG-Kalender. Gib sie nicht
            weiter. Google Kalender ruft Adressen über das Internet ab und
            erreicht die App deshalb nicht. Auf Android geht es mit einer App
            wie ICSx⁵.
          </p>
        </>
      ) : (
        <button
          className="secondary"
          onClick={() =>
            run(() => pb.collection("calendar_links").create({ user: me.id }))
          }
        >
          Kalender-Abo einrichten
        </button>
      )}
    </Card>
  );
}
