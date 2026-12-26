import { localToday } from "../../shared/dates";
import { type Move, pb } from "./api";
import { type Field, RecordCard, RecordForm } from "./forms";
import { Check, DeleteButton, fullDay } from "./ui";
import type { Run, Wg } from "./useWg";

const MOVE: Field[] = [
  { name: "name", label: "Wer?", required: true, max: 80 },
  {
    name: "kind",
    label: "Was?",
    type: "choice",
    options: [
      ["in", "Zieht ein"],
      ["out", "Zieht aus"],
    ],
  },
  { name: "day", label: "Wann?", type: "date", required: true },
  {
    name: "note",
    label: "Notiz (optional)",
    type: "area",
    max: 500,
    placeholder: "z. B. Höhe der Kaution, Anzahl der Schlüssel",
  },
];
const ITEM: Field[] = [
  { name: "title", label: "Noch ein Punkt", required: true, max: 150 },
];

function Checklist({ move, wg, run }: { move: Move; wg: Wg; run: Run }) {
  const items = wg.moveItems.filter((i) => i.move === move.id);
  const done = items.filter((i) => i.done).length;
  return (
    <div className="grow gap">
      <b>
        {move.name} zieht {move.kind === "in" ? "ein" : "aus"}
      </b>
      <small>
        {fullDay(move.day)} · {done} von {items.length} erledigt
      </small>
      {move.note && <small className="lines">{move.note}</small>}
      <details>
        <summary>Checkliste</summary>
        {items.map((i) => (
          <div className="row" key={i.id}>
            <Check
              done={i.done}
              label={i.title}
              onChange={(next) =>
                run(() =>
                  pb.collection("move_items").update(i.id, { done: next }),
                )
              }
            />
            <div className="grow">
              <span className={i.done ? "struck" : ""}>{i.title}</span>
              {i.done && (
                <small>
                  Erledigt von{" "}
                  {wg.users.find((u) => u.id === i.done_by)?.name ??
                    "Unbekannt"}
                </small>
              )}
            </div>
            <DeleteButton
              what={i.title}
              onDelete={() =>
                run(() => pb.collection("move_items").delete(i.id))
              }
            />
          </div>
        ))}
        <RecordForm
          fields={ITEM}
          submit="Dazu"
          onSave={(values) =>
            run(() =>
              pb.collection("move_items").create({ ...values, move: move.id }),
            )
          }
        />
      </details>
    </div>
  );
}

export function Moves({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <RecordCard
      title="Ein- und Auszug"
      collection="moves"
      rows={wg.moves}
      fields={MOVE}
      editFields={() => MOVE.filter((f) => f.name !== "kind")}
      defaults={{ kind: "in", day: localToday() }}
      run={run}
      nameOf={(m) => m.name}
      add="Ein- oder Auszug planen"
      empty="Zieht jemand ein oder aus? Hier bekommt ihr eine Checkliste für Schlüssel, Kaution und Übergabe."
      render={(m) => <Checklist move={m} wg={wg} run={run} />}
    />
  );
}
