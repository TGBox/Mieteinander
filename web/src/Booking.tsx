import { type FormEvent, useState } from "react";
import { localToday } from "../../shared/dates";
import { Cards } from "./Cards";
import { type Booking, pb, type User } from "./api";
import { Avatar, Card, DeleteButton } from "./ui";
import type { Run, Wg } from "./useWg";

const DURATIONS = {
  washer: [60, 90, 120, 180, 240],
  bath: [15, 30, 45, 60, 90],
};
const DRY = [
  [12, "nach 12 Stunden"],
  [24, "nach 1 Tag"],
  [48, "nach 2 Tagen"],
  [72, "nach 3 Tagen"],
  [0, "gar nicht"],
] as const;

const day = (date: Date) =>
  date.toLocaleDateString("de-DE", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
const clock = (date: Date) =>
  date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const duration = (minutes: number) =>
  minutes < 60
    ? `${minutes} Minuten`
    : `${(minutes / 60).toLocaleString("de-DE")} ${minutes === 60 ? "Stunde" : "Stunden"}`;

function Reserve({
  what,
  me,
  run,
}: {
  what: Booking["what"];
  me: User;
  run: Run;
}) {
  const washer = what === "washer";
  const [now] = useState(() => clock(new Date()));
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Without a time zone this is read as local time
    const start = new Date(`${form.get("day")}T${form.get("time")}`);
    const end = new Date(
      start.getTime() + Number(form.get("minutes")) * 60_000,
    );
    await run(
      () =>
        pb.collection("bookings").create({
          what,
          user: me.id,
          start: start.toISOString(),
          end: end.toISOString(),
          dry_hours: Number(form.get("dry") ?? 0),
        }),
      "Reserviert",
    );
  }
  return (
    <form className="divided" onSubmit={save}>
      <div className="pair">
        <label>
          Tag
          <input
            type="date"
            name="day"
            required
            min={localToday()}
            defaultValue={localToday()}
          />
        </label>
        <label>
          Ab
          <input type="time" name="time" required defaultValue={now} />
        </label>
        <label>
          Wie lange?
          <select name="minutes" defaultValue={washer ? 120 : 30}>
            {DURATIONS[what].map((m) => (
              <option key={m} value={m}>
                {duration(m)}
              </option>
            ))}
          </select>
        </label>
        {washer && (
          <label>
            Ans Abhängen erinnern
            <select name="dry" defaultValue={24}>
              {DRY.map(([hours, label]) => (
                <option key={hours} value={hours}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="buttons">
        <button className="primary">Reservieren</button>
      </div>
    </form>
  );
}

export function Bookings({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  // Finished bookings disappear with the next reload
  const [now] = useState(() => Date.now());
  const userOf = (b: Booking) => wg.users.find((u) => u.id === b.user);
  const line = wg.bookings.filter(
    (b) =>
      b.what === "washer" &&
      b.dry_hours > 0 &&
      !b.cleared &&
      Date.parse(b.end) <= now,
  );

  const list = (what: Booking["what"], title: string) => {
    const open = wg.bookings.filter(
      (b) => b.what === what && Date.parse(b.end) > now,
    );
    return (
      <Card title={title}>
        {open.length === 0 && <p className="muted">Gerade ist alles frei.</p>}
        {open.map((b) => {
          const start = new Date(b.start);
          return (
            <div className="row" key={b.id}>
              <Avatar user={userOf(b)} />
              <div className="grow">
                <b>
                  {day(start)}, {clock(start)} bis {clock(new Date(b.end))}
                </b>
                <small>
                  {userOf(b)?.name}
                  {start.getTime() <= now && ", läuft gerade"}
                </small>
              </div>
              {b.user === me.id && (
                <DeleteButton
                  what="Reservierung"
                  label="Freigeben"
                  onDelete={() =>
                    run(() => pb.collection("bookings").delete(b.id))
                  }
                />
              )}
            </div>
          );
        })}
        <Reserve what={what} me={me} run={run} />
      </Card>
    );
  };

  return (
    <Cards>
      {list("washer", "Waschmaschine")}
      {list("bath", "Bad")}
      <Card title="Auf der Wäscheleine">
        {line.length === 0 && <p className="muted">Die Leine ist frei.</p>}
        {line.map((b) => (
          <div className="row" key={b.id}>
            <Avatar user={userOf(b)} />
            <div className="grow">
              <b>Wäsche von {userOf(b)?.name}</b>
              <small>seit {day(new Date(b.end))}</small>
            </div>
            {b.user === me.id && (
              <button
                className="secondary"
                onClick={() =>
                  run(() =>
                    pb.collection("bookings").update(b.id, { cleared: true }),
                  )
                }
              >
                Ist abgehängt
              </button>
            )}
          </div>
        ))}
        <p className="muted">
          Die App erinnert dich zur gewählten Zeit und danach bis zu dreimal im
          Abstand von einem Tag, bis du „Ist abgehängt“ antippst. Abschalten
          kannst du das in <a href="#konto">deinem Konto</a>.
        </p>
      </Card>
    </Cards>
  );
}
