import { type FormEvent, type ReactNode, useState } from "react";
import { localToday, mondayOf } from "../../shared/dates";
import { isAvailable } from "../../shared/planner";
import { type ChoreRun, pb, type User } from "./api";
import { Avatar, Card, weekRange } from "./ui";
import type { Run, Wg } from "./useWg";

type Props = { wg: Wg; me: User; run: Run };

const sayDuty = (wg: Wg, duty: ChoreRun | undefined) =>
  duty
    ? `${wg.chores.find((c) => c.id === duty.chore)?.title ?? "Raum"}, ${weekRange(duty.week)}`
    : "ein Putzdienst";
const dutyOf = (wg: Wg, id: string) => wg.runs.find((r) => r.id === id);

/** What others would like to hand over to this person */
export function SwapRequests({ wg, me, run }: Props) {
  const asked = wg.swaps.filter((s) => s.to === me.id);
  if (asked.length === 0) return null;
  const answer = (id: string, yes: boolean) =>
    run(() =>
      pb.send(`/api/wg/swaps/${id}/answer`, { method: "POST", body: { yes } }),
    );
  return (
    <Card title="Anfragen an dich">
      {asked.map((s) => {
        const from = wg.users.find((u) => u.id === s.from);
        return (
          <div className="entry" key={s.id}>
            <div className="row">
              <Avatar user={from} />
              <div className="grow">
                <b>{from?.name ?? "Jemand"} möchte abgeben:</b>
                <span>{sayDuty(wg, dutyOf(wg, s.run))}</span>
                <small>
                  {s.back
                    ? `Du gibst dafür ab: ${sayDuty(wg, dutyOf(wg, s.back))}`
                    : "Ohne Tausch"}
                </small>
              </div>
            </div>
            <div className="buttons after">
              <button className="primary" onClick={() => answer(s.id, true)}>
                Ja, übernehme ich
              </button>
              <button className="secondary" onClick={() => answer(s.id, false)}>
                Nein
              </button>
            </div>
          </div>
        );
      })}
    </Card>
  );
}

function AskForm({
  duty,
  wg,
  me,
  run,
  onDone,
}: Props & { duty: ChoreRun; onDone: () => void }) {
  const people = wg.users.filter(
    (u) =>
      u.id !== me.id &&
      isAvailable(u.id, duty.week, wg.absences) &&
      !wg.swaps.some((s) => s.run === duty.id && s.to === u.id),
  );
  const [chosen, setChosen] = useState("");
  const to = people.some((u) => u.id === chosen)
    ? chosen
    : (people[0]?.id ?? "");
  const current = mondayOf(localToday());
  const theirs = wg.runs.filter(
    (r) =>
      r.assignee === to &&
      !r.done &&
      r.week >= current &&
      isAvailable(me.id, r.week, wg.absences),
  );
  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const back = String(new FormData(event.currentTarget).get("back"));
    if (
      await run(
        () => pb.collection("chore_swaps").create({ run: duty.id, to, back }),
        "Anfrage ist verschickt",
      )
    )
      onDone();
  }
  if (people.length === 0)
    return (
      <p className="muted">
        In dieser Woche ist niemand da, den du noch fragen könntest.{" "}
        <button className="link" onClick={onDone}>
          Schließen
        </button>
      </p>
    );
  return (
    <form className="inset" onSubmit={ask}>
      <label>
        Wen möchtest du fragen?
        <select value={to} onChange={(e) => setChosen(e.target.value)}>
          {people.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Was übernimmst du dafür?
        <select name="back" key={to}>
          <option value="">Nichts</option>
          {theirs.map((r) => (
            <option key={r.id} value={r.id}>
              {sayDuty(wg, r)}
            </option>
          ))}
        </select>
      </label>
      <div className="buttons">
        <button className="primary">Anfragen</button>
        <button type="button" className="link" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}

/** The row of a duty. The own one can be handed over, others can be taken. */
export function DutyRow({
  duty,
  wg,
  me,
  run,
  children,
}: Props & { duty: ChoreRun; children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  const room = wg.chores.find((c) => c.id === duty.chore)?.title ?? "Raum";
  const open = !duty.done && duty.week >= mondayOf(localToday());
  const mine = open && duty.assignee === me.id;
  const canTake = open && !mine && isAvailable(me.id, duty.week, wg.absences);
  const asked = mine
    ? wg.swaps.filter((s) => s.run === duty.id && s.from === me.id)
    : [];
  const take = () =>
    run(
      () => pb.collection("chore_runs").update(duty.id, { assignee: me.id }),
      "Du bist jetzt eingeteilt",
    );
  return (
    <>
      <div className="row">
        {children}
        {canTake && (
          <button
            className="link"
            aria-label={`${room} selbst übernehmen`}
            onClick={take}
          >
            Übernehmen
          </button>
        )}
        {mine && !asking && wg.users.length > 1 && (
          <button
            className="link"
            aria-label={`${room} abgeben oder tauschen`}
            onClick={() => setAsking(true)}
          >
            Abgeben
          </button>
        )}
      </div>
      {asked.map((s) => (
        <div className="row after" key={s.id}>
          <small className="grow">
            {wg.users.find((u) => u.id === s.to)?.name ?? "Jemand"} ist gefragt
            {s.back &&
              `, du übernimmst dafür: ${sayDuty(wg, dutyOf(wg, s.back))}`}
          </small>
          <button
            className="link"
            onClick={() => run(() => pb.collection("chore_swaps").delete(s.id))}
          >
            Zurückziehen
          </button>
        </div>
      ))}
      {mine && asking && (
        <div className="after">
          <AskForm
            duty={duty}
            wg={wg}
            me={me}
            run={run}
            onDone={() => setAsking(false)}
          />
        </div>
      )}
    </>
  );
}
