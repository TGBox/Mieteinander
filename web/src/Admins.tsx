import { MAJORITIES, majorityOf } from "../../shared/votes";
import type { User } from "./api";
import { type Field, RecordForm } from "./forms";
import { updateHome } from "./Household";
import { Card } from "./ui";
import type { Run, Wg } from "./useWg";

const SETTINGS: Field[] = [
  {
    name: "majority",
    label: "Wie viele Anwesende müssen zustimmen?",
    type: "choice",
    options: MAJORITIES.map((m) => [m.rule, m.label] as const),
  },
  {
    name: "admins",
    label: "Wer verwaltet die App?",
    type: "people",
    exact: true,
  },
];

/** Everyone can see how the app is set up, only some can change it. */
export function Admins({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  const home = wg.household[0];
  const chosen = wg.users.filter((u) => home?.admins.includes(u.id));
  // The same as in pb_hooks/lib/voting.js
  const admins = chosen.length > 0 ? chosen : wg.users.slice(0, 1);
  const majority = majorityOf(home?.majority);
  const initial = { majority: majority.rule, admins: admins.map((u) => u.id) };
  return (
    <Card title="Verwaltung">
      {admins.some((u) => u.id === me.id) ? (
        <RecordForm
          key={JSON.stringify(initial)}
          fields={SETTINGS}
          initial={initial}
          users={wg.users}
          keep
          onSave={(values) => run(() => updateHome(values))}
        />
      ) : (
        <>
          <p>Angenommen ist ein Vorschlag, wenn {majority.when}.</p>
          <p className="muted">
            Umstellen kann das {admins.map((u) => u.name).join(", ")}.
          </p>
        </>
      )}
      <p className="muted">
        Die Regel gilt für Einkaufsvorschläge und die Mitbewohnersuche, auch für
        laufende Abstimmungen. Wer weg ist, zählt erst mit der eigenen Stimme
        mit.
      </p>
    </Card>
  );
}
