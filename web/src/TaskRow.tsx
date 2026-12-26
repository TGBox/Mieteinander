import { localToday } from "../../shared/dates";
import { pb, type Task, type User } from "./api";
import { Avatar, Check, shortDay } from "./ui";
import type { Run, Wg } from "./useWg";

export function TaskRow({
  task,
  wg,
  me,
  run,
}: {
  task: Task;
  wg: Wg;
  me: User;
  run: Run;
}) {
  const name = (id: string) =>
    wg.users.find((u) => u.id === id)?.name ?? "Unbekannt";
  const late = !task.done && task.due_on !== "" && task.due_on < localToday();
  const info = task.done
    ? `Erledigt von ${name(task.done_by)}`
    : `${name(task.assignee)}${task.due_on ? `, bis ${shortDay(task.due_on)}` : ""}${late ? " (überfällig)" : ""}`;
  return (
    <div className="row">
      <Check
        done={task.done}
        label={`${task.title} erledigt`}
        onChange={(done) =>
          run(() => pb.collection("tasks").update(task.id, { done }))
        }
      />
      <div className="grow">
        <b className={task.done ? "struck" : ""}>{task.title}</b>
        <small className={late ? "late" : ""}>{info}</small>
      </div>
      {task.created_by === me.id && task.done && (
        <button
          className="link"
          aria-label={`${task.title} löschen`}
          onClick={() => run(() => pb.collection("tasks").delete(task.id))}
        >
          Löschen
        </button>
      )}
      <Avatar user={wg.users.find((u) => u.id === task.assignee)} />
    </div>
  );
}
