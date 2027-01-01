import { type FormEvent, useState } from "react";
import { addDays, localToday } from "../../shared/dates";
import { Cards } from "./Cards";
import { type Absence, pb, type User } from "./api";
import { Moves } from "./Moves";
import { Admins } from "./Admins";
import { SAVED } from "./Toast";
import { Avatar, Card, shortDay } from "./ui";
import { PasswordHelp } from "./Passwords";
import type { Run, Wg } from "./useWg";

function AbsenceForm({
  user,
  run,
  onDone,
}: {
  user: User;
  run: Run;
  onDone: () => void;
}) {
  const [from, setFrom] = useState(localToday());
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const until = String(new FormData(event.currentTarget).get("until"));
    if (
      await run(
        () => pb.collection("absences").create({ user: user.id, from, until }),
        SAVED,
      )
    )
      onDone();
  }
  return (
    <form className="inset" onSubmit={save}>
      <div className="pair">
        <label>
          Weg ab
          <input
            type="date"
            required
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Bis (leer: bis auf Weiteres)
          <input type="date" name="until" min={from} />
        </label>
      </div>
      <div className="buttons">
        <button className="primary">Speichern</button>
        <button type="button" className="link" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

export function People({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const [editing, setEditing] = useState("");
  const today = localToday();
  const period = (a: Absence) =>
    a.until
      ? `${shortDay(a.from)} bis ${shortDay(a.until)}`
      : `ab ${shortDay(a.from)} bis auf Weiteres`;

  // Absences that already started end yesterday so the history stays correct.
  const comeBack = (a: Absence) =>
    run(() =>
      a.from >= today
        ? pb.collection("absences").delete(a.id)
        : pb.collection("absences").update(a.id, { until: addDays(today, -1) }),
    );

  async function addRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get("title")).trim();
    if (
      title &&
      (await run(
        () => pb.collection("chores").create({ title, active: true }),
        SAVED,
      ))
    )
      form.reset();
  }

  return (
    <Cards>
      <PasswordHelp wg={wg} me={me} run={run} />
      <Card title="Mitbewohner">
        {wg.users.map((u) => {
          const all = wg.absences.filter(
            (a) => a.user === u.id && (a.until === "" || a.until >= today),
          );
          const now = all.find((a) => a.from <= today);
          return (
            <div className="person" key={u.id}>
              <div className="row">
                <Avatar user={u} />
                <div className="grow">
                  <b>{u.name}</b>
                  <small>{now ? `Weg ${period(now)}` : "Ist da"}</small>
                </div>
                {now ? (
                  <button className="secondary" onClick={() => comeBack(now)}>
                    Wieder da
                  </button>
                ) : (
                  <button
                    className="secondary"
                    onClick={() => setEditing(u.id)}
                  >
                    Ist weg
                  </button>
                )}
              </div>
              {all
                .filter((a) => a !== now)
                .map((a) => (
                  <div className="row later" key={a.id}>
                    <small className="grow">Geplant: weg {period(a)}</small>
                    <button className="link" onClick={() => comeBack(a)}>
                      Löschen
                    </button>
                  </div>
                ))}
              {editing === u.id && (
                <AbsenceForm user={u} run={run} onDone={() => setEditing("")} />
              )}
            </div>
          );
        })}
        <p className="muted">
          Wer weg ist, wird beim Putzen übersprungen. Der Plan passt sich sofort
          an.
        </p>
      </Card>
      <Card title="Räume im Putzplan">
        {wg.chores.map((c) => (
          <div className="row" key={c.id}>
            <b className={`grow ${c.active ? "" : "struck"}`}>{c.title}</b>
            <button
              className="link"
              aria-label={`${c.title} ${c.active ? "herausnehmen" : "wieder aufnehmen"}`}
              onClick={() =>
                run(() =>
                  pb.collection("chores").update(c.id, { active: !c.active }),
                )
              }
            >
              {c.active ? "Herausnehmen" : "Wieder aufnehmen"}
            </button>
          </div>
        ))}
        <form className="inline" onSubmit={addRoom}>
          <label>
            Neuer Raum
            <input
              name="title"
              required
              maxLength={40}
              placeholder="z. B. Treppenhaus"
            />
          </label>
          <button className="primary">Dazu</button>
        </form>
      </Card>
      <Moves wg={wg} run={run} />
      <Admins wg={wg} me={me} run={run} />
    </Cards>
  );
}
