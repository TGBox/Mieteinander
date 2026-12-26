import { addDays, localToday } from "../../shared/dates";
import { pb, type User } from "./api";
import { type Field, RecordCard } from "./forms";
import { longDay } from "./ui";
import type { Run, Wg } from "./useWg";

const MEAL: Field[] = [
  {
    name: "title",
    label: "Was gibt es?",
    required: true,
    max: 100,
    placeholder: "z. B. Lasagne",
  },
  { name: "day", label: "Wann?", type: "date", required: true },
  { name: "cook", label: "Wer kocht?", type: "user", required: true },
  {
    name: "note",
    label: "Notiz (optional)",
    max: 300,
    placeholder: "z. B. ab 19 Uhr, vegetarisch",
  },
];

export function Meals({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const today = localToday();
  const name = (id: string) => wg.users.find((u) => u.id === id)?.name;
  return (
    <div className="cards">
      <RecordCard
        title="Wer kocht wann?"
        collection="meals"
        rows={wg.meals.filter((m) => m.day >= today)}
        fields={MEAL}
        defaults={{ day: addDays(today, 1), cook: me.id, eaters: [] }}
        users={wg.users}
        run={run}
        nameOf={(m) => m.title}
        add="Essen eintragen"
        empty="Noch nichts geplant."
        render={(m) => {
          const joins = m.eaters.includes(me.id);
          const eaters = m.eaters.map(name).filter(Boolean).join(", ");
          return (
            <div className="grow gap">
              <b>{m.title}</b>
              <small>
                {longDay(m.day)}, {name(m.cook) ?? "Unbekannt"} kocht
                {m.note && ` · ${m.note}`}
              </small>
              <small>
                {eaters ? `Dabei: ${eaters}` : "Noch isst niemand mit"}
              </small>
              <div className="buttons">
                <button
                  className="secondary"
                  aria-pressed={joins}
                  onClick={() =>
                    run(() =>
                      pb.collection("meals").update(m.id, {
                        [joins ? "eaters-" : "eaters+"]: me.id,
                      }),
                    )
                  }
                >
                  {joins ? "Doch nicht" : "Ich esse mit"}
                </button>
              </div>
            </div>
          );
        }}
      />
    </div>
  );
}
