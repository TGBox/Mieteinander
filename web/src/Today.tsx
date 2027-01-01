import { localToday, mondayOf } from "../../shared/dates";
import { Fragment, type ReactNode } from "react";
import { Cards } from "./Cards";
import { NextBuses } from "./Bus";
import { Pins } from "./Board";
import { pb, type User } from "./api";
import { MailCard } from "./Mail";
import { openSteps, StepList, stepsOf } from "./Steps";
import { TaskRow } from "./TaskRow";
import { Avatar, Card, when } from "./ui";
import { type Block, blocksOf, StartOptions } from "./StartOptions";
import { WeatherCard } from "./Weather";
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

  const blocks: Record<Block, ReactNode> = {
    dienst: (
      <div className="wide duties">
        {mine.length === 0 && (
          <div className="hero done">
            <div>
              <p>Diese Woche</p>
              <strong>Du hast frei</strong>
              <p>Beim Putzen sind die anderen dran.</p>
            </div>
          </div>
        )}
        {mine.map((r) => {
          const missing = openSteps(wg, r).length;
          return (
            <div key={r.id} className={`hero ${r.done ? "done" : ""}`}>
              <div>
                <p>Diese Woche bist du dran</p>
                <strong>{titleOf(r.chore)}</strong>
                <p>
                  {r.done
                    ? "Erledigt. Die anderen sehen es schon."
                    : missing > 0
                      ? `Bis Sonntagabend, noch ${missing === 1 ? "1 Punkt" : `${missing} Punkte`} offen`
                      : "Bis Sonntagabend"}
                </p>
              </div>
              <button
                className="dark"
                disabled={!r.done && missing > 0}
                onClick={() =>
                  run(() =>
                    pb.collection("chore_runs").update(r.id, { done: !r.done }),
                  )
                }
              >
                {r.done ? "Doch noch offen" : "Ist geputzt"}
              </button>
              {!r.done && stepsOf(wg, r.chore).length > 0 && (
                <StepList chore={r} wg={wg} run={run} />
              )}
            </div>
          );
        })}
      </div>
    ),
    post: <MailCard wg={wg} me={me} run={run} />,
    anstehend: <Upcoming wg={wg} me={me} />,
    aufgaben: (
      <Card title="Deine Aufgaben">
        {myTasks.map((t) => (
          <TaskRow key={t.id} task={t} wg={wg} me={me} run={run} />
        ))}
        {myTasks.length === 0 && (
          <p className="muted">Gerade ist nichts für dich offen.</p>
        )}
      </Card>
    ),
    bus: <NextBuses wg={wg} />,
    wetter: <WeatherCard wg={wg} />,
    pinnwand: <Pins wg={wg} me={me} run={run} short />,
    putzstand: (
      <Card title="Putzstand der WG">
        {rooms.map((r) => (
          <div className="row" key={r.id}>
            <Avatar user={userOf(r.assignee)} />
            <div className="grow">
              <b>{titleOf(r.chore)}</b>
              <small>{userOf(r.assignee)?.name ?? "Niemand eingeteilt"}</small>
            </div>
            <span className={`chip ${r.done ? "good" : ""}`}>
              {r.done ? "Geputzt" : "Offen"}
            </span>
          </div>
        ))}
      </Card>
    ),
    verlauf: (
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
    ),
  };
  const chosen = blocksOf(me.start);

  return (
    <>
      <Cards>
        {chosen.map((id) => (
          <Fragment key={id}>{blocks[id]}</Fragment>
        ))}
        {chosen.length === 0 && (
          <p className="muted">Hier ist gerade alles ausgeblendet.</p>
        )}
      </Cards>
      <StartOptions me={me} run={run} />
    </>
  );
}
