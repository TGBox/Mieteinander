import { type FormEvent } from "react";
import { type ChoreRun, pb } from "./api";
import { Card, Check, DeleteButton } from "./ui";
import type { Run, Wg } from "./useWg";

export const stepsOf = (wg: Wg, chore: string) =>
  wg.steps.filter((s) => s.chore === chore);

/** What is still missing before the room counts as cleaned */
export const openSteps = (wg: Wg, run: ChoreRun) =>
  stepsOf(wg, run.chore).filter((s) => !run.steps.includes(s.id));

/** The steps of one room in one week, each to be ticked on its own */
export function StepList({
  chore,
  wg,
  run,
}: {
  chore: ChoreRun;
  wg: Wg;
  run: Run;
}) {
  return (
    <div className="steps">
      {stepsOf(wg, chore.chore).map((s) => {
        const ticked = chore.steps.includes(s.id);
        return (
          <div className="row" key={s.id}>
            <Check
              done={ticked}
              disabled={chore.done}
              label={`${s.title} erledigt`}
              onChange={(done) =>
                run(() =>
                  pb
                    .collection("chore_runs")
                    .update(chore.id, { [done ? "steps+" : "steps-"]: s.id }),
                )
              }
            />
            <span className={`grow ${ticked ? "struck" : ""}`}>{s.title}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Which steps belong to which room, the same for everyone and every week */
export function StepSettings({ wg, run }: { wg: Wg; run: Run }) {
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const step = {
      chore: String(values.get("chore")),
      title: String(values.get("title")).trim(),
    };
    if (!step.title) return;
    const input = form.elements.namedItem("title") as HTMLInputElement;
    // The room stays selected, because usually several steps are added in a row
    if (await run(() => pb.collection("chore_steps").create(step)))
      input.value = "";
  }
  const rooms = wg.chores.filter((c) => c.active);
  return (
    <Card title="Unteraufgaben je Raum">
      <p className="muted">
        Wer den Raum hat, hakt jede Woche alle Punkte einzeln ab. Erst danach
        gilt er als geputzt.
      </p>
      {rooms.map((room) => {
        const steps = stepsOf(wg, room.id);
        return (
          <details key={room.id}>
            <summary>
              {room.title} ({steps.length})
            </summary>
            {steps.length === 0 && (
              <p className="muted">Noch keine Unteraufgaben.</p>
            )}
            {steps.map((s) => (
              <div className="row" key={s.id}>
                <span className="grow">{s.title}</span>
                <DeleteButton
                  what={s.title}
                  onDelete={() =>
                    run(() => pb.collection("chore_steps").delete(s.id))
                  }
                />
              </div>
            ))}
          </details>
        );
      })}
      <form className="divided" onSubmit={add}>
        <div className="pair">
          <label>
            Raum
            <select name="chore">
              {rooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Neue Unteraufgabe
            <input
              name="title"
              required
              maxLength={100}
              placeholder="z. B. Boden wischen"
            />
          </label>
        </div>
        <button className="primary fit">Hinzufügen</button>
      </form>
    </Card>
  );
}
