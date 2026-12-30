import { useState } from "react";
import { pb, type User } from "./api";
import { Card } from "./ui";
import type { Run } from "./useWg";

const BLOCKS = [
  ["dienst", "Dein Putzdienst"],
  ["anstehend", "Steht an"],
  ["post", "Post"],
  ["aufgaben", "Deine Aufgaben"],
  ["bus", "Nächste Busse"],
  ["wetter", "Wetter"],
  ["pinnwand", "Pinnwand"],
  ["putzstand", "Putzstand der WG"],
  ["verlauf", "Zuletzt passiert"],
] as const;
export type Block = (typeof BLOCKS)[number][0];

/** Saved when everything is hidden, because empty stands for the usual blocks */
const NOTHING = "-";
const ALL = BLOCKS.map(([id]) => id);
const labelOf = (id: Block) => BLOCKS.find(([known]) => known === id)![1];

export const blocksOf = (saved: string): Block[] =>
  saved === "" ? ALL : saved.split(",").filter(isBlock);

function isBlock(id: string): id is Block {
  return ALL.some((known) => known === id);
}

/** Everyone arranges their own start page. */
export function StartOptions({ me, run }: { me: User; run: Run }) {
  const [open, setOpen] = useState(false);
  const chosen = blocksOf(me.start);
  const hidden = ALL.filter((id) => !chosen.includes(id));
  const save = (next: Block[]) =>
    run(() =>
      pb
        .collection("users")
        .update(me.id, { start: next.join(",") || NOTHING }),
    );
  const up = (index: number) => {
    const next = [...chosen];
    next.splice(index - 1, 0, ...next.splice(index, 1));
    return save(next);
  };

  if (!open)
    return (
      <button className="secondary fit" onClick={() => setOpen(true)}>
        Startseite anpassen
      </button>
    );
  return (
    <Card title="Deine Startseite">
      <p className="muted">Nur du siehst diese Einteilung.</p>
      {chosen.map((id, index) => (
        <div className="row" key={id}>
          <label className="tick grow">
            <input
              type="checkbox"
              checked
              onChange={() => save(chosen.filter((other) => other !== id))}
            />
            {labelOf(id)}
          </label>
          {index > 0 && (
            <button
              className="link"
              aria-label={`${labelOf(id)} nach oben`}
              onClick={() => up(index)}
            >
              Nach oben
            </button>
          )}
        </div>
      ))}
      {hidden.map((id) => (
        <div className="row" key={id}>
          <label className="tick grow">
            <input
              type="checkbox"
              checked={false}
              onChange={() => save([...chosen, id])}
            />
            {labelOf(id)}
          </label>
        </div>
      ))}
      <button className="primary fit" onClick={() => setOpen(false)}>
        Fertig
      </button>
    </Card>
  );
}
