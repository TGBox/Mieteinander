import { type FormEvent, useState } from "react";
import { addDays, localToday, mondayOf } from "../../shared/dates";
import { isAvailable } from "../../shared/planner";
import { pb, type User } from "./api";
import { TaskRow } from "./TaskRow";
import { Card, Check, weekRange } from "./ui";
import type { Run, Wg } from "./useWg";
import { Wheel } from "./Wheel";

export function Plan({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const current = mondayOf(localToday());
  const [week, setWeek] = useState(current);
  const order = wg.chores.map((c) => c.id);
  const runs = wg.runs
    .filter((r) => r.week === week)
    .sort((a, b) => order.indexOf(a.chore) - order.indexOf(b.chore));
  const weeks = wg.runs.map((r) => r.week).sort();
  const titleOf = (id: string) =>
    wg.chores.find((c) => c.id === id)?.title ?? "Raum";
  const free = wg.users.filter(
    (u) =>
      isAvailable(u.id, week, wg.absences) &&
      !runs.some((r) => r.assignee === u.id),
  );
  const slots = [
    ...runs.map((r) => ({
      room: titleOf(r.chore),
      user: wg.users.find((u) => u.id === r.assignee),
    })),
    ...free.map((user) => ({ room: "Frei", user })),
  ];

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const task = {
      title: String(values.get("title")).trim(),
      assignee: String(values.get("assignee")),
      due_on: String(values.get("due_on")),
    };
    if (task.title && (await run(() => pb.collection("tasks").create(task))))
      form.reset();
  }

  return (
    <div className="cards">
      <Card title="Putzrad">
        <div className="week">
          <button
            className="secondary"
            disabled={week <= (weeks[0] ?? current)}
            onClick={() => setWeek(addDays(week, -7))}
          >
            Zurück
          </button>
          <span aria-live="polite">
            {week === current && "Diese Woche, "}
            {weekRange(week)}
          </span>
          <button
            className="secondary"
            disabled={week >= (weeks.at(-1) ?? current)}
            onClick={() => setWeek(addDays(week, 7))}
          >
            Weiter
          </button>
        </div>
        {slots.length > 1 && <Wheel slots={slots} />}
        <p className="muted center">
          Eingeteilt wird, wer mindestens vier Tage der Woche da ist.
        </p>
      </Card>
      <Card title="Putzplan der Woche">
        {runs.map((r) => (
          <div className="row" key={r.id}>
            <Check
              done={r.done}
              label={`${titleOf(r.chore)} geputzt`}
              onChange={(done) =>
                run(() => pb.collection("chore_runs").update(r.id, { done }))
              }
            />
            <div className="grow">
              <b className={r.done ? "struck" : ""}>{titleOf(r.chore)}</b>
              {r.done && (
                <small>
                  Geputzt von{" "}
                  {wg.users.find((u) => u.id === r.done_by)?.name ??
                    "Unbekannt"}
                </small>
              )}
            </div>
            <select
              aria-label={`Wer übernimmt ${titleOf(r.chore)}?`}
              value={r.assignee}
              disabled={r.done}
              onChange={(e) => {
                const assignee = e.target.value;
                void run(() =>
                  pb.collection("chore_runs").update(r.id, { assignee }),
                );
              }}
            >
              {r.assignee === "" && <option value="">Niemand</option>}
              {wg.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        <p className="muted">
          Ihr wollt tauschen? Wähle einfach eine andere Person aus.
        </p>
      </Card>
      <Card title="Weitere Aufgaben">
        {wg.tasks.map((t) => (
          <TaskRow key={t.id} task={t} wg={wg} me={me} run={run} />
        ))}
        <form className="divided" onSubmit={addTask}>
          <label>
            Neue Aufgabe
            <input
              name="title"
              required
              maxLength={120}
              placeholder="z. B. Altglas wegbringen"
            />
          </label>
          <div className="pair">
            <label>
              Wer macht es?
              <select name="assignee" defaultValue={me.id}>
                {wg.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Bis wann? (optional)
              <input name="due_on" type="date" />
            </label>
          </div>
          <button className="primary">Aufgabe verteilen</button>
        </form>
      </Card>
    </div>
  );
}
