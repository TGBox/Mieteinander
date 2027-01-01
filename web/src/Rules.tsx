import { useState } from "react";
import { linesOf } from "../../shared/lists";
import { Cards } from "./Cards";
import { Hint, type User } from "./api";
import { type Field, RecordForm } from "./forms";
import { updateHome } from "./Household";
import { MyHints, SendHint } from "./RuleHints";
import { Card, DeleteButton } from "./ui";
import type { Run, Wg } from "./useWg";

const MAX = 3000;
const RULE: Field[] = [
  {
    name: "rule",
    label: "Regel",
    required: true,
    max: 500,
    placeholder: "z. B. Ab 22 Uhr ist Ruhe",
  },
];

export function Rules({ wg, me, run }: { wg: Wg; me: User; run: Run }) {
  /** The position of the rule in the form. One after the last is a new one. */
  const [editing, setEditing] = useState<number | null>(null);
  const rules = linesOf(wg.household[0]?.rules ?? "");
  const save = async (next: string[]) => {
    const saved = await run(async () => {
      const text = next.join("\n");
      if (text.length > MAX)
        throw new Hint("Das sind zu viele oder zu lange Regeln.");
      await updateHome({ rules: text });
    });
    if (saved) setEditing(null);
    return saved;
  };
  const form = (index: number) => (
    <RecordForm
      fields={RULE}
      initial={{ rule: rules[index] ?? "" }}
      onCancel={() => setEditing(null)}
      onSave={({ rule }) => {
        const next = [...rules];
        next[index] = String(rule);
        return save(next);
      }}
    />
  );
  return (
    <Cards>
      <MyHints wg={wg} run={run} />
      <Card title="Unsere Regeln" wide>
        {rules.length === 0 && (
          <p className="muted">
            Noch keine Regeln. Schreibt hier auf, was ihr zusammen beschlossen
            habt.
          </p>
        )}
        <ol className="rules">
          {rules.map((rule, index) => (
            <li key={rule}>
              {editing === index ? (
                form(index)
              ) : (
                <div className="row">
                  <span className="grow">{rule}</span>
                  <button
                    className="link"
                    aria-label={`Regel ${index + 1} ändern`}
                    onClick={() => setEditing(index)}
                  >
                    Ändern
                  </button>
                  <DeleteButton
                    what={`Regel ${index + 1}`}
                    onDelete={() => save(rules.filter((_, i) => i !== index))}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
        {editing === rules.length ? (
          form(rules.length)
        ) : (
          <button
            className="secondary"
            onClick={() => setEditing(rules.length)}
          >
            Regel hinzufügen
          </button>
        )}
        <p className="muted">
          Auch Gäste sehen die Regeln, wenn ihr ihnen einen Gästezugang gebt.
        </p>
      </Card>
      <SendHint wg={wg} me={me} />
    </Cards>
  );
}
