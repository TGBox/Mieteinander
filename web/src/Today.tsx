import { localToday, mondayOf } from "../../shared/dates";
import { pb, type User } from "./api";
import { TaskRow } from "./TaskRow";
import { Avatar, Card, when } from "./ui";
import { Upcoming } from "./Upcoming";
import type { Run, Wg } from "./useWg";

export function Today({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const week = mondayOf(localToday());
  const rooms = wg.runs.filter((r) => r.week === week);
  const mine = rooms.filter((r) => r.assignee === me.id);
  const titleOf = (id: string) =>
    wg.chores.find((c) => c.id === id)?.title ?? "Raum";
  const userOf = (id: string) => wg.users.find((u) => u.id === id);
  const myTasks = wg.tasks.filter((t) => t.assignee === me.id && !t.done);

  return (
    <>
      {mine.length === 0 && (
        <div className="hero done">
          <div>
            <p>Diese Woche</p>
            <strong>Du hast frei</strong>
            <p>Beim Putzen sind die anderen dran.</p>
          </div>
        </div>
      )}
      {mine.map((r) => (
        <div key={r.id} className={`hero ${r.done ? "done" : ""}`}>
          <div>
            <p>Diese Woche bist du dran</p>
            <strong>{titleOf(r.chore)}</strong>
            <p>
              {r.done
                ? "Erledigt. Die anderen sehen es schon."
                : "Bis Sonntagabend"}
            </p>
          </div>
          <button
            className="dark"
            onClick={() =>
              run(() =>
                pb.collection("chore_runs").update(r.id, { done: !r.done }),
              )
            }
          >
            {r.done ? "Doch noch offen" : "Ist geputzt"}
          </button>
        </div>
      ))}
      <div className="cards">
        <Upcoming wg={wg} me={me} />
        <Card title="Deine Aufgaben">
          {myTasks.map((t) => (
            <TaskRow key={t.id} task={t} wg={wg} me={me} run={run} />
          ))}
          {myTasks.length === 0 && (
            <p className="muted">Gerade ist nichts für dich offen.</p>
          )}
        </Card>
        <Card title="Putzstand der WG">
          {rooms.map((r) => (
            <div className="row" key={r.id}>
              <Avatar user={userOf(r.assignee)} />
              <div className="grow">
                <b>{titleOf(r.chore)}</b>
                <small>
                  {userOf(r.assignee)?.name ?? "Niemand eingeteilt"}
                </small>
              </div>
              <span className={`chip ${r.done ? "good" : ""}`}>
                {r.done ? "Geputzt" : "Offen"}
              </span>
            </div>
          ))}
        </Card>
        <Card title="Zuletzt passiert">
          {wg.activity.map((a) => (
            <div className="log" key={a.id}>
              <small>{when(a.created)}</small>
              <span>
                {a.text}
                {a.actor && <small> ({userOf(a.actor)?.name})</small>}
              </span>
            </div>
          ))}
          {wg.activity.length === 0 && <p className="muted">Noch nichts.</p>}
        </Card>
      </div>
    </>
  );
}
