import { localToday } from "../../shared/dates";
import { Cards } from "./Cards";
import { type Loan, pb } from "./api";
import { type Field, RecordCard } from "./forms";
import { shortDay } from "./ui";
import type { Run, Wg } from "./useWg";

const LOAN: Field[] = [
  {
    name: "title",
    label: "Was wurde verliehen?",
    required: true,
    max: 100,
    placeholder: "z. B. Bohrmaschine",
  },
  { name: "owner", label: "Wem gehört es?", type: "user" },
  { name: "borrower", label: "Wer hat es gerade?", type: "user" },
  {
    name: "outside",
    label: "Name, falls jemand nicht in der WG wohnt",
    max: 80,
  },
  { name: "back_on", label: "Zurück bis (optional)", type: "date" },
];

export function Loans({ wg, run }: { wg: Wg; run: Run }) {
  const today = localToday();
  const name = (id: string, loan: Loan) =>
    wg.users.find((u) => u.id === id)?.name ?? (loan.outside || "Jemand");
  return (
    <Cards>
      <RecordCard
        title="Verliehen"
        collection="loans"
        rows={[...wg.loans].sort(
          (a, b) => Number(a.returned) - Number(b.returned),
        )}
        fields={LOAN}
        users={wg.users}
        run={run}
        nameOf={(l) => l.title}
        add="Verleih eintragen"
        empty="Gerade ist nichts verliehen."
        render={(l) => (
          <div className="grow gap">
            <b className={l.returned ? "struck" : ""}>{l.title}</b>
            <small>
              {name(l.borrower, l)} hat es von {name(l.owner, l)}
            </small>
            {l.back_on && !l.returned && (
              <small className={l.back_on < today ? "late" : ""}>
                Zurück bis {shortDay(l.back_on)}
              </small>
            )}
            <div className="buttons">
              <button
                className="secondary"
                onClick={() =>
                  run(() =>
                    pb
                      .collection("loans")
                      .update(l.id, { returned: !l.returned }),
                  )
                }
              >
                {l.returned ? "Doch noch verliehen" : "Ist zurück"}
              </button>
            </div>
          </div>
        )}
      />
    </Cards>
  );
}
