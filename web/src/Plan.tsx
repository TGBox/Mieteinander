import { type FormEvent, Fragment, useState } from "react";
import { addDays, localToday, mondayOf } from "../../shared/dates";
import { isAvailable } from "../../shared/planner";
import { Cards } from "./Cards";
import { pb, type Routine, type User } from "./api";
import { type Field, RecordCard } from "./forms";
import {
  DueRoutines,
  openSteps,
  StepList,
  StepSettings,
  stepsOf,
} from "./Steps";
import { TaskRow } from "./TaskRow";
import { SAVED } from "./Toast";
import { Card, Check, fullDay, shortDay, weekRange } from "./ui";
import type { Run, Wg } from "./useWg";
import { Wheel } from "./Wheel";

const DAYS: [number, string][] = [
  [7, "Jede Woche"],
  [14, "Alle 2 Wochen"],
  [30, "Jeden Monat"],
  [61, "Alle 2 Monate"],
  [91, "Alle 3 Monate"],
  [182, "Jedes halbe Jahr"],
  [365, "Jedes Jahr"],
];
const ROUTINE: Field[] = [
  {
    name: "title",
    label: "Was muss immer wieder gemacht werden?",
    required: true,
    max: 100,
    placeholder: "z. B. Wasserkocher entkalken, Rauchmelder testen",
  },
  { name: "days", label: "Wie oft?", type: "pick", options: DAYS },
  { name: "next_on", label: "Nächstes Mal", type: "date", required: true },
  {
    name: "assignee",
    label: "Wer ist dran?",
    type: "user",
    empty: "Wer Zeit hat",
  },
  { name: "rotate", label: "Danach ist jemand anderes dran", type: "check" },
];

function Routines({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const today = localToday();
  const nameOf = (id: string) => wg.users.find((u) => u.id === id)?.name;
  const room = (r: Routine) => wg.chores.find((c) => c.id === r.chore)?.title;
  return (
    <RecordCard
      title="Regelmäßige Aufgaben"
      collection="routines"
      rows={wg.routines}
      fields={[
        ...ROUTINE,
        {
          name: "chore",
          label: "Gehört zu einem Raum? (optional)",
          type: "choice",
          options: [
            ["", "Nein"],
            ...wg.chores
              // A room that was taken out stays selected where it is used
              .filter(
                (c) => c.active || wg.routines.some((r) => r.chore === c.id),
              )
              .map((c): [string, string] => [c.id, c.title]),
          ],
        },
      ]}
      defaults={{ days: 91, next_on: today, assignee: me.id, rotate: true }}
      users={wg.users}
      run={run}
      nameOf={(r) => r.title}
      add="Regelmäßige Aufgabe hinzufügen"
      empty="Filter wechseln, entkalken, Rauchmelder testen: Die App erinnert, wenn es wieder so weit ist."
      render={(r) => (
        <>
          <Check
            done={r.last_on === today}
            label={`${r.title} ist erledigt`}
            onChange={(done) =>
              run(async () => {
                if (done)
                  await pb.send(`/api/wg/routines/${r.id}/done`, {
                    method: "POST",
                  });
              })
            }
          />
          <div className="grow">
            <b>
              {r.title}
              {room(r) && <span className="tag">{room(r)}</span>}
            </b>
            <small className={r.next_on < today ? "late" : ""}>
              {r.next_on <= today
                ? `Seit ${shortDay(r.next_on)} dran`
                : `Wieder am ${r.next_on.slice(0, 4) === today.slice(0, 4) ? shortDay(r.next_on) : fullDay(r.next_on)}`}
              , {nameOf(r.assignee) ?? "wer Zeit hat"}
            </small>
            <small>
              {DAYS.find(([days]) => days === r.days)?.[1] ??
                `Alle ${r.days} Tage`}
              {r.last_on && `, zuletzt am ${shortDay(r.last_on)}`}
            </small>
          </div>
        </>
      )}
    />
  );
}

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
    if (
      task.title &&
      (await run(() => pb.collection("tasks").create(task), SAVED))
    )
      form.reset();
  }

  return (
    <Cards>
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
          <Fragment key={r.id}>
            <div className="row">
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
            {week === current && <DueRoutines chore={r.chore} wg={wg} />}
            {stepsOf(wg, r.chore).length > 0 && (
              <details className="after" open={r.assignee === me.id && !r.done}>
                <summary>
                  {r.done
                    ? "Unteraufgaben"
                    : `${stepsOf(wg, r.chore).length - openSteps(wg, r).length} von ${stepsOf(wg, r.chore).length} Unteraufgaben erledigt`}
                </summary>
                <StepList chore={r} wg={wg} run={run} />
              </details>
            )}
          </Fragment>
        ))}
        <p className="muted">
          Ihr wollt tauschen? Wähle einfach eine andere Person aus.
        </p>
      </Card>
      <StepSettings wg={wg} run={run} />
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
      <Routines wg={wg} me={me} run={run} />
    </Cards>
  );
}
