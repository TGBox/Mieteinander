import { Cards } from "./Cards";
import { type Field, RecordCard } from "./forms";
import type { Run, Wg } from "./useWg";

const KEY: Field[] = [
  {
    name: "title",
    label: "Welcher Schlüssel?",
    required: true,
    max: 100,
    placeholder: "z. B. Wohnungstür, Keller, Briefkasten",
  },
  { name: "holders", label: "Wer hat einen?", type: "people", exact: true },
  {
    name: "outside",
    label: "Wer außerhalb der WG hat einen? (optional)",
    max: 200,
    placeholder: "z. B. Hausmeister",
  },
  {
    name: "spare",
    label: "Wo liegt Ersatz? (optional)",
    max: 200,
    placeholder: "z. B. in der Küchenschublade",
  },
  {
    name: "note",
    label: "Notiz (optional)",
    type: "area",
    max: 500,
    placeholder: "z. B. Anzahl, Nachmachen nur mit Karte",
  },
];

export function Keys({ wg, run }: { wg: Wg; run: Run }) {
  const names = (ids: string[]) =>
    wg.users.filter((u) => ids.includes(u.id)).map((u) => u.name);
  return (
    <Cards>
      <RecordCard
        title="Schlüssel"
        collection="keys"
        rows={wg.keys}
        fields={KEY}
        users={wg.users}
        run={run}
        nameOf={(k) => k.title}
        add="Schlüssel eintragen"
        empty="Haltet fest, wer welchen Schlüssel hat und wo Ersatz liegt."
        render={(k) => (
          <div className="grow gap">
            <b>{k.title}</b>
            <span>
              {[...names(k.holders), k.outside].filter(Boolean).join(", ") ||
                "Niemand eingetragen"}
            </span>
            {k.spare && <span>Ersatz: {k.spare}</span>}
            {k.note && <small className="lines">{k.note}</small>}
          </div>
        )}
      >
        <p className="muted">Gäste sehen diese Liste nicht.</p>
      </RecordCard>
    </Cards>
  );
}
